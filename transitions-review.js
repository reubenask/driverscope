// One fictional drive, on the simulator clock. Exact state changes come from
// the event journal. A sampled workload value is never a control input.
import {arFaults,modes,roadLabels} from './transitions-engine.js'
import {styles} from './ar-styles.js'
import {profiles} from './transitions-phases.js'
import {resources} from './wet-dwam-model.js'
import {csv as encode} from './wet-report.js'

const axes=['steering','pedals','monitoring','fallback']
const owner=x=>x==='Driver'?'human':x==='System'?'machine':null
const finite=Number.isFinite
const objects=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
const width=5
const arNote='The AR setting selects simulated windscreen graphics. It does not establish detection, cue visibility or driver gaze.'
const proxyNote='Illustrative D01 workload, by actuator allocation only. NOP is a proxy for both axes under system control. It cannot establish workload under higher automation.'
const journey=run=>run.plan?.road==='journey'
const section=r=>Number.isInteger(r.segment)?r.segment+1:null
const operation=r=>arFaults[r.arFault??r.fault]??'Unknown'
const roleNote=r=>axes.map(k=>k+' · '+(r[k]??'unknown')).join(', ')
// The original submitted frames remain in the snapshot. Never extend the
// active drive timeline with a report from a previously inspected branch.
const reportPoints=run=>(run.observations?.reports??[]).filter(r=>finite(r?.t)&&r.t>=0&&r.t<=run.elapsed)
export const privateScores=run=>run.workloadSource?.exportable===false||['recorded','live'].includes(run.workloadSource?.kind)
export const restrictedNote='Local workload data stays out of study exports. For derived scores, go to Drive → Workload → Workload source → Save scores.'
export function workloadNote(run){
 const source=run.workloadSource
 if(!source||source.kind==='demo')return proxyNote
 if(source.kind!=='hypothetical')return source.note
 const {pupil,head,upper,lower}=source.settings
 return 'AR hypothesis · assumed input changes while AR is enabled and available. Pupil '+pupil+' mm, head '+head+'%, upper body '+upper+'%, lower body '+lower+'%. These simulated changes are for exploration only.'
}
function checkExport(run){
 if(privateScores(run))throw Error(restrictedNote)
}
function stats(values){
 const valid=values.filter(finite)
 return {n:valid.length,mean:valid.length?valid.reduce((a,b)=>a+b,0)/valid.length:null}
}
function check(run){
 if(!finite(run.elapsed)||run.elapsed<0)throw Error('Check drive duration.')
 for(const key of ['events','samples','beliefs']){
  const rows=run[key]
  if(!Array.isArray(rows)||rows.some((v,i)=>!finite(v?.t)||v.t<0||v.t>run.elapsed||
   (i&&v.t<rows[i-1].t)||(i&&key==='samples'&&v.t===rows[i-1].t)))throw Error('Check times in '+key+'.')
 }
 if(run.events[0]?.t!==0||run.events.some(e=>!Object.hasOwn(modes,e.mode)||!['driving','request','braking','stopped'].includes(e.phase)))
  throw Error('A drive needs an initial mode, phase and all changes on its timeline.')
 if(run.beliefs.some(b=>b.confidence!=null&&(!finite(b.confidence)||b.confidence<0||b.confidence>100)))
  throw Error('Confidence must be a percentage or absent.')
 if(run.samples.some(s=>s.motionEnd!=null&&(!finite(s.motionEnd)||s.motionEnd<0||s.motionEnd>s.t)))
  throw Error('Motion windows must end by the displayed sample.')
}

// Several decisions may occur at one timestamp. Preserve each in the journal,
// but only the last has positive duration, up to the next distinct timestamp.
function segments(run,keys=['mode','phase',...axes]){
 const spans=[]
 run.events.forEach((e,i)=>{
  const end=run.events[i+1]?.t??run.elapsed
  if(end===e.t)return
  const last=spans.at(-1)
  if(last&&keys.every(k=>last[k]===e[k]))last.end=end
  else spans.push({...e,end})
 })
 return spans
}
// Preserve independent road and display changes at their exact timestamps.
// A display switch must never split a control condition or reset a workload bin.
export function contextTracks(run){
 return [
  {key:'road',label:'Road',names:roadLabels,note:'Simulated road segment.'},
  {key:'arStyle',label:'AR setting',names:styles,note:arNote},
  ...(journey(run)?[{key:'arFault',label:'AR operation',names:arFaults,note:'Simulated display condition. Check individual frames for cues shown.'}]:[])
 ].map(({key,label,names,note})=>({key,label,note,spans:segments(run,[key]).map(s=>({
  start:s.t,end:s.end,value:s[key],text:Object.hasOwn(names,s[key])?names[s[key]]:'Unknown'
 }))}))
}
function judgment(row,k){
 if(row[k]==='Unsure')return 'unsure'
 if(!owner(row[k])||!owner(row.actual?.[k]))return 'unknown'
 return row[k]===row.actual[k]?'matched':'different'
}
// A descriptive display cutoff for the check-in as a whole, never a
// separate confidence judgment on a single control axis.
const highConfidenceCutoff=80
export function checkInFlags(row){
 const judgments=objects(axes,k=>judgment(row,k))
 const marks=Object.values(judgments)
 const different=marks.includes('different'),unsure=marks.includes('unsure')
 const unknown=marks.includes('unknown')||axes.some(k=>!owner(row.actual?.[k]))
 const mixed=[different,unsure,unknown].filter(Boolean).length>=2
 return {judgments,different,unsure,unknown,mixed,matched:marks.every(v=>v==='matched'),
  highConfidenceWrong:different&&finite(row.confidence)&&row.confidence>=highConfidenceCutoff}
}
function tally(rows){
 const counts=()=>({n:rows.length,matched:0,unsure:0,unknown:0,different:0})
 const out={...counts(),mixed:0,highConfidenceCutoff,highConfidenceWrong:0,wrongWithConfidence:0,
  axes:objects(axes,counts),counting:'One row per check-in. Incorrect, unsure and unknown can overlap. Mixed means two or more of these flags. Confidence applies to the whole report.'}
 for(const b of rows){
  const f=checkInFlags(b)
  for(const k of axes)out.axes[k][f.judgments[k]]++
  for(const k of ['matched','different','unsure','unknown','mixed','highConfidenceWrong'])if(f[k])out[k]++
  if(f.different&&finite(b.confidence))out.wrongWithConfidence++
 }
 return out
}
// PWR samples can repeat on the next second. Count each regional estimate
// once at its actual window end, even if held across a mode change.
function fresh(s){return s.motionEnd===s.t}
export function summarize(run,phaseWidth=5){
 check(run)
 const durations={},phases={driving:0,request:0,braking:0,stopped:0}
 for(const s of segments(run)){
  durations[s.mode]=(durations[s.mode]??0)+(s.end-s.t)
  phases[s.phase]+=s.end-s.t
 }
 const rows=run.beliefs,confidence=stats(rows.map(r=>r.confidence))
 const beliefs={...tally(rows),confidence:confidence.mean,confidenceN:confidence.n}
 const windowAt=(a,b)=>objects(resources,k=>stats(run.samples
  .filter(s=>s.t>=a&&s.t<b&&(k==='V'||fresh(s))).map(s=>s[k])))
 const windows=run.events.filter(e=>e.type==='request'||(e.type==='takeover'&&e.trigger!=='resume'))
  .map(({t,type,trigger,source,latency})=>({t,type,trigger,source,latency:latency??null,
   complete:t>=width&&t+width<=run.elapsed,before:windowAt(t-width,t),after:windowAt(t,t+width)}))
 return {durations,phases,beliefs,windows,takeovers:profiles(run,phaseWidth)}
}

// Blank fields have no observation. In particular, a check-in is never
// propagated along the drive, and a request is never a measured takeover.
export function csv(run){
 checkExport(run)
 check(run)
 const designed=journey(run),source=run.workloadSource?.kind??'demo'
 const note=source==='hypothetical'?workloadNote(run):null
 const header=['time_s','record','provenance','event','source','trigger','detail','requested','latency_s','missed_deadline','input_playback','road_time_s',
  'mode','phase',...axes,'odd','reason','speed_kmh','scene','weather','deadline_s',
  ...axes.map(k=>'believed_'+k),'confidence_pct','proxy','motion_end_s','fresh_motion','vwi','pwr_head','pwr_upper','pwr_lower',
  ...(run.samples.some(s=>finite(s.distance))?['distance_m','deceleration_mps2']:[]),
  ...(designed?['ar_fault','section','action','partial_at_s','reported_hazard','reported_ar','frame_time_s','extra_cue','scripted_pose','pass','elapsed_group_ms']:[]),
  ...(designed||note?['workload_source','workload_note']:[]),
  'any_incorrect','any_unsure','any_unknown','all_correct','mixed_report','high_confidence_incorrect','confidence_cutoff_pct','road','ar_style']
 const rows=[]
 function add(t,kind,data){
  rows.push([t,kind,'SIMULATED',...header.slice(3).map(k=>data[k])])
 }
 const state=r=>({mode:r.mode,phase:r.phase,...objects(axes,k=>r[k]),odd:r.odd,reason:r.reason,
  ar_fault:r.arFault??r.fault,distance_m:r.distance,road_time_s:r.roadTime,deceleration_mps2:r.brakeDeceleration,section:section(r),action:r.action,partial_at_s:r.partialAt,
  workload_source:source,workload_note:note,frame_time_s:r.frameTime,extra_cue:r.extra,scripted_pose:r.behaviour,
  speed_kmh:r.speed,scene:r.scene,weather:r.weather,deadline_s:r.deadline,road:r.road,ar_style:r.arStyle})
 for(const e of run.events)add(e.t,'event',{...state(e),input_playback:e.playback,event:e.type,source:e.source,trigger:e.trigger,
  detail:e.detail,requested:e.requested,latency_s:e.latency,missed_deadline:e.missedDeadline})
 for(const b of run.beliefs){
  const f=checkInFlags(b)
  add(b.t,'check-in',{...state(b.actual??{}),source:'self-report',confidence_pct:b.confidence,
   any_incorrect:f.different,any_unsure:f.unsure,any_unknown:f.unknown,all_correct:f.matched,mixed_report:f.mixed,
   high_confidence_incorrect:finite(b.confidence)?f.highConfidenceWrong:null,confidence_cutoff_pct:highConfidenceCutoff,
   reported_hazard:b.reportedHazard,reported_ar:b.reportedAR,
   ...Object.fromEntries(axes.map(k=>['believed_'+k,b[k]]))})
 }
 for(const r of reportPoints(run))add(r.t,'hazard-report',{...state(r),source:'self-report',
  action:r.method,road_time_s:r.roadTime,input_playback:r.playing?'playing':'paused',pass:r.pass,elapsed_group_ms:r.elapsedSinceGroupMs})
 for(const s of run.samples)add(s.t,'sample',{...state(s),road_time_s:s.roadTime,proxy:s.proxy,motion_end_s:s.motionEnd,
  fresh_motion:s.motionEnd==null?null:Number(fresh(s)),vwi:s.V,pwr_head:s.head,pwr_upper:s.upper,pwr_lower:s.lower})
 return encode([header,...rows.sort((a,b)=>a[0]-b[0])])
}

const label=key=>[key,'label','categorical']
const fields=[
 label('lateral_authority'),label('longitudinal_authority'),label('monitoring'),label('fallback'),label('mode'),label('phase')
]
const authorities=s=>[owner(s.steering),owner(s.pedals),s.monitoring,s.fallback,s.mode,s.phase]
const scripted=['manual','steering','pedal','combined']
// This simulated authority strip shares the scenario's 100 ms grid. Insert
// exact changes between ticks, and clip the last hold to the observed end.
// A final sub-period span remains in the annotations instead of extending
// a previous state across it or extrapolating past the end of the drive.
const hz=10
function strip(spans){
 let n=spans.length
 while(n&&spans[n-1].end-spans[n-1].t<1/hz)n--
 const rows=[]
 if(!n)return rows
 const limit=spans[n-1].end-1/hz
 for(const span of spans.slice(0,n)){
  rows.push([span.t,...authorities(span)])
  for(let j=Math.floor(span.t*hz)+1;j/hz<span.end&&j/hz<=limit;j++)rows.push([j/hz,...authorities(span)])
 }
 if(limit-rows.at(-1)[0]>1e-10)rows.push([limit,...authorities(spans[n-1])])
 return rows
}
function moments(items){
 // The Workbench intentionally rejects ambiguous duplicate timestamps.
 // Keep simultaneous events in separate lanes and all original timestamps.
 const lanes=[]
 for(const item of items){
  let lane=lanes.find(a=>a.at(-1).t!==item.t)
  if(!lane){lane=[];lanes.push(lane)}
  lane.push(item)
 }
 return lanes
}

export function workbench(run,phaseWidth=5,takeoverComparison=null){
 checkExport(run)
 const summary=summarize(run,phaseWidth)
 const designed=journey(run),note=workloadNote(run),measuredRoad=run.samples.some(s=>finite(s.distance))
 const sources=[],annotations=[],conditions=[]
 const code='TRANSITION-DEMO'
 function add(id,name,category,clockLabel,rateHz,channels,rows){
  if(!rows.length)return
  sources.push({id,label:name,category,provenance:'SIMULATED',clockLabel,rateHz,trial:code,
   filename:'control-transitions.json',sheet:id,epoch:'Elapsed',timeIndex:0,timeUnit:'s',anchors:[{local:0,study:0}],
   headers:['simulation_s',...channels.map(([k])=>k)],
   channels:channels.map(([key,unit,type='scalar'],i)=>({key,unit,type,column:i+1,validityIndex:null})),
   rows:rows.map(r=>r.map(c=>c??null))})
 }
 const spans=segments(run),roles=strip(spans)
 add('control_roles','Control roles','vehicle',
  'Simulated authority at 10 Hz plus exact changes. Annotations retain all intervals including the final partial tick.',
  hz,fields,roles)
 // Make the endpoint seekable even after a change in a final incomplete
 // tick. A single instant gives no extra time support to the new owners.
 if((roles.length?roles.at(-1)[0]+1/hz:0)<run.elapsed-1e-10)
  add('control_last','Final control roles','vehicle','Last instant in the simulation.',null,
   fields.map(([key,...rest])=>['end_'+key,...rest]),[[run.elapsed,...authorities(run.events.at(-1))]])
 for(const [i,s] of spans.entries()){
  const stop=['braking','stopped'].includes(s.phase)
  const label=modes[s.mode]+(s.phase==='driving'?'':' · '+s.phase)
  // Workbench has four fixed 2×2 trial conditions. Retain every profile
  // by name while leaving out-of-design periods explicitly unassigned.
  conditions.push({id:'mode_'+i,label,mode:!stop&&scripted.includes(s.mode)?s.mode:'unknown',start:s.t,end:s.end})
  annotations.push({id:'roles_'+i,type:'state',start:s.t,end:s.end,label,rater:'DriverScope',
   notes:roleNote(s)})
 }
 for(const track of contextTracks(run)){
  for(const [i,s] of track.spans.entries()){
   annotations.push({id:track.key+'_'+i,type:'state',start:s.start,end:s.end,rater:'DriverScope',
    label:track.label+' · '+s.text,notes:track.note})
  }
 }
 // Instantaneous values have no forward support. Retain terminal samples
 // and held values in the original snapshot. Expose only fresh PWR here.
 const observed=[['visual_workload','score'],['pwr_head','score'],['pwr_upper','score'],['pwr_lower','score'],
  label('signal_proxy'),['motion_end_s','s'],['road_time_s','s'],['speed','km/h'],label('scene'),label('weather'),label('odd'),label('reason'),
  ...(measuredRoad?[['distance_m','m']]:[]),
  ...(designed?[label('ar_fault'),['section','index'],label('scripted_pose'),label('workload_source')]:[]),
  label('road'),label('ar_style')]
 add('control_samples','Workload and road · simulated','other',note+' Updates at one-second instants. Each motion endpoint appears once.',
  null,observed,run.samples.map(s=>[s.t,s.V,...resources.slice(1).map(k=>fresh(s)?s[k]:null),s.proxy,s.motionEnd,s.roadTime,s.speed,s.scene,s.weather,s.odd,s.reason,
   ...(measuredRoad?[s.distance]:[]),
   ...(designed?[s.arFault,section(s),s.behaviour,run.workloadSource?.kind??'demo']:[]),s.road,s.arStyle]))
 for(const [i,e] of run.events.entries()){
  annotations.push({id:'event_'+i,type:'point',start:e.t,end:null,rater:'DriverScope',
   label:(designed&&e.type==='fault'?'AR operation':e.type)+' · '+(e.detail||modes[e.mode]),notes:[e.source,e.trigger,e.requested,e.playback,
    ...(designed?[e.action,'AR operation · '+operation(e),roleNote(e)]:[]),
    finite(e.latency)?'Delay '+e.latency+' s':null].filter(Boolean).join(' · ')})
 }
 for(const [i,events] of moments(run.events).entries()){
  add('control_events_'+i,'Transition events '+(i+1),'event',
   'Simulator seconds. Simultaneous decisions retain their original sequence in separate rows across event tracks.',null,
   [label('event_type'),label('source'),label('trigger'),label('detail'),label('requested'),label('input_playback'),label('event_mode'),
    ['response_latency','s'],['deadline','s'],label('missed_deadline'),label('event_odd'),label('event_reason'),
    ...(measuredRoad?[['event_distance_m','m'],['event_road_time_s','s'],['brake_rate','m/s²']]:[]),
    ...(designed?[label('event_ar_fault'),['event_section','index'],label('action'),['partial_at_s','s']]:[]),
    label('event_road'),label('event_ar_style')],
   events.map(e=>[e.t,e.type,e.source,e.trigger,e.detail,e.requested,e.playback,e.mode,e.latency,e.deadline,e.missedDeadline,e.odd,e.reason,
    ...(measuredRoad?[e.distance,e.roadTime,e.brakeDeceleration]:[]),
    ...(designed?[e.arFault,section(e),e.action,e.partialAt]:[]),e.road,e.arStyle]))
 }
 for(const [i,b] of run.beliefs.entries()){
  annotations.push({id:'belief_'+i,type:'point',start:b.t,end:null,rater:'Self-report',label:'Control check-in',
   notes:[roleNote(b),'AR at check-in · '+(styles[b.actual?.arStyle]??'Unknown'),
    ...(designed?['Reported hazard · '+(b.reportedHazard||'Unreported'),'Reported cue · '+(b.reportedAR||'Unreported'),
     'AR operation · '+operation(b.actual??{}),'Actual roles · '+roleNote(b.actual??{})]:[]),
    finite(b.confidence)?'Confidence '+b.confidence+'%':'Confidence unknown'].join(', ')})
 }
 for(const [i,rows] of moments(run.beliefs).entries()){
  add('control_reports_'+i,'Control check-ins '+(i+1),'event',
   'Explicit choices at the displayed simulation time. No belief is inferred between check-ins.',null,
   [ ...axes.map(k=>label('believed_'+k)),...axes.map(k=>label('actual_'+k)),['confidence','%'],
    ...(designed?[label('reported_hazard'),label('reported_ar'),label('actual_ar_fault'),['frame_time_s','s'],label('extra_cue')]:[])],
   rows.map(b=>[b.t,...axes.map(k=>b[k]),...axes.map(k=>b.actual?.[k]),b.confidence,
    ...(designed?[b.reportedHazard||null,b.reportedAR||null,b.actual?.arFault,b.actual?.frameTime,b.actual?.extra]:[])]))
 }
 for(const [i,r] of reportPoints(run).entries()){
  annotations.push({id:'hazard_'+i,type:'point',start:r.t,end:null,rater:'Self-report',label:'Hazard report',
   notes:['Section '+section(r),'Pass '+r.pass,r.method,r.playing?'Playing':'Paused inspection',
    'AR operation · '+operation(r),'Steering · '+r.steering,'Speed control · '+r.pedals,
    finite(r.elapsedSinceGroupMs)?r.elapsedSinceGroupMs+' ms since group onset':'Group timing unavailable',
    'Target identification unknown'].join(' · ')})
 }
 annotations.sort((a,b)=>a.start-b.start)
 return {schema:'driverscope.wet/1',name:'Control transitions · simulated drive',code,sources,conditions,annotations,audit:[],
  transitions:{schema:'driverscope.transitions/1',provenance:'SIMULATED',clock:'Simulation seconds, excluding pauses. Inputs can follow a seek. Elapsed differences are not reaction times.',
   workload:note,blockGrid:run.blockGrid??'mode',takeoverWindowSeconds:phaseWidth,analysis:'5 s before and 5 s after requests and takeovers. Half-open windows, timestamped visual estimates and unique motion endpoints. Takeover phases use complete non-overlapping 2 s blocks. During starts at request and ends at confirmation or braking. Automatic stops have no workload estimates. Descriptive only.',
   windscreen:arNote,comparison:'Unassigned in fixed comparisons for conditional, automated, future and system-managed stops.',
   ...(takeoverComparison?{takeoverComparison:structuredClone(takeoverComparison)}:{}),
   summary,run:JSON.parse(JSON.stringify(run))}}
}
