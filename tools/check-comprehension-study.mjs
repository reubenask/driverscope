import assert from 'node:assert/strict';
import {authority, modes} from '../interaction-study.js';
import {choices, fields, policy, questions, responsesCSV, scenarios, score} from '../comprehension-study.js';

const keys = [
  ['no', 'driver', 'both', 'monitor'],
  ['yes', 'system', 'pedals', 'monitor'],
  ['no', 'driver', 'wheel', 'monitor'],
  ['yes', 'system', 'neither', 'monitor'],
  ['no', 'driver', 'both', 'hold']
];
assert.deepEqual(scenarios.map(s => s.id), ['s01', 's02', 's03', 's04', 's05']);
const frames = scenarios.map((s, i) => {
  const [ability, source, action, response] = keys[i];
  assert.deepEqual(s.truth, {ability, authority: source, action, response});
  const mode = i === 4 ? 'Manual' : modes[i];
  assert.ok(s.display.startsWith(mode));
  const frame = authority(mode, s.time);
  const {steeringActive, pedalsActive} = frame.human;
  const human = i >= 3 ? pedalsActive : steeringActive;
  assert.equal(ability, human ? 'no' : 'yes');
  assert.equal(source, human ? 'driver' : 'system');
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

assert.equal(scenarios[3].task, scenarios[4].task);
assert.equal(frames[4].output.speed, 0);
assert.ok(frames[4].output.brake > 0);
assert.match(scenarios[3].rule, /monitors and may intervene/);
assert.match(scenarios[4].rule, /hold the brake/);
assert.deepEqual(fields, ['ability', 'authority', 'action', 'response']);

// A correct command allocation does not earn a point for driver response.
for (const [index, response] of [[3, 'defer'], [4, 'monitor']]) {
  const s = scenarios[index];
  const mistake = score(s, {...s.truth, response, confidence: 100});
  assert.deepEqual(mistake.fields, {ability: true, authority: true, action: true, response: false});
  assert.equal(mistake.correct, 3);
}

const combinations = fields.reduce((list, field) => list.flatMap(previous =>
  Object.keys(choices[field]).map(value => ({...previous, [field]: value}))), [{}]);
assert.equal(combinations.length * scenarios.length, 240);
for (const s of scenarios) {
  for (const answers of combinations) {
    const checks = Object.fromEntries(fields.map(field => [field, answers[field] === s.truth[field]]));
    const correct = Object.values(checks).filter(Boolean).length;
    for (const confidence of [0, 37.5, 100]) {
      assert.deepEqual(score(s, {...answers, confidence}), {correct, accuracy: 25 * correct, fields: checks});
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
  {ability: 'maybe'}, {ability: ['yes']}, {authority: 'toString'}, {action: 'all'}, {response: 'system'},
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
  'ability_truth,ability_answer,ability_correct,authority_truth,authority_answer,authority_correct',
  'action_truth,action_answer,action_correct,response_truth,response_answer,response_correct',
  'correct,accuracy_pct,confidence_pct,response_ms,exercise_policy,authority_prompt,action_prompt,response_prompt,response_label'
].join(','));
assert.equal(first, [
  'training', s.id, s.title, s.time, 'compact', false, s.situation, s.display, '', '', s.task, s.rule,
  'no', 'no', true, 'driver', 'driver', true, 'both', 'both', true, 'monitor', 'monitor', true,
  4, 100, 0, 0, policy, questions.authority, questions.action, questions.response, choices.response.monitor
].join(','));
assert.equal(second, [
  'assessment', other.id, other.title, other.time, 'detailed', true, other.situation, other.display, other.detail,
  other.alert, other.task, other.rule, 'yes', 'yes', true, 'system', 'system', true, 'pedals', 'both', false,
  'monitor', 'monitor', true, 3, 75, 83, 1250.5,
  policy, questions.authority, questions.action, questions.response, choices.response.monitor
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
console.log('Comprehension study passed for 5 scripted scenes, all 240 answer combinations, confidence, CSV and invalid inputs.');
