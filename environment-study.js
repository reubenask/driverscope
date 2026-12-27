// An appearance trace uses the fixed, half-open 38 s script clock. A change
// starts at its capture frame. Arrival order never determines scene state.
export const FPS = 30;
export const FRAMES = 38 * FPS;
const format = {
  schema: 'driverscope.environment.v1', fps: FPS, frameCount: FRAMES,
  timeUnit: 's', angleUnit: 'deg', levelUnit: '%', cabinLuxUnit: 'lx'
};
const maxBytes = 1024 * 1024;
const skies = {
  Day:   {azimuth: 336, altitude: 32,  cloud: 20, glare: 25, lamps: false},
  Night: {azimuth: 195, altitude: -34, cloud: 8,  glare: 0,  lamps: true},
  Dawn:  {azimuth: 25,  altitude: 5,   cloud: 25, glare: 50, lamps: true},
  Dusk:  {azimuth: 339, altitude: 3,   cloud: 20, glare: 45, lamps: true}
};

export function preset(period) {
  if (!Object.keys(skies).includes(period)) throw new RangeError('Unknown period');
  return {
    period, ...skies[period], rain: 0, fog: 0, snow: 0, wind: 0,
    interior: 25, dash: 45, shirt: 'Rust', visor: false
  };
}

export function syntheticTrace() {
  return {
    ...format, source: 'Synthetic', provenance: 'DriverScope · late camera example',
    events: [
      {frame: 0, time: 0, settings: preset('Day'), cabinLux: null, edited: false},
      {frame: 120, time: 4, settings: preset('Night'), cabinLux: null, edited: false}
    ],
    arrivals: [
      {frame: 119, time: 119 / FPS, arrival: 4.100},
      {frame: 120, time: 120 / FPS, arrival: 4.020}
    ]
  };
}

function requireFrame(frame) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= FRAMES) {
    throw new RangeError('Frame must be an integer from 0 to ' + (FRAMES - 1));
  }
}

// First entry strictly after the query. Direct seeks, reverse playback and
// out-of-order camera samples all resolve through the same lookup.
function upperBound(rows, frame) {
  requireFrame(frame);
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].frame <= frame) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function eventAt(trace, frame) {
  return trace.events[upperBound(trace.events, frame) - 1];
}

export function captureAt(trace, frame) {
  const event = eventAt(trace, frame);
  const sample = trace.arrivals[upperBound(trace.arrivals, frame) - 1];
  const exact = event.frame === frame;
  const arrival = sample?.frame === frame ? sample.arrival : null;
  // Hold the modeled settings only. Never carry a measured value forward.
  return {frame, time: frame / FPS, arrival, event, cabinLux: exact ? event.cabinLux : null};
}

export function editAt(trace, frame, partialSettings) {
  const index = upperBound(trace.events, frame) - 1;
  const previous = trace.events[index];
  const replace = previous.frame === frame;
  fields(partialSettings, settingNames, 'Edit');
  const settings = validateSettings({...previous.settings, ...partialSettings});
  const events = trace.events.slice();
  events.splice(replace ? index : index + 1, replace ? 1 : 0, {
    frame, time: replace ? previous.time : frame / FPS, settings,
    cabinLux: replace ? previous.cabinLux : null, edited: true
  });
  return {...trace, events};
}

function fields(obj, allowed, label) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) ||
      Object.keys(obj).some(key => !allowed.includes(key))) {
    throw new Error(label + ' has an unexpected format or field');
  }
}

function number(value, min, max, name) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(name + ' must be between ' + min + ' and ' + max);
  }
  return value;
}

const settingNames = Object.keys(preset('Day'));
function validateSettings(input) {
  fields(input, settingNames, 'Settings');
  const settings = preset(input.period);
  for (const key of settingNames) {
    const value = input[key];
    if (key === 'period') continue;
    if (key === 'shirt') {
      if (!['Rust', 'Slate', 'Ivory'].includes(value)) throw new Error('Unknown shirt');
    } else if (key === 'lamps' || key === 'visor') {
      if (typeof value !== 'boolean') throw new Error(key + ' requires true or false');
    } else if (key === 'azimuth') {
      number(value, 0, 360, key);
    } else if (key === 'altitude') {
      number(value, -90, 90, key);
    } else {
      number(value, 0, 100, key);
    }
    settings[key] = value;
  }
  return settings;
}

function metadata(value, max, name) {
  if (typeof value !== 'string' || !value.trim() || value.length > max ||
      /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value)) {
    throw new Error(name + ' must be one line of 1 to ' + max + ' characters');
  }
  return value;
}

function validateRows(rows, isEvent) {
  const label = isEvent ? 'Event' : 'Arrival';
  const keys = isEvent ? ['frame', 'time', 'settings', 'cabinLux', 'edited'] : ['frame', 'time', 'arrival'];
  if (!Array.isArray(rows) || rows.length > FRAMES) throw new Error(label + ' list is invalid or too long');
  if (isEvent && rows[0]?.frame !== 0) throw new Error('The first event must be at frame 0');
  let previous = -1;
  return Array.from(rows, row => {
    fields(row, keys, label);
    const {frame, time} = row;
    requireFrame(frame);
    if (frame <= previous) throw new Error(label + ' frames must be unique and increasing');
    previous = frame;
    // Accept times rounded to microseconds. Preserve the source precision.
    if (!Number.isFinite(time) || time < 0 || Math.abs(time - frame / FPS) > 0.0000005) {
      throw new Error(label + ' time does not match frame ' + frame + ' at 30 Hz');
    }
    if (!isEvent) return {frame, time, arrival: number(row.arrival, time, 86400, 'Arrival')};
    const {cabinLux, edited = false} = row;
    if (cabinLux !== null) number(cabinLux, 0, 1e6, 'Cabin illuminance');
    if (typeof edited !== 'boolean') throw new Error('Edited flag requires true or false');
    return {frame, time, settings: validateSettings(row.settings), cabinLux, edited};
  });
}

function validate(trace) {
  fields(trace, [...Object.keys(format), 'source', 'provenance', 'events', 'arrivals'], 'Trace');
  for (const [key, value] of Object.entries(format)) {
    if (trace[key] !== value) throw new Error('Expected ' + key + ' of ' + value);
  }
  return {
    ...format, source: metadata(trace.source, 96, 'Source'),
    provenance: metadata(trace.provenance, 240, 'Provenance'),
    events: validateRows(trace.events, true), arrivals: validateRows(trace.arrivals === undefined ? [] : trace.arrivals, false)
  };
}

function tooLarge(text) {
  return text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes;
}

export function decodeTrace(text) {
  if (typeof text !== 'string' || tooLarge(text)) throw new Error('Expected a JSON trace up to 1 MiB');
  let trace;
  try {
    trace = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Invalid environment JSON');
  }
  return validate(trace);
}

export function encodeTrace(trace) {
  // Rebuild in schema order, independent of input key order and local time.
  const normalized = validate(trace);
  const readable = JSON.stringify(normalized, null, 2) + '\n';
  return tooLarge(readable) ? JSON.stringify(normalized) + '\n' : readable;
}
