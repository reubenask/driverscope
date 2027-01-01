// Recreate one submitted pause from its own drive recipe. Detector output is
// illustrated with the scripted actors at their simulated positions. It is
// neither a camera image nor ground truth about what the participant perceived.
import {driveOf,durationOf,plan,switches} from './ar-drive.js'
import {journeySetup} from './ar-journey.js'
import {setupFrom} from './ar-recipe.js'
import {presentation} from './ar-presentation.js'
import {drawDrive} from './ar-line.js'

function prepare(run,index,layer){
 if(!['scene','detection','display'].includes(layer))throw new RangeError('Unknown replay layer.')
 const stop=run?.stops?.[index],t=stop?.shownTime??stop?.t
 if(!Number.isInteger(index)||index<0||!Number.isFinite(t)||t<0)
  throw new RangeError('A submitted pause with a valid frame time is required.')
 const setup=setupFrom(run.recipe)
 if(t>durationOf(setup))throw new RangeError('Pause is outside the drive.')
 return {setup,t,steps:plan(setup)}
}

// Keep original road, detector and cue flags in the returned evidence.
// A delayed cue can still be present after its object and detection are gone.
function frame(source,layer){
 return {...source,layer,objects:source.list.filter(o=>layer==='detection'?o.car:o.road)}
}
export function replayFrame(run,index,layer){
 const {setup,t,steps}=prepare(run,index,layer)
 return frame(presentation(t,setup,steps),layer)
}
export function drawReplayFrame(canvas,run,index,layer){
 const {setup,t,steps}=prepare(run,index,layer)
 if(layer==='display')return frame(drawDrive(canvas,t,setup,steps),layer)
 const original=presentation(t,setup,steps)
 setup.style='none'
 if(layer==='detection'){
  // In a shared road, an object in view can belong to an adjacent event.
  // Only adjust the fresh setup's copy, keeping the submitted recipe intact.
  const section=original.section
  const legs=section?.kind==='scenario'?driveOf(setup).legs:null
  const sources=section?.sameRoad?legs:[legs?legs[section.number-1]:null]
  for(const leg of sources){
   const local=leg?journeySetup(setup,leg):setup
   for(const [id,item] of Object.entries(local.items)){
    // Preserve the dashboard speed-limit rule even for an isolated drive.
    // Hidden actors stay hidden and a false sign cannot change the limit.
    if(local.focus&&id!==local.focus&&local.rest==='gone')continue
    // Account for dynamic occlusion in addition to the configured switch.
    // Keep the original rule for inactive items (e.g. a speed sign already passed).
    const detected=id==='limit'?switches(id,local).car:
     original.list.some(o=>o.id===id&&o.car&&(!section?.sameRoad||o.eventNumber===leg.index+1))
    item.driver=item.driver&&item.road
    item.road=detected
   }
  }
  // The shared-road clock snapshots detection switches when first compiled.
  if(section?.sameRoad)setup.scene.journey={...setup.scene.journey}
 }
 drawDrive(canvas,t,setup,steps)
 return frame(original,layer)
}
