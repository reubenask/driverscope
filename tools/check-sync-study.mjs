import assert from 'node:assert/strict';
import {sync, syncCSV} from '../sync-study.js';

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
  aligned_status:'ok', aligned_value:'0', aligned_sample_time_s:'30.15'
});
const alternate = {...sparse, sourceUnit:'fraction', source:'user, "test"'};
assert.ok(syncCSV(sync([alternate], defaults)).includes('"user, ""test""",fraction,%'));
for (const changed of [{factor:0}, {factor:3}, {delayMs:-1}, {delayMs:1001}, {loss:'bad'}]) {
  assert.throws(() => study(changed), RangeError);
}
for (const changed of [{hz:0}, {offsetMs:NaN}, {samples:[sparse.samples[0], sparse.samples[0]]}]) {
  assert.throws(() => aligned({...sparse, ...changed}), RangeError);
}
console.log('Sync passed for offsets, delay recovery, 160 half-open bins, rates, gaps, lost channels, unknown clocks and CSV.');
