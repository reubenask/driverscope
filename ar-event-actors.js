// Road-relative adaptations of gallery conflicts. The camera stays in one
// through lane. Turning clips contribute the conflict at the approach, never
// a turn arrow pointing through the shoulder. All positions are metres.
import {encounters,lane} from './ar-encounters.js'
import {conceptKey} from './ar-concepts.js'
import {cardById} from './ar-catalogue.js'

const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const ease=x=>{const u=clamp(x);return u*u*(3-2*u)}
const radians=Math.PI
const works=['construction','carla-12','carla-12a','backlog','concept-takeover']
export const isWorkZone=id=>works.includes(id)
const ramps=['merge','carla-07','carla-08','exit','carla-10','concept-exit']
const doorways=['doors','carla-13']
const transverse=['carla-03','carla-04','carla-05','concept-sudden','concept-siren']
const bikeCrossings=['bicycle','carla-06','carla-19','concept-right']
const occluded=['leftwalk','carla-18','concept-hidden']
const onLeft=['leftwalk','concept-pillar','concept-several','turnback','carla-19']
const stationary=['door','parked','queue','debris','roadworks','limit','overhead','breakdown']
const sceneWords={
 'concept-night':'Pedestrian ahead','concept-bend':'Bend warning · slow down','concept-limit':'Limit 30 ahead',
 'concept-left':'Give way · oncoming car','concept-right':'Cyclist on your right','concept-change':'Check left mirror',
 'concept-redlight':'Stop · red light','concept-crossing':'Crossing ahead','concept-lost':'Lane assist stopped',
 'concept-siren':'Ambulance crossing','concept-exit':'Exit on right','concept-ghost':'Follow the blue guide',
 'concept-drift':'Lane departure warning','concept-takeover':'Roadworks ahead','concept-several':'Person from left',
 'concept-limits':'Cannot see behind van','concept-gaze':'Look right','concept-unsure':'Possible pedestrian',
 'concept-next':'Person may cross','concept-hidden':'Child behind van','concept-pillar':'Person on your left',
 'concept-score':'Person crossing','concept-hazard':'Person crossing','concept-film':'Person crossing',
 'concept-sudden':'Car pulling out','concept-parking':'Space on your right','concept-follow':'Closing gap',
 'concept-cruise':'Car ahead','merge':'Merging from right','exit':'Car exiting right','stack':'Interchange ahead',
 'construction':'Roadworks ahead','breakdown':'Stopped car ahead','carla-17':'Debris in adjacent lane',
 'carla-01':'Drift and recovery','carla-15':'Oncoming traffic','carla-21':'Passing traffic',
 'carla-12':'Lane closed · passing traffic','carla-12a':'Lane closed · oncoming traffic'
}
export function eventDefinition(id,recipe,station,gap,target){
 const original=recipe.scene.event
 const side=original?.side??recipe.scene.works?.side??(onLeft.includes(id)?'left':'right')
 const walks=!!recipe.items.person&&target==='person'&&id!=='shoulder'
 const crosses=walks||bikeCrossings.includes(id)||!!encounters[id]?.rate
 const kind=isWorkZone(id)?'works':ramps.includes(id)?(ramps.indexOf(id)<3?'merge':'exit'):
  id==='stack'?'stack':crosses||transverse.includes(id)||['carla-02','concept-left','concept-crossing','concept-redlight'].includes(id)?'crossing':'other'
 const rate=encounters[id]?.rate??(bikeCrossings.includes(id)?4.4:1.32)
 const dir=side==='left'?-1:1
 const door=doorways.includes(id)
 const dwell=crosses?Math.ceil((occluded.includes(id)?8.5:5.5)/rate*10)/10:
  door?3.8:id==='concept-redlight'?4:transverse.includes(id)?(id==='concept-siren'?5:3):0
 const probe=crosses?Math.min(dwell-.3,Math.round((occluded.includes(id)?4.5:1.7)/rate*10)/10):door?1.1:dwell?1:0
 // Static scenery can be seen on the approach and again in the mirror.
 // Dynamic traffic is bounded in time to avoid importing the start/end
 // of a different clip (or the far side of an unrelated junction).
 function range(key){
  const fixed=stationary.includes(key)||key==='van'&&(occluded.includes(id)||['concept-parking','concept-limits','carla-09'].includes(id))
  if(fixed)return {before:145,after:88,pre:Infinity,post:Infinity}
  if(crosses)return {before:80,after:55,pre:12,post:dwell+12}
  if(transverse.includes(id))return {before:60,after:28,pre:3,post:dwell+2}
  return {before:65,after:55,pre:7,post:7}
 }
 return {id,kind,station,side,dir,rate,crosses,dwell,probe,range,target,
  length:kind==='works'?Math.min(50,gap-12):0}
}

function panel(x,z,t){
 const progress=clamp(Math.min(t/.8,(3.45-t)/.95))
 const a=1.24*ease(progress)
 return {x,z,progress,traffic:true,...(progress?{markX:x-.904-1.28*Math.sin(a),markZ:z+1.06-1.28*Math.cos(a)}:{})}
}

function crossing(e,key,t,z){
 const second=key==='otherWalker',dir=second?1:e.dir,hidden=occluded.includes(e.id)
 const near=dir>0?6.85:18.25,edge=hidden?5.2:2.2
 const rate=second?1.15:e.rate
 const dt=second?t-.4:t
 // The approach ends at the lane edge on the trigger. The walker then
 // enters the lane and the observer waits for the conflict to clear.
 const returns=e.id==='turnback'&&dt>1.6
 const elapsed=returns?3.2-dt:dt
 const offset=clamp(edge-rate*elapsed,near-25.1,near)
 const x=dir*offset,walked=near-offset
 const child=e.id==='concept-hidden',bike=key==='cyclist'
 const label=key==='dog'?'Dog':key==='deer'?'Deer':bike?'Cyclist':'Pedestrian'
 const vanBlocked=hidden&&!child&&offset>3.7
 return {x,z:z+(second?2:0),walked,flip:returns?dir>0:dir<0,scale:child?.76:1,crossing:true,
  ...(vanBlocked?{vanBlocked:true}:{}),level:offset< -3||returns&&offset>2.4?1:3,
  words:returns?'Pedestrian turning back':second?'Person from right':sceneWords[e.id]??label+' crossing'}
}

function traffic(leg,key,t,d,v){
 const {id,event:e}=leg,{station,dir,kind}=e,z=station-d
 const ref=e.target===key
 const words=sceneWords[id]??cardById[id].detail
 const fixed=(x,dz=0)=>({x,z:z+dz})
 const along=(x,headway=12,rate=3)=>({x,z:headway+rate*t})
 const passing=(x,reverse=false)=>({x,z:12+(reverse?-14:8)*t,yaw:reverse?radians:0})
 if(key==='roadworks')return {...fixed(dir*3.6),site:true,level:z>0?2:1,words}
 if(key==='breakdown')return {...fixed(dir*3.6),level:z>0?2:1,words}
 if(key==='limit')return {...fixed(5.32),level:z>0?2:1,words}
 if(key==='overhead')return {...fixed(.2,10),progress:t<3.3?0:1,traffic:true,level:t<3.3?3:1,words}
 if(key==='door'&&doorways.includes(id)){
  const p=panel(2.43,z,t)
  return {...p,level:t>=0&&t<3.45?3:1,words:'Door opening'}
 }
 if(id==='doors')return fixed(2.43,key==='queue'?6:-6.6)
 if(e.crosses&&['person','otherWalker','cyclist','dog','deer'].includes(key)){
  if(id==='concept-several'&&key==='cyclist')return {x:1.2,z:z+10+4.8*t,walked:100+4.8*t,level:2,words:'Cyclist ahead'}
  return crossing(e,key,t,z)
 }
 if(key==='van'&&occluded.includes(id))return fixed(dir*3.6,-5)
 if(key==='queue')return fixed(3.6,id==='carla-09'?8:0)
 if(key==='parked'||key==='door')return fixed(id==='carla-21'?-3.6:3.6,
  key==='door'?-8:id==='concept-parking'?-6:ref?0:7)
 if(key==='debris')return fixed(id==='carla-15'?-7.9:3.6,id==='carla-16'?11:0)
 if(transverse.includes(id)){
  const dir=['carla-03','concept-siren'].includes(id)?-1:1
  const x=dir*(5.5-6*(t-(key==='responseCar'?2:0)))
  return {x:clamp(x,-22,13),z,yaw:dir*radians/2,traffic:true,level:Math.abs(x)<12?3:1,words}
 }
 if(key==='brake'){
  // A short, visible brake pulse, followed by a recovery. The lead car
  // never passes backwards through the driver while yielding.
  const gap=12+Math.max(0,-t)*1.4-Math.min(3,Math.max(0,t)*1.5)+Math.max(0,t-2)*3
  return {x:0,z:gap,traffic:true,progress:t>=0&&t<2?1:0,level:t<3?3:1,
   words:id==='concept-follow'?'Gap '+(v>2?(3.6*gap/v).toFixed(1)+' s':'at rest'):words}
 }
 if(key==='van'){
  if(id==='concept-limits')return {...fixed(3.6),level:2,words}
  if(id==='concept-parking')return fixed(3.6,11)
  if(id==='carla-09')return fixed(3.6,-7)
  if(id==='mist')return along(0,26,1)
  if(id==='hiddenqueue')return {...along(3.6-3.6*ease((t+2)/2),20,2),yaw:0}
  if(id==='filtering')return along(3.8,5,1)
  if(id==='rolling')return along(0,14,-.7)
  if(id==='headlights')return passing(-11.5,true)
  if(id==='carla-19a')return along(-3.6,18,3)
  return passing(['carla-12a','carla-14a'].includes(id)?-7.9:-3.6,['carla-12a','carla-14a'].includes(id))
 }
 if(key==='ambulance')return {...passing(-3.6),level:3,words}
 if(key==='motorbike')return {...passing(2),level:2,words}
 if(key==='cyclist')return {...along(id==='cycleout'?2.9-1.3*ease((t+2)/2):2.5,12,-3),walked:85+4*t,level:2,words}
 if(key==='person')return {...fixed(4.8,-1.1*t),walked:15+1.1*t,yaw:radians/2,level:2,words}
 if(kind==='merge'||kind==='exit'){
  const exit=kind==='exit',s=8*t,u=(s+10)/20
  const x=3.6+3.6*(exit?ease(u):1-ease(u))
  const slope=(exit?1:-1)*3.6*6*clamp(u)*(1-clamp(u))/20
  return {x,z:z+s,yaw:-Math.atan(slope),level:2,words}
 }
 if(['carla-02','concept-left','carla-15','headlights'].includes(id))
  return {x:id==='carla-15'?-7.9+1.7*ease(1-Math.abs(t)/2):-7.9,z:26-14*t,yaw:radians,level:2,words}
 if(id==='carla-21')return {...passing(-3.6),level:2,words}
 if(id==='concept-crossing')return {...along(-3.6),level:2,words}
 if(id==='carla-09'||id==='carla-20'||id==='passback'){
  const start=id==='passback'?-3.6:3.6
  return {x:start*(1-ease((t+1.5)/3)),z:12+Math.max(t,0)*4,yaw:Math.sign(start)*.19*Math.max(0,1-(t/1.5)**2),level:2,words}
 }
 const drift=['carla-01','concept-drift'].includes(id)
 const x=drift?-3.6+1.55*ease(1-Math.abs(t)/2):id==='rolling'?-3.6:0
 return {x,z:12+Math.abs(t)*(id==='concept-cruise'?0:1.55),level:2,words}
}

export function roadPose(leg,key,t,distance,speed){
 const p=traffic(leg,key,t,distance,speed)
 const primary=key===leg.event.target
 if(primary&&p.level===undefined){
  p.level=p.z>0?2:1;p.words=sceneWords[leg.id]??cardById[leg.id].detail
 }
 if(p.z< -4||p.z>70)p.level=1
 const concept=conceptKey(leg.id)
 if(concept&&primary){
  p.phase=30+t
  // Match optional graphics to road-relative fixtures. Junction arrows
  // and curved lane guidance belong to the original map only.
  if(!['bend','left','right','redlight','exit'].includes(concept)){
   p.concept=concept
   p.cuePose={x:lane,s:concept==='crossing'?300.5-p.z:concept==='parking'?278-p.z-4:0,h:0}
  }
 }
 return p
}
