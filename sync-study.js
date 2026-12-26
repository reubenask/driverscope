const gridHz = 20;
const start = 30;
const end = 38;
const ids = ['foot', 'brake', 'speed', 'decel'];

// Ignore floating-point noise at a timestamp boundary, including the open
// end of a hold. Never round an observation to the nearest display bin.
const before = (a, b) => a < b - 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b));
const blank = status => ({value: null, status, sampleTime: null});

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
function readings(channel, times, settings, aligned) {
  const {samples, offsetMs, hz} = channel;
  const {factor, delayMs, loss} = settings;
  if (aligned && offsetMs === null) return times.map(() => blank('unaligned'));
  if (loss === 'channel') return times.map(() => blank('dropped'));
  if (!samples.length) return times.map(() => blank('unavailable'));

  const offset = (offsetMs ?? 0) / 1000;
  const shift = aligned ? offset : -delayMs / 1000;
  const period = 1 / hz;
  let cursor = 0, held = null;
  return times.map(t => {
    const sourceTime = t + shift;
    while (cursor < samples.length && !before(sourceTime, samples[cursor].t)) {
      const sample = samples[cursor];
      // A whole absent source interval also breaks the hold, even if the
      // reduced rate would otherwise let the previous value span the gap.
      if (cursor && !before(sample.t, samples[cursor - 1].t + 2 * period)) held = null;
      if (cursor % factor === 0 || sample.status !== 'ok') held = sample;
      cursor++;
    }

    // The loss window precedes the simulated delay. With an unknown offset
    // only the raw trace exists and the window uses the recorded clock.
    if (loss === 'gap' && !before(sourceTime, 32 + offset)) {
      if (before(sourceTime, 33 + offset)) return blank('dropped');
      if (held && before(held.t, 33 + offset)) return blank('missing');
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
  const times = Array.from({length: (end - start) * gridHz}, (_, i) => start + i / gridHz);
  const rows = channels.map(channel => {
    validate(channel);
    const settings = channel.id === selected ? config : {factor: 1, delayMs: 0, loss: 'none'};
    return {
      ...channel, effectiveHz: channel.hz / settings.factor,
      raw: readings(channel, times, settings, false),
      aligned: readings(channel, times, settings, true)
    };
  });
  return {config: {...config}, times, rows};
}

const header = [
  'bin_start_s', 'bin_end_s', 'grid_hz', 'channel', 'source', 'source_unit', 'unit',
  'source_hz', 'effective_hz', 'clock', 'device_minus_scenario_ms', 'offset_known',
  'selected', 'delay_ms', 'factor', 'loss',
  'raw_status', 'raw_value', 'raw_sample_time_s',
  'aligned_status', 'aligned_value', 'aligned_sample_time_s'
];

function cell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function syncCSV({config, times, rows}) {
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
        a.status, a.value, a.sampleTime, b.status, b.value, b.sampleTime
      ].map(cell).join(','));
    });
  }
  return lines.join('\r\n') + '\r\n';
}
