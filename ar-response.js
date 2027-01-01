// Browser presentation is bounded by canvas submission and the next animation callback.
// Neither is a measured photon time. Scene seconds stop for questions. Browser time continues.
import {exposureFrame,exposureRule} from './ar-exposure.js'
import {items,driveOf,switches} from './ar-drive.js'
import {recipeID,setupFrom} from './ar-recipe.js'
import {policyLog} from './ar-policy-log.js'
import {clockStudy} from './ar-clock-study.js'
import {eventWeatherAt,weatherLabel,weatherPolicy} from './ar-event-weather.js'
import {conditionPatch} from './environment-weather.js'

const limitMs=2000
const round=v=>Math.round(v*1000)/1000
function immutable(x){
 if(x&&typeof x==='object'){for(const value of Object.values(x))immutable(value);Object.freeze(x)}
 return x
}
function eventFields(drive,leg){
 return {event_station_m:leg.station,event_trigger_s:leg.trigger,event_reference_m:drive.roadEvents[leg.index].station,
  ...(drive.weatherByEvent?{event_weather:leg.recipe.scene.weather}:{})}
}
// Targets describe the plan. Frame values below describe the simulated mix
// at the driver's position, including while crossing a section boundary.
export function weatherPlan(drive){
 if(!drive.weatherByEvent)return null
 return {...weatherPolicy,units:'Relative visual preset levels (0–100), simulated only.',
  targets:drive.legs.map(({station,recipe})=>({event_station_m:station,weather:recipe.scene.weather,values:conditionPatch(recipe.scene.weather)}))}
}
export const weatherLevels=['cloud','rain','fog','snow','wind']
export function weatherFields(state){
 return {weather:weatherLabel(state),weather_from:state.from,weather_to:state.to,weather_blend:state.blend,
  ...Object.fromEntries(weatherLevels.map(k=>[k+'_pct',state.values[k]]))}
}
// Reconstruct only submitted instants. Keep stored frame logs compact and
// unchanged, and don't mistake browser submissions for measured visibility.
export function frameRows(run){
 const {capture:c,recipe}=run
 const drive=recipe.scene?.journey?.weatherByEvent?driveOf(recipe):null
 return c.frames.map(row=>{
  const record=Object.fromEntries(c.columns.map((key,i)=>[key,row[i]]))
  if(drive){
   record.distance_m=drive.distanceAt(record.scene_s)
   Object.assign(record,weatherFields(eventWeatherAt(drive,record.distance_m)))
  }
  return record
 })
}
// Preserve the intended order and exact distances independently of how far
// the participant reached. Times here all share the continuous drive clock.
export function journeyTimeline(drive){
 const sections=[]
 for(const leg of drive.legs){
  const gap=drive.gaps[leg.index]
  sections.push({kind:'scenario',number:leg.index+1,scenario:leg.id,target:leg.recipe.opt.target,
   start_s:leg.start,end_s:leg.end,start_m:leg.metres,length_m:leg.length,
   ...(drive.sameRoad?{...eventFields(drive,leg),script_offset_s:null}:
    {script_offset_s:leg.drive.offset??0})})
  if(gap)sections.push({kind:'connector',number:leg.index+1,scenario:null,target:null,
   start_s:gap.start,end_s:gap.end,start_m:gap.metres,length_m:gap.length,script_offset_s:null})
 }
 return sections
}
export function freezeExperiment(run,task,display,build){
 const {id,participant,session,condition,started,assignment,recipe,practice}=run
 const setup=setupFrom(recipe),drive=driveOf(setup)
 const intervals=drive.journey?drive.intervals:Object.entries(drive.items).map(([id,item])=>({id,from_s:item.from,to_s:item.to,...switches(id,setup)}))
 const events=drive.sameRoad?drive.legs.map(l=>({scenario:l.id,...eventFields(drive,l)})):null
 return immutable(structuredClone({schema:'driverscope.ar.experiment/1',id,participant,session,condition,created:started,
  pilot:true,practice,allocation:assignment??null,plannedSeries:run.series??null,recipe,setupId:recipeID(recipe),display,build:build??null,
  script:{name:drive.name,offset_s:drive.offset??0,intervals,...(drive.journey?{journey:journeyTimeline(drive),duration_s:drive.duration}:{}),
   ...(events?{spacing:'events',event_gaps_m:recipe.scene.journey.gaps}:{}),
   ...(drive.weatherByEvent?{weather_plan:weatherPlan(drive)}:{}),
   meaning:events?'One simulated road. Gaps separate driver positions at scripted triggers. Objects may appear before or after their cue window, even in an adjacent section. Worksite visibility and possible worksite obstructions are unknown.':
    'Authored object intervals and switches. Visibility, motion onset and messages may differ.'},
  provenance:{world:'SIMULATED',detection:'SIMULATED',control:'SCRIPTED',answers:'Browser entries if submitted',
   gaze:'UNKNOWN',physicalDelivery:'UNKNOWN',vehicleInput:'NOT RECORDED'},
  exposure:exposureRule,task:{active:task.active,workload:task.workload,
   ...(events?{events}:{}),
   target:task.active?recipe.opt.target:null,input:task.active?'F key or Report button':null,
   definition:(drive.journey?'One report across the entire continuous drive. ':'')+'First submitted forward frame meeting instantaneous geometry criteria. Door starts at 5% opening. No persistence requirement. A freeze ends the response window.',
   responseWindowMs:limitMs,window:'[onset, onset + 2000 ms)',workloadScale:'Optional single item, 0 to 10 mental effort. No composite score.'},
  clocks:{script:events?'Continuous road seconds, clamped to 100 ms per frame, excludes pauses':'Clip seconds, clamped to 100 ms per frame, excludes pauses',
   browser:'Monotonic ms from Begin including pauses, excluding practice. Frame submission is a timing proxy.',
   wall:'UTC run creation only. No clock alignment to other devices.'}}))
}
export function displayInfo(){
 const coarse=matchMedia('(pointer:coarse)').matches
 return {viewport:[innerWidth,innerHeight],screen:[screen.width,screen.height],density:devicePixelRatio,
  raster:[1600,900],coarsePointer:coarse,use:coarse||innerWidth<1024?'Illustration only':'Desktop pilot · timing unvalidated'}
}
export function newCapture(){
 return {version:1,columns:['frame','scene_s','raf_ms','submitted_ms','next_raf_ms','interval_ms','clamped_ms','focused'],
  frames:[],events:[],inputs:[],decisions:[],onset:null,world:null,unknown:0,workload:null,windowEnd:null,
  lateIntervals:0,estimatedSkipped:0,referenceHz:60}
}
const lastEntries=new WeakMap()
function recordDecisions(log,scene,frame,submitted){
 // A connector has no cues. Close the preceding decisions even when
 // the next road uses the same object IDs and display settings.
 if(!scene.policy&&!(scene.section?.kind==='connector'&&lastEntries.get(log)?.size))return
 const last=lastEntries.get(log)??new Map()
 lastEntries.set(log,last)
 const removed=new Set(last.keys())
 const stamp={frame,scene_s:scene.t,submitted_ms:round(submitted),
  ...(scene.section?{section_kind:scene.section.kind,section_number:scene.section.number,scenario:scene.section.id}:{})}
 for(const o of scene.list){
  const ref=o.eventNumber?o.eventNumber+'/'+o.id:o.id
  removed.delete(ref)
  const d=o.decision
  const key=JSON.stringify([d?.action,d?.reason,d?.fusion,d?.source,d?.messageId,d?.staleAtDisplay,d?.effective,
   d?.zone,o.car,o.road,o.lockedTo,o.shown,o.cueLevel,o.cueText])
  if(last.get(ref)?.key===key)continue
  const identity={item:o.id,...(o.eventNumber?{item_event_number:o.eventNumber}:{})}
  last.set(ref,{key,identity})
  log.decisions.push({...stamp,...identity,
   present:o.road,local:o.car,shown:o.shown,cueTime:o.cueTime,...d})
 }
 for(const ref of removed){
  log.decisions.push({...stamp,...last.get(ref).identity,action:'end',reason:'Object left sample'})
  last.delete(ref)
 }
}
// Keep a compact frame ledger even for the questionnaire-only condition.
export function observeFrame(log,task,scene,is3D,{raf,submitted,delta,focused}){
 const frame=log.frames.length+1,scene_s=scene.t
 const clipped=Math.max(0,delta-100)
 log.frames.push([frame,scene_s,round(raf),round(submitted),null,round(delta),round(clipped),+focused])
 recordDecisions(log,scene,frame,submitted)
 if(delta>25){
  log.lateIntervals++
  log.estimatedSkipped+=Math.max(0,Math.round(delta*log.referenceHz/1000)-1)
 }
 if(!task.active)return
 const id=task.target,o=scene.list.find(o=>o.id===id&&o.road&&(id!=='door'||o.progress>=.05))
 if(!o)return
 // An object may first be visible in the previous event's section. Keep
 // its owner separate from the section of the road shown at submission.
 const source=task.events?.[o.eventNumber-1]
 const mark={frame,scene_s,submitted_ms:round(submitted),
  ...(source?{leg:o.eventNumber,...source,section_number:scene.section.number,distance_m:scene.distance}:
    scene.section?{leg:scene.section.number,scenario:scene.section.id}:{})}
 log.world??=mark
 if(log.onset)return
 const f=exposureFrame(scene,id,is3D)
 if(f.eligible===null)log.unknown++
 if(f.eligible===true)log.onset={...mark,visibleFraction:f.visibleFraction,angleDeg:f.angularSizeDeg,display:o.shown}
}
export function nextPaint(log,now){
 const row=log.frames.at(-1)
 if(row&&row[4]===null)row[4]=round(now)
}
export function logEvent(log,type,ms,detail=null){
 log.events.push({type,ms:round(ms),frame:log.frames.length,scene_s:log.frames.at(-1)?.[1]??null,detail})
 if(log.onset&&['freeze','end','interrupted'].includes(type))log.windowEnd??=round(ms)
}
export function reportInput(log,ms,method){
 const row=log.frames.at(-1)
 if(!row)return
 const t=round(ms),elapsed=log.onset?round(t-log.onset.submitted_ms):null
 const result=elapsed===null||elapsed<0?'before onset':log.windowEnd!==null||elapsed>=limitMs?'outside window':
  log.inputs.some(q=>q.result==='hit')?'repeat':'hit'
 log.inputs.push({method,frame:row[0],scene_s:row[1],browser_ms:t,latency_ms:elapsed,result})
}
export function responseStats(run){
 const log=run.capture,task=run.manifest?.task
 if(!log||!task)return null
 const hit=log.inputs.find(x=>x.result==='hit')
 const length=log.onset?(log.windowEnd??run.elapsedMs??log.frames.at(-1)?.[3]??0)-log.onset.submitted_ms:null
 const status=!task.active?'off':hit?'reported':log.onset?length>=limitMs?'missed':'censored':
  !run.finished?'incomplete':log.unknown?'unknown exposure':'no eligible onset'
 const flags=[]
 if(log.events.some(e=>e.type==='blur')||log.frames.some(r=>!r[7]))flags.push('focus loss')
 if(log.events.some(e=>e.type==='resize'))flags.push('display resized')
 if(log.frames.some(row=>row[6]>0))flags.push('motion clamped')
 if(log.unknown)flags.push('uncertain visibility')
 if(!run.finished)flags.push('partial run')
 const intervals=run.manifest.script?.intervals.filter(i=>i.id===task.target)
 const absent=intervals?.length&&intervals.every(i=>!i.road)
 return {status,rt_ms:hit?.latency_ms??null,unmatched:task.active?log.inputs.filter(q=>q.result==='before onset'||q.result==='outside window').length:null,
  false_inputs:task.active&&run.finished&&absent&&log.frames.length&&!log.world&&!flags.includes('focus loss')?log.inputs.length:null,
  repeats:log.inputs.filter(q=>q.result==='repeat').length,flags,workload:log.workload}
}
export function captureFields(run){
 const a=responseStats(run)
 if(!a)return {}
 const {capture:c,manifest:m}=run
 return {manifest_version:m.schema,build_sha256:m.build?.build,active_task:a.status,active_target:m.task.target,
  ...(m.script?.journey?{active_onset_leg:c.onset?.leg,active_onset_scenario:c.onset?.scenario}:{}),
  ...(m.script?.spacing==='events'?{active_onset_section:c.onset?.section_number,active_onset_distance_m:c.onset?.distance_m,
   active_event_station_m:c.onset?.event_station_m,active_event_trigger_s:c.onset?.event_trigger_s,
   active_event_reference_m:c.onset?.event_reference_m}:{}),
  first_world_frame_s:c.world?.scene_s,first_eligible_frame_s:c.onset?.scene_s,first_eligible_frame:c.onset?.frame,
  eligible_submission_ms:c.onset?.submitted_ms,active_rt_ms:a.rt_ms,unmatched_inputs:a.unmatched,absent_target_inputs:a.false_inputs,
  repeated_inputs:a.repeats,mental_effort_0_10:a.workload,late_intervals:c.lateIntervals,
  approx_skipped_at_60hz:c.estimatedSkipped,review_flags:a.flags.join(' | '),browser_inputs:JSON.stringify(c.inputs),
  interrupted_events:JSON.stringify(c.events)}
}
export function measurementPanel(run,download,toCSV){
 const a=responseStats(run),box=document.createElement('details')
 box.className='arMethod arMeasurement'
 const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;box.append(n);return n}
 if(!a){add('summary','Timing and reporting task · no instrument log');return box}
 const {capture:c,manifest:m}=run
 const active=m.task.active,name=items[m.task.target]?.name
 add('summary',(active?'Event report · '+a.status+(a.rt_ms!=null?' · '+Math.round(a.rt_ms)+' ms':''):'Run timing & protocol')+
  (a.flags.length?' · Review timing':''))
 if(active)add('p',name+' · '+(c.onset?'First eligible frame at '+c.onset.scene_s.toFixed(3)+' s. ':'No eligible frame logged. ')+
  a.unmatched+' outside the response window · '+a.repeats+' repeats.'+(a.false_inputs!=null?' Absent-target reports · '+a.false_inputs+'.':'')+' A press reports the event, without controlling the vehicle.')
 if(m.task.workload)add('p','Reported mental effort · '+(a.workload===null?'Not answered':a.workload+' / 10'))
 add('p',m.display.use+' · '+c.frames.length+' submitted frames · '+c.lateIntervals+' intervals over 25 ms · approximately '+c.estimatedSkipped+' skipped at an assumed 60 Hz.')
 if(m.script?.weather_plan)add('p','Frame timing includes the simulated weather at each submitted position. Levels are visual settings from 0 to 100%, not measurements.')
 if(a.flags.length)add('p','Check before analysis · '+a.flags.join(', ')).className='arFlag'
 add('p','Report time starts at canvas submission. A pause before the 2 s deadline can leave a trial incomplete. Screen timing was not measured. Question times are separate.')
 const buttons=add('div','')
 const btn=(name,suffix,body)=>{const b=document.createElement('button');b.textContent=name;b.onclick=()=>download('ar-'+run.id+suffix,body());buttons.append(b)}
 btn('Run manifest','-manifest.json',()=>JSON.stringify(m,null,2))
 btn('Frame timing','-frames.csv',()=>toCSV(frameRows(run)))
 buttons.lastChild.disabled=!c.frames.length
 btn('Input log','-inputs.json',()=>JSON.stringify({id:run.id,task:m.task,stats:a,...c,frames:undefined},null,2))
 if(c.frames.length){
  add('p','Adding eye or motion data? Open the device alignment file in Workbench. This clock includes pauses. Match independent timing markers before comparing streams.')
  btn('Device alignment','-clock.json',()=>JSON.stringify(clockStudy(run)))
 }
 if(m.recipe.opt.labs&&Number.isFinite(run.shownTime)){
  add('p','Cue decisions record changes on submitted frames. Workbench also includes a 10 Hz reconstruction. Physical delivery is unknown.')
  const changes=c.decisions??policyLog(setupFrom(m.recipe),run.shownTime)
  btn('Cue decisions','-policy.csv',()=>toCSV(changes.map(q=>({run_id:run.id,...q}))))
  buttons.lastChild.disabled=!changes.length
 }
 return box
}
