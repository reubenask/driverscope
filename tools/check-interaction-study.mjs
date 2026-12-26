import assert from 'node:assert/strict';
import {sample} from '../motion.js';
import {authority, authorityCSV, modes} from '../interaction-study.js';

const humanOwns = {
  'Manual': [true, true],
  'Steering Support': [false, true],
  'Pedal Support': [true, false],
  'Combined Support': [false, false]
};
assert.deepEqual(modes, Object.keys(humanOwns));
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' vs ' + expected);

const header = [
  'time_s,mode,source',
  'human_steering_active,human_pedals_active,human_steer_deg_right_positive,human_throttle_pct,human_brake_pct',
  'machine_steering_active,machine_pedals_active,machine_steer_deg_right_positive,machine_throttle_pct,machine_brake_pct',
  'output_steer_deg_right_positive,output_throttle_pct,output_brake_pct,output_speed_kmh,output_acceleration_m_s2'
].join(',');
const rows = modes.map(mode => {
  const csv = authorityCSV(mode);
  assert.equal(authorityCSV(mode), csv);
  const lines = csv.trimEnd().split('\r\n');
  assert.equal(lines.shift(), header);
  assert.equal(lines.length, 380);
  return lines.map(line => line.split(','));
});

for (let i = 0; i < 380; i++) {
  const t = i / 10;
  const scripted = sample(t);
  const baseline = authority('Manual', t).output;
  close(baseline.steer, scripted.steer / (Math.PI / 180));
  close(baseline.throttle, scripted.throttle * 100);
  close(baseline.brake, scripted.brake * 100);
  close(baseline.speed, scripted.speed);
  close(baseline.acceleration, (sample(t + .001).speed - scripted.speed) / .0036);
  modes.forEach((mode, m) => {
    const {human, machine, output, state} = authority(mode, t);
    assert.deepEqual(state, scripted);
    assert.deepEqual(output, baseline);
    const [steering, pedals] = humanOwns[mode];
    const values = ({steeringActive, pedalsActive, steer, throttle, brake}) =>
      [steeringActive, pedalsActive, steer, throttle, brake];
    assert.deepEqual(values(human), [
      steering, pedals, steering ? output.steer : 0, pedals ? output.throttle : 0, pedals ? output.brake : 0
    ]);
    assert.deepEqual(values(machine), [
      !steering, !pedals, steering ? 0 : output.steer, pedals ? 0 : output.throttle, pedals ? 0 : output.brake
    ]);
    for (const k of ['steer', 'brake', 'throttle']) assert.equal(human[k] + machine[k], output[k]);
    assert.deepEqual(rows[m][i], [
      t.toFixed(1), mode, 'simulation', ...values(human), ...values(machine),
      output.steer, output.throttle, output.brake, output.speed, output.acceleration
    ].map(String));
  });
}

close(authority('Manual', 1.62).output.steer, 6.5);
close(authority('Manual', 6.37).output.steer, -5.7);
assert.ok(authority('Manual', 2).output.acceleration > 0);
assert.ok(authority('Manual', 33).output.acceleration < 0);
for (const mode of modes) {
  // A hand release and a zero-command pedal transfer do not change ownership.
  const released = authority(mode, 21.75);
  assert.equal(released.state.rightRelease, 1);
  assert.equal(released.human.steeringActive, humanOwns[mode][0]);
  const moving = authority(mode, 31.6);
  assert.equal(moving.state.feet.right.state, 'In transit');
  assert.equal(moving.output.brake, 0);
  assert.equal(moving.output.throttle, 0);
  assert.equal(moving.human.pedalsActive, humanOwns[mode][1]);
  const end = authority(mode, 38).output;
  close(end.brake, 32);
  assert.equal(end.speed, 0);
  assert.equal(end.acceleration, 0);
}
for (const t of [-.1, 38.1, NaN, Infinity, '2', null]) assert.throws(() => authority('Manual', t), RangeError);
for (const mode of ['manual', 'Other', null, 2]) {
  assert.throws(() => authority(mode, 0), RangeError);
  assert.throws(() => authorityCSV(mode), RangeError);
}
console.log('Interaction study passed for 4 modes × 380 frames, CSV, contacts, endpoint and invalid inputs.');
