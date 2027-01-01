// Shared-road studies use one physical reference and one clock. Individual
// gallery movies retain their own maps in the legacy full-clip mode.
import {eventDefinition,roadPose} from './ar-event-actors.js'
import {handback,conceptKey} from './ar-concepts.js'
import {roadShape} from './ar-road-shape.js'
import {itineraryClock} from './ar-itinerary-clock.js'

const tenth=n=>Math.round(n*10)/10
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
// In metres from the driver at the trigger. This is also the distance to
// the crossing line, door car centre or barricade at that instant.
export const referenceDistance=12

// Reach every trigger exactly on a seekable 100 ms tick. Solve the cruise
// speed after rounding time, using the analytic integral of the two ramps.
// Constant acceleration on the ramps, coasting between them. A yield adds
// elapsed time at zero speed and never contributes any distance.
function segment(length,v0,v1){
 const goal=10,ramp=v=>Math.max(1,Math.abs(goal-v)/2)
 const a=ramp(v0),b=ramp(v1)
 const initial=Math.max((length+.5*((goal-v0)*a+(goal-v1)*b))/goal,a+b)
 // On short approaches the ramps meet at a lower speed.
 const duration=Math.ceil(initial*10)/10
 const cruise=(length-(v0*a+v1*b)/2)/(duration-(a+b)/2)
 function sample(t){
  if(t<=0)return [0,v0]
  if(t>=duration)return [length,v1]
  if(t<a){
   const v=v0+(cruise-v0)*t/a
   return [(v+v0)*t/2,v]
  }
  const left=duration-t
  if(left<b){
   const v=v1+(cruise-v1)*left/b
   return [length-(v+v1)*left/2,v]
  }
  return [(v0+cruise)*a/2+(t-a)*cruise,cruise]
 }
 return {duration,sample}
}

function clock(legs){
 let metres=0,time=0,speed=10
 const parts=[]
 function travel(length,to){
  const part=segment(length,speed,to)
  const end=tenth(time+part.duration)
  parts.push({...part,metres,time,end})
  time=end;metres+=length;speed=to
 }
 for(const l of legs){
  travel(l.station-metres,l.event.dwell?0:6)
  l.trigger=time
  time=tenth(time+l.event.dwell)
 }
 travel(54,10)
 const duration=time
 function sample(t){
  t=clamp(t,0,duration)
  const p=parts.find(q=>t<=q.end)
  const [d,v]=p.sample(t===p.end?p.duration:t-p.time)
  return {speed:v*3.6,distance:p.metres+d}
 }
 // First arrival, including at a station where the driver waits.
 function at(m){
  if(m<=0)return 0
  if(m>=metres)return duration
  let a=0,b=duration
  for(let n=0;n<36;n++){
   const t=(a+b)/2
   if(sample(t).distance<m)a=t
   else b=t
  }
  return tenth(b)
 }
 return {duration,at,sample}
}

function flagsFor(recipe,id){
 const flags=recipe.items[id],other=recipe.focus&&recipe.focus!==id
 const road=flags.road&&(!other||recipe.rest!=='gone')
 return {road,car:other?road&&flags.car:flags.car,driver:!other&&flags.car&&flags.driver}
}

export function eventRoad(spec,driveOf){
 const {clips,gaps}=spec
 let station=60
 const legs=clips.map(({scene:id,recipe},index)=>{
  if(index)station+=gaps[index-1]
  const source=driveOf(recipe),primary=Object.keys(source.items)[0]
  const event=eventDefinition(id,recipe,station+referenceDistance,Math.min(gaps[index-1]??62,gaps[index]??62),primary)
  return {id,index,recipe,source,station,event}
 })
 const {duration,at,sample}=spec.itinerary?itineraryClock(legs,spec.itinerary):clock(legs)
 const speedAt=t=>sample(t).speed,distanceAt=t=>sample(t).distance
 const last={},spans=[],items={}
 for(const leg of legs){
  const {index,id,station,recipe,source,trigger,event}=leg
  const start=index?legs[index-1].end:0
  const end=index===legs.length-1?duration:at(station+gaps[index]/2)
  const metres=distanceAt(start),length=distanceAt(end)-metres
  // Probe a moving hazard just after it starts, while still at the same
  // driver station. The trigger itself is never moved by probe placement.
  const preview=tenth(trigger-start+event.probe)
  const drive={name:source.name,items:source.items,preview,duration:tenth(end-start)}
  Object.assign(leg,{start,end,metres,length,drive,odometerAt:t=>distanceAt(start+t)-metres})
  for(const [key,item] of Object.entries(source.items)){
   const range=event.range(key)
   const from=Math.max(0,at(station-range.before),tenth(trigger-range.pre))
   const to=Math.min(duration,at(station+range.after),tenth(trigger+range.post))
   const span={leg,id:key,item,from,to,flags:flagsFor(recipe,key)}
   // The study protocol answers by object type. Never show two answerable
   // instances of the same type at once or carry the old marker into a new one.
   const prev=last[key]
   if(prev&&prev.to>=from){
    const cut=Math.min(tenth(to-.1),prev.leg.end)
    prev.to=Math.min(prev.to,cut)
    span.from=Math.max(from,tenth(prev.to+.1))
   }
   spans.push(span);last[key]=span
   if(!items[key])items[key]={...item,from:span.from,to}
   else items[key].to=to
  }
 }
 const intervals=spans.map(({leg,id,from,to,flags})=>({id,leg:leg.index+1,scenario:leg.id,from_s:from,to_s:to,...flags}))
 function locate(seconds){
  const t=clamp(seconds,0,duration)
  const leg=legs.find(l=>t<l.end)??legs.at(-1)
  return {t,leg,localTime:t-leg.start,...sample(t)}
 }
 function actors(t){
  const {distance,speed,leg:active}=locate(t)
  const visible=[]
  for(const {leg,id,item,from,to,flags} of spans){
   if(t<from||t>to||!(flags.road||flags.car))continue
   const dt=Math.round((t-leg.trigger)*1e9)/1e9
   const p=roadPose(leg,id,dt,distance,speed)
   // Keep longitudinal station separate from the tangent-plane depth
   // used for projection, especially on the approach to a bend.
   p.roadStation=distance+p.z
   if(shape){
    if(p.markX!=null){
     const panel=shape.relative(distance,p.markX,p.markZ)
     p.markX=panel.x;p.markZ=panel.z
    }
    const q=shape.relative(distance,p.x,p.z)
    p.x=q.x;p.z=q.z;p.yaw=(p.yaw??0)+q.yaw
   }
   const blocked=p.vanBlocked&&flagsFor(leg.recipe,'van').road
   if(!blocked)delete p.vanBlocked
   const priority=leg===active&&dt>=0&&dt<=leg.event.dwell+5
   if(!priority&&!flags.road)continue
   const o={id,eventNumber:leg.index+1,icon:item.icon,weight:item.weight??2,w:item.w,
    ...p,...flags,cueAllowed:flags.driver&&priority,scheduled:priority}
   if(blocked)o.car=o.driver=false
   // Objects can be seen before the event. The scheduled message and the
   // experimental response clock are distinct from physical visibility.
   if(!priority){o.level=1;o.words=undefined;o.driver=false}
   if(!o.level)o.level=1
   visible.push(o)
  }
  return visible
 }
 function authority(t){
  const {leg}=locate(t),mode=leg.recipe.opt.authority,dt=t-leg.trigger
  const key=conceptKey(leg.recipe.scene.caseId)
  if(handback[key])return {steering:dt<0?'System':'Driver',pedals:'Driver',
   message:dt>=0&&dt<3?'Driver steering':key==='takeover'&&dt<0&&dt>=-7?'Take over · '+Math.ceil(-dt)+' s':''}
  const on=mode==='accepted'&&dt>=0
  return {steering:on||mode==='combined'||mode==='steering'?'System':'Driver',
   pedals:on||mode==='combined'||mode==='pedal'?'System':'Driver',
   message:!['accepted','declined'].includes(mode)||dt< -1||dt>=4?'':dt<0?'Assist requested':on?'Assist active':'Assist unavailable · no change'}
 }
 const roadEvents=legs.map(({recipe,event:{id,station,kind,side,length}})=>{
  const turn=recipe.scene.event?.turn??(['concept-bend','carla-15'].includes(id)?'right':null)
  return {id,station,kind,side,length,...(turn?{turn}:{})}
 })
 const shape=roadShape(roadEvents)
 return {journey:true,sameRoad:true,...(spec.weatherByEvent?{weatherByEvent:true}:{}),name:'One road · '+legs.length+' events',duration,legs,gaps:[],intervals,items,roadEvents,
  preview:legs[0].drive.preview,locate,actors,authority,speedAt,distanceAt}
}
