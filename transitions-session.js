// A schedule layers operating assumptions over the existing road clock.
// No gallery recipe, fixed drive, or Workbench source is modified here.
import {itinerary,journeyChoices,entryStep} from './transitions-itinerary.js'
import {roadClock} from './transitions-motion.js'
import {defaults,evaluate} from './transitions-engine.js'
import {createRoad,createEventRoad,createJourneyRoad} from './transitions-road.js'
import {makeLiveDrive} from './wet-dwam-signals.js'
import {modes as templates,fit,estimate,resources} from './wet-dwam-model.js'

export const visibility={clear:800,cloudy:600,windy:500,rain:220,snow:120,fog:55}
export const presets={planned:'Fog ahead',commute:'Suburb to highway · AR',...journeyChoices,switch:'Driver chooses',fault:'Sudden sensor fault',
 managed:'System handles the stop',future:'Future concept',mixed:'Three scenes on one road'}
export const checkpoint=(t,mode=null,extra={})=>({t,mode,planned:false,weather:'',visibility:null,
 markings:'',mapped:true,workZone:'',sensor:'ok',emergency:false,...extra})
export function preset(key='planned'){
 if(Object.hasOwn(journeyChoices,key))return itinerary(key)
 const p={config:{...defaults(),lead:6,timeout:6},light:'day',road:'highway',
  clips:[{id:'doors',weather:'clear'}],gaps:[],cues:[checkpoint(0,'manual')]}
 if(key==='commute'){
  p.road='commute'
  p.highwayMode='conditional'
  p.config.arStyle='all'
  p.clips=[{id:'urban',weather:'clear'},{id:'passback',weather:'clear'},{id:'mist',weather:'fog'}]
  // Align the fog request with a whole signal second. This demonstration
  // then has a complete two-second window even for the fastest preset.
  p.gaps=[180,182]
 }else if(key==='mixed'){
  p.clips=[{id:'passback',weather:'clear'},{id:'bicycle',weather:'rain'},{id:'mist',weather:'fog'}]
  p.gaps=[140,180]
  p.cues.push(checkpoint(4,'pedal'),checkpoint(10,'combined'),checkpoint(16,'conditional'))
 }else if(key==='planned'){
  p.cues.push(checkpoint(5,'combined'),checkpoint(10,'conditional'),
   checkpoint(21,null,{weather:'fog',planned:true}),checkpoint(27,null,{planned:true,weather:'clear'}))
 }else if(key==='fault'){
  p.cues.push(checkpoint(4,'conditional'),checkpoint(13,null,{sensor:'fault'}),checkpoint(25))
 }else if(key==='managed'){
  p.cues.push(checkpoint(4,'automated'),checkpoint(18,null,{weather:'fog',planned:true}))
 }else if(key==='future'){
  p.cues.push(checkpoint(4,'future'),checkpoint(11,null,{weather:'fog'}),checkpoint(21,null,{weather:'fog',sensor:'fault'}))
 }
 return p
}
export const cueAt=(cues,t)=>cues.findLast(c=>c.t<=t)
export function routeFor(plan){
 if(plan.road==='journey')return createJourneyRoad(plan)
 if(plan.clips.length>1)return createEventRoad(plan.clips,plan.gaps,plan.road,plan.light)
 const {id,weather}=plan.clips[0],roads=new Map()
 const road=t=>{
  const key=cueAt(plan.cues,t)?.weather||weather
  if(!roads.has(key))roads.set(key,createRoad(id,key,plan.light))
  return roads.get(key)
 }
 return {duration:30,speedAt:t=>road(t).speedAt(t),environmentAt:t=>road(t).environmentAt(t),
  poseAt:(t,a)=>road(t).poseAt(t,a),draw:(canvas,t,a)=>road(t).draw(canvas,t,a),
  dispose:()=>roads.forEach(r=>r.dispose())}
}
const flag=(str,fallback)=>str===''?fallback:str==='yes'
export function compile(plan,road){
 const designed=plan.road==='journey'
 const steps=[],{config}=plan,cues=designed?[checkpoint(0)]:plan.cues
 if(!cues.length||cues[0].t!==0||cues.some((c,i)=>!Number.isInteger(c.t)||c.t>=road.duration||(i&&c.t<=cues[i-1].t)))
  throw Error('Start at 0 s. Give each change a later time within this drive.')
 // Detect categorical changes and speed-limit crossings on the shared
 // 100 ms scenario grid. Rendering and user commands retain their own times.
 let signature
 for(let i=0;i<Math.ceil(road.duration*10);i++){
  const t=i/10,c=cueAt(cues,t),r=road.environmentAt(t),speed=road.speedAt(t)
  const env={road:r.road,weather:r.weather,visibility:c.visibility??visibility[r.weather],speed,
   markings:flag(c.markings,r.markings==='clear'),workZone:flag(c.workZone,r.workZone),
   mapped:c.mapped,night:r.light==='night',sensor:c.sensor,emergency:c.emergency}
  if(designed){
   const leg=plan.clips[r.segment]
   env.sensor=leg.sensor
   env.manualOnly=leg.entry==='manual'
  }
  const key=JSON.stringify({...env,segment:r.segment,speed:speed>config.maxSpeed+1e-7,id:r.id})
  if(c.t===t||key!==signature){
   // Forecast authored changes only. Speed surprises are observed at crossing.
   const previous=steps.at(-1)
   const forecast=previous&&(previous.env.weather!==env.weather||previous.env.workZone!==env.workZone)
   // The highway request follows the road when the scene spacing changes.
   // A timed request authored at that same instant takes precedence.
   if(designed){
    const enter=previous?.segment!==r.segment
    steps.push({t,env,segment:r.segment,scene:r.id,
     planned:!!previous&&(env.sensor==='ok'&&(forecast||previous.env.road!==env.road||previous.env.manualOnly!==env.manualOnly)),
     ...(enter?entryStep(plan,r):{})})
   }else{
   const entry=t===road.highwayAt?(plan.highwayMode??'conditional'):null
   steps.push({t,mode:c.t===t&&c.mode?c.mode:entry,planned:c.t===t?c.planned:Boolean(forecast),env,scene:r.id})
   }
   signature=key
  }
 }
 return steps
}

// A repeatable fictional signal stream. The proxy is selected ONLY by the two
// actuators. Higher modes are outside the original four-condition design.
// Re-anchor at the first whole second after a switch and never bridge it.
export function signals(){
 const rows=Object.fromEntries(Object.keys(templates).map(k=>[k,makeLiveDrive(42,'D01',k)]))
 const model=fit(undefined,Object.values(rows)),cache=new Map()
 const template=state=>state.steering==='System'?(state.pedals==='System'?'NOP':'LKA'):(state.pedals==='System'?'ACC':'Manual')
 function at(state,t){
  const proxy=template(state)
  const row=rows[proxy],offset=Math.ceil(state.modeSince),dt=t-offset
  const pause=['braking','stopped'].includes(state.phase)
  const cycle=Math.max(0,Math.floor(dt/38)),base=offset+38*cycle
  const local=Math.max(0,t-base),end=Math.floor(local)
  const score={proxy:pause?null:proxy,V:null,head:null,upper:null,lower:null,motionEnd:null}
  if(!pause&&end>=2){
   const key=proxy+':'+end
   if(!cache.has(key))cache.set(key,estimate(row,end,model,6))
   const values=cache.get(key)
   for(const k of resources)score[k]=values[k]
   if(values.motionEnd!==null)score.motionEnd=base+values.motionEnd
  }
  return {row,local,score}
 }
 // Score the original two-second bins separately from the rolling display.
 // On the last bin of a cycle, use the end of the current row, before reset.
 at.block=(state,start,grid='mode')=>{
  const offset=Math.ceil(state.modeSince)
  const anchor=grid==='request'&&state.phase==='request'?Math.ceil(state.requestAt??NaN):offset
  const end=(start-offset)%38+2
  if(start<offset||start<anchor||(start-anchor)%2!==0||end>38||state.phase==='braking'||state.phase==='stopped')return null
  const proxy=template(state),key=proxy+':block:'+end
  if(!cache.has(key)){
   if(end%2){
    // An odd endpoint normally holds the previous physical estimate.
    // Rebase the same two source seconds in all four templates so the
    // visual and physical indicators both cover exactly this request bin.
    const conditions=model.conditions.map(row=>({...row,
     series:row.series.slice(end-2,end).map((s,t)=>({...s,t}))}))
    cache.set(key,estimate(conditions.find(row=>row.mode===proxy),2,{...model,conditions},2))
   }else cache.set(key,estimate(rows[proxy],end,model,2))
  }
  const r=cache.get(key)
  return {start,end:start+2,proxy,...Object.fromEntries(resources.map(k=>[k,r[k]]))}
 }
 return at
}

// A display-only replay retains the road recipe, control actions and display
// faults. Explicit style edits are muted in the no-AR condition. No answers or
// recorded measurements are copied into a hypothetical presentation.
export function displayReplay(session,policy,signalAt){
 if(!session.road.itinerary||!['authored','priority','none'].includes(policy)||signalAt.info?.().exportable===false)
  throw Error('Display replays require a simulated journey.')
 const track=drivingSession({...session.plan,policy},signalAt)
 track.inputs.push(...structuredClone(session.inputs.filter(i=>policy!=='none'||i.type!=='display')))
 return track
}
export function drivingSession(source,signalAt){
 const plan=structuredClone(source),road=routeFor(plan),steps=compile(plan,road)
 const config={...plan.config,speedAt:t=>road.speedAt(Math.min(t,road.duration))}
 // Matched previews share the same road, signal source and scenario clock.
 // Commands and reports are local to each timeline.
 function timeline(inputs=[],beliefs=[]){
  // Inputs are editable in place, including truncation after a seek.
  // Recompute physical motion only on edits, never per animation frame.
  let cached,key
  function clock(){
   const signature=JSON.stringify(inputs)
   if(!cached||signature!==key){
    cached=roadClock(road,steps,config,inputs)
    key=signature
   }
   return cached
  }
  const at=t=>road.distanceAt?clock().at(t):evaluate(config,steps,inputs,t)
  const duration=()=>road.distanceAt?clock().duration:road.duration
  const timeFor=time=>road.distanceAt?clock().timeFor(time):time
  // Simulate the remainder of a controlled stop even if the source clip ends.
  // Ease the road clock down under braking, hold it stationary at rest.
  function frame(t,s){
   if(road.distanceAt)return clock().frame(t)
   if(s.brakeStart==null)return Math.min(t,road.duration)
   const span=s.stopTime-s.brakeStart
   const dt=Math.max(0,Math.min(span,t-s.brakeStart))
   return Math.min(road.duration,s.brakeStart+(span?dt*(1-dt/(2*span)):0))
  }
  function limit(){
   if(road.distanceAt)return clock().limit
   const end=Math.max(road.duration,...inputs.filter(r=>!['display','fault'].includes(r.type)).map(r=>r.t))
   const s=at(end).state
   if(s.phase==='request')return at(s.deadline).state.stopTime??end
   return s.stopTime??end
  }
  function sample(t){
   const {state:s}=at(t),time=frame(t,s),r=road.environmentAt(time)
   const {mode,steering,pedals,monitoring,fallback,phase,odd,reason,speed}=s
   return {t,mode,steering,pedals,monitoring,fallback,phase,odd,reason,speed,road:r.road,arStyle:s.arStyle,scene:r.id,weather:r.weather,
    ...(road.distanceAt?{distance:road.distanceAt(time)}:{}),
    ...(road.itinerary?{segment:r.segment,arFault:s.arFault,...road.contextAt(time)}:{}),
    ...signalAt(s,t).score,roadTime:time}
  }
  function report(elapsed,grid='mode'){
   if(grid!=='mode'&&grid!=='request')throw Error('Unknown workload block grid.')
   const events=at(elapsed).events,blocks=[]
   if(road.distanceAt)for(const e of events){
    e.roadTime=frame(e.t,e)
    e.distance=road.distanceAt(e.roadTime)
   }
   if(signalAt.block){
    let i=0
    for(let start=0;start+2<=elapsed;start++){
     while(events[i+1]?.t<=start)i++
     const state=events[i],block=signalAt.block(state,start,grid)
     if(!block)continue
     // The request-aligned comparison also excludes a baseline bin that
     // straddles the request, even though both actuators stay unchanged.
     let j=i+1
     while(events[j]?.t<block.end&&events[j].modeSince===state.modeSince&&
      events[j].phase!=='braking'&&events[j].phase!=='stopped'&&
      (!signalAt.checkAR?.()||events[j].arSince===state.arSince)&&
      (grid==='mode'||events[j].phase===state.phase))j++
     if(!(events[j]?.t<block.end))blocks.push(block)
    }
   }
   const info=signalAt.info?.()
   return {...(info&&info.kind!=='demo'?{workloadSource:info}:{}),...(grid==='request'?{blockGrid:grid}:{}),plan,config:plan.config,steps,roadDuration:road.duration,inputs:inputs.filter(x=>x.t<=elapsed),
    ...(road.distanceAt?{effectiveSteps:clock().steps.filter(s=>s.t<=elapsed)}:{}),
    events,blocks,beliefs:beliefs.filter(b=>b.t<=elapsed),
    samples:Array.from({length:Math.floor(elapsed)+1},(_,t)=>sample(t)),elapsed}
  }
  return {plan,steps,road,at,inputs,beliefs,frame,sample,report,limit,duration,timeFor,
   ...(road.distanceAt?{speedAt:t=>clock().speedAt(Math.min(t,clock().duration))}:{})}
 }
 return {...timeline(),fork:commands=>timeline(structuredClone(commands)),dispose:()=>road.dispose()}
}
