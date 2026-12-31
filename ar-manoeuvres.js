// Original scripted examples based on https://leaderboard.carla.org/scenarios/.
// Positions are absolute metres in the road frame. Angles are radians clockwise
// from forward. These are illustrations, not CARLA logs or measured behaviour.
import {slipX} from './ar-slip-path.js'

const left=2.15,centre=5.75,right=9.35
const clamp=u=>Math.max(0,Math.min(1,u))
const ease=(t,a,b)=>{
 const u=clamp((t-a)/(b-a))
 return u*u*u*(10+u*(6*u-15))
}
// Exact integral of a smooth speed transition from zero to one. Summing
// signed changes gives continuous displacement, speed and acceleration.
const ramp=(t,a,b)=>{
 if(t<=a)return 0
 if(t>=b)return t-(a+b)/2
 const u=(t-a)/(b-a)
 return (b-a)*u*u*u*(1-.5*u)
}
const pace=(start,v,...changes)=>t=>{
 let s=start+v*t
 for(const [a,b,dv] of changes)s+=dv*ramp(t,a,b)
 return s
}
const fixed=(kind,x,s,progress=0)=>({kind,x,s,h:0,progress})
const shift=(t,x,y,a,b,c,d)=>x+(y-x)*(ease(t,a,b)-(c===undefined?0:ease(t,c,d)))
const position=(t,x,s)=>{
 const at=u=>{
  const p=s(u)
  return [typeof x==='function'?x(u,p):x,p]
 }
 const [X,S]=at(t),[x0,s0]=at(t-.005),[x1,s1]=at(t+.005)
 const dx=x1-x0,ds=s1-s0,delta=Math.hypot(dx,ds)
 const h=delta<1e-8?0:ds<0?Math.PI+Math.atan2(-dx,-ds):Math.atan2(dx,ds)
 return {x:X,s:S,h,speed:360*delta}
}
const actor=(kind,t,x,s,progress)=>{
 const p=position(t,x,s)
 return {kind,x:p.x,s:p.s,h:p.h,...(progress===undefined?{}:{progress})}
}
const scene=({x,s,h,speed},...actors)=>({ego:{x,s,h},actors,speed})
const rampX=exit=>(t,s)=>slipX(exit,s-431)

export const previewTimes={
 '01':28.4,'07':28,'08':28.4,'09':28,'10':27,'11':28,'12':27.6,'12a':26.4,
 '13':28,'14':28,'14a':26.2,'15':27.7,'16':28,'17':28,'18':28.8,'19':28,'19a':28,
 '20':28.6,'21':28.8
}

export function manoeuvre(id,t){
 switch(id){
 case '01': {
  // Uncommanded lateral excursion, correction and small overshoot.
  const x=u=>shift(u,centre,8.35,26.4,28.5,28.5,31.25)-.32*(ease(u,29,31.25)-ease(u,31.25,33))
  const s=pace(25,13.4,[26,30,-4.2],[32,37,4.2])
  return scene(position(t,x,s),actor('lead',t,right,u=>s(u)+18))
 }
 case '07': {
  const s=pace(72,13.8)
  return scene(position(t,rampX(false),s),actor('lead',t,right,pace(38,15.7)),actor('van',t,centre,pace(88,15.1)))
 }
 case '08': {
  const s=pace(35,14.7,[27.1,30.6,-4.1],[33,37,2.9])
  return scene(position(t,right,s),actor('lead',t,rampX(false),pace(101,12.85)))
 }
 case '09':
 case '20': {
  // Drive out past the front parked car. Lateral displacement depends on
  // distance travelled, so there is no sideways sliding at zero speed.
  const queued=id==='09',origin=queued?380:372,lane=queued?right:9.9
  const p=queued?pace(origin,0,[24.4,29.8,9.3]):pace(origin,0,[24.5,31.5,8.5])
  const s=queued?pace(30,12,[26.5,29.8,-7],[31,35,5]):pace(46,11,[25,29,-6],[31,35,4])
  const lead=actor('lead',t,(_,m)=>shift(m,lane,centre,origin,origin+14),p)
  return scene(position(t,centre,s),lead,...(queued?
   [fixed('queue',right,origin+16),fixed('van',right,origin-9)]:
   [fixed('parked',lane,origin+16),fixed('door',lane,origin-8)]))
 }
 case '10': {
  const s=pace(19,13.4,[28,34,-2.5])
  const x=(u,m)=>shift(u,centre,right,20,25)+slipX(true,m-431)-right
  return scene(position(t,x,s),actor('lead',t,right,pace(8,14.65)),actor('van',t,right,pace(-26,12.95)))
 }
 case '11': {
  const x=u=>shift(u,centre,right,21.5,25,30,34)
  const s=pace(26,12,[20,24,-2.5],[30,35,2.5])
  return scene(position(t,x,s),actor('ambulance',t,centre,pace(-176,19.5)))
 }
 case '12':
 case '12a': {
  const opposite=id==='12a',lane=opposite?left:centre,destination=opposite?-left:left
  const s=opposite?pace(68,10):pace(36,11.5)
  const x=u=>shift(u,lane,destination,27.8,31,34,37.4)
  const van=opposite?pace(688,-13):pace(-67,16)
  return scene(position(t,x,s),fixed('roadworks',lane,opposite?396:404),actor('van',t,destination,van))
 }
 case '13': {
  const s=pace(58,11,[26.8,29.3,-6],[32.5,36,6])
  const x=u=>shift(u,centre,3.54,28,30.5,33.3,36)
  return scene(position(t,x,s),fixed('door',8.18,382,ease(t,26.9,27.85)))
 }
 case '14':
 case '14a': {
  const opposite=id==='14a',lane=opposite?left:centre,destination=opposite?-left:left
  const x=u=>shift(u,lane,destination,28,31.5,34.8,38.3)
  const s=pace(50,11,[24,27,-1.7],[29,34,1.7]),cycle=pace(259,4.05)
  const bike=actor('cyclist',t,lane+.84,cycle)
  bike.walked=cycle(t)-259
  return scene(position(t,x,s),bike,actor('van',t,destination,opposite?pace(696,-13):pace(-64,16)))
 }
 case '15': {
  // The renderer bends both paths around the same centreline.
  const x=u=>shift(u,left,5.48,27.12,30,32,35.5)
  const y=u=>shift(u,-left,1.34,24.7,27.4,30.4,33.2)
  const s=pace(30,12,[26,29,-5.7],[31.5,36,5.7])
  return scene(position(t,x,s),actor('lead',t,y,pace(708,-11.4)),fixed('debris',-left,383))
 }
 case '16': {
  const front=pace(36,13.6,[25.5,28,-13.6],[30,36,11])
  const rear=pace(15,13.6,[26.3,28.8,-13.6],[31.4,37.4,11])
  const x=(_,m)=>shift(m,centre,left,399.8,425,443,481)
  return scene(position(t,x,rear),actor('brake',t,x,front,t>=25.5&&t<30?1:0),fixed('debris',centre,427))
 }
 case '17': {
  const s=pace(20,13,[26.3,29,-10.8],[31,36,9.8])
  const x=(_,m)=>shift(m,centre,left,379.5,395,415,453)
  return scene(position(t,x,s),fixed('debris',centre,398))
 }
 case '18':
 case '19': {
  const bike=id==='19',v=bike?4.7:1.55
  const walked=Math.min(22.5,Math.max(0,(t-28)*v+(bike?5.5:3.3)))
  const crossing={kind:bike?'cyclist':'person',x:11.2-walked,s:392,h:-Math.PI/2,walked}
  const x=bike?u=>shift(u,right,centre,23.9,27.85):centre
  const s=pace(47.6,12,[26.5,29.4,-12],[33,39,12])
  return scene(position(t,x,s),crossing,...(bike?[]:[fixed('van',right,386.9)]))
 }
 case '19a': {
  const x=(u,m)=>shift(u,centre,left,23.75,28)+shift(m,0,3.6,383,401.5,420,460)
  const s=pace(47.6,12,[26.5,29.4,-12],[33,39.5,11])
  return scene(position(t,x,s),fixed('parked',left,402),actor('van',t,centre,pace(130,9.6)))
 }
 case '21': {
  const s=pace(345,0,[26.5,31,3.4],[31.7,36.7,7.1])
  const x=(_,m)=>shift(m,9.9,centre,345,360)
  return scene(position(t,x,s),actor('lead',t,centre,pace(27,12)),fixed('parked',9.9,362),fixed('door',9.9,337))
 }
 default: throw Error('Unknown road manoeuvre.')
 }
}
