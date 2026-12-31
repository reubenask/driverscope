// Home AR city route. X points right, S forward, heading clockwise. Distances
// below are along the driven centreline, independent of the HUD and camera.
import {cornerPath} from './ar-junction.js'
import {lane} from './ar-encounters.js'
import {sample} from './motion.js'

export const intersection=92, crossScale=9/11.7, continuation=90
export const exitLane=intersection-lane*crossScale
const radius=7.5
export const corner=cornerPath(9.35,1,exitLane,radius,0)
const clamp=x=>Math.max(0,Math.min(1,x))
const smooth=u=>u*u*(3-2*u)
const integral=u=>u**3*(1-u*.5)
const floor=.4,ramp=43,loss=1-floor
const brakeAt=corner.start-ramp*(1+floor)/2
const coastAt=brakeAt+ramp
const resumeAt=coastAt+(corner.exit-corner.start)/floor
// A smooth deceleration and recovery on the shared playback clock. Differentiate
// the same analytic integral for HUD speed. No time steps or accumulated yaw.
export function travel(d){
 if(d<=brakeAt)return {along:d,rate:1}
 if(d<coastAt){
  const u=(d-brakeAt)/ramp
  return {along:d-loss*ramp*integral(u),rate:1-loss*smooth(u)}
 }
 if(d<=resumeAt)return {along:corner.start+(d-coastAt)*floor,rate:floor}
 if(d<resumeAt+ramp){
  const u=(d-resumeAt)/ramp
  return {along:corner.exit+ramp*(floor*u+loss*integral(u)),rate:floor+loss*smooth(u)}
 }
 return {along:d-loss*(ramp+resumeAt-coastAt),rate:1}
}
export function rightTurn(d,recorded=false){
 // Imported distances and speeds remain untouched. This is still a simulated
 // street, never a reconstruction of a recorded trajectory.
 const {along,rate}=recorded?{along:d,rate:1}:travel(d)
 const pose=corner.pose(along)
 const phase=along<corner.start?'approach':along<corner.exit?'turning':'exit'
 const progress=clamp((along-corner.start)/(corner.exit-corner.start))
 const steeringWeight=smooth(clamp(Math.min(progress,1-progress)/.23))
 return {along,rate,pose,phase,steeringWeight,remaining:Math.max(0,corner.start-along)}
}

// A point fixed in the street, expressed relative to the moving vehicle.
// The renderer keeps the driver's eye and physical mirrors in this frame.
export function fromSeat(pose,x,s){
 const dx=x-pose.x,ds=s-pose.s,c=Math.cos(pose.h),v=Math.sin(pose.h)
 return {x:lane+c*dx-v*ds,z:-v*dx-c*ds}
}

// Shift the scripted left check to the approach. Through the bend, look a
// few metres along the path so the exit stays visible. Preserve intentional
// look-away trials, continuous drives, interventions and the right check.
export function turnFrame(route,state){
 const {t,steer,speed}=state
 const frame={speed:speed*route.rate,steer:steer+(.49-steer)*route.steeringWeight}
 if(t<6.45||t>12.16||state.emergency||state.driveDuration)return frame
 const original=sample(t)
 if(state.zone!==original.zone||Math.abs(state.yaw-original.yaw)>.00001)return frame
 const mirror=sample(Math.min(11,t+1.57))
 const look=corner.pose(route.along+3.6).h-route.pose.h
 const weight=smooth(clamp((t-6.45)/.32))*smooth(clamp((12.16-t)/.32))
 const yaw=state.yaw+(mirror.yaw-.48*look-state.yaw)*weight
 const pitch=state.pitch+(mirror.pitch-state.pitch)*weight
 const target=state.target.clone().lerp(mirror.target,weight)
 target.x-=weight*Math.sin(look)*.76
 return {...frame,yaw,pitch,target,zone:mirror.zone,settled:mirror.settled}
}
