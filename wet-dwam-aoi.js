// Optional on-road AOI illustration. Never substitute these
// local visit starts for the whole-display entries in the visual index.
import {missingAt} from './wet-dwam-model.js'

const regions = ['Road ahead', 'Rearview mirror', 'Left mirror', 'Right mirror', 'Instruments']
const HZ = 100

// One visit begins on initial occupancy, transfer or re-entry. A blink hides
// the current area without creating a fresh visit. Missing tracking conceals
// entry, so the first area already occupied on recovery is left-censored.
// 'seconds' is fixation time. 'visitSeconds' also includes observed time
// between fixations inside the area. Intervals exclude their right endpoints.
export function areaActivity(row, elapsedSeconds, gap = 'none') {
  if (!Number.isFinite(elapsedSeconds)) throw new RangeError('Expected a finite drive time.')
  const {areaSamples, gazeEvents, blinkRanges, seconds} = row
  if (!Array.isArray(areaSamples) || areaSamples.length !== HZ * seconds ||
      !Array.isArray(gazeEvents) || !Array.isArray(blinkRanges)) {
    throw new RangeError('Area activity requires the simulated 100 Hz area trace, fixations and blinks.')
  }
  const through = Math.max(0, Math.min(seconds, elapsedSeconds))
  const stats = regions.map(area => ({
    area, visits: 0, fixations: 0, seconds: 0, active: false, visitSeconds: 0, partial: false
  }))
  const byArea = new Map(stats.map(s => [s.area, s]))
  let previous = null, partial = false, blink = 0, fixation = 0
  for (let i = 0; i < areaSamples.length && i / HZ <= through; i++) {
    const at = i / HZ
    if (missingAt(at, gap, 'eye')) {
      previous = undefined
      partial = true
      continue
    }
    while (blink < blinkRanges.length && blinkRanges[blink][1] <= at) blink++
    if (blink < blinkRanges.length && blinkRanges[blink][0] <= at) continue
    const area = areaSamples[i]
    if (area === null) { previous = null; continue } // observed transition or display exit
    const entry = byArea.get(area)
    if (!entry) { previous = undefined; partial = true; continue }
    if (previous !== undefined && previous !== area) entry.visits++
    previous = area
    const until = (i + 1) / HZ
    entry.active = through < until
    const dt = Math.min(through, until) - at
    entry.visitSeconds += dt
    while (fixation < gazeEvents.length && gazeEvents[fixation].end <= at) fixation++
    const event = gazeEvents[fixation]
    if (event && event.start <= at && event.area === area) {
      if (event.start === at) entry.fixations++
      entry.seconds += dt
    }
  }
  for (const entry of stats) {
    entry.partial = partial
    // Suppress sub-nanosecond accumulation noise in comparisons and exports.
    entry.seconds = Math.round(entry.seconds * 1e9) / 1e9
    entry.visitSeconds = Math.round(entry.visitSeconds * 1e9) / 1e9
  }
  return stats
}
