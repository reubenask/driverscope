import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {duration} from '../motion.js';
import {authority, modes} from '../interaction-study.js';
import {
  FPS, FRAMES, preset, syntheticTrace, captureAt, eventAt, editAt, encodeTrace, decodeTrace
} from '../environment-study.js';

assert.equal(FPS, 30);
assert.equal(FRAMES, 1140);
assert.equal(FRAMES / FPS, duration);
const example = await readFile(new URL('../examples/synthetic-environment.json', import.meta.url), 'utf8');
const original = syntheticTrace();
assert.equal(encodeTrace(original), example);
const trace = decodeTrace(example);
assert.deepEqual(trace, original);
assert.equal(encodeTrace(decodeTrace('\uFEFF' + example)), example);
const reverse = obj => Object.fromEntries(Object.entries(obj).reverse());
const reversed = reverse(syntheticTrace());
reversed.events = reversed.events.map(e => reverse({...e, settings: reverse(e.settings)}));
assert.equal(encodeTrace(decodeTrace(JSON.stringify(reversed))), example);

// Process the night sample first. A late day sample must still resolve to
// its capture state, as must every reverse seek. No delivery data is inferred.
assert.deepEqual(trace.arrivals.slice().sort((a, b) => a.arrival - b.arrival).map(a => a.frame), [120, 119]);
const night = captureAt(trace, 120);
const day = captureAt(trace, 119);
assert.equal(night.time, 4);
assert.equal(night.arrival, 4.020);
assert.equal(night.event.settings.period, 'Night');
assert.equal(day.time, 119 / FPS);
assert.equal(day.arrival, 4.100);
assert.equal(day.event.settings.period, 'Day');
assert.equal(day.event.time, 0);
assert.ok(day.arrival > night.arrival);
for (let frame = FRAMES - 1; frame >= 0; frame--) {
  const capture = captureAt(trace, frame);
  assert.equal(capture.time, frame / FPS);
  assert.equal(capture.event.settings.period, frame < 120 ? 'Day' : 'Night');
  assert.equal(capture.cabinLux, null);
  if (frame !== 119 && frame !== 120) assert.equal(capture.arrival, null);
}

const dawn = editAt(trace, 119, preset('Dawn'));
assert.equal(eventAt(dawn, 118).settings.period, 'Day');
assert.equal(eventAt(dawn, 119).settings.period, 'Dawn');
assert.equal(eventAt(dawn, 120).settings.period, 'Night');
const dusk = editAt(dawn, 119, {...preset('Dusk'), shirt: 'Slate', visor: true});
assert.equal(dusk.events.length, 3);
const rain = editAt(dusk, 121, {rain: 99, fog: 35, wind: 50});
assert.deepEqual(rain.events.map(e => [e.frame, e.edited]), [[0,false],[119,true],[120,false],[121,true]]);
assert.deepEqual(eventAt(rain, 600).settings, {...preset('Night'), rain: 99, fog: 35, wind: 50});
assert.equal(eventAt(rain, 119).settings.visor, true);
assert.equal(eventAt(rain, 119).settings.shirt, 'Slate');
assert.equal(eventAt(dawn, 119).settings.period, 'Dawn');
assert.deepEqual(rain.arrivals, trace.arrivals);
assert.equal(encodeTrace(trace), example);
assert.equal(rain.source, trace.source);
assert.equal(rain.provenance, trace.provenance);
assert.deepEqual(decodeTrace(encodeTrace(rain)), rain);
for (const mode of modes) {
  for (const frame of [0, 119, 120, 121, 450, 650, 804, 979, 1139]) {
    assert.deepEqual(authority(mode, captureAt(rain, frame).time), authority(mode, frame / FPS));
  }
}

// Exact-frame physical values remain distinct from appearance and missing
// values. An edit can neither create a measurement nor erase a supplied zero.
const measured = syntheticTrace();
measured.events[0].cabinLux = 0;
measured.events[1].cabinLux = 17.5;
const adjusted = editAt(editAt(decodeTrace(encodeTrace(measured)), 120, {dash: 70}), 121, {interior: 45});
assert.deepEqual([0, 1, 119, 120, 121, 122].map(f => captureAt(adjusted, f).cabinLux),
  [0, null, null, 17.5, null, null]);
const minimal = syntheticTrace();
delete minimal.arrivals;
delete minimal.events[0].edited;
assert.equal(captureAt(decodeTrace(JSON.stringify(minimal)), 119).arrival, null);

for (const frame of [-1, 1.5, FRAMES, Infinity, NaN, '120', null]) {
  assert.throws(() => eventAt(trace, frame));
  assert.throws(() => editAt(trace, frame, {}));
  assert.throws(() => captureAt(trace, frame));
}
assert.throws(() => preset('constructor'));
assert.throws(() => editAt(trace, 119, {cabinLux: 1}));
assert.throws(() => editAt(trace, 119, {fog: NaN}));
const invalid = [
  {schema: 'v2'}, {fps: 60}, {frameCount: 1141}, {timeUnit: 'ms'}, {angleUnit: 'rad'},
  {levelUnit: 'fraction'}, {cabinLuxUnit: 'cd'}, {source: ''}, {source: 'x'.repeat(97)},
  {provenance: 'a\nb'}, {provenance: ' '}, {gaze: 0}, {events: []}, {events: null},
  {arrivals: null}, {arrivals: trace.arrivals.slice().reverse()}, {arrivals: [trace.arrivals[0], trace.arrivals[0]]},
  {arrivals: [{frame: 120, time: 4, arrival: 3.999}]}, {arrivals: [{frame: 119, time: 4, arrival: 4.1}]},
  {events: [trace.events[1]]}, {events: [day.event, day.event]}, {events: [day.event, night.event, day.event]}
];
for (const changes of [
  {frame: 1140, time: 38}, {time: 4.001}, {frame: '120'}, {edited: 0},
  {cabinLux: -1}, {cabinLux: '0'}, {cabinLux: undefined}, {pose: {}}, {settings: {}}, {settings: null}
]) invalid.push({events: [day.event, {...night.event, ...changes}]});
for (const changes of [
  {period: 'unknown'}, {azimuth: 361}, {altitude: -91}, {cloud: -1}, {rain: 101}, {fog: '4'},
  {snow: 105}, {wind: false}, {glare: null}, {interior: 130}, {dash: undefined}, {lamps: 1},
  {shirt: 'other'}, {visor: 'false'}, {speed: 5}
]) invalid.push({events: [{...day.event, settings: {...day.event.settings, ...changes}}]});
for (const change of invalid) {
  const bad = {...trace, ...change};
  assert.throws(() => encodeTrace(bad));
  assert.throws(() => decodeTrace(JSON.stringify(bad)));
}
for (const bad of [null, 'null', '{', '[]', ' '.repeat(1048576) + example, 'é'.repeat(524289)]) {
  assert.throws(() => decodeTrace(bad));
}
assert.equal(encodeTrace(trace), example);

// One edit and one arrival per frame, including rounded source timestamps.
const dense = syntheticTrace();
dense.events = Array.from({length: FRAMES}, (_, frame) => ({
  ...day.event, frame, time: Number((frame / FPS).toFixed(6)),
  settings: {...day.event.settings, glare: 100 * frame / FRAMES}
}));
dense.arrivals = dense.events.map(({frame, time}) => ({frame, time, arrival: time + .05}));
const serialized = encodeTrace(dense);
const replay = decodeTrace(serialized);
assert.equal(encodeTrace(replay), serialized);
assert.deepEqual(replay, dense);
for (let frame = 0; frame < FRAMES; frame++) {
  assert.deepEqual(captureAt(replay, frame).event, dense.events[frame]);
  assert.equal(captureAt(replay, frame).arrival, dense.arrivals[frame].arrival);
}
console.log('Environment passed · 120 Night at 4.020 s delivery, late 119 Day at 4.100 s, reverse seeks, ' +
  FRAMES + ' dense events, all four script modes, exact-frame lux, stable bytes and ' + invalid.length + ' invalid traces.');
