import assert from 'node:assert/strict';
import {sampleState, sync, syncCSV, windowFor} from '../sync-study.js';
import {parseSignals, syntheticCSV} from '../sync-data.js';

const defaults = {selected: 'brake', delayMs: 0, factor: 1, loss: 'none'};
function series(id, hz, offsetMs = 0) {
  const unit = {brake: '%', foot: '%', speed: 'km/h', decel: 'm/s2'}[id];
  return {
    id, unit, sourceUnit: unit, hz, clock: offsetMs === 0 ? 'scenario' : 'device',
    offsetMs, source: 'synthetic',
    samples: Array.from({length: 8 * hz + 1}, (_, i) => ({
      t: 30 + i / hz + (offsetMs ?? 0) / 1000, value: i, status: 'ok'
    }))
  };
}
const channels = [series('foot', 20), series('brake', 40, 150), series('speed', 10, -100), series('decel', 20, null)];
const original = structuredClone(channels);
const study = config => sync(channels, {...defaults, ...config});
const aligned = (source, config = {}) => sync([source], {...defaults, ...config}).rows[0].aligned;
const clean = study({}), shift = study({delayMs: 350});
assert.equal(shift.times.length, 160);
assert.equal(shift.times[0], 30);
assert.equal(shift.times.at(-1), 37.95);
assert.equal(new Set(shift.times).size, 160);
const [foot, brake, speed, decel] = shift.rows;
for (let i = 0; i < 160; i++) {
  assert.equal(shift.times[i], 30 + i / 20);
  assert.equal(foot.raw[i].value, i);
  assert.deepEqual(foot.raw[i], foot.aligned[i]);
  assert.deepEqual(brake.aligned[i], {status:'ok', value:2 * i, sampleTime:channels[1].samples[2 * i].t});
  assert.equal(brake.raw[i].value, i < 10 ? null : 2 * (i - 10));
  assert.equal(clean.rows[1].raw[i].value, i < 3 ? null : 2 * (i - 3));
  assert.equal(speed.aligned[i].value, Math.floor(i / 2));
  // A negative offset may move the source endpoint inside the raw window.
  assert.equal(speed.raw[i].value, Math.floor(i / 2) + 1);
  assert.equal(decel.raw[i].value, i);
  assert.deepEqual(decel.aligned[i], {status:'unaligned', value:null, sampleTime:null});
}
assert.deepEqual(brake.aligned, clean.rows[1].aligned);
assert.deepEqual(brake.raw[0], {value:null, status:'missing', sampleTime:null});
assert.equal(brake.raw[10].sampleTime, 30.15);
assert.notEqual(brake.aligned.at(-1).sampleTime, 38.15);

for (const factor of [2, 4]) {
  const scaled = study({factor, delayMs: 1000});
  assert.equal(scaled.rows[1].effectiveHz, 40 / factor);
  for (const i of [0, 2, 3]) assert.deepEqual(scaled.rows[i], clean.rows[i]);
  for (let i = 0; i < 160; i++) {
    const point = scaled.rows[1].aligned[i];
    assert.equal(point.value, factor * Math.floor(i * 2 / factor));
    assert.equal(point.sampleTime, channels[1].samples[point.value].t);
  }
}

// A non-grid shift must never pull in a future record or interpolate.
const late = study({delayMs: 17}).rows[1];
assert.equal(late.raw[3].status, 'missing');
assert.equal(late.raw[4].value, 1);
assert.deepEqual(late.aligned, brake.aligned);

// Device timestamps copied from decimal CSV may be one binary rounding
// step away from the result of adding the device offset to scenario time.
const longClock = series('brake', 20, 86000002);
longClock.samples.forEach((s,i) => { s.t = (86030002 + 50 * i) / 1000; });
aligned(longClock).forEach((s,i) => assert.equal(s.value, i));

const gap = study({delayMs: 350, loss: 'gap'}).rows[1];
for (let i = 0; i < 160; i++) {
  assert.equal(gap.raw[i].status === 'dropped', i >= 50 && i < 70);
  assert.equal(gap.aligned[i].status === 'dropped', i >= 40 && i < 60);
}
assert.equal(gap.aligned[59].value, null);
assert.deepEqual(gap.aligned[60], brake.aligned[60]);
const slow = study({selected:'speed', factor:4, loss:'gap'}).rows[2];
assert.equal(slow.aligned[59].status, 'dropped');
assert.equal(slow.aligned[60].status, 'missing');
assert.equal(slow.aligned[64].value, 32);
const unknown = study({selected:'decel', delayMs:200, loss:'gap'}).rows[3];
assert.equal(unknown.raw[43].status, 'ok');
assert.equal(unknown.raw[44].status, 'dropped');
assert.equal(unknown.raw[64].status, 'ok');
assert.deepEqual(unknown.aligned, decel.aligned);
const lost = study({loss:'channel', factor:4, delayMs:350});
for (const trace of [lost.rows[1].raw, lost.rows[1].aligned]) {
  assert.ok(trace.every(r => r.status === 'dropped' && r.value === null && r.sampleTime === null));
}
assert.deepEqual(lost.rows[2], speed);
assert.deepEqual(channels, original);

// At exactly one period, the previous sample expires. Both an explicit
// absence on a skipped sample and an implicitly missing row break the hold.
const sparse = series('brake', 10);
sparse.samples.splice(1, 1);
const sparseValues = aligned(sparse);
assert.equal(sparseValues[1].value, 0);
assert.equal(sparseValues[2].status, 'missing');
assert.equal(sparseValues[3].value, null);
assert.equal(sparseValues[4].value, 2);
const reduced = aligned(sparse, {factor:4});
assert.equal(reduced[1].value, 0);
assert.equal(reduced[2].status, 'missing');
assert.equal(reduced[4].status, 'missing');
assert.equal(reduced[10].value, 5);
for (const status of ['missing', 'unavailable']) {
  const partial = series('brake', 20);
  partial.samples[1] = {t:30.05, status, value:null};
  const values = aligned(partial, {factor:2});
  assert.deepEqual(values[1], {status, value:null, sampleTime:30.05});
  assert.equal(values[2].value, 2);
}
assert.ok(aligned({...sparse, samples:[]}).every(r => r.status === 'unavailable'));

const report = syncCSV(shift);
assert.equal(report, syncCSV(study({delayMs:350})));
const lines = report.trimEnd().split('\r\n');
const cols = lines.shift().split(',');
assert.equal(lines.length, 640);
assert.ok(lines.every(line => line.split(',').length === cols.length));
const row = i => Object.fromEntries(lines[i].split(',').map((v,j) => [cols[j], v]));
assert.equal(row(639).bin_end_s, '38');
assert.equal(row(639).bin_start_s, '37.95');
assert.equal(row(480).aligned_value, '');
assert.equal(row(480).aligned_status, 'unaligned');
assert.equal(row(480).device_minus_scenario_ms, '');
assert.equal(row(480).offset_known, 'false');
assert.deepEqual(row(160), {
  bin_start_s:'30', bin_end_s:'30.05', grid_hz:'20', channel:'brake', source:'synthetic',
  source_unit:'%', unit:'%', source_hz:'40', effective_hz:'40', clock:'device',
  device_minus_scenario_ms:'150', offset_known:'true', selected:'brake', delay_ms:'350',
  factor:'1', loss:'none', raw_status:'missing', raw_value:'', raw_sample_time_s:'',
  aligned_status:'ok', aligned_value:'0', aligned_sample_time_s:'30.15',
  window_start_s:'30', window_end_s:'38', gap_start_s:'32', gap_end_s:'33'
});
const alternate = {...sparse, sourceUnit:'fraction', source:'user, "test"'};
assert.ok(syncCSV(sync([alternate], defaults)).includes('"user, ""test""",fraction,%'));
for (const changed of [{factor:0}, {factor:3}, {delayMs:-1}, {delayMs:1001}, {loss:'bad'}]) {
  assert.throws(() => study(changed), RangeError);
}
for (const changed of [{hz:0}, {offsetMs:NaN}, {samples:[sparse.samples[0], sparse.samples[0]]}]) {
  assert.throws(() => aligned({...sparse, ...changed}), RangeError);
}
// Default examples retain their full [30,38) extent, including the last
// nominal sample period, even when rates differ and one offset is unknown.
for (const example of ['clean', 'gaps']) {
  const source = parseSignals(syntheticCSV(example));
  assert.deepEqual(windowFor(source), {start:30, end:38, known:true, min:30, max:38});
  const implicit = sync(source, defaults);
  const explicit = sync(source, {...defaults, start:30, end:38});
  assert.equal(syncCSV(implicit), syncCSV(explicit));
}

function recording(id, from, count, hz = 20, offsetMs = 0) {
  return {
    ...series(id, hz, offsetMs), source: 'user',
    samples: Array.from({length:count}, (_,i) => ({
      t: from + i / hz + (offsetMs ?? 0) / 1000, value: i, status: 'ok'
    }))
  };
}
const small = recording('brake', 2, 20, 20, 150);
const other = recording('speed', 4, 15, 10, -250);
const rawOnly = recording('foot', 0, 40, 20, null);
assert.deepEqual(windowFor([small, other, rawOnly]), {start:2, end:5.5, known:true, min:2, max:5.5});
assert.deepEqual(windowFor([rawOnly]), {start:0, end:2, known:false, min:null, max:null});
assert.deepEqual(windowFor([]), {start:30, end:38, known:false, min:null, max:null});
const rawStudy = sync([rawOnly], {...defaults, selected:'foot', start:0, end:2, loss:'gap'});
assert.equal(rawStudy.rows[0].raw[0].value, 0);
assert.equal(rawStudy.rows[0].raw[20].status, 'dropped');
assert.ok(rawStudy.rows[0].aligned.every(r => r.status === 'unaligned'));

const short = sync([small, other], {...defaults, start:2, end:3, factor:4, loss:'gap'});
assert.equal(short.times.length, 20);
assert.equal(short.times.at(-1), 2.95);
assert.deepEqual([short.gapStart, short.gapEnd], [2.5, 2.75]);
assert.equal(short.rows[0].aligned.filter(s => s.status === 'dropped').length, 5);
assert.equal(short.rows[0].raw[13].status, 'dropped');
assert.equal(short.rows[0].raw[12].status, 'ok');
assert.ok(short.rows[1].aligned.every(r => r.status === 'missing'));
assert.equal(sampleState(short, short.rows[0], 8), 'kept');
assert.equal(sampleState(short, short.rows[0], 9), 'skipped');
assert.equal(sampleState(short, short.rows[0], 11), 'dropped');
assert.equal(sampleState(short, short.rows[0], 15), 'skipped');
assert.equal(sampleState(short, short.rows[1], 1), 'kept');
assert.ok(syncCSV(short).split('\r\n')[20].endsWith(',2,3,2.5,2.75'));
const sparseLong = windowFor([small, recording('speed', 5400, 1, 10)]);
assert.deepEqual([sparseLong.start, sparseLong.end, sparseLong.max], [2,10,5400.1]);

// An observation can be briefer than one display bin. Preserve all native
// timestamps for inspection, but do not stretch a 10 ms reading to 50 ms.
const fast = recording('brake', 2.023, 3, 100);
const fastWindow = windowFor([fast]);
assert.deepEqual([fastWindow.start, fastWindow.end, fastWindow.min], [2,3,2.023]);
const fastRow = sync([fast], {...defaults, start:2, end:3}).rows[0];
assert.deepEqual(fastRow.samples, fast.samples);
assert.equal(fastRow.aligned[0].status, 'missing');
assert.equal(fastRow.aligned[1].sampleTime, fast.samples[2].t);
assert.equal(fastRow.aligned[2].status, 'missing');
const outside = recording('brake', -2, 10, 20, 3000);
assert.equal(windowFor([outside]).start, 0);
assert.ok(aligned(outside, {start:0, end:1}).every(s => s.status === 'missing'));
const last = recording('speed', 86399.95, 1);
assert.deepEqual(windowFor([last]), {start:86399, end:86400, known:true, min:86399.95, max:86400});
assert.equal(aligned(last, {start:86399, end:86400}).at(-1).value, 0);

// Seeking near the end of a 32,000-row input must preserve decimation
// phase and a still-valid sample from just before the new window.
const long = recording('brake', 1, 32000, 20, 750);
const longConfig = {...defaults, factor:4, delayMs:200, start:1571, end:1601};
const full = sync([long], longConfig);
assert.equal(full.times.length, 600);
assert.deepEqual([full.start,full.end,full.gapStart,full.gapEnd], [1571,1601,1573,1574]);
const cut = sync([long], {...longConfig, start:1599.85, end:1601});
assert.equal(cut.times.length, 23);
assert.ok(cut.rows[0].aligned[0].sampleTime - .75 < cut.start);
for (const key of ['raw','aligned']) {
  assert.deepEqual(cut.rows[0][key], full.rows[0][key].slice(-23));
}
for (const [start,end] of [
  [-1,1],[0,.95],[0,30.05],[30,30],[32,30],[30.01,32],[30,35.025],
  [86399,86400.05],[null,1],['30',38],[NaN,3],[4,Infinity]
]) assert.throws(() => study({start,end}), RangeError);
console.log('Sync passed for variable windows, native timestamps, offsets, decimation, losses, unknown clocks and CSV.');
