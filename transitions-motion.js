// Physical clock for shared roads. Route time addresses the original gallery
// frames (including actor holds). Elapsed time owns inputs, timers and speeds.
// All trajectory integrals use metres, seconds and metres per second.
import {evaluate} from './transitions-engine.js'

const round=t=>Math.round(t*1e9)/1e9
const stopRate=3,restartRate=2.1
function original(road){
 return {
  duration:road.duration,frame:t=>Math.min(t,road.duration),timeFor:t=>t,
  speedAt:road.speedAt,stops:new Map(),ramps:[]
 }
}

// Constant acceleration has an analytic inverse. The mean-speed form
// remains well-conditioned for a nearly stationary start or long cruise.
function ramp(t,start,s,v,a,seconds){
 const end=round(t+seconds)
 const velocity=dt=>Math.max(0,v+a*dt)
 const station=dt=>s+dt*(v+velocity(dt))/2
 const elapsed=d=>2*Math.max(0,d-s)/(v+Math.sqrt(Math.max(0,v*v+2*a*(d-s)))||1)
 return {t,end,start,v,a,velocity,station,elapsed}
}

// Find the first matching velocity on the authored route *at the same
// station*. The rising ramp and target meet before the next mandatory
// stop. A route already braking a little harder may require a falling ramp.
function rejoin(road,t,start,s,v,until){
 const base=road.speedAt(start)/3.6
 if(Math.abs(base-v)<1e-8)return {t,end:t,start,join:start}
 const a=base>v?restartRate:-3.2
 let lo=start,hi=until
 const met=q=>(v*v+2*a*(road.distanceAt(q)-s)-(road.speedAt(q)/3.6)**2)*Math.sign(a)>=0
 // Search in source time so an authored hold cannot disappear. This
 // also handles a short final clip ending before the ramp reaches cruise.
 for(let end=start+.05;end<until;end+=.05){
  if(met(end)){hi=end;break}
  lo=end
 }
 if(met(hi))for(let i=0;i<48;i++){
  const mid=(lo+hi)/2
  if(met(mid))hi=mid
  else lo=mid
 }
 const join=hi,dt=ramp(t,start,s,v,a,0).elapsed(road.distanceAt(join))
 return {...ramp(t,start,s,v,a,dt),join}
}

function intervene(road,previous,brake,resume){
 const t=brake.t,start=previous.frame(t),s=road.distanceAt(start),v=brake.speed/3.6
 const hold=road.legs.find(l=>l.trigger>start&&road.speedAt(l.trigger)===0)
 const tail=road.tailSpeed?Math.max(0,start-road.duration)+v*v/(2*stopRate*road.tailSpeed):0
 const until=hold?.trigger??(road.duration+tail)
 const available=road.distanceAt(until)-s
 // Never jump across an authored stationary hazard or the end of the road.
 // If the source was already braking harder, meet that nearer stop and
 // export the necessary rate rather than silently discarding distance.
 const rate=available>0&&(hold||!tail)?Math.max(stopRate,v*v/(2*available)):stopRate
 const fall=ramp(t,start,s,v,-rate,v/rate)
 const stopTime=Math.max(t,fall.end),change=resume?.t
 const cut=Math.min(stopTime,change??Infinity),dt=Math.min(v/rate,cut-t)
 const distance=fall.station(dt)
 const pausedAt=dt===0?start:road.distanceAt(until)-distance<1e-8?until:road.timeAtDistance(distance,start,until)
 const speed=cut===stopTime?0:fall.velocity(dt)
 const back=resume&&pausedAt<road.duration&&rejoin(road,change,pausedAt,distance,speed,Math.min(until,road.duration))
 const duration=back?round(back.end+road.duration-back.join):change??stopTime
 const stops=new Map(previous.stops)
 stops.set(t,{stopTime,deceleration:rate,roadTime:start,distance:s})
 const ramps=previous.ramps.filter(r=>r.t<t).map(r=>({...r,end:Math.min(t,r.end)}))
 ramps.push({...fall,end:cut})
 if(back?.end>change)ramps.push(back)
 function frame(time){
  if(time<=t)return previous.frame(time)
  if(time<cut)return road.timeAtDistance(fall.station(time-t),start,pausedAt)
  if(!back||time<=change)return pausedAt
  if(time<back.end)return road.timeAtDistance(back.station(time-change),pausedAt,back.join)
  if(time>=duration)return road.duration
  return round(back.join+time-back.end)
 }
 function timeFor(source){
  if(source<=start)return previous.timeFor(source)
  if(source<=pausedAt)return source===pausedAt?cut:round(t+fall.elapsed(road.distanceAt(source)))
  if(!back)return null
  if(source<back.join)return round(change+back.elapsed(road.distanceAt(source)))
  return round(back.end+source-back.join)
 }
 function speedAt(time){
  time=Math.min(time,duration)
  if(time<=t)return previous.speedAt(time)
  if(time<cut)return fall.velocity(time-t)*3.6
  if(!back||time<=change)return speed*3.6
  if(time<=back.end&&back.end>change)return back.velocity(time-change)*3.6
  return road.speedAt(frame(time))
 }
 return {duration,frame,timeFor,speedAt,stops,ramps}
}

function reschedule(steps,motion,maxSpeed){
 const result=[]
 for(const step of steps){
  const t=motion.timeFor(step.t)
  if(t===null||t===result.at(-1)?.t)continue
  result.push({...step,t,env:{...step.env,speed:motion.speedAt(t)}})
 }
 // A speed boundary can also occur between the authored checkpoints.
 // No other limit, AR state or command is changed by a speed crossing.
 for(const {t,v,a,end} of motion.ramps){
  const at=round(t+(maxSpeed/3.6-v)/a+(a>0?1e-7:0))
  if(at<=t||at>=end||result.some(s=>s.t===at))continue
  const {env,segment,scene}=result.findLast(s=>s.t<at)
  result.push({t:at,env:{...env,speed:motion.speedAt(at)},segment,scene,planned:false})
  result.sort((x,y)=>x.t-y.t)
 }
 return result
}

// Resolve one new brake at a time. A later intervention can only change
// future stations. The preview, branches and exports share the solution.
export function roadClock(road,authored,config,inputs){
 let motion=original(road),steps=authored
 const forecasts=[]
 const last=inputs.reduce((end,i)=>['display','fault'].includes(i.type)?end:Math.max(end,i.t),0)
 for(;;){
  const params={...config,motion,forecasts,speedAt:motion.speedAt}
  const at=t=>evaluate(params,steps,inputs,t)
  const end=Math.max(motion.duration,last)
  let result=at(end)
  if(result.state.phase==='request')result=at(result.state.deadline)
  const brake=result.events.find(e=>e.type==='braking'&&!motion.stops.has(e.t))
  // A pending request can outlast a legacy through-drive that ends
  // at cruise speed. Coast until the response or brake, then finish.
  if(road.tailSpeed&&(brake?.t??end)>motion.duration){
   const base=motion,rate=base.speedAt(base.duration)/3.6/road.tailSpeed
   motion={...base,duration:brake?.t??end,frame:t=>t<=base.duration?base.frame(t):
    base.frame(base.duration)+(Math.min(t,brake?.t??end)-base.duration)*rate}
  }
  if(!brake||brake.t>=motion.duration&&!road.tailSpeed){
   const limit=result.state.stopTime??end
   // Snapping only exact authored checkpoints avoids a numerical inverse
   // placing an actor at 16.39999999996 in the previous scene at 16.4.
   const exact=new Map()
   if(motion.stops.size){
    const marks=road.legs.flatMap(l=>[l.start,l.trigger,l.end])
    for(const source of [...marks,...authored.map(s=>s.t)]){
     const t=motion.timeFor(source)
     if(t!==null)exact.set(t,source)
    }
   }
   return {...motion,frame:t=>exact.get(t)??motion.frame(t),at,steps,limit}
  }
  const resume=result.events.find(e=>e.type==='takeover'&&e.t>=brake.t&&['late','resume','override'].includes(e.trigger))
  forecasts.push({steps,through:brake.t})
  motion=intervene(road,motion,brake,resume)
  steps=reschedule(authored,motion,config.maxSpeed)
 }
}
