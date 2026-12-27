// An appearance trace uses the fixed, half-open 38 s script clock. A change
// starts at its capture frame. Arrival order never determines scene state.
export const FPS = 30;
export const FRAMES = 38 * FPS;
const format = {
  schema: 'driverscope.environment.v1', fps: FPS, frameCount: FRAMES,
  timeUnit: 's', angleUnit: 'deg', levelUnit: '%', cabinLuxUnit: 'lx'
};
const replayFormat = {
  ...format, schema:'driverscope.environment.v2',
  eventsRole:'replay appearance', beforeFirstObservation:'not recorded'
};
const maxBytes = 1024 * 1024;
// v2 can carry two dense, independent streams at full numeric precision.
export const maxTraceBytes = 2 * maxBytes;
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

export function missingWeatherTrace(){
  const {arrivals}=syntheticTrace();
  return validate({
    ...replayFormat,source:'Synthetic',provenance:'No weather observation before F120. Night is a replay choice.',
    sourceWeather:[{frame:120,time:4,settings:preset('Day')}],
    events:[
      {frame:0,time:0,settings:preset('Night'),cabinLux:null,edited:true},
      {frame:120,time:4,settings:preset('Day'),cabinLux:null,edited:false}
    ],
    arrivals
  });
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

// A missing initial observation, an explicit source gap and a legacy edit
// without a surviving original are all unknown. Never backfill from replay.
export function originalAt(trace,frame){
  const rows=trace.sourceWeather??trace.events;
  const row=rows[upperBound(rows,frame)-1];
  if(!row?.settings||row.edited)return null;
  return row;
}

// Cabin state and lamp switches alone cannot establish outdoor conditions.
const weatherKeys=['azimuth','altitude','cloud','glare','rain','fog','snow','wind'];
export function originalWeatherLabel(original){
  const s=original?.settings;
  if(s?.period)return s.period;
  return s&&weatherKeys.some(key=>Object.hasOwn(s,key))?'Partial record':'not recorded';
}

export function captureAt(trace, frame) {
  const event = eventAt(trace, frame);
  const sample = trace.arrivals[upperBound(trace.arrivals, frame) - 1];
  const exact = event.frame === frame;
  const arrival = sample?.frame === frame ? sample.arrival : null;
  // Hold the modeled settings only. Never carry a measured value forward.
  return {frame, time: frame / FPS, arrival, event, original:originalAt(trace,frame),
    cabinLux: exact ? event.cabinLux : null};
}

function lockSource(rows){
  return Object.freeze(rows.map(({frame,time,settings})=>Object.freeze({
    frame,time,settings:settings===null?null:Object.freeze({...settings})
  })));
}

function preserveOriginal(trace){
  if(trace.schema===replayFormat.schema)return trace;
  // In v1 a replaced source sample could not be recovered. Such an event
  // starts a gap, even when an earlier unedited setting is available.
  const sourceWeather=lockSource(trace.events.map(({frame,time,settings,edited})=>({
    frame,time,settings:edited?null:settings
  })));
  return {...trace,...replayFormat,sourceWeather};
}

export function editAt(trace, frame, partialSettings) {
  const index = upperBound(trace.events, frame) - 1;
  const previous = trace.events[index];
  const replace = previous.frame === frame;
  fields(partialSettings, settingNames, 'Edit');
  const settings = validateSettings({...previous.settings, ...partialSettings});
  const events = trace.events.slice();
  events.splice(replace ? index : index + 1, replace ? 1 : 0, Object.freeze({
    frame, time: replace ? previous.time : frame / FPS, settings:Object.freeze(settings),
    cabinLux: replace ? previous.cabinLux : null, edited: true
  }));
  return Object.freeze({...preserveOriginal(trace),events:Object.freeze(events)});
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
export function validateSettings(input,observation=false) {
  fields(input, settingNames, 'Settings');
  // Observations may omit any unsupplied fields. A partial observation
  // cannot borrow sun angles, weather or cabin settings from a preset.
  if(observation&&!Object.keys(input).length)throw Error('Use null for missing source weather');
  const settings = observation ? {} : preset(input.period);
  for (const key of settingNames) {
    if(observation&&!Object.hasOwn(input,key))continue;
    const value = input[key];
    if (key === 'period') {
      if(typeof value!=='string'||!Object.hasOwn(skies,value))throw Error('Unknown period');
    } else if (key === 'shirt') {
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

function validateRows(rows, kind) {
  const isEvent=kind==='Event';
  const label = kind;
  const keys = isEvent ? ['frame', 'time', 'settings', 'cabinLux', 'edited']
    : kind==='Observation'?['frame','time','settings']:['frame', 'time', 'arrival'];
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
    if(kind==='Observation')return {frame,time,settings:row.settings===null?null:validateSettings(row.settings,true)};
    if (!isEvent) return {frame, time, arrival: number(row.arrival, time, 86400, 'Arrival')};
    const {cabinLux, edited = false} = row;
    if (cabinLux !== null) number(cabinLux, 0, 1e6, 'Cabin illuminance');
    if (typeof edited !== 'boolean') throw new Error('Edited flag requires true or false');
    return {frame, time, settings: validateSettings(row.settings), cabinLux, edited};
  });
}

function validate(trace) {
  const separated=trace?.schema===replayFormat.schema;
  const header=separated?replayFormat:format;
  fields(trace, [...Object.keys(header), 'source', 'provenance', 'events', 'arrivals',...(separated?['sourceWeather']:[])], 'Trace');
  for (const [key, value] of Object.entries(header)) {
    if (trace[key] !== value) throw new Error('Expected ' + key + ' of ' + value);
  }
  const result={
    ...header, source: metadata(trace.source, 96, 'Source'),
    provenance: metadata(trace.provenance, 240, 'Provenance'),
    ...(separated?{sourceWeather:lockSource(validateRows(trace.sourceWeather,'Observation'))}:{}),
    events:validateRows(trace.events,'Event'),
    arrivals:validateRows(trace.arrivals===undefined?[]:trace.arrivals,'Arrival')
  };
  if(separated){
    for(const event of result.events){
      if(event.edited)continue;
      const original=originalAt(result,event.frame);
      if(!original||original.frame!==event.frame||original.time!==event.time||
        settingNames.some(k=>original.settings[k]!==event.settings[k])){
        throw Error('Replay at F'+event.frame+' differs from its source. Mark it edited.');
      }
    }
    for(const observation of result.sourceWeather){
      const event=eventAt(result,observation.frame);
      if(!event.edited&&event.frame!==observation.frame)throw Error('Missing replay event for source change');
    }
  }
  for(const row of result.events){Object.freeze(row.settings);Object.freeze(row)}
  for(const row of result.arrivals)Object.freeze(row);
  Object.freeze(result.events);Object.freeze(result.arrivals);
  return Object.freeze(!separated&&result.events.some(e=>e.edited)?preserveOriginal(result):result);
}

function tooLarge(text,limit=maxBytes) {
  return text.length > limit || new TextEncoder().encode(text).length > limit;
}

export function decodeTrace(text) {
  if (typeof text !== 'string' || tooLarge(text,maxTraceBytes)) throw new Error('Expected a JSON trace up to 2 MiB');
  let trace;
  try {
    trace = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Invalid environment JSON');
  }
  if(trace?.schema!==replayFormat.schema&&tooLarge(text))throw Error('Maximum v1 size is 1 MiB');
  return validate(trace);
}

export function encodeTrace(trace) {
  // Rebuild in schema order, independent of input key order and local time.
  const normalized = validate(trace);
  const readable = JSON.stringify(normalized, null, 2) + '\n';
  return tooLarge(readable) ? JSON.stringify(normalized) + '\n' : readable;
}
