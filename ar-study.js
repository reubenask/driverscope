// Compares three things at each stop: what was in the road, what the car noticed, and what the person said.
import {driveOf,durationOf,items,plan,switches,journeySetup} from './ar-drive.js'
import {exposureRule,probeExposure} from './ar-exposure.js'
import {captureFields,journeyTimeline,weatherFields,weatherPlan} from './ar-response.js'
import {eventWeatherAt} from './ar-event-weather.js'
import {lineX,presentation,width} from './ar-presentation.js'
import {recipeID,setupFrom} from './ar-recipe.js'
export const kinds={person:'Person',bike:'Cyclist',moto:'Motorbike',car:'Car',door:'Open car door',siren:'Ambulance',limit:'Speed sign',dog:'Dog',deer:'Deer',queue:'Queue',van:'Van',debris:'Debris',barrier:'Barricade',signal:'Traffic light',other:'Something else'}
export const places=[['back-left','Beside or behind, left',.09],['left','Ahead, left',.33],['ahead','Straight ahead',.5],['right','Ahead, right',.67],['back-right','Beside or behind, right',.91]]
export const next=['Keep going','Slow down','Brake now','Move over','Not sure']
export const yesNo=['Yes','No','Unsure']
export const placeOf=x=>!Number.isFinite(x)||x<0||x>1?'':x<.135?'back-left':x<.46?'left':x<=.54?'ahead':x<=.865?'right':'back-right'

// What was really there when the drive stopped.
const asTruth=s=>s.list.map(o=>({...o,kind:o.id==='door'&&o.progress>=.05?'door':o.icon,worldX:o.x,x:Math.round(lineX(o,width)/width*1000)/1000}))
export function truth(recipe,t){
 return asTruth(presentation(t,setupFrom(recipe)))
}
// What kind of moment this was, from the script alone. It is the same in every display.
export function situation(list){
 return list.some(o=>o.road&&!o.car)?'Missed by the car':list.some(o=>!o.road&&o.car)?'False alarm':
  !list.some(o=>o.road)?'Empty road':list.some(o=>o.road&&!o.driver)?'Unmarked road user':'All detected'
}
// Pair each answer with one real item: first the same kind, then something else in nearly the same place.
export function pair(real,said){
 const left=[...real],rows=[],open=[]
 const take=(a,test)=>{const best=left.filter(test).sort((p,q)=>Math.abs(p.x-a.x)-Math.abs(q.x-a.x))[0];if(best){left.splice(left.indexOf(best),1);rows.push([best,a])}return best}
 for(const a of said)if(!take(a,r=>r.kind===a.kind))open.push(a)
 for(const a of open)if(!placeOf(a.x)||!take(a,r=>Math.abs(r.x-a.x)<=.1))rows.push([null,a])
 return [...rows,...left.map(r=>[r,null])]
}
export function verdict(r,a){
 if(!r)return a?'Extra report':'No item or report'
 if(!r.road)return a?'Reported an absent object':'No corresponding report'
 if(!a)return r.car?'Not reported':'No report · Car missed it'
 if(a.kind!==r.kind)return 'Different object reported nearby'
 if(a.noticed==='Unsure')return 'Recalled · Unsure about detection'
 if(!['Yes','No'].includes(a.noticed))return 'Recalled · Detection belief unknown'
 if((a.noticed==='Yes')===r.car)return 'Recalled · Correct about detection'
 return r.car?'Recalled · Assumed the car missed it':'Recalled · Assumed the car detected it'
}
const yn=b=>b?'yes':'no'
const grade=(actual,answer)=>!answer?'missing':answer==='Unsure'?'unsure':answer===actual?'correct':'incorrect'
// Section time is relative to the start of the section, not the trigger.
// Cue times and the single-road simulation use the continuous frame clock.
export function sectionFields({section:q,distance},setup){
 if(!q)return {}
 return {section_kind:q.kind,section_number:q.number,section_start_s:q.start,section_time_s:q.localTime,
  journey_leg:q.kind==='scenario'?q.number:null,journey_scenario:q.id,gap_m:q.gap,distance_m:distance,
  ...(q.sameRoad?{event_station_m:q.station,event_trigger_s:q.trigger,event_reference_m:q.scene.roadEvents[q.number-1].station}:{}),
  target:q.target,authority_case:q.authority,route:q.scene.route,lighting:q.scene.light,
  ...(q.scene.weatherState?{...weatherFields(q.scene.weatherState),
   event_weather:setup?.scene.journey.clips[q.number-1].recipe.scene.weather}:{weather:q.scene.weather})}
}
export function probes(run,withExposure=false){
 const setup=setupFrom(run.recipe),steps=plan(setup)
 return run.stops.map((stop,i)=>{
  const t=stop.shownTime??stop.t,s=presentation(t,setup,steps),real=asTruth(s)
  if(withExposure){
   const estimates=probeExposure(s,setup)
   for(const r of real)r.exposure=estimates.get(r.id)
  }
  const missed=real.some(o=>o.road&&!o.car)?'Yes':'No',error=grade(missed,stop.missed)
  const sure=stop.missedSure,score=Number.isFinite(sure)&&['correct','incorrect'].includes(error)?
   Number(((sure/100-Number(error==='correct'))**2).toFixed(6)):null
  return {stop:i+1,stop_time_s:stop.t,frame_s:t,scene_s:s.sceneTime,...sectionFields(s,setup),situation:situation(real),actual_miss:missed,miss_grade:error,
   steering:s.authority.steering,pedals:s.authority.pedals,confirmation:s.authority.message,
   believed_steering:stop.steering??'',believed_pedals:stop.pedals??'',
   steering_grade:grade(s.authority.steering,stop.steering),pedals_grade:grade(s.authority.pedals,stop.pedals),
   thinks_car_missed_something:stop.missed,confidence:sure??'',confidence_squared_error:score??'',
   next_action:stop.action,answer_time_s:stop.seconds,first_response_ms:stop.firstMs??'',
   freeze_browser_ms:stop.freezeMs??'',submitted_browser_ms:stop.submittedMs??'',judgement_ms:stop.beliefMs??'',total_ms:stop.totalMs??'',pairs:pair(real,stop.said)}
 })
}
function sceneFields(scene,timing){
 const site=scene?.works
 return {encounter:scene?.caseId??scene?.event?.kind??(site&&scene.seconds?'construction':''),bend:scene?.event?.turn??scene?.approach??'',event_side:scene?.event?.side??'',triangle_gap_m:scene?.event?.distance??'',
  ...timing,work_zone_side:site?.side??'',taper_start_m:site?.start??'',taper_length_m:site?15:'',work_zone_length_m:site?.length??'',
  equipment:site?.equipment??'',barrier:site?.barrier??''}
}
export function runRows(run){
 const setup=setupFrom(run.recipe),opt=setup.opt
 const {scene}=setup,drive=driveOf(setup)
 const meta={participant:run.participant,session:run.session??'',condition:run.condition??'',run_id:run.id,started:run.started,
  finished:yn(run.finished),end_reason:run.reason??'',end_time_s:run.elapsed??'',setup_id:recipeID(run.recipe),
  display:run.recipe.style,camera_view:scene?.cockpit??(scene?'road':'classic'),tested_alone:run.recipe.focus??'',answer_format:run.recipe.answer,
  seed:run.assignment?.seed??'',roster_position:run.assignment?.slot??'',period:run.assignment?.period??'',
  ...(run.assignment?.protocol==='gallery-series/1'?{series_id:run.assignment.seriesId,series_size:run.assignment.total,series_scene:run.assignment.scene}:{}),
  practice:run.practice??'',script:run.recipe.drive,variant:!scene?.seconds&&!scene?.caseId&&!scene?.sequence&&!scene?.event&&run.recipe.drive==='town-60'?'ABCD'[setup.legacyVariant??0]:'',
  drive:drive.name,target:opt.target,registration:opt.registration,marker_field:opt.field,
  fault:opt.fault,latency_ms:opt.latency,detector_confidence_pct:opt.confidence,
  threshold_pct:opt.threshold,authority_case:opt.authority,browser_run_ms:run.elapsedMs??'',submitted_frames:run.draws??'',max_frame_interval_ms:run.maxFrameMs??'',clamped_ms:run.clippedMs??'',
  road_view:scene?'3D':'Original illustration',route:scene?.route??'',lighting:scene?.light??'',weather:scene?.weather??'',
  ...sceneFields(scene,{planned_duration_s:durationOf(setup),script_offset_s:drive.offset??0,ordered_events:scene?.sequence?JSON.stringify(drive.events):''}),
  world_source:'SIMULATED',answer_source:run.stops.length?(run.synthetic?'SIMULATED':'Browser response'):'',
  ...captureFields(run),pilot_family:run.assignment?.protocol??'',pilot_stratum:run.assignment?.stratum??'',
  cue_policy:opt.labs?.policy??'',cockpit:opt.labs?.cockpit??'',relay:opt.labs?.relay??''}
 if(drive.journey)Object.assign(meta,{script:'continuous',variant:'',target:null,authority_case:null,script_offset_s:null,
  ...(drive.sameRoad?{spacing:'events',event_gaps_m:JSON.stringify(scene.journey.gaps)}:{route:null,lighting:null,weather:null}),
  ordered_events:JSON.stringify(journeyTimeline(drive))})
 const stops=probes(run,true)
 if(drive.weatherByEvent){
  meta.weather_plan=JSON.stringify(weatherPlan(drive))
  // A run without answers still has a plan. Report the last shown frame
  // only if the road appeared, without inventing a response or a pause.
  if(!stops.length){
   meta.weather=null
   if(run.phase!=='intro'&&Number.isFinite(run.shownTime)&&run.shownTime>=0&&run.shownTime<=drive.duration){
    const distance=drive.distanceAt(run.shownTime)
    Object.assign(meta,{frame_s:run.shownTime,distance_m:distance},weatherFields(eventWeatherAt(drive,distance)))
   }
  }
 }
 // Keep every attempt, including interruptions before an answer and empty probes.
 // Counts repeat on each item row. Group by run and pause before adding.
 return (stops.length?stops:[{pairs:[]}]).flatMap(({pairs,...p})=>{
  const leg=p.journey_leg&&drive.legs[p.journey_leg-1]
  const local=leg?journeySetup(setup,leg):setup
  if(leg&&drive.sameRoad){
   const event=drive.roadEvents[leg.index]
   Object.assign(p,{encounter:leg.id,bend:event.turn??'',event_side:event.side??'',tested_alone:local.focus??''})
   if(event.kind==='works')Object.assign(p,{work_zone_side:event.side,work_zone_length_m:event.length})
  }else if(leg)Object.assign(p,sceneFields(local.scene),{script_offset_s:leg.drive.offset??0,tested_alone:local.focus??''})
  const target=drive.journey?p.target:opt.target
  const world=pairs.filter(([r])=>r?.road),exposed=world.filter(([r])=>r.exposure.eligible)
  const recalled=set=>set.filter(([r,a])=>r.kind===a?.kind).length
  const counts={world_n:world.length,world_recalled:recalled(world),exposed_n:exposed.length,
   exposed_recalled:recalled(exposed),exposure_unknown_n:world.filter(([r])=>r.exposure.eligible===null).length}
  if(!stops.length)for(const k of Object.keys(counts))counts[k]=''
  return (pairs.length?pairs:[[null,null]]).map(([r,a])=>{
  const same=r&&a&&r.kind===a.kind
  const road=r?.road,e=road?r.exposure:null
  // With short spacing the next object may already be visible. Identify
  // its origin even when the question belongs to an adjacent section.
  const source=drive.sameRoad&&r?.eventNumber?drive.legs[r.eventNumber-1]:null
  const isTarget=r?.id===target&&(!source||source===leg)
  const primary=run.assignment?.stratum==='comparison'&&run.finished&&e?.eligible&&!isTarget&&r.id!=='limit'
  // An absent object at display time may have been real at capture.
  // A delayed false detection remains a false cue even after it expires.
  const absentCue=r&&!road&&r.shown!=='nothing'
  const afterExit=!!(absentCue&&r.stale&&switches(r.id,source?journeySetup(setup,source):local).road)
  return {...meta,...p,item:r?.id??'',item_name:r?items[r.id].name:'',in_road:r?yn(road):'',car_noticed:r?yn(r.car):'',cue_planned:r?yn(r.driver):'',
   ...(source?{item_event_number:r.eventNumber,item_scenario:source.id,item_cue_window:yn(r.scheduled),item_event_trigger_s:source.trigger,
    item_event_station_m:source.station,item_event_reference_m:drive.roadEvents[source.index].station}:{}),
   ...(source&&drive.weatherByEvent?{item_event_weather:source.recipe.scene.weather}:{}),
   ...(r?.illustration?{concept_graphic:r.illustration.key,concept_phase_s:r.illustration.phase}:{}),
   shown_as:r?.shown??'',true_place:road?placeOf(r.x):'',role:r?isTarget?'target':r.id==='limit'?'sign':'other':'',
   scene_kind:r?.kind??'',door_open_fraction:road&&r.id==='door'?r.progress:'',view_channel:r?.viewChannel??'',x_m:road?r.worldX:'',z_m:road?r.z:'',detection_confidence:r?.confidence??'',
   cue_reason:r?.reason??'',cue_source_s:r?.cueTime??'',cue_x:r?.cueX??'',cue_y:r?.cueY??'',
   cue_confidence:r?.cueConfidence??'',cue_text:r?.cueText??'',delayed:r?yn(r.stale):'',locked_to:r?.lockedTo??'',
   display_false_alarm:r?yn(absentCue&&!afterExit):'',
   reported:stops.length?yn(!!a):'',reported_kind:a?.kind??'',reported_place:a?placeOf(a.x):'',reported_x:a?.x??'',true_x:road?r.x:'',
   kind_match:road?yn(same):'',zone_match:road&&same&&placeOf(a.x)?yn(placeOf(a.x)===placeOf(r.x)):'',
   thinks_car_noticed:a?.noticed??'',result:stops.length?verdict(r,a):'No submitted probe',
   false_detection:r?yn(!road&&r.car):'',display_stale_after_exit:r?yn(afterExit):'',
   secondary_type_and_zone:primary?(!same?0:placeOf(a.x)?Number(placeOf(a.x)===placeOf(r.x)):''):'',
   exposure_rule:exposureRule.version,exposure_basis:exposureRule.basis,exposure_min_fraction:exposureRule.minFraction,
   exposure_min_deg:exposureRule.minDegrees,exposure_min_ms:exposureRule.minMs,exposure_window_ms:exposureRule.historyMs,
   exposure_step_ms:exposureRule.stepMs,exposure_view:r?.exposure.view??'',
   policy_action:r?.decision?.action??'',policy_reason:r?.decision?.reason??'',evidence_source:r?.decision?.source??'',
   fusion:r?.decision?.fusion??'',message_age_ms:r?.decision?.messageAgeMs??'',message_id:r?.decision?.messageId??'',
   exposure_eligible:e?e.eligible===null?'unknown':yn(e.eligible):'',exposure_reason:r?.exposure.reason??'',
   visible_fraction:e?.visibleFraction??'',angular_size_deg:e?.angularSizeDeg??'',
   centre_blocked:e?.centerBlocked==null?'':yn(e.centerBlocked),centre_blocker:e?.blocker??'',
   exposure_ms:e?.exposureMs??'',prior_exposure_ms:e?.priorExposureMs??'',history_unknown_ms:e?.unknownMs??'',
   cue_overlap_fraction:e?.cueOverlapFraction??'',...counts}
  })
 })
}
export function summarize(run,rows=runRows(run)){
 const results=probes(run)
 const recall=(role,exposed=false)=>{
  const eligible=rows.filter(r=>r.in_road==='yes'&&r.role===role&&(!exposed||r.exposure_eligible==='yes'))
  return [eligible.filter(r=>r.kind_match==='yes').length,eligible.length]
 }
 const scores=results.filter(p=>p.confidence_squared_error!=='')
 return {target:recall('target'),other:recall('other'),
  exposedTarget:recall('target',true),exposedOther:recall('other',true),
  falseCues:results.length?rows.filter(r=>r.display_false_alarm==='yes').length:null,
  extra:results.length?rows.filter(r=>r.reported==='yes'&&r.kind_match!=='yes').length:null,
  n:scores.length,mse:scores.length?scores.reduce((a,p)=>a+p.confidence_squared_error,0)/scores.length:null,
  unsure:results.filter(p=>p.miss_grade==='unsure').length}
}
export function toCSV(rows){
 if(!rows.length)return ''
 const keys=[...new Set(rows.flatMap(r=>Object.keys(r)))]
 function cell(v){
  let s=String(v??'')
  if(typeof v==='string'&&/^[\s]*[=+@-]/.test(s))s="'"+s
  return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s
 }
 return [keys.join(','),...rows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\n')+'\n'
}
