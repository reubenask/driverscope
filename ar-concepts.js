// Gallery IDs stay stable even where an older drive has a similar name.
import {scenes} from './ar-design.js'
export const conceptIds=Object.keys(scenes).map(id=>'concept-'+id)
export function conceptKey(id){
 return typeof id==='string'&&id.startsWith('concept-')&&Object.hasOwn(scenes,id.slice(8))?id.slice(8):null
}
const detail={
 cruise:'Baseline drive with steering support and a steady gap.',
 left:'Yield to an oncoming car before turning left.',
 right:'Wait for a cyclist before turning right.',
 hazard:'A pedestrian enters the road while steering support is active.',
 change:'A passing car delays the move to the left lane.',
 follow:'The distance to the lead vehicle decreases. Compare the time gap with the speed display.',
 lost:'Lane markings fade. Steering returns to the driver after 13 seconds.',
 night:'A pedestrian emerges in low visibility. Night and fog are the default conditions.',
 takeover:'A work zone prompts a seven-second countdown. The driver regains steering at 17 seconds.',
 crossing:'Approach a marked crossing without a pedestrian.',
 redlight:'Stop for the red signal before taking the left turn.',
 sudden:'A vehicle pulls out from a side street.',
 exit:'Follow the slip road past the highway split.',
 limit:'Approach a 30 km/h sign and slow down.',
 drift:'The car drifts towards the right lane marking and recovers.',
 bend:'Approach and follow a right bend in fog.',
 parking:'Identify the opening between two parked vehicles.',
 several:'Two pedestrians and a cyclist share the road. The second pedestrian has no cue by default.',
 hidden:'Compare a simulated warning behind a van with the moment the child becomes visible.',
 unsure:'A simulated confidence indicator changes as a pedestrian approaches.',
 gaze:'Directional guidance points towards the pedestrian. No gaze is measured.',
 next:'Compare a projected crossing path with the pedestrian’s actual movement in the simulation.',
 ghost:'A virtual guide shows a lane change. Only physical road users count towards recall.',
 score:'A fictional display score appears alongside a pedestrian warning. It does not rate the participant.',
 pillar:'A projected cue indicates the pedestrian near the left windscreen pillar.',
 siren:'An ambulance approaches from the left. The second emergency vehicle has no cue by default.',
 film:'A simulated passenger display competes with a pedestrian warning.',
 limits:'A shaded area illustrates the part of the road hidden behind a van.'
}
export function conceptInfo(key){
 const s=scenes[key]
 return {name:s.title,detail:detail[key],preview:30,category:s.future?'Future concepts':'Concept studies',
  light:key==='night'?'night':'day',weather:['night','bend','unsure'].includes(key)?'Fog':'Clear'}
}
// These clips specifically test a change of steering authority. Use the
// underlying script time so a shorter observation keeps the same transition.
export const handback={lost:28,takeover:32}
export function defaultConcept(setup,key){
 if(['cruise','hazard','lost','night','takeover','unsure','next','score','limits'].includes(key))setup.opt.authority='steering'
 if(key==='several')setup.items.otherWalker.driver=false
 if(key==='siren')setup.items.responseCar.driver=false
}
// Evidence for a continuous road is narrower than for a series of clips.
// These events can be placed at a user-defined crossing on a shared road.
export const crossingConcepts=['hazard','night','unsure','gaze','next','score','film'].map(key=>'concept-'+key)
