const gridHz = 20;
const day = 86400;
const ids = ['foot', 'brake', 'speed', 'decel'];

// Ignore floating-point noise at a timestamp boundary, including the open
// end of a hold. Never round an observation to the nearest display bin.
export const before = (a, b) => a < b - 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
const blank = status => ({value: null, status, sampleTime: null});

// Subtracting two large device times can leave a few picoseconds of error.
// Snap only numerical noise on a grid boundary, never source timestamps.
function ticks(seconds) {
  const value = seconds * gridHz;
  return Math.abs(value - Math.round(value)) < 1e-9 ? Math.round(value) : value;
}

// The available extent is the union of recording times, not an assertion
// of overlap. Its exclusive upper limit includes one last nominal period.
export function windowFor(channels) {
  const recorded = channels.filter(c => c.samples.length);
  const comparable = recorded.filter(c => c.offsetMs !== null);
  const known = comparable.length > 0;
  if (!recorded.length) return {start: 30, end: 38, known, min: null, max: null};
  let min = Infinity, max = -Infinity;
  for (const {samples, offsetMs, hz} of known ? comparable : recorded) {
    const offset = (offsetMs ?? 0) / 1000;
    min = Math.min(min, samples[0].t - offset);
    max = Math.max(max, samples.at(-1).t - offset + 1 / hz);
  }
  const first = Math.max(0, Math.min((day - 1) * gridHz, Math.floor(ticks(min))));
  const limit = Math.min(day * gridHz, first + 8 * gridHz);
  const last = Math.min(limit, Math.max(first + gridHz, Math.ceil(ticks(max))));
  return {
    start: first / gridHz, end: last / gridHz, known,
    min: known ? min : null, max: known ? max : null
  };
}

function comparisonWindow({start = 30, end = 38}) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > day) {
    throw new RangeError('Window must lie within 0 to 86400 seconds');
  }
  const first = ticks(start), last = ticks(end);
  const count = last - first;
  if (!Number.isInteger(first) || !Number.isInteger(last) || count < gridHz || count > 30 * gridHz) {
    throw new RangeError('Use 1 to 30 seconds on a 50 ms grid');
  }
  const span = Math.min(4 * gridHz, count);
  return {
    start: first / gridHz, end: last / gridHz,
    gapStart: (first + Math.round(span / 2)) / gridHz,
    gapEnd: (first + Math.round(span * .75)) / gridHz,
    times: Array.from({length: count}, (_, i) => (first + i) / gridHz)
  };
}

// Apply the same experiment to native event analysis and the display grid.
// Input status, clock validity and whether a point lies in the visible
// window are separate questions. A loss interrupts even skipped samples.
export function sampleState({config, gapStart, gapEnd}, row, index) {
  if (row.id !== config.selected) return 'kept';
  if (config.loss === 'channel') return 'dropped';
  if (config.loss === 'gap') {
    const offset = (row.offsetMs ?? 0) / 1000;
    const time = row.samples[index].t;
    if (!before(time, gapStart + offset) && before(time, gapEnd + offset)) return 'dropped';
  }
  return index % config.factor === 0 ? 'kept' : 'skipped';
}

function validate({id, hz, offsetMs, samples}) {
  if (!ids.includes(id) || !Number.isFinite(hz) || hz <= 0 ||
      (offsetMs !== null && !Number.isFinite(offsetMs))) {
    throw new RangeError('Invalid channel, rate or clock offset');
  }
  let previous = -Infinity;
  for (const {t, value, status} of samples) {
    if (!Number.isFinite(t) || t <= previous ||
        !['ok', 'missing', 'unavailable'].includes(status) ||
        (status === 'ok' ? !Number.isFinite(value) : value !== null)) {
      throw new RangeError('Invalid or unordered sample in ' + id);
    }
    previous = t;
  }
}

// Query the original source clock for each display timestamp. Decimation is
// anchored at the first source sample, so shifting the clock never changes
// which values survive. An explicit absence also interrupts a held reading
// when it falls between two retained samples.
function readings(channel, study, aligned) {
  const {config, times, gapStart, gapEnd} = study;
  const {samples, offsetMs, hz} = channel;
  const {factor, delayMs, loss} = channel.id === config.selected
    ? config : {factor: 1, delayMs: 0, loss: 'none'};
  if (aligned && offsetMs === null) return times.map(() => blank('unaligned'));
  if (loss === 'channel') return times.map(() => blank('dropped'));
  if (!samples.length) return times.map(() => blank('unavailable'));

  const offset = (offsetMs ?? 0) / 1000;
  const shift = aligned ? offset : -delayMs / 1000;
  const period = 1 / hz;
  let cursor = 0, held = null;
  // Seek to the earliest possible held observation. Retain the absolute
  // source index so moving a window never rephases decimation.
  const earliest = times[0] + shift - factor * period;
  let limit = samples.length;
  while (cursor < limit) {
    const mid = Math.floor((cursor + limit) / 2);
    if (before(samples[mid].t, earliest)) cursor = mid + 1;
    else limit = mid;
  }
  return times.map(t => {
    const sourceTime = t + shift;
    while (cursor < samples.length && !before(sourceTime, samples[cursor].t)) {
      const sample = samples[cursor];
      // A whole absent source interval also breaks the hold, even if the
      // reduced rate would otherwise let the previous value span the gap.
      if (cursor && !before(sample.t, samples[cursor - 1].t + 2 * period)) held = null;
      if (sample.status !== 'ok' || sampleState(study, channel, cursor) === 'kept') held = sample;
      cursor++;
    }

    // The loss window precedes the simulated delay. With an unknown offset
    // only the raw trace exists and the window uses the recorded clock.
    if (loss === 'gap' && !before(sourceTime, gapStart + offset)) {
      if (before(sourceTime, gapEnd + offset)) return blank('dropped');
      if (held && before(held.t, gapEnd + offset)) return blank('missing');
    }
    if (!held || !before(sourceTime, held.t + factor * period)) return blank('missing');
    const latest = samples[cursor - 1];
    if (!before(sourceTime, latest.t + period)) return blank('missing');
    return {value: held.value, status: held.status, sampleTime: held.t};
  });
}

export function sync(channels, config) {
  const {selected, delayMs, factor, loss} = config;
  if (!ids.includes(selected) || !Number.isFinite(delayMs) || delayMs < 0 || delayMs > 1000 ||
      ![1, 2, 4].includes(factor) || !['none', 'gap', 'channel'].includes(loss)) {
    throw new RangeError('Invalid synchronization settings');
  }
  const study = {config: {...config}, ...comparisonWindow(config)};
  const rows = channels.map(channel => {
    validate(channel);
    return {
      ...channel, effectiveHz: channel.id === selected ? channel.hz / factor : channel.hz,
      raw: readings(channel, study, false),
      aligned: readings(channel, study, true)
    };
  });
  return {...study, rows};
}

const header = [
  'bin_start_s', 'bin_end_s', 'grid_hz', 'channel', 'source', 'source_unit', 'unit',
  'source_hz', 'effective_hz', 'clock', 'device_minus_scenario_ms', 'offset_known',
  'selected', 'delay_ms', 'factor', 'loss',
  'raw_status', 'raw_value', 'raw_sample_time_s',
  'aligned_status', 'aligned_value', 'aligned_sample_time_s',
  'window_start_s', 'window_end_s', 'gap_start_s', 'gap_end_s'
];

function cell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function syncCSV({config, times, rows, start, end, gapStart, gapEnd}) {
  const {selected, delayMs, factor, loss} = config;
  const lines = [header.join(',')];
  for (const row of rows) {
    const metadata = [
      gridHz, row.id, row.source, row.sourceUnit, row.unit, row.hz, row.effectiveHz,
      row.clock, row.offsetMs, row.offsetMs !== null, selected, delayMs, factor, loss
    ];
    times.forEach((t, i) => {
      const a = row.raw[i], b = row.aligned[i];
      lines.push([
        t, times[i + 1] ?? end, ...metadata,
        a.status, a.value, a.sampleTime, b.status, b.value, b.sampleTime,
        start, end, gapStart, gapEnd
      ].map(cell).join(','));
    });
  }
  return lines.join('\r\n') + '\r\n';
}
