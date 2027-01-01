import {clipped,workZone} from './ar-window.js'
import {journeyDrive,journeySetup} from './ar-journey.js'
import {eventWeatherAt,weatherLabel} from './ar-event-weather.js'
export {journeySetup}
import {handback,conceptKey} from './ar-concepts.js'
import {trafficItems,trafficDrive} from './ar-traffic.js'
import {sequenceDrive,curvePosition} from './ar-sequence.js'
import {encounterDrive,extraItems} from './ar-encounters.js'
// One drive with everything in it. No drawing here, so every rule can be checked.
// Each item has three separate switches: in the road, noticed by the car, shown to the driver.
export const length=60
const mix=(a,b,t,t0,t1)=>a+(b-a)*Math.max(0,Math.min(1,(t-t0)/(t1-t0)))
const path=(t,points)=>{for(let i=1;i<points.length;i++)if(t<=points[i][0])return mix(points[i-1][1],points[i][1],t,points[i-1][0],points[i][0]);return points.at(-1)[1]}
const word=side=>side<0?'left':'right'
// One script gives a drive its own speed, timing and sides. Times are seconds from the start.
// sign: passes the sign. cross: stops for the person. pass: overtakes the cyclist.
function drive(name,{speed,sign,lead,motorbike:moto,cyclist,person,ambulance}){
 const speedAt=t=>path(t,speed),table=[0]
 for(let i=1;i<=length*20;i++)table[i]=table[i-1]+speedAt((i-.5)/20)/3.6/20
 function distanceAt(t){
  if(t<0)return t*speedAt(0)/3.6
  if(t>length)return table.at(-1)+(t-length)*speedAt(length)/3.6
  const q=t*20,i=Math.min(Math.floor(q),length*20-1)
  return table[i]+(table[i+1]-table[i])*(q-i)
 }
 // z is metres ahead. A negative z is behind the car.
 const all={
  lead:lead&&{name:'Car ahead',icon:'car',from:2,to:17,w:1.8,weight:2,at:t=>({x:0,z:path(t,[[2,45],[9,20],[12,22],[17,60]])}),
   judge:(p,v)=>{const gap=p.z/(v/3.6);return gap<2?[2,'Gap '+gap.toFixed(1)+' s']:[1]}},
  limit:sign&&{name:'Speed limit ahead',icon:'limit',from:Math.max(0,sign-7),to:sign,w:.9,weight:1,at:t=>({x:4.6,z:distanceAt(sign)-distanceAt(t)}),
   judge:p=>p.z<62?[2,'Limit 30 ahead']:[1]},
  motorbike:moto&&{name:'Motorbike from behind',icon:'moto',from:moto.path[0][0],to:moto.path.at(-1)[0],w:.8,weight:3,at:t=>({x:3.4*moto.side,z:path(t,moto.path)}),
   judge:p=>p.z>-20&&p.z<moto.near?[2,'Motorbike on '+word(moto.side)]:[1]},
  cyclist:cyclist&&{name:'Cyclist',icon:'bike',from:cyclist.from,to:cyclist.to,w:.7,weight:4,at:t=>({x:2.7*cyclist.side,z:(cyclist.pass-t)*3.83}),
   judge:p=>p.z<26&&p.z>-4?[2,'Cyclist · leave room']:[1]},
  person:person&&{name:'Person crossing',icon:'person',from:person.cross-6,to:person.to,w:.65,weight:6,
   at:t=>{const walked=Math.max(0,t-person.cross+5);return {x:person.side*(5.5-walked*1.1),z:distanceAt(person.cross)+9-distanceAt(t),walked,flip:person.side<0}},
   judge:(p,v)=>{const x=p.x*person.side,on=word(person.side);return x<-2.4?[1]:v<3?[2,'Wait']:x<4.8?[3,'Brake · person '+on]:[2,'Person on '+on]}},
  ambulance:ambulance&&{name:'Ambulance from behind',icon:'siren',from:ambulance.start,to:ambulance.start+11,w:2,weight:5,
   at:t=>({x:3.4*ambulance.side,z:path(t-ambulance.start,[[0,-60],[6,-8],[11,35]])}),
   judge:p=>p.z<ambulance.near?[2,'Ambulance · give way']:[1]}
 }
 return {name,speedAt,distanceAt,sign:sign??Infinity,items:Object.fromEntries(Object.entries(all).filter(([,o])=>o))}
}
const slowFor=cross=>[[cross-4,30],[cross,0],[cross+5,0],[cross+8,30]]
const speeds=(sign,cross)=>[[0,50],[sign-3,50],[sign,30],...(cross?slowFor(cross):[]),[60,30]]
const overtake=start=>[[start,-35],[start+7,-8],[start+14,35]]
const bicycle=(pass,side)=>({pass,side,from:pass-9,to:pass+3})
// Drive 0 is the demonstration. Drives A to D are the study: different orders, sides and roles.
// Drive 5 is the practice clip. Its car ahead never appears in A to D.
export const drives=[
 drive('Demo',{speed:speeds(21,42),sign:21,lead:true,motorbike:{path:[[12,-40],[22,-8],[30,30]],side:-1,near:6},
  cyclist:{pass:31,side:1,from:22,to:36},person:{cross:42,side:1,to:48},ambulance:{start:48,side:-1,near:8}}),
 drive('A',{speed:speeds(10,42),sign:10,motorbike:{path:overtake(9),side:-1,near:16},cyclist:bicycle(24,1),
  person:{cross:42,side:1,to:48},ambulance:{start:48,side:-1,near:20}}),
 drive('B',{speed:speeds(6,33),sign:6,cyclist:bicycle(17,-1),ambulance:{start:22,side:-1,near:20},
  person:{cross:33,side:1,to:39},motorbike:{path:overtake(40),side:1,near:16}}),
 // Nobody is really crossing in C, so its driver has no reason to stop.
 drive('C',{speed:speeds(7),sign:7,person:{cross:16,side:-1,to:17},ambulance:{start:20,side:-1,near:20},
  motorbike:{path:overtake(40),side:1,near:16},cyclist:bicycle(55,-1)}),
 drive('D',{speed:speeds(5,36),sign:5,cyclist:bicycle(22,1),ambulance:{start:25,side:1,near:20},
  person:{cross:36,side:-1,to:42},motorbike:{path:overtake(44),side:-1,near:16}}),
 drive('Practice',{speed:[[0,50],[60,50]],lead:true})
]
export const practiceDrive=5
// Older town-60 links shifted the approach and departure independently,
// interpolating only at standstill. Keep their clocks separate from A–D.
// The editor uses elapsed times. Replay tests visibility on the original
// scene clock so the first and last frame of each item stay unchanged.
const legacyDrives=[null,...[[1.6,-.7],[-1.3,.8],[.8,-1.4]].map(([a,b],i)=>{
 const demo=drives[0]
 const clockAt=t=>t<=42+a?t-a:t>=47+b?t-b:mix(42,47,t,42+a,47+b)
 const elapsed=t=>t<=42?t+a:t>=47?t+b:mix(42+a,47+b,t,42,47)
 return {name:'Demo · legacy '+(i+1),clockAt,sign:elapsed(demo.sign),
  speedAt:t=>demo.speedAt(clockAt(t)),distanceAt:t=>demo.distanceAt(clockAt(t)),
  items:Object.fromEntries(Object.entries(demo.items).map(([id,o])=>
   [id,{...o,from:elapsed(o.from),to:elapsed(o.to),at:t=>o.at(clockAt(t))}]))}
})]
export function driveOf(setup){
 const scene=setup?.scene
 if(scene?.journey)return journeyDrive(scene.journey,driveOf)
 if(scene?.caseId)return clipped(trafficDrive(scene.caseId,items),scene)
 if(scene?.works&&scene.seconds)return clipped(workZone(scene),scene)
 if(scene?.sequence)return sequenceDrive(scene.sequence)
 if(scene?.event&&!setup.opt?.variant)return clipped(encounterDrive(scene.event,drive,items),scene)
 return setup?.legacyVariant&&setup.opt?.variant===0?legacyDrives[setup.legacyVariant]:drives[setup?.opt?.variant??0]
}
export const durationOf=setup=>driveOf(setup).duration??length
// Include the exact trigger frame even when the browser skips over it.
// Manual seeking remains unrestricted. Stops take precedence when earlier.
export function advanceTime(setup,t,next){
 if(setup.scene?.journey?.spacing!=='events')return next
 return driveOf(setup).legs.find(l=>t<l.trigger&&next>=l.trigger)?.trigger??next
}
export const {speedAt,distanceAt}=drives[0]
export const items={...drives[0].items,...extraItems,...trafficItems}
export const styles={none:'No AR',line:'Line only',quiet:'Line + one marker',all:'Line + all markers'}
export const fresh=()=>({style:'quiet',focus:null,rest:'gone',items:Object.fromEntries(Object.keys(drives[0].items).map(id=>[id,{road:true,car:true,driver:true}]))})
// What the driver can be told depends on what the car noticed.
export function switches(id,setup){
 const s=setup.items[id],out=setup.focus&&setup.focus!==id
 if(out)return setup.rest==='gone'?{road:false,car:false,driver:false}:{road:s.road,car:s.car&&s.road,driver:false}
 return {road:s.road,car:s.car,driver:s.car&&s.driver}
}
export const outcome=s=>s.road?(!s.car?'Car misses it':!s.driver?'Car knows, driver is not told':'Works'):s.car?(s.driver?'False alarm':'Hidden false alarm'):'Not in this drive'
export function around(t,setup){
 if(setup.scene?.journey){
  const drive=driveOf(setup)
  if(drive.sameRoad)return drive.actors(t)
  const {gap,leg,localTime}=drive.locate(t)
  return gap?[]:around(localTime,journeySetup(setup,leg))
 }
 const drive=driveOf(setup),{items,speedAt}=drive.clockAt?drives[0]:drive
 t=drive.clockAt?.(t)??t
 const v=speedAt(t)
 const curve=setup.scene?.approach&&curvePosition(setup.scene,drive.distanceAt(t))
 return Object.entries(items).filter(([,o])=>t>=o.from&&t<=o.to).map(([id,o])=>{
  const p=o.at(t),[level,words]=o.judge(p,v),flags=switches(id,setup)
  if(p.vanBlocked){
   if(flags.road&&switches('van',setup).road)flags.car=flags.driver=false
   else delete p.vanBlocked
  }
  if(curve){
   if(p.markX!=null){
    const edge=curve.place(p.markX,p.markZ)
    p.markX=edge.x;p.markZ=edge.z
   }
   Object.assign(p,curve.place(p.x,p.z))
  }
  return {id,...p,level,words,w:o.w,icon:o.icon,weight:o.weight,...flags}
 }).filter(o=>o.road||o.car)
}
// One thing gets the marker and the words. A tie does not make it flicker: it holds for 1.5 seconds.
export const hold=1.5
export function plan(setup){
 const drive=driveOf(setup)
 if(drive.journey&&!drive.sameRoad)return {legs:drive.legs.map(leg=>plan(journeySetup(setup,leg)))}
 const steps=[];let now=null,since=0
 for(let i=0;i<=Math.round((drive.sameRoad?drive.duration:length)*10);i++){
  const t=i/10,told=around(t,setup).filter(o=>o.driver&&o.level>1).sort((a,b)=>b.level-a.level||b.weight-a.weight),best=told[0],kept=told.find(o=>o.id===now)
  if(!kept||best.level>kept.level||(best.id!==now&&t-since>=hold)){if((best?.id??null)!==now){now=best?.id??null;since=t}}
  steps[i]=now
 }
 return steps
}
export function moment(t,setup,steps=plan(setup)){
 if(setup.scene?.journey&&!driveOf(setup).sameRoad){
  const {gap,leg,localTime,distance,speed}=driveOf(setup).locate(t)
  const frame=moment(localTime,journeySetup(setup,leg),steps.legs[leg.index])
  return {...frame,t,distance,speed:Math.round(speed),...(gap?{list:[],told:[],main:null}:{})}
 }
 const list=around(t,setup),told=list.filter(o=>o.driver),main=told.find(o=>o.id===steps[Math.min(steps.length-1,Math.floor(t*10+1e-6))])??null
 if(setup.scene?.journey){
  const drive=driveOf(setup),{distance,speed,leg,localTime}=drive.locate(t)
  const limit=drive.intervals.some(o=>o.id==='limit'&&o.road&&o.driver&&distance>=drive.roadEvents[o.leg-1].station)?30:50
  const {route,light,weather,cockpit}=setup.scene
  const scene={route,light,weather,cockpit,roadEvents:drive.roadEvents}
  if(drive.weatherByEvent){
   scene.weatherState=eventWeatherAt(drive,distance)
   scene.weather=weatherLabel(scene.weatherState)
  }
  const section={kind:'scenario',sameRoad:true,number:leg.index+1,id:leg.id,localTime,start:leg.start,
   gap:setup.scene.journey.gaps[leg.index-1]??0,station:leg.station,trigger:leg.trigger,
   target:leg.recipe.opt.target,scene,authority:leg.recipe.opt.authority}
  return {t,distance,speed:Math.round(speed),list,told,main,limit,section,roadTime:t,roadDistance:distance,sceneTime:t}
 }
 // The limit beside the speed is always on. Testing another item alone must not make it wrong.
 const limit=setup.items.limit,sign=limit.road?limit.car&&limit.driver:false
 const {speedAt,distanceAt,sign:passes,clockAt,pose,offset=0}=driveOf(setup)
 const sceneTime=clockAt?.(t)??(t+offset),passed=sceneTime>=(clockAt?drives[0].sign:passes)
 return {t,sceneTime,...(pose?{ego:pose(t)}:{}),speed:Math.round(speedAt(t)),distance:distanceAt(t),list,told,main,limit:passed&&sign?30:50}
}

// These are scenario roles. No pedal, wheel, or human control was measured.
export const controlCases={manual:'Driver on both axes',steering:'Steering support',pedal:'Pedal support',combined:'Combined support',accepted:'Assist accepted at 24 s',declined:'Assist declined at 24 s'}
export function authorityAt(t,setup){
 if(setup.scene?.journey){
  const drive=driveOf(setup)
  if(drive.sameRoad)return drive.authority(t)
  const {leg,localTime,gap}=drive.locate(t)
  const axes=authorityAt(localTime,journeySetup(setup,leg))
  return gap?{...axes,message:''}:axes
 }
 const key=conceptKey(setup.scene?.caseId)
 if(handback[key]){
  const elapsed=t+(driveOf(setup).offset??0)-handback[key]
  return {steering:elapsed<0?'System':'Driver',pedals:'Driver',
   message:elapsed>=0&&elapsed<3?'Driver steering':key==='takeover'&&elapsed<0&&elapsed>=-7?'Take over · '+Math.ceil(-elapsed)+' s':''}
 }
 const mode=setup.opt?.authority??'manual',clock=driveOf(setup).clockAt?.(t)??t
 const request=mode==='accepted'||mode==='declined'
 const on=mode==='accepted'&&clock>=24
 return {steering:mode==='steering'||mode==='combined'||on?'System':'Driver',
  pedals:mode==='pedal'||mode==='combined'||on?'System':'Driver',
  message:request&&clock>=23&&clock<28?(clock<24?'Assist requested':on?'Assist active':'Assist unavailable · no change'):''}
}
