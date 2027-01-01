// D01 is a single fictional, already-engaged 38-second demonstration.
// The supervised illustration supplies the common event clock for all modes.
import {duration, supervisedSample} from './motion.js'
const EYE_HZ = 100, BIN = 20, BODY_HZ = 60, WINDOW = 2 * BODY_HZ
const modes = ['Manual', 'ACC', 'LKA', 'NOP']
const sum = a => a.reduce((s, v) => s + v, 0)
const mean = a => a.length ? sum(a) / a.length : null
const inRange = (v, low, high) => Number.isFinite(v) && low <= v && v <= high
const check = (ok, message) => { if (!ok) throw new RangeError(message) }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// Both eyes invalid continuously for 30–600 ms, sampled on a complete
// 100 Hz grid. A dropped timestamp is not an invalid-eye observation.
function blinkIntervals(left, right) {
  check(left.length > 0 && left.length === right.length, 'Eye sample grids differ or are empty.')
  const starts = []
  for (let i = 0, run = 0; i <= left.length; i++) {
    if (i < left.length) {
      const l = left[i], r = right[i]
      check((l === 0 || l === 1) && (r === 0 || r === 1), 'Eye validity must be 0 or 1.')
      if (!l && !r) { run++; continue }
    }
    if (run >= 3 && run <= 60) starts.push([i - run, i])
    run = 0
  }
  return starts
}

// Already mapped 200 ms bins for one AOI spanning the whole driving display.
// Null pupil values mean no usable fixation. Time still counts for FR and VR.
function eyeMetrics(bins, left, right, rest) {
  check(Number.isFinite(rest) && rest > 0, 'Resting pupil diameter is required.')
  check(bins.length * BIN === left.length && left.length % EYE_HZ === 0,
    'Bin and eye durations must match over complete retained seconds.')
  const intervals = blinkIntervals(left, right)
  const duration = left.length / EYE_HZ
  const series = Array.from({length: duration}, (_, t) =>
    ({t, fixation: 0, visits: 0, pupil: null, pupilBins: 0, blinks: 0, blinkEnds: 0, coverage: 0}))
  const pupils = []
  for (let t = 0; t < duration; t++) {
    const second = series[t], values = []
    for (let j = 0; j < 5; j++) {
      const {fixationMs, visits, pupil} = bins[t * 5 + j]
      check(inRange(fixationMs, 0, 200) && Number.isInteger(visits) && visits >= 0, 'Invalid AOI bin.')
      second.fixation += fixationMs
      second.visits += visits
      if (pupil !== null) {
        check(Number.isFinite(pupil) && pupil > 0, 'Missing pupil bins must be null.')
        values.push(pupil)
        pupils.push(pupil)
      }
    }
    second.fixation /= 1000
    second.pupilBins = values.length
    if (values.length) second.pupil = mean(values) - rest
  }
  const blinkRanges = intervals.map(([begin,end]) => {
    series[Math.floor(begin / EYE_HZ)].blinks++
    if (end < left.length) series[Math.floor(end / EYE_HZ)].blinkEnds++
    return [begin / EYE_HZ, end / EYE_HZ]
  })
  let observed = 0
  for (let t = 0; t < duration; t++) {
    let count = 0
    for (let i = t * EYE_HZ; i < (t + 1) * EYE_HZ; i++) if (left[i] || right[i]) count++
    observed += count
    series[t].coverage = count / EYE_HZ
  }
  const FR = mean(series.map(s => s.fixation))
  const VR = mean(series.map(s => s.visits))
  const PS = pupils.length ? mean(pupils) - rest : null
  const BR = 60 * intervals.length / duration
  const issues = []
  if (!observed) issues.push('No eye samples available.')
  if (!inRange(PS, -2, 2)) issues.push('Review missing or out-of-range pupil score.')
  if (!inRange(BR, 8, 30)) issues.push('Review blink rate outside 8–30 per minute.')
  if (!inRange(VR, 0, 5)) issues.push('Review display visit rate.')
  return {FR, VR, PS, BR, coverage: observed / left.length, series, blinkRanges, issues, valid: !issues.length}
}

// Input triples are angular velocity (rad/s), linear velocity (m/s),
// or joint angles (degrees). Pitch and yaw are individual angles in degrees.
const channels = ['angular', 'yaw', 'pitch', 'leftHand', 'rightHand',
  'leftElbow', 'rightElbow', 'leftShoulder', 'rightShoulder', 'leg', 'foot', 'ankle']
const angularChanges = [1, 2, 5, 6, 7, 8, 11]
const scalar = i => i === 1 || i === 2
const wrap = x => x >= -180 && x <= 180 ? x : ((x + 180) % 360 + 360) % 360 - 180
function axisRMS(v, i, change) {
  const k = 3 * i
  if (change && !i) {
    check(Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]), 'Invalid initial joint angle.')
    return 0
  }
  const x = change ? wrap(v[k] - v[k - 3]) : v[k]
  const y = change ? wrap(v[k + 1] - v[k - 2]) : v[k + 1]
  const z = change ? wrap(v[k + 2] - v[k - 1]) : v[k + 2]
  return Math.sqrt((x * x + y * y + z * z) / 3)
}
function motionMetrics(signal) {
  const n = signal.index.length, windows = Math.floor(n / WINDOW)
  check(n > 0 && Number.isSafeInteger(signal.index[0]), 'Missing motion frame index.')
  for (let i = 1; i < n; i++) check(signal.index[i] === signal.index[0] + i, 'Motion frame gap or duplicate.')
  const sums = new Float64Array(12)
  const seconds = Array.from({length: Math.floor(n / BODY_HZ)}, () => new Float64Array(12))
  for (const [j, channel] of channels.entries()) {
    const v = signal[channel], angle = angularChanges.includes(j), single = scalar(j)
    check(v?.length === n * (single ? 1 : 3), 'Missing or truncated motion channel ' + channel)
    if (!ArrayBuffer.isView(v)) {
      for (let k = 0; k < v.length; k++) check(Number.isFinite(v[k]), 'Invalid movement measurement.')
    }
    for (let t = 0; t < seconds.length; t++) {
      let total = 0
      for (let i = t * BODY_HZ; i < (t + 1) * BODY_HZ; i++)
        total += single ? (i ? Math.abs(wrap(v[i] - v[i - 1])) : 0) : axisRMS(v, i, angle)
      check(Number.isFinite(total), 'Invalid movement measurement.')
      seconds[t][j] = angle ? total : total / BODY_HZ
      if (t % 2 === 1) sums[j] += Math.log1p((seconds[t - 1][j] + seconds[t][j]) / 2)
    }
  }
  const series = seconds.map((s, t) => ({
    t, head: s[1], upper: s[4], lower: s[10],
    motion: {head: Array.from(s.subarray(0, 3)), upper: Array.from(s.subarray(3, 9)), lower: Array.from(s.subarray(9))}
  }))
  const valid = windows >= 10
  const values = Array.from(sums, x => valid ? x / windows : null)
  return {head: values.slice(0, 3), upper: values.slice(3, 9), lower: values.slice(9),
    series, windows, valid, issues: valid ? [] : ['Fewer than ten complete two-second windows.']}
}

function generator(seed) {
  let x = seed >>> 0
  const random = () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0
    return x / 4294967296
  }
  return {random, noise: () => (random() + random() + random() + random() - 2) * Math.sqrt(3)}
}
const pulse = (time, at, width) => Math.exp(-(((time - at) / width) ** 2))

// Fictional, evenly spaced task settings for this demonstration. These
// affect the signal generator only. They are never used as measured scores.
const visualInput = {Manual: .6, ACC: .2, LKA: -.2, NOP: -.6}

function syntheticEyes(seed, mode, rest) {
  const {random, noise} = generator(seed ^ 0x53204fa9)
  const focus = visualInput[mode]
  const n = duration * EYE_HZ
  const left = new Uint8Array(n).fill(1), right = new Uint8Array(n).fill(1)
  const bins = Array.from({length: n / BIN}, () => ({fixationMs: 0, visits: 0, pupil: null}))
  const samples = bins.map(() => []), gazeEvents = []
  const zones = Array(n)
  for (let i = 0; i < n; i++) {
    const {zone, eyeState} = supervisedSample(i / EYE_HZ)
    if (eyeState === 'Blinking') left[i] = right[i] = 0
    zones[i] = left[i] && zone !== 'Scanning' ? zone : null
  }
  // Only a return from outside the single display begins a new visit.
  // Internal mirror glances and blinks do not count as re-entries.
  for (const first of [302, 763, 1162, 2015, 2380, 2810, 3460]) {
    const pick = random()
    const end = first + 23 + Math.floor(random() * 24)
    if (pick < .62 - .24 * focus) {
      zones.fill(null, first, end)
      bins[Math.floor(end / BIN)].visits++
    }
  }
  const dilation = .08 + .12 * focus + .05 * noise()
  function fixation(first, end, area) {
    if (end - first < 6) return
    const t = first / EYE_HZ
    const scan = pulse(t, 5, .9) + pulse(t, 9.5, .8) + pulse(t, 13.6, 1.1)
      + pulse(t, 17.55, .9) + pulse(t, 26.8, .8)
    const pupil = rest + dilation + .09 * Math.sin(t * 1.8) + .04 * noise()
      + .16 * scan + .25 * pulse(t, 31.8, 1.8) - .08 * pulse(t, 36, 1.8)
    gazeEvents.push({start: t, end: end / EYE_HZ, area})
    for (let k = first; k < end; k++) {
      const bin = Math.floor(k / BIN)
      bins[bin].fixationMs += 10
      samples[bin].push(pupil)
    }
  }
  function segment(start, end, area) {
    for (let i = start; i < end;) {
      const span = clamp(Math.round(32 + 5 * focus + 9 * noise()), 9, 58)
      const stop = Math.min(end, i + span)
      fixation(i, stop, area)
      i = stop + 5 + Math.floor(random() * 8)
    }
  }
  // Keep at least one mapped fixation on each held glance. Outside these
  // periods, preserve ordinary fixation gaps instead of filling the trace.
  const glances = [500, 950, 1360, 1755, 2680]
  for (let start = 0; start < n;) {
    const area = zones[start]
    let end = start + 1
    while (end < n && zones[end] === area) end++
    if (area) {
      const centre = glances.find(g => start <= g && g < end)
      if (centre !== undefined) {
        const a = centre - 20, b = centre + 16
        segment(start, a - 7, area)
        fixation(a, b, area)
        segment(b + 7, end, area)
      } else segment(start, end, area)
    }
    start = end
  }
  for (let b = 0; b < bins.length; b++) bins[b].pupil = mean(samples[b])
  return {...eyeMetrics(bins, left, right, rest), gazeEvents, areaSamples: zones}
}

// Fictional gains are uniform within a region. Use the same D01
// trajectory and seeded motion variation before applying the axis multipliers.
const lateralScale = [.8, .8, .8, .4, .4, .4, .4, .4, .4]
const longitudinalScale = [.6, .6, .6]
function syntheticMotion(seed, mode) {
  const {noise, random} = generator(seed ^ 0x9e3779b9)
  const n = duration * BODY_HZ, index = new Uint32Array(n)
  const signal = {index}
  const variation = channels.map((name, j) => {
    signal[name] = new Float64Array(n * (scalar(j) ? 1 : 3))
    return Math.exp(.07 * noise())
  })
  const phase = random() * 6
  const triple = (v, k, x, y, z) => { v[k] = x; v[k + 1] = y; v[k + 2] = z }
  let prev = supervisedSample(0)
  for (let i = 0; i < n; i++) {
    index[i] = i
    const k = i * 3, t = i / BODY_HZ, pose = supervisedSample(t)
    const moving = 1 - .85 * clamp((t - 35) / 1.5, 0, 1)
    signal.yaw[i] = pose.yaw * 180 / Math.PI + .16 * Math.sin(3.8 * t + phase)
    signal.pitch[i] = pose.pitch * 180 / Math.PI + .08 * Math.cos(2.2 * t + phase)
    const omega = (v) => i ? (v[i] - v[i - 1]) * Math.PI / 180 * BODY_HZ : 0
    triple(signal.angular, k, omega(signal.pitch), omega(signal.yaw), .009 * variation[0] * Math.sin(3.8 * t + phase))

    // Both hands stay on the rim during this demonstration. Small
    // movements persist even when the corresponding axis is supported.
    const turn = .18 * (pose.steer - prev.steer) * BODY_HZ
    const steer = 16 * pose.steer + .14 * Math.sin(4 * t + phase) * moving
    const drift = moving * .0035 * Math.sin(3.4 * t + phase)
    triple(signal.leftHand, k, -.38 * turn * variation[3], turn * variation[3], drift)
    triple(signal.rightHand, k, .35 * turn * variation[4], -turn * variation[4], drift)
    triple(signal.leftElbow, k, 92 + 3 * steer * variation[5], .8 * steer, -.5 * steer)
    triple(signal.rightElbow, k, 95 - 3 * steer * variation[6], -.7 * steer, steer)
    triple(signal.leftShoulder, k, 31 + 2.3 * steer * variation[7], 6 - steer, .35 * steer)
    triple(signal.rightShoulder, k, 35 - 2.1 * steer * variation[8], 7 + steer, -.45 * steer)
    // The right shoe crosses to the brake from 31 to 31.98 s, then presses.
    const lateral = (pose.transfer - prev.transfer) * BODY_HZ * .105
    const lift = (pose.lift - prev.lift) * BODY_HZ * .035
    const press = (pose.throttle - prev.throttle + pose.brake - prev.brake) * BODY_HZ * .055
    const pedal = 8 * pose.throttle + 15 * pose.brake + 3 * pose.lift
    triple(signal.leg, k, .44 * lateral * variation[9], .35 * lift, .4 * press + drift)
    triple(signal.foot, k, lateral * variation[10], lift + drift, press)
    triple(signal.ankle, k, 9 + pedal * variation[11], 1.5 * pose.transfer, .5 * pedal)
    prev = pose
  }
  // Scale angles around their start and speeds around zero. Scale all three
  // axes together before RMS, window aggregation and the log transformation.
  const gain = channels.map(() => 1)
  if (mode === 'LKA' || mode === 'NOP') gain.splice(0, 9, ...lateralScale)
  if (mode === 'ACC' || mode === 'NOP') gain.splice(9, 3, ...longitudinalScale)
  channels.forEach((name, j) => {
    if (gain[j] === 1) return
    const v = signal[name], axes = scalar(j) ? 1 : 3
    const origin = angularChanges.includes(j) ? v.slice(0, axes) : new Float64Array(axes)
    for (let i = 0; i < v.length; i++) {
      const base = origin[i % axes]
      v[i] = base + (v[i] - base) * gain[j]
    }
  })
  return {...motionMetrics(signal), poseFrames: {yaw: signal.yaw, pitch: signal.pitch}}
}

export function makeLiveDrive(seed = 42, id = 'D01', mode = 'Manual', seconds = 38) {
  check(Number.isSafeInteger(seed) && id === 'D01' && modes.includes(mode), 'Choose a valid D01 demonstration mode.')
  check(seconds === duration && duration === 38, 'The D01 demonstration lasts 38 seconds.')
  const rest = 3.6 + .22 * generator(seed ^ 0x9E3779B9).noise()
  const eyes = syntheticEyes(seed, mode, rest), body = syntheticMotion(seed, mode)
  const series = eyes.series.map((s, i) => ({...s, ...body.series[i]}))
  const issues = [...eyes.issues, ...body.issues]
  return {id, mode, ...eyes, ...body, rest, series, seconds, issues, valid: !issues.length}
}
