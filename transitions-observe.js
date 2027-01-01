import {states} from './motion.js'
import {exposureFrame} from './ar-exposure.js'
import {demands,behaviours} from './transitions-itinerary.js'
import {arFaults} from './transitions-engine.js'
import {csv} from './wet-report.js'

const targets={rear:'Rearview mirror',left:'Left mirror',right:'Right mirror',away:'Instruments',distracted:'Instruments'}
export function behaviourPose(ctx,foot){
 if(!ctx||ctx.behaviour==='normal')return {}
 const {behaviour:b,envelope:u}=ctx
 const both=b==='both'||b==='distracted'
 const pose={rightRelease:both||b==='one'?u:0,leftRelease:both?u:0}
 if(b==='rest')Object.assign(pose,{throttle:0,transfer:0,lift:0,brake:0,footRest:Math.max(foot.footRest,u)})
 const target=states.find(s=>s[4]===targets[b])
 if(target){
  const [,,yaw,pitch,area]=target
  Object.assign(pose,{area,target:states[0][1].clone().lerp(target[1],u),yaw:u*yaw*Math.PI/180,pitch:u*pitch*Math.PI/180})
 }
 return pose
}
export function cueText(ctx){
 if(!ctx)return ''
 const extra=ctx.extra==='none'?'':demands[ctx.extra]
 return [ctx.contradiction,extra].filter(Boolean).join(' · ')
}

// Capture frames actually submitted to the canvas. Exports remain in submission
// order across seeks. The simulated geometry is a screen opportunity only.
const round=n=>Math.round(n*1000)/1000
export function evidenceLog(){
 const frames=[],reports=[]
 let last=null,pass=1,fingerprint='',onset=null
 function interrupt(){pass++;last=null;fingerprint='';onset=null}
 function pause(){
  onset=null
  if(last?.playing)last={...last,playing:false}
 }
 function branch(t){
  // Later observations belong to the abandoned history. A seek alone
  // never erases observations. Replacing the future explicitly does.
  for(const rows of [frames,reports]){
   let n=0
   for(const row of rows)if(row.t<=t)rows[n++]=row
   rows.length=n
  }
  interrupt()
 }
 function submit(frame,s,t,playing,wall,available){
  const ctx=frame?.context
  if(!ctx)return
  const preceding=last
  const items=available?frame.list.map(o=>{
   const g=exposureFrame(frame,o.id)
   return {id:o.id,event:o.eventNumber,world:o.road,detected:o.car,shown:o.shown,text:o.cueText,
    reason:o.reason,stale:o.stale,cueTime:o.cueTime,lockedTo:o.lockedTo??null,view:g.view,eligible:g.eligible,
    viewReason:g.reason,fraction:g.visibleFraction,angularDeg:g.angularSizeDeg,overlap:g.cueOverlapFraction}
  }):[]
  const extra=available?cueText(ctx):null
  const now={pass,t,roadTime:frame.t,submittedMs:Math.round(wall),playing,available,
   segment:ctx.segment,distance:frame.distance,scene:s.scene,weather:s.weather,speed:s.speed,road:s.road,mode:s.mode,phase:s.phase,steering:s.steering,pedals:s.pedals,
   arStyle:s.arStyle,effective:available?ctx.effective:null,fault:s.arFault,extra,behaviour:ctx.behaviour,
   concurrent:available&&s.phase==='request'&&!!(extra||items.some(o=>o.shown!=='nothing')),items}
  const key=JSON.stringify([playing,available,s.mode,s.phase,s.arStyle,s.arFault,ctx.segment,ctx.behaviour,extra,
   items.map(o=>[o.id,o.event,o.world,o.detected,o.shown,o.view,o.eligible,o.text])])
  const group=items.filter(o=>o.world&&o.event===ctx.segment+1).map(o=>o.id).join('/')
  const continuous=preceding?.playing&&playing&&preceding.pass===pass&&t>preceding.t&&t-preceding.t<=.25&&wall-preceding.submittedMs<300
  if(!continuous||!group||group!==onset?.group||ctx.segment!==onset.segment)
   onset=playing&&group?{group,segment:ctx.segment,t,wall}:null
  // Keep every display change, explicit seeks and a 10 Hz inspection grid.
  if(key!==fingerprint||!continuous||t-frames.at(-1).t>=.0999)frames.push(now)
  last=now;fingerprint=key
 }
 function report(method,wall){
  if(!last||!last.available)return null
  const elapsed=wall-last.submittedMs
  const matched=onset&&last.playing&&elapsed>=0&&elapsed<300
  const entry={...last,method,inputMs:Math.round(wall),snapshotAgeMs:Math.round(elapsed),
   elapsedSinceGroupMs:matched?Math.round(wall-onset.wall):null,
   group:matched?onset.group:null,firstGroupTime:matched?round(onset.t):null}
  reports.push(entry)
  return entry
 }
 function snapshot(){
  return {schema:'driverscope.journey-observations/1',notes:'Simulation seconds and browser submission milliseconds. Frame changes plus sampled frames. Eligibility uses individual projected frames. A button report does not identify a target or measure gaze. Elapsed time is from the first consecutive submitted frame of the current object group, reset after seeks, pauses or long gaps.',
   frames:frames.slice(),reports:reports.slice()}
 }
 return {interrupt,pause,branch,submit,report,snapshot,get latestReport(){return reports.reduce((t,r)=>Math.max(t,r.t),-1)},get last(){return last}}
}
export function observationCSV(log){
 const header=['record','pass','sim_s','road_s','submitted_ms','playing','available','section','road','mode','phase','steering','pedals',
  'selected_ar','effective_ar','fault','extra_cue','overlap_request','scripted_pose','object','event','world','detected','shown','text','reason',
  'stale','cue_s','locked_to','view','frame_eligible','geometry_reason','fraction','angle_deg','marker_overlap','report_method','input_ms','group','group_start_s','elapsed_group_ms','distance_m','scene','weather','speed_kmh']
 const rows=[header]
 for(const [key,records] of [['frame',log.frames],['report',log.reports]])for(const f of records)
  for(const o of f.items.length?f.items:[{}])rows.push([key,f.pass,f.t,f.roadTime,f.submittedMs,f.playing,f.available,f.segment+1,
   f.road,f.mode,f.phase,f.steering,f.pedals,f.arStyle,f.effective,f.fault,f.extra,f.concurrent,f.behaviour,o.id,o.event,o.world,o.detected,
   o.shown,o.text,o.reason,o.stale,o.cueTime,o.lockedTo,o.view,o.eligible,o.viewReason,o.fraction,o.angularDeg,o.overlap,
   f.method,f.inputMs,f.group,f.firstGroupTime,f.elapsedSinceGroupMs,f.distance,f.scene,f.weather,f.speed])
 return csv(rows)
}
export function observationReview(host,run,seek,download){
 const log=run.observations
 if(!log)return
 const section=document.createElement('section')
 section.className='ct-card jr-evidence'
 const {frames,reports}=log
 const rows=run.plan.clips.map((c,i)=>{
  const here=frames.filter(f=>f.segment===i&&f.available)
  const targets=here.flatMap(f=>f.items.filter(o=>o.event===i+1))
  const actual=targets.filter(o=>o.world)
  const noted=reports.filter(r=>r.segment===i)
  const at=here.find(f=>f.items.some(o=>o.event===i+1&&o.world))??here[0]
  const ids=list=>[...new Set(list.map(o=>o.id))].join(', ')||'—'
  return `<tr><td>${at?`<button data-inspect="${at.t}">${i+1} · ${round(at.t)} s</button>`:'Section '+(i+1)}</td>
   <td>${here.length?ids(actual):'No frames'}</td><td>${ids(targets.filter(o=>o.detected))}</td>
   <td>${ids(targets.filter(o=>o.shown!=='nothing'))}</td><td>${ids(actual.filter(o=>o.eligible))}</td>
   <td>${here.some(f=>f.concurrent)?'Yes':here.some(f=>f.phase==='request')?'No':'—'}</td><td>${here.length?noted.length:'—'}</td></tr>`
 })
 section.innerHTML=`<div class="ct-line"><h2>Road, detection & driver reports</h2><button id="ct-evidence">Frame CSV</button></div>
  <p>${reports.length} hazard report${reports.length===1?'':'s'} · ${frames.length} frame records · ${new Set(frames.map(f=>f.pass)).size} playback or inspection intervals</p>
  <div class="ct-scroll"><table><thead><tr><th>Section</th><th>On road</th><th>Detected</th><th>Line or marker</th><th>In forward view</th><th>AR during request</th><th>Reports</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
  <small>Each object appears once per column if it qualified in any sampled frame of its section. A dash means no qualifying record. Forward view uses simulated projection and occlusion without a minimum viewing time. AR overlap is assessed only on takeover frames. Skips and revisits are included. Reports are button presses, independent of identification or gaze.</small>
  ${reports.length?'<details class="ct-note"><summary>Report details</summary>'+reports.map(r=>`<p>Section ${r.segment+1} · ${round(r.t)} s · ${r.group??'No continuous target group'} · ${r.elapsedSinceGroupMs==null?'Timing unavailable':r.elapsedSinceGroupMs+' ms since this group appeared'} · ${arFaults[r.fault]} · ${behaviours[r.behaviour]}</p>`).join('')+'</details>':''}`
 section.querySelector('#ct-evidence').onclick=()=>download('csv','text/csv;charset=utf-8',observationCSV(log),'frames')
 for(const b of section.querySelectorAll('[data-inspect]'))b.onclick=()=>seek(+b.dataset.inspect)
 host.querySelector('#ct-attempt').prepend(section)
}
