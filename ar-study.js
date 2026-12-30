// Compares three things at each stop: what was in the road, what the car noticed, and what the person said.
import {driveOf,items,plan} from './ar-drive.js'
import {lineX,presentation,width} from './ar-presentation.js'
import {recipeID,setupFrom} from './ar-recipe.js'
export const kinds={person:'Person',bike:'Cyclist',moto:'Motorbike',car:'Car',siren:'Ambulance',limit:'Speed sign',other:'Something else'}
export const places=[['back-left','Beside or behind, left',.09],['left','Ahead, left',.33],['ahead','Straight ahead',.5],['right','Ahead, right',.67],['back-right','Beside or behind, right',.91]]
export const next=['Keep going','Slow down','Brake now','Move over','Not sure']
export const yesNo=['Yes','No','Unsure']
export const placeOf=x=>!Number.isFinite(x)||x<0||x>1?'':x<.135?'back-left':x<.46?'left':x<=.54?'ahead':x<=.865?'right':'back-right'

// What was really there when the drive stopped.
const asTruth=s=>s.list.map(o=>({...o,kind:o.icon,worldX:o.x,x:Math.round(lineX(o,width)/width*1000)/1000}))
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
export function probes(run){
 const setup=setupFrom(run.recipe),steps=plan(setup)
 return run.stops.map((stop,i)=>{
  const t=stop.shownTime??stop.t,s=presentation(t,setup,steps),real=asTruth(s)
  const missed=real.some(o=>o.road&&!o.car)?'Yes':'No',error=grade(missed,stop.missed)
  const sure=stop.missedSure,score=Number.isFinite(sure)&&['correct','incorrect'].includes(error)?
   Number(((sure/100-Number(error==='correct'))**2).toFixed(6)):null
  return {stop:i+1,stop_time_s:stop.t,frame_s:t,scene_s:s.sceneTime,situation:situation(real),actual_miss:missed,miss_grade:error,
   steering:s.authority.steering,pedals:s.authority.pedals,confirmation:s.authority.message,
   believed_steering:stop.steering??'',believed_pedals:stop.pedals??'',
   steering_grade:grade(s.authority.steering,stop.steering),pedals_grade:grade(s.authority.pedals,stop.pedals),
   thinks_car_missed_something:stop.missed,confidence:sure??'',confidence_squared_error:score??'',
   next_action:stop.action,answer_time_s:stop.seconds,first_response_ms:stop.firstMs??'',
   freeze_browser_ms:stop.freezeMs??'',submitted_browser_ms:stop.submittedMs??'',judgement_ms:stop.beliefMs??'',total_ms:stop.totalMs??'',pairs:pair(real,stop.said)}
 })
}
export function runRows(run){
 const setup=setupFrom(run.recipe),opt=setup.opt
 const meta={participant:run.participant,session:run.session??'',condition:run.condition??'',run_id:run.id,started:run.started,
  finished:yn(run.finished),end_reason:run.reason??'',end_time_s:run.elapsed??'',setup_id:recipeID(run.recipe),
  display:run.recipe.style,tested_alone:run.recipe.focus??'',answer_format:run.recipe.answer,
  seed:run.assignment?.seed??'',roster_position:run.assignment?.slot??'',period:run.assignment?.period??'',
  practice:run.practice??'',script:run.recipe.drive,variant:run.recipe.drive==='town-60'?'ABCD'[setup.legacyVariant??0]:'',
  drive:driveOf(setup).name,target:opt.target,registration:opt.registration,marker_field:opt.field,
  fault:opt.fault,latency_ms:opt.latency,detector_confidence_pct:opt.confidence,
  threshold_pct:opt.threshold,authority_case:opt.authority,browser_run_ms:run.elapsedMs??'',submitted_frames:run.draws??'',max_frame_interval_ms:run.maxFrameMs??'',clamped_ms:run.clippedMs??'',
  world_source:'SIMULATED',answer_source:run.stops.length?(run.synthetic?'SIMULATED':'Browser response'):''}
 const stops=probes(run)
 // Keep every attempt, including interruptions before an answer and empty probes.
 return (stops.length?stops:[{pairs:[]}]).flatMap(({pairs,...p})=>(pairs.length?pairs:[[null,null]]).map(([r,a])=>{
  const same=r&&a&&r.kind===a.kind
  const road=r?.road
  return {...meta,...p,item:r?.id??'',item_name:r?items[r.id].name:'',in_road:r?yn(road):'',car_noticed:r?yn(r.car):'',cue_planned:r?yn(r.driver):'',
   shown_as:r?.shown??'',true_place:road?placeOf(r.x):'',role:r?r.id===opt.target?'target':r.id==='limit'?'sign':'other':'',
   view_channel:r?.viewChannel??'',x_m:road?r.worldX:'',z_m:road?r.z:'',detection_confidence:r?.confidence??'',
   cue_reason:r?.reason??'',cue_source_s:r?.cueTime??'',cue_x:r?.cueX??'',cue_y:r?.cueY??'',
   cue_confidence:r?.cueConfidence??'',cue_text:r?.cueText??'',delayed:r?yn(r.stale):'',locked_to:r?.lockedTo??'',
   display_false_alarm:r?yn(!road&&r.car&&r.shown!=='nothing'):'',
   reported:stops.length?yn(!!a):'',reported_kind:a?.kind??'',reported_place:a?placeOf(a.x):'',reported_x:a?.x??'',true_x:road?r.x:'',
   kind_match:road?yn(same):'',zone_match:road&&same&&placeOf(a.x)?yn(placeOf(a.x)===placeOf(r.x)):'',
   thinks_car_noticed:a?.noticed??'',result:stops.length?verdict(r,a):'No submitted probe'}
 }))
}
export function summarize(run){
 const rows=runRows(run),results=probes(run)
 const recall=role=>{
  const eligible=rows.filter(r=>r.in_road==='yes'&&r.role===role)
  return [eligible.filter(r=>r.kind_match==='yes').length,eligible.length]
 }
 const scores=results.filter(p=>p.confidence_squared_error!=='')
 return {target:recall('target'),other:recall('other'),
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
