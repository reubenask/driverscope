import {driveOf} from './ar-drive.js'
import {bendPoint} from './ar-encounters.js'
import {curvePosition} from './ar-sequence.js'
import {roadShape} from './ar-road-shape.js'

// Keep supported hands resting on the turning rim. On a mid-drive
// transfer ease the wrists back over half a second without delaying
// either the change of command authority or its dashboard indication.
export function handAngle(s,steer){
 if(s.authority.steering!=='System')return steer
 if(!s.assistTransfer)return 0
 const u=Math.max(0,Math.min(1,(s.t-24)*2))
 return steer*(1-u*u*(3-2*u))
}

// Illustrative wheel rotation in radians, clockwise positive. This is a pose
// for the rig, independent of detection, cue placement and control authority.
export function cockpitSteer(s,scene){
 if(!scene||!s.speed)return 0
 if(scene.roadEvents){
  const curve=roadShape(scene.roadEvents)
  if(!curve)return 0
  const curvature=(curve.point(s.distance+2).h-curve.point(s.distance-2).h)/4
  return .49*Math.tanh(42*curvature)
 }
 const turn=['15','concept-bend'].includes(scene.caseId)?'right':scene.event?.turn??scene.approach
 // In the standalone merge/exit the lead car takes the ramp. Only the
 // observer's trajectory (including cases 07 and 10) can move this wheel.
 if(!turn&&!scene.caseId)return 0
 const drive=driveOf({scene}),t=s.t??s.sceneTime-(drive.offset??0)
 const speed=drive.speedAt(t) // unrounded km/h, including travel across a junction
 if(speed<=.5)return 0
 function heading(dt){
  // A clipped drive already applies its own offset. Sample either side of
  // the clip boundary on the underlying path, including when seeking back.
  const pose=drive.pose?.(t+dt)
  if(!turn)return pose.h
  const d=pose?.s??drive.distanceAt(t+dt)
  const station=scene.approach?curvePosition(scene,d).station:d
  return bendPoint(turn,station).h+(pose?.h??0)
 }
 // Two centred differences smooth abrupt changes of curvature. Divide by
 // travel at the current speed, not the forward coordinate (constant after
 // a 90° turn). The 42 m visual gain and arm limit are illustrative only.
 const change=heading(.4)-heading(-.4)+(heading(.2)-heading(-.2))
 if(Math.abs(change)<1e-9)return 0
 const curvature=change/(1.2*speed/3.6)
 const u=Math.min(1,(speed-.5)/8)
 return .49*Math.tanh(42*curvature)*u*u*(3-2*u)
}
