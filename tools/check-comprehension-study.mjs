import assert from 'node:assert/strict';
import {authority, modes} from '../interaction-study.js';
import {choices, responsesCSV, scenarios, score} from '../comprehension-study.js';

const keys = [
  ['no', 'driver', 'both'],
  ['yes', 'system', 'pedals'],
  ['no', 'driver', 'wheel'],
  ['yes', 'system', 'neither']
];
assert.deepEqual(scenarios.map(s => s.id), ['s01', 's02', 's03', 's04']);
const frames = scenarios.map((s, i) => {
  const [ability, responsibility, action] = keys[i];
  assert.deepEqual(s.truth, {ability, responsibility, action});
  assert.ok(s.display.startsWith(modes[i]));
  const frame = authority(modes[i], s.time);
  const {steeringActive, pedalsActive} = frame.human;
  const human = i === 3 ? pedalsActive : steeringActive;
  assert.equal(ability, human ? 'no' : 'yes');
  assert.equal(responsibility, human ? 'driver' : 'system');
  assert.equal(action, steeringActive ? (pedalsActive ? 'both' : 'wheel') : (pedalsActive ? 'pedals' : 'neither'));
  return frame;
});
assert.equal(frames[0].state.zone, 'Road ahead');
assert.ok(frames[0].output.steer > 0);
assert.equal(frames[1].state.zone, 'Left mirror');
assert.ok(frames[1].output.acceleration < 0);
assert.equal(frames[2].state.rightRelease, 1);
assert.equal(frames[2].state.leftRelease, 0);
assert.ok(frames[2].output.brake > 0);
assert.ok(frames[3].output.speed > 0 && frames[3].output.brake > 0);

for (const s of scenarios) {
  for (const ability of Object.keys(choices.ability)) {
    for (const responsibility of Object.keys(choices.responsibility)) {
      for (const action of Object.keys(choices.action)) {
        const answers = {ability, responsibility, action};
        const fields = {
          ability: ability === s.truth.ability,
          responsibility: responsibility === s.truth.responsibility,
          action: action === s.truth.action
        };
        const correct = Object.values(fields).filter(Boolean).length;
        for (const confidence of [0, 37.5, 100]) {
          const result = score(s, {...answers, confidence});
          assert.deepEqual(result, {correct, accuracy: 100 * correct / 3, fields});
        }
      }
    }
  }
}

const s = scenarios[0];
const answers = {...s.truth, confidence: 0};
for (const field of Object.keys(answers)) {
  const incomplete = {...answers};
  delete incomplete[field];
  assert.throws(() => score(s, incomplete), RangeError);
}
for (const bad of [
  {ability: 'maybe'}, {ability: ['yes']}, {responsibility: 'toString'}, {action: 'all'},
  ...[-1, 101, '0', null, NaN, Infinity, false].map(confidence => ({confidence}))
]) assert.throws(() => score(s, {...answers, ...bad}), RangeError);
assert.throws(() => score(null, answers), RangeError);
assert.throws(() => score({...s, truth: scenarios[1].truth}, answers), RangeError);
assert.throws(() => score(s), RangeError);

const training = {mode: 'training', scenario: s, info: 'compact', alerts: false, answers, ms: 0};
const other = scenarios[1];
const assessment = {
  mode: 'assessment', scenario: other, info: 'detailed', alerts: true,
  answers: {...other.truth, action: 'both', confidence: 83}, ms: 1250.5
};
const csv = responsesCSV([training, assessment]);
assert.equal(responsesCSV([training, assessment]), csv);
const [header, first, second, end] = csv.split('\r\n');
assert.equal(end, '');
assert.equal(responsesCSV([]), header + '\r\n');
assert.equal(header, [
  'mode,scenario_id,scenario_title,time_s,info,alerts_enabled,situation,display,detail,alert,task,rule',
  'ability_truth,ability_answer,ability_correct,responsibility_truth,responsibility_answer,responsibility_correct',
  'action_truth,action_answer,action_correct,correct,accuracy_pct,confidence_pct,response_ms'
].join(','));
assert.equal(first, [
  'training', s.id, s.title, s.time, 'compact', false, s.situation, s.display, '', '', s.task, s.rule,
  'no', 'no', true, 'driver', 'driver', true, 'both', 'both', true, 3, 100, 0, 0
].join(','));
assert.equal(second, [
  'assessment', other.id, other.title, other.time, 'detailed', true, other.situation, other.display, other.detail,
  other.alert, other.task, other.rule, 'yes', 'yes', true, 'system', 'system', true, 'pedals', 'both', false,
  2, 200 / 3, 83, 1250.5
].join(','));
const custom = {...s, display: 'First, "second"\nthird'};
assert.ok(responsesCSV([{...training, scenario: custom}]).includes('"First, ""second""\nthird"'));
for (const info of ['compact', 'detailed']) {
  for (const alerts of [true, false]) {
    const text = responsesCSV([{...training, info, alerts}]);
    assert.equal(text.includes(s.detail), info === 'detailed');
    assert.equal(text.includes(s.alert), alerts);
  }
}
for (const bad of [{mode:'other'}, {info:'full'}, {alerts:1}, {ms:-1}, {ms:NaN}, {answers:{}}]) {
  assert.throws(() => responsesCSV([{...training, ...bad}]), RangeError);
}
console.log('Comprehension study passed for 4 scripted scenes, all 64 answer combinations, confidence, CSV and invalid inputs.');
