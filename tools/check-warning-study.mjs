import assert from 'node:assert/strict';
import {warningTrial} from '../warning-study.js';

// Seconds from confirmed disengagement, excluding the lead-in animation.
// The two longer hands cases assume continued visual engagement.
const fixtures = [
  // profile, trigger, delay, request, escalation, direct control, mitigation
  ['un', 'hands', 5,  5, 15, null, 25],
  ['un', 'hands', 10, 10, 20, null, 30],
  ['gb', 'hands', 5,  5, 15, null, 25],
  ['gb', 'hands', 10, 10, 20, null, 30],
  ['un', 'gaze',  5,  5, 8, 13, 18],
  ['un', 'gaze',  10, 5, 8, 13, 18],
  ['gb', 'gaze',  5,  5, 8, 13, 23],
  ['gb', 'gaze',  10, 5, 8, 13, 23]
];
const near = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-6, message + ': ' + a + ' vs ' + b);
const modes = ['Steering Support', 'Combined Support'];
for (const mode of ['Manual', 'Pedal Support', 'unknown']) {
  assert.throws(() => warningTrial({mode, profile:'un', trigger:'hands', delay:5}));
}

for (const mode of modes) {
  for (const [profile, trigger, delay, request, escalate, direct, brake] of fixtures) {
    const trial = warningTrial({mode, profile, trigger, delay});
    const id = [mode, profile, trigger, delay].join(' / ');
    const hands = trigger === 'hands';
    const pedals = mode === 'Combined Support';
    const at = (t, actions) => trial.sample(t, actions);
    const expect = (t, phase, actions) => {
      const frame = at(t, actions);
      assert.equal(frame.phase, phase, id + ' @ ' + t + ' s, expected ' + phase);
      return frame;
    };
    // Sample both sides of each half-open interval, including exact boundaries.
    let previous = 'ready';
    for (const [t, phase] of [[0,'monitor'], [request,'request'], [escalate,'escalated'],
      [direct,'direct'], [brake,'braking'], [brake+5,'stopped']]) {
      if (t === null) continue;
      expect(t - .001, previous);
      expect(t, phase);
      previous = phase;
    }
    assert.ok(trial.end >= brake + 5, id);
    const ready = expect(-1, 'ready');
    const first = at(request);
    const stopped = expect(trial.end, 'stopped');
    for (const f of [first, at(escalate), at(brake - .001)]) {
      assert.equal(f.handsOff, hands, id);
      assert.equal(f.eyesAway, !hands, id);
      assert.equal(f.systemSteering, true, id);
      assert.equal(f.systemPedals, pedals, id);
      assert.equal(f.hazards, false, id);
      near(f.speed, 36, id);
      near(f.pose.leftRelease, Number(hands), id);
      near(f.pose.rightRelease, Number(hands), id);
    }
    if (!hands) assert.ok(ready.pose.target.distanceTo(first.pose.target) > .1, id);
    const onset = at(brake);
    near(onset.distance - at(0).distance, 10 * brake, id);
    near(onset.speed, 36, id);
    near(at(brake + 2.5).speed, 18, id);
    near(stopped.speed, 0, id);
    near(stopped.distance - onset.distance, 25, id + ' stopping distance');
    near(stopped.distance, at(brake + 5).distance, id + ' stopped drift');
    for (const f of [onset, at(brake+2.5), stopped]) {
      assert.equal(f.hazards, true, id);
      assert.equal(f.systemPedals, true, id);
    }
    // Check speed against integrated travel, independently of the animation clock.
    let last = onset;
    for (let i = 1; i <= 250; i++) {
      const next = at(brake + i / 50);
      const decel = (last.speed - next.speed) * 50 / 3.6;
      assert.ok(decel >= -1e-8 && decel <= 4, id + ' deceleration ' + decel);
      assert.ok(Math.abs(next.distance - last.distance - (last.speed + next.speed) / 360) < 1e-5, id);
      last = next;
    }

    // A tap initiates movement. Grip recovery or a sustained look back must finish.
    const duration = hands ? .65 : .6;
    for (const returnAt of [1, request + .25, escalate + .25]) {
      const action = {returnAt};
      const done = returnAt + duration;
      const prior = returnAt < request ? 'monitor' : returnAt < escalate ? 'request' : 'escalated';
      expect(done - .001, prior, action);
      const recovered = expect(done, 'recovered', action);
      assert.equal(recovered.handsOff, false, id);
      assert.equal(recovered.eyesAway, false, id);
      near(recovered.pose.leftRelease, 0, id);
      near(recovered.pose.rightRelease, 0, id);
      const resumed = expect(trial.end, 'recovered', action);
      assert.equal(resumed.hazards, false, id);
      assert.equal(resumed.systemSteering, true, id);
      assert.equal(resumed.systemPedals, pedals, id);
      near(resumed.speed, 36, id);
      assert.deepEqual(at(returnAt - .01, action), at(returnAt - .01), id + ' response leaked into history');
      const mid = at(returnAt + .2, action).pose;
      if (hands) assert.ok(mid.leftRelease > 0 && mid.leftRelease < 1 &&
        mid.rightRelease > 0 && mid.rightRelease < 1, id);
      else assert.ok(mid.target.distanceTo(at(returnAt, action).pose.target) > .01 &&
        mid.target.distanceTo(recovered.pose.target) > .01, id);
    }
    if (!hands) {
      const glance = {returnAt:direct + .1};
      const late = expect(direct + 1, 'direct', glance);
      assert.equal(late.eyesAway, false, id);
      assert.equal(late.systemSteering, true, id);
      expect(brake, 'braking', glance);
      for (const action of [{takeAt:direct}, {...glance,takeAt:direct+1}]) {
        expect(action.takeAt + .799, 'direct', action);
        const takeover = expect(action.takeAt + .8, 'takeover', action);
        assert.equal(takeover.systemSteering, false, id);
        assert.equal(takeover.eyesAway, false, id);
        assert.equal(takeover.handsOff, false, id);
        assert.equal(expect(trial.end, 'takeover', action).hazards, false, id);
      }
    }
    // Seeking after another outcome must reconstruct the original poses and clocks.
    assert.deepEqual(at(trial.end), stopped, id);
    assert.deepEqual(at(-1), ready, id);
    assert.deepEqual(at(request), first, id);
    for (const t of [0, request, escalate, direct, brake, brake+5]) {
      if (t === null) continue;
      const a = at(t - .001).pose, b = at(t).pose;
      for (const key of ['yaw','pitch','steer','leftRelease','rightRelease']) {
        assert.ok(Math.abs(a[key] - b[key]) < .02, id + ' ' + key + ' jumped at ' + t);
      }
      assert.ok(a.target.distanceTo(b.target) < .02, id + ' gaze jumped at ' + t);
    }
  }
}
console.log('Warning study passed for 16 trials, warning deadlines, responses, takeover, braking, ownership and replay.');
