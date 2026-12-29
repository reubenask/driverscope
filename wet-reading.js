// Parsing and unit conversion are independent of clocks and quality screening.
const finite = Number.isFinite
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/
export function numeric(cell) {
  if (finite(cell)) return cell
  if (typeof cell !== 'string' || !decimal.test(cell.trim())) return null
  const n = Number(cell)
  return finite(n) ? n : null
}

const angle = {deg:['deg',1], '°':['deg',1], rad:['deg',180/Math.PI]}
const ratio = {normalized:['normalized',1]}
const pedal = {'%':['%',1],percent:['%',1],normalized:['%',100],fraction:['%',100]}
const steer = {...angle,...ratio}
const gaze = {...angle,...ratio,px:['px',1]}
const tlx = {score:['score',1],rating:['rating',1],'0-100':['0-100',1],'%':['%',1]}
const quantities = new Map(Object.entries({
  human_steer:steer, machine_steer:steer, applied_steer:steer,
  wheel_angle:angle,
  human_throttle:pedal, machine_throttle:pedal, applied_throttle:pedal,
  human_brake:pedal, machine_brake:pedal, applied_brake:pedal,
  speed:{'km/h':['km/h',1], 'm/s':['km/h',3.6], mph:['km/h',1.609344]},
  head_yaw:angle, head_pitch:angle, gaze_x:gaze, gaze_y:gaze,
  pupil:{mm:['mm',1], m:['mm',1000], px:['px',1]},
  cabin_lux:{lx:['lx',1],lux:['lx',1]},
  frame:{frame:['frame',1],index:['frame',1],count:['frame',1],id:['frame',1]},
  tlx_mental:tlx, tlx_physical:tlx, tlx_temporal:tlx, tlx_performance:tlx, tlx_effort:tlx, tlx_frustration:tlx
}))
// Coordinate components retain their source frame. Conversion here changes
// only length units. Missing components and quaternion norms are not repaired.
const lengthUnits = {m:['m',1], cm:['m',.01], mm:['m',.001]}
const unitless = {unitless:['unitless',1], '1':['unitless',1], normalized:['unitless',1]}
const segments = ['head','neck','chest','pelvis','vehicle']
for (const joint of ['shoulder','elbow','wrist','hand','hip','knee','ankle','heel','toe']) {
  for (const side of ['left','right']) segments.push(side+'_'+joint)
}
for (const segment of segments) {
  for (const axis of 'xyz') quantities.set(segment+'_'+axis,lengthUnits)
  for (const axis of 'xyzw') quantities.set(segment+'_q'+axis,unitless)
}
for (const axis of 'xyz') {
  quantities.set('gaze_origin_'+axis,lengthUnits)
  quantities.set('gaze_dir_'+axis,unitless)
}
for (const axis of 'xy') {
  for (const boundary of ['min','max']) quantities.set('aoi_'+axis+'_'+boundary,{...ratio,px:['px',1]})
}
const labels = new Set(['mode','override','left_hand','right_hand','aoi','fixation_id','weather'])
const authority = new Set(['human','machine'])
// One validity policy for replay, annotations, analysis and exports. Keep
// the original token in source.rows so it can still be inspected verbatim.
export const isPlaceholder = value => typeof value==='string' &&
  /^(?:unknown|not\s+recorded|invalid|missing|unavailable|n\/a|null|nan)$/i.test(value.trim())
export const validFlag = cell => cell===true || cell===1 ||
  (typeof cell==='string' && /^(?:1|valid|true|yes|ok)$/i.test(cell.trim()))

export function expectedUnits(key) {
  const units=quantities.get(key)
  return units===unitless ? ['unitless','1','normalized'] : Object.keys(units || {})
}

export function readChannel(channel) {
  const {key} = channel
  const unit = String(channel.unit ?? '').trim()
  const units = quantities.get(key)
  if (units) {
    const input = unit.toLowerCase()
    if (!Object.hasOwn(units,input)) {
      return {unit,error:'Expected '+expectedUnits(key).join(' or ')+' for '+key+'.'}
    }
    const [target,factor] = units[input]
    return {unit:target,read:cell => {
      const n = numeric(cell)
      if (n===null) return null
      const value = n*factor
      if (!finite(value) || (key==='frame' && !Number.isSafeInteger(value))) return null
      if (units===pedal && (value<0 || value>100)) return null
      if ((key==='pupil' || key==='cabin_lux') && value<0) return null
      return value
    }}
  }
  return {unit,read:cell => {
    if (cell==null || (typeof cell==='number' && !finite(cell))) return null
    const text = String(cell).trim()
    if (!text || isPlaceholder(text)) return null
    if (key==='lateral_authority' || key==='longitudinal_authority') {
      const label = text.toLowerCase()
      return authority.has(label) ? label : null
    }
    // Keep identifiers such as fixation "001" distinct from "1".
    if (labels.has(key) || channel.type==="categorical" || channel.type==="event") return text
    if (["scalar","vector","pose"].includes(channel.type)) return numeric(cell)
    return numeric(cell) ?? text
  }}
}
