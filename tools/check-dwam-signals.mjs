import assert from 'node:assert/strict'
import {supervisedSample} from '../motion.js'
import * as signals from '../wet-dwam-signals.js'

const {makeLiveDrive} = signals
const modes = ['Manual','ACC','LKA','NOP']
const drives = modes.map(mode => makeLiveDrive(42,'D01',mode,38))
const [manual, pedal, wheel, both] = drives
const close = (a,b,tolerance = 1e-10) => assert.ok(Number.isFinite(a) && Math.abs(a-b) < tolerance, a+' != '+b)
function test(name, fn) {
  fn()
  console.log('PASS  ' + name)
}

test('Single synthetic D01 API, fixed 38 s duration, deterministic input and restricted output', () => {
  assert.deepEqual(Object.keys(signals), ['makeLiveDrive'])
  assert.deepEqual(makeLiveDrive(), manual)
  assert.throws(() => makeLiveDrive(42,'unknown'), RangeError)
  assert.throws(() => makeLiveDrive(42,'D01','unknown'), RangeError)
  assert.throws(() => makeLiveDrive(42,'D01','Manual',39), RangeError)
  assert.notEqual(makeLiveDrive(7).PS, manual.PS)
  for (const r of drives) {
    assert.deepEqual(Object.keys(r).sort(), [
      'id','mode','FR','VR','PS','BR','coverage','series','blinkRanges','issues','valid',
      'gazeEvents','areaSamples','head','upper','lower','windows','poseFrames','rest','seconds'
    ].sort())
    assert.equal(r.id,'D01')
    assert.equal(r.rest,manual.rest)
    assert.equal(r.series.length, 38)
    assert.equal(r.areaSamples.length, 3800)
    assert.equal(r.seconds, 38)
    assert.equal(r.windows, 19)
    assert.ok(r.valid)
    assert.deepEqual(r.issues, [])
    assert.equal(r.poseFrames.yaw.length, 38 * 60)
    assert.equal(r.poseFrames.pitch.length, 38 * 60)
  }
})

test('Natural brief blinks follow the supervised clock with no prolonged closure', () => {
  for (const r of drives) {
    assert.equal(r.blinkRanges.length,10)
    const durations = new Set()
    for (const [a,b] of r.blinkRanges) {
      const length = Math.round((b-a)*100)
      assert.ok(length >= 3 && length <= 25)
      durations.add(length)
    }
    assert.ok(durations.size > 1)
    for (let i = 0; i < 3800; i++) {
      const t = i / 100
      assert.equal(r.blinkRanges.some(([a,b]) => a <= t && t < b), supervisedSample(t).eyeState === 'Blinking')
    }
  }
})

test('Mirror and instrument fixations follow the scripted gaze, without false visits on sub-area changes', () => {
  const targets = [[.2,'Road ahead'], [5,'Rearview mirror'], [9.5,'Left mirror'], [13.6,'Right mirror'],
    [17.55,'Instruments'], [26.8,'Rearview mirror']]
  for (const r of drives) {
    for (const [t,area] of targets) {
      const e = r.gazeEvents.find(e => e.start <= t && t < e.end)
      assert.equal(e?.area,area)
      assert.equal(r.series[Math.floor(t)].visits,0)
    }
    let last = 0
    for (const e of r.gazeEvents) {
      assert.ok(e.start >= last && Math.round(100*(e.end-e.start)) >= 6 && e.end <= 38)
      assert.equal(supervisedSample(e.start).zone, e.area)
      assert.equal(supervisedSample(e.end-.01).zone, e.area)
      assert.ok(!r.blinkRanges.some(([a,b]) => a < e.end && b > e.start))
      last = e.end
    }
    for (const s of r.series) {
      close(s.fixation, r.gazeEvents.reduce((a,e) =>
        a + Math.max(0,Math.min(e.end,s.t+1)-Math.max(e.start,s.t)), 0))
    }
  }
})

test('Visual metrics reconstruct from mapped partial seconds and pupil bins', () => {
  for (const r of drives) {
    const total = f => r.series.reduce((s,x) => s + f(x),0)
    close(r.FR, total(s => s.fixation)/38)
    close(r.VR, total(s => s.visits)/38)
    close(r.PS, total(s => (s.pupil ?? 0) * s.pupilBins) / total(s => s.pupilBins))
    close(r.BR, 60*total(s => s.blinkEnds)/38)
    close(r.BR, 60*total(s => s.blinks)/38)
    close(r.coverage, total(s => s.coverage)/38)
    close(r.coverage, 1 - r.blinkRanges.reduce((n,[a,b]) => n + b-a,0)/38)
  }
  assert.ok(new Set(drives.map(d => d.PS)).size > 1)
  assert.ok(new Set(drives.map(d => d.FR)).size > 1)
})

test('All twelve signals reconstruct from non-overlapping 2 s windows and log after averaging', () => {
  for (const r of drives) {
    for (const region of ['head','upper','lower']) {
      assert.equal(r[region].length, region === 'upper' ? 6 : 3)
      r[region].forEach((value, i) => {
        let acc = 0
        for (let t = 0; t < 38; t += 2) {
          const pair = r.series.slice(t, t + 2).map(s => s.motion[region][i])
          assert.ok(pair.every(a => Number.isFinite(a) && a >= 0))
          acc += Math.log1p((pair[0]+pair[1])/2)
        }
        close(value,acc/19)
      })
    }
    for (const s of r.series) {
      close(s.upper, s.motion.upper[1])
      close(s.lower, s.motion.lower[1])
      close(s.head, s.motion.head[1])
      let yaw = 0
      for(let frame = Math.max(1,s.t*60); frame < (s.t+1)*60; frame++)
        yaw += Math.abs(r.poseFrames.yaw[frame]-r.poseFrames.yaw[frame-1])
      close(s.head, yaw)
    }
  }
})

test('Source movement scales before any nonlinear transformation, independently by supported axis', () => {
  const gains = {head: [.8,.8,.8], upper: [.4,.4,.4,.4,.4,.4], lower: [.6,.6,.6]}
  for (const [region, factors] of Object.entries(gains)) {
    const active = region === 'lower' ? pedal : wheel
    const passive = region === 'lower' ? wheel : pedal
    for (let t = 0; t < 38; t++) factors.forEach((factor,i) => {
      const base = manual.series[t].motion[region][i]
      close(active.series[t].motion[region][i], base*factor)
      close(both.series[t].motion[region][i], base*factor)
      close(passive.series[t].motion[region][i], base)
    })
  }
})

test('Two hands remain on the wheel, with brake transfer and stationary recovery on the authored timeline', () => {
  for (const {series} of drives) {
    for (const sample of series.slice(20,25)) {
      const [left, right] = sample.motion.upper
      assert.ok(left > 0 && right > 0 && right < 2 * left)
    }
    assert.ok(series[31].lower > series[30].lower && series[31].lower > series[32].lower)
    assert.ok(series[32].lower > series[37].lower)
  }
})
