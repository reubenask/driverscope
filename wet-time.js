import {numeric,readChannel} from './wet-reading.js'
import {passQuality,validateQuality,qualityLabel,qualityStatus} from './wet-quality.js'
export {isPlaceholder,expectedUnits} from './wet-reading.js'
// Workbench analysis indexes. Source cells, order, native times and flags
// always stay in source.rows. Derived arrays use the same raw row indices.
const finite = Number.isFinite
const before = (a,b) => a < b - 4 * Number.EPSILON * Math.max(1, Math.abs(a), Math.abs(b))
const timeDivisors = {s:1, ms:1000, us:1e6, ns:1e9}
const timeUnits = new Set([...Object.keys(timeDivisors), 'excel', 'frame', 'clock', 'iso'])

// Excel serial times retain their workbook epoch. Map them to study time
// with an anchor. ISO timestamps require a zone so replay is portable.
export function parseTime(raw, unit, rateHz = null) {
  if (unit === 'clock') {
    const m = /^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(String(raw).trim())
    return m ? numeric(Number(m[1])*3600 + Number(m[2])*60 + Number(m[3])) : null
  }
  if (unit === 'iso') {
    const m = /^(\d{4}-\d\d-\d\d)[T ]([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(\.\d+)?(Z|[+-]\d\d:\d\d)$/i.exec(String(raw).trim())
    if (!m) return null
    const day = Date.parse(m[1])
    if (!finite(day) || new Date(day).toISOString().slice(0,10) !== m[1]) return null
    const sec = Date.parse(m[1]+'T'+m[2]+':'+m[3]+':'+m[4]+m[6])/1000
    return finite(sec) ? sec + Number(m[5] || 0) : null
  }
  const n = numeric(raw)
  if (n === null) return null
  if (unit === 'excel') return numeric(n*86400)
  if (unit === 'frame') {
    return Number.isSafeInteger(n) && finite(rateHz) && rateHz > 0 ? numeric(n/rateHz) : null
  }
  return Object.hasOwn(timeDivisors,unit) ? numeric(n/timeDivisors[unit]) : null
}

// Center the fit around the first time pair so a large clock epoch doesn't
// consume the precision of small elapsed times. With only one pair we can
// estimate offset. Two pairs fit a line exactly. Neither gives an independent
// check of fit, so report RMS residual only with at least three observations.
export function fitClock(anchors = []) {
  if (!Array.isArray(anchors) || anchors.some(a => !finite(a?.local) || !finite(a?.study))) {
    throw new Error('Each clock anchor requires two times in seconds.')
  }
  if (!anchors.length) {
    return {known:false, slope:null, offset:null, driftPpm:null, residualMs:null}
  }
  const sorted = anchors.slice().sort((a,b) => a.local-b.local)
  const {local:origin,study:base} = sorted[0]
  const n = sorted.length
  let x = 0, y = 0
  for (let i=1; i<n; i++) {
    const a = sorted[i], prev = sorted[i-1]
    if (a.local <= prev.local || a.study <= prev.study) {
      throw new Error('Clock anchors must increase together with no repeated times.')
    }
    x += (a.local-origin)/n
    y += (a.study-base)/n
  }
  let xx = 0, xy = 0
  for (const a of sorted) {
    const dx = a.local-origin-x
    xx += dx*dx
    xy += dx*(a.study-base-y)
  }
  const slope = n===1 ? 1 : xy/xx
  const intercept = base + (y-slope*x)
  const offset = intercept - slope*origin
  const driftPpm = n>1 ? (slope-1)*1e6 : null
  const residualMs = n>2 ? Math.sqrt(sorted.reduce((sum,a) =>
    sum + ((a.local-origin)*slope + (intercept-a.study))**2, 0)/n)*1000 : null
  if (!finite(slope) || slope<=0 || !finite(offset) || (n>1 && !finite(driftPpm)) || (n>2 && !finite(residualMs))) {
    throw new RangeError('Check anchor magnitudes and units.')
  }
  return {known:true,slope,offset,driftPpm,residualMs,origin,intercept}
}

// Inputs are corrected seconds and analyst-supplied absolute uncertainty
// bounds in milliseconds. Use their sum for a conservative difference
// interval. Neither clock-fit residuals nor frame periods set these bounds.
export function timingOrder(sourceSeconds,referenceSeconds,sourceUncertaintyMs=null,referenceUncertaintyMs=null) {
  for (const bound of [sourceUncertaintyMs,referenceUncertaintyMs]) {
    if (bound!=null && (!finite(bound)||bound<0)) throw new RangeError('Use nonnegative uncertainty bounds in milliseconds.')
  }
  const result={deltaMs:null,lowerMs:null,upperMs:null,status:'unestablished'}
  if (!finite(sourceSeconds)||!finite(referenceSeconds)) return result
  const deltaMs=(sourceSeconds-referenceSeconds)*1000
  if (!finite(deltaMs)) throw new RangeError('Check event timestamp magnitudes.')
  result.deltaMs=deltaMs
  if (sourceUncertaintyMs==null || referenceUncertaintyMs==null) return {...result,status:'unknown'}
  const bound=sourceUncertaintyMs+referenceUncertaintyMs
  const lowerMs=deltaMs-bound, upperMs=deltaMs+bound
  if (!finite(lowerMs)||!finite(upperMs)) throw new RangeError('Check timing uncertainty magnitudes.')
  // Absorb precision losses from subtracting clock epochs, without rounding
  // valid timestamps to a nominal sampling grid.
  const epsilon=4*Number.EPSILON*Math.max(1,Math.abs(sourceSeconds),Math.abs(referenceSeconds))*1000
  const status=lowerMs>epsilon?'after':upperMs< -epsilon?'before':
    bound===0 && deltaMs===0?'simultaneous':'ambiguous'
  return {deltaMs,lowerMs,upperMs,status}
}

function validate(source) {
  const {headers,rows,timeIndex,timeUnit,rateHz,channels,provenance} = source
  if (!Array.isArray(headers) || headers.some(h=>typeof h!=='string') || !Array.isArray(rows) ||
      rows.some(r=>!Array.isArray(r)) || !Array.isArray(channels)) {
    throw new TypeError('Expected headers, data rows and channel mappings.')
  }
  if (provenance!=null && !['SIMULATED','RECORDED','LIVE','ESTIMATED','UNKNOWN'].includes(provenance)) {
    throw new Error('Unrecognized source provenance.')
  }
  const isColumn = n => Number.isInteger(n) && n>=0 && n<headers.length
  if (!isColumn(timeIndex) || !timeUnits.has(timeUnit)) throw new Error('Check timestamp column and unit.')
  if ((rateHz!=null || timeUnit==='frame') && !(finite(rateHz) && rateHz>0)) {
    throw new Error('Enter a positive sample rate in Hz.')
  }
  const keys = new Set(['__proto__','prototype','constructor'])
  for (const channel of channels) {
    const {column,validityIndex,key} = channel
    if (!isColumn(column) || (validityIndex!=null && !isColumn(validityIndex))) {
      throw new Error('Check channel and validity columns.')
    }
    validateQuality(channel,headers,timeIndex)
    if (typeof key!=='string' || !/^[a-z][a-z0-9_]*$/.test(key) || keys.has(key)) {
      throw new Error('Use unique lowercase channel keys with letters, numbers and underscores.')
    }
    keys.add(key)
  }
}

export function prepareSource(source) {
  validate(source)
  const clock = fitClock(source.anchors)
  const {rows,timeIndex,timeUnit,rateHz} = source
  const quality = {missingTimes:0,duplicates:0,outOfOrder:0,gaps:rateHz ? 0 : null,errors:[]}
  const localTimes = rows.map(r => parseTime(r[timeIndex],timeUnit,rateHz))
  const times = localTimes.map(t => t===null || !clock.known ? null : numeric((t-clock.origin)*clock.slope + clock.intercept))
  const order = []
  for (let i=0; i<rows.length; i++) {
    if (localTimes[i]===null || (clock.known && times[i]===null)) {
      quality.missingTimes++
      continue
    }
    if (order.length && localTimes[i]<localTimes[order.at(-1)]) quality.outOfOrder++
    order.push(i)
  }
  if (quality.outOfOrder) order.sort((a,b)=>localTimes[a]-localTimes[b])

  const period = clock.known && rateHz ? clock.slope/rateHz : null
  const until = Array(rows.length).fill(null)
  const ambiguous = new Uint8Array(rows.length)
  for (let p=0; p<order.length; p++) {
    const i = order[p], j = order[p+1]
    if (j!==undefined) {
      if (clock.known ? times[i]===times[j] : localTimes[i]===localTimes[j]) {
        // A duplicate has no defensible "winner". Suppress the whole group.
        quality.duplicates++
        ambiguous[i] = ambiguous[j] = 1
      }
      if (rateHz && before(localTimes[i]+1.5/rateHz,localTimes[j])) quality.gaps++
    }
    if (clock.known) {
      // Zero-order support for at most one declared sample period. Without
      // a known rate the observation is an instant and covers no interval.
      until[i] = Math.min(times[i]+(period ?? 0), times[j] ?? Infinity)
    }
  }
  const start = times[order[0]] ?? null
  const last = times[order.at(-1)] ?? null
  // Keep the last instantaneous event inside the exclusive analysis bound.
  const end = last===null ? null : last + (period ?? Math.max(1e-9,16*Number.EPSILON*Math.abs(last)))
  if (last!==null && (!finite(end) || end<=last)) throw new RangeError('Check timestamp magnitude and rate.')
  const series = source.channels.map(channel => {
    const {column,validityIndex} = channel
    const {unit,read,error} = readChannel(channel)
    if (error) quality.errors.push(error)
    let validCount = 0
    const values = rows.map((row,i) => {
      if (error || ambiguous[i] || localTimes[i]===null || (validityIndex!=null && !passQuality(row[validityIndex],channel.qualityRule))) return null
      const value = read(row[column])
      if (value!==null) validCount++
      return value
    })
    return {...channel,unit,error:error ?? null,values,validCount}
  })
  return {source,clock,quality,localTimes,times,until,order,period,start,end,series}
}

// Sorted index of the last observation at or before t.
function upperIndex({order,times},t) {
  let lo=0, hi=order.length
  while (lo<hi) {
    const mid = Math.floor((lo+hi)/2)
    if (before(t,times[order[mid]])) hi=mid
    else lo=mid+1
  }
  return lo-1
}

export function snapshot(prepared,t) {
  const {order,times,until,period,series,start} = prepared
  let rowIndex = null
  if (start!==null && finite(t)) {
    const p = upperIndex(prepared,t), i = order[p]
    if (i!==undefined && times[order[p-1]]!==times[i] &&
        (period===null ? !before(times[i],t) : before(t,until[i]))) rowIndex=i
  }
  const values = {}
  for (const s of series) values[s.key]=rowIndex===null ? null : s.values[rowIndex]
  return {rowIndex,values}
}

// Means and counts are sample-based on [start,end). Coverage integrates
// only valid time support, including any previous hold crossing the boundary.
// Iterate bins for long exports without materializing a dense session grid.
export function* iterateWindows(prepared,start,end,size=2) {
  if (!finite(start) || !finite(end) || end<start || !finite(size) || size<=0) {
    throw new RangeError('Use finite ordered times and a positive window size.')
  }
  const {period,times,until,series,order,source} = prepared
  const known = prepared.start!==null
  let p = known ? Math.max(0,upperIndex(prepared,start)) : order.length
  // The replay cursor resolves to the last row at a timestamp. A window
  // must still account for every excluded duplicate on its left edge.
  while(known && p>0 && !before(times[order[p-1]],start))p--
  for (let k=0, a=start; before(a,end); k++) {
    const b = Math.min(start+(k+1)*size,end)
    if (!before(a,b)) throw new RangeError('Window size too small for timestamp precision.')
    const channels = {}
    for (const s of series) {
      const metric=channels[s.key]={count:0,coverage:period===null || !known || s.error ? null : 0,mean:null}
      if(s.qualityRule)metric.quality={rule:qualityLabel(source,s),invalid:0,missing:0,unknown:0}
    }
    for (; p<order.length && before(times[order[p]],b); p++) {
      const i = order[p], inBin = !before(times[i],a)
      const duration = Math.max(0,Math.min(until[i],b)-Math.max(times[i],a))
      for (const s of series) {
        const value = s.values[i]
        const stat = channels[s.key]
        if (value===null) {
          if(inBin&&stat.quality&&(!s.selectedRows||s.selectedRows.has(i))){
            const status=qualityStatus(source,s,i)
            // A passing flag cannot make a row with an ambiguous timestamp usable.
            stat.quality[status==='valid'?'invalid':status]++
          }
          continue
        }
        if (stat.coverage!==null) stat.coverage+=duration
        if (inBin) {
          stat.count++
          if (typeof value!=='number') stat.mean=null
          else if (stat.count===1) stat.mean=value
          else if (stat.mean!==null) stat.mean+=(value-stat.mean)/stat.count
        }
      }
    }
    if (known && p>0 && before(b,until[order[p-1]])) p--
    for (const stat of Object.values(channels)) {
      if (stat.coverage!==null) {
        const fraction = Math.min(1,stat.coverage/(b-a))
        stat.coverage = fraction>1-1e-10 ? 1 : fraction
      }
    }
    yield {start:a,end:b,channels}
    a=b
  }
}

export function windows(prepared,start,end,size=2) {
  // Avoid allocating an entire epoch when a user accidentally mixes absolute
  // and elapsed clocks. The iterator above has no session duration limit.
  if ((end-start)/size>250000) throw new RangeError('Check clock origins or stream a smaller interval.')
  return Array.from(iterateWindows(prepared,start,end,size))
}
