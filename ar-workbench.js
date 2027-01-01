// One AR run per Workbench file. This module is part of Illustration and has
// no dependency on the Workbench parsers, renderer or spreadsheet libraries.
import {driveOf,durationOf,plan,styles} from './ar-drive.js'
import {readRecipe,recipeID,setupFrom} from './ar-recipe.js'
import {presentation} from './ar-presentation.js'
import {probes,placeOf,runRows,sectionFields} from './ar-study.js'
import {exposureRule} from './ar-exposure.js'
import {journeyTimeline,responseStats,weatherLevels,weatherPlan} from './ar-response.js'
import {policyLog} from './ar-policy-log.js'

const hz=10
const label=key=>[key,'label','categorical']
const channel=id=>id.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())
const axis=owner=>owner==='Driver'?'human':owner==='System'?'machine':null
const objectSignals=[
 ['road','state'],['detected','state'],['confidence','normalized'],['x_m','m'],['z_m','m'],
 label('view_channel'),label('shown'),label('cue_reason'),['cue_source_s','s'],['cue_x','normalized'],['cue_y','normalized'],
 ['cue_confidence','normalized'],['delayed','state'],label('locked_to'),label('cue_text'),['cue_planned','state']
]
const journeySignals=[
 label('section_kind'),['section_number','count'],['section_start_s','s'],['section_time_s','s'],
 ['journey_leg','count'],label('journey_scenario'),['gap_m','m'],['distance_m','m'],
 label('target'),label('authority_case'),label('route'),label('lighting'),label('weather')
]
const eventSignals=[['event_station_m','m'],['event_trigger_s','s'],['event_reference_m','m']]
const weatherSignals=[label('event_weather'),label('weather_from'),label('weather_to'),['weather_blend','normalized'],...weatherLevels.map(k=>[k+'_pct','%'])]
const signals=(objectIds,concepts,journey,drive)=>[
 ['speed','km/h'],label('lateral_authority'),label('longitudinal_authority'),label('mode'),
 ['road_count','count'],['detection_count','count'],['cue_count','count'],label('confirmation'),
 ['scene_s','s'],['limit_display','km/h'],label('setup_id'),label('condition'),label('display'),
 ...objectIds.flatMap(id=>objectSignals.map(([name,...rest])=>[channel(id)+'_'+name,...rest])),
 ...(objectIds.includes('door')?[['door_open_fraction','normalized']]:[]),
 ...(concepts?[label('concept_graphic'),['concept_phase_s','s']]:[]),
 ...(journey?journeySignals:[]),
 ...(drive.sameRoad?[...eventSignals,...objectIds.flatMap(id=>[[channel(id)+'_event_number','count'],[channel(id)+'_cue_window','state']])]:[]),
 ...(drive.weatherByEvent?weatherSignals:[])
]
function worldRow(t,setup,steps,setupID,condition,objectIds,concepts){
 const s=presentation(t,setup,steps),{steering,pedals,message}=s.authority
 const mode=steering==='System'?(pedals==='System'?'combined':'steering'):(pedals==='System'?'pedal':'manual')
 const objects=new Map(s.list.map(o=>[o.id,o]))
 const section=s.section&&sectionFields(s,setup)
 return [t,s.speed,axis(steering),axis(pedals),mode,s.list.filter(o=>o.road).length,s.list.filter(o=>o.car).length,
  s.told.length,message||null,s.sceneTime,s.limit,setupID,condition,setup.style,
  ...objectIds.flatMap(id=>{
   const o=objects.get(id)
   return [o?.road?1:0,o?.car?1:0,o?.confidence,o?.road?o.x:null,o?.road?o.z:null,
    o?.viewChannel??'absent',o?.shown??'nothing',o?.reason,o?.cueTime,o?.cueX,o?.cueY,o?.cueConfidence,
    o?.cueTime==null?null:Number(o.stale),o?.lockedTo,o?.cueText,o?.driver?1:0]
  }),
  ...(objectIds.includes('door')?[objects.get('door')?.road?objects.get('door').progress:null]:[]),
  ...(concepts?[s.main?.illustration?.key??null,s.main?.illustration?.phase??null]:[]),
  ...(section?journeySignals.map(([key])=>section[key]):[]),
  ...(s.section?.sameRoad?[...eventSignals.map(([key])=>section[key]),...objectIds.flatMap(id=>{
   const o=objects.get(id)
   return [o?.eventNumber??null,o?.scheduled==null?null:Number(o.scheduled)]
  })]:[]),
  ...(setup.scene?.journey?.weatherByEvent?weatherSignals.map(([key])=>section[key]):[])
 ]
}

function answers(stops){
 // Keep each submission at one instant. Multiple matching timestamps in one
 // stream are intentionally treated as ambiguous by the Workbench reader.
 const slots=Array.from({length:Math.max(...stops.map(s=>s.said.length))},(_,i)=>'report_'+(i+1))
 const fields=[
  ['first_response_ms','ms'],['judgement_ms','ms'],['total_ms','ms'],['stop_number','count'],
  ['scheduled_stop_s','s'],['freeze_browser_ms','ms'],['submit_browser_ms','ms'],label('believed_steering'),label('believed_pedals'),
  label('believed_miss'),['miss_confidence','%'],label('intended_action'),['report_count','count'],
  ...slots.flatMap(key=>[label(key+'_kind'),[key+'_x','normalized'],label(key+'_place'),label(key+'_noticed')])
 ]
 const rows=stops.map((s,i)=>[s.shownTime??s.t,s.firstMs,s.beliefMs,s.totalMs,i+1,s.t,s.freezeMs,s.submittedMs,s.steering,s.pedals,s.missed,
  s.missed==='Unsure'?null:s.missedSure,s.action,s.said.length,
  ...slots.flatMap((_,j)=>{
   const a=s.said[j]
   return [a?.kind,a?.x,Number.isFinite(a?.x)?placeOf(a.x):null,a?.noticed]
  })
 ])
 return {fields,rows}
}

export function arWorkbench(run){
 if(!Number.isFinite(run.shownTime)||run.shownTime<0||run.phase==='intro')throw Error('No road frame was shown in this run.')
 const recipe=readRecipe(run.recipe),setup=setupFrom(recipe),steps=plan(setup),setupID=recipeID(recipe)
 const length=durationOf(setup),end=Math.min(length,run.shownTime,run.elapsed??length)
 if(!Number.isFinite(end)||end<0)throw Error('Invalid run duration.')
 const {id,participant,session,condition,started,finished,reason,phase,stops}=run
 if(!Array.isArray(stops)||stops.some((s,i)=>!s||s.t!==recipe.stops[i]||!Number.isFinite(s.shownTime??s.t)||
  (s.shownTime??s.t)>end||(s.shownTime??s.t)<0||(i&&(s.shownTime??s.t)<=(stops[i-1].shownTime??stops[i-1].t))||
  !Array.isArray(s.said)||s.said.length>200))throw Error('Check the recorded probes and their frame times.')
 const sources=[],conditions=[],annotations=[]
 function add(key,label,clockLabel,rateHz,fields,rows,recorded=false){
  sources.push({id:key,label,clockLabel,trial:id,participantId:participant,sessionId:session,runId:id,condition,setupID,
   filename:'ar-'+id+'.json',sheet:key,category:recorded?'event':'vehicle',provenance:recorded&&!run.synthetic?'RECORDED':'SIMULATED',
   epoch:'Elapsed',timeIndex:0,timeUnit:'s',rateHz,anchors:[{local:0,study:0}],
   headers:[recorded?'freeze_frame_s':'stimulus_s',...fields.map(([name])=>name)],
   channels:fields.map(([key,unit,type='scalar'],i)=>({key,unit,type,column:i+1,validityIndex:null})),
   rows:rows.map(row=>row.map(cell=>cell??null))})
 }
 const drive=driveOf(setup),journey=drive.journey?journeyTimeline(drive):null
 const concepts=recipe.scene?.caseId?.startsWith('concept-')||recipe.scene?.sequence?.some(e=>e.kind.startsWith('concept-'))||
  journey?.some(e=>e.scenario?.startsWith('concept-'))
 const objectIds=Object.keys(setup.items),stimulus=signals(objectIds,concepts,journey,drive)
 const frame=t=>worldRow(t,setup,steps,setupID,condition,objectIds,concepts)
 const seconds=drive.sameRoad?'One simulated road. Continuous seconds exclude pauses. Event station is driver distance at the scripted trigger. Reference is the road location ahead. Actors can appear in adjacent sections. Their event numbers identify their source.'+
  (drive.weatherByEvent?' Event weather is the target at the trigger. Weather levels are simulated visual settings (0–100%). Blend is the fraction of the next preset.':''):
  journey?'Continuous drive seconds excluding pauses. Section time starts at zero on each road or connector. Scene time follows the local source. Cue times use the continuous clock. All road states are scripted.':
  'Scripted clip seconds, excluding probe pauses. Authored states, no measured controls or frame rate.'
 // Workbench holds a sampled value for one period. Emit only complete
 // deciseconds, with an instantaneous final frame for interrupted runs.
 const bins=Math.floor(end*hz)
 const grid=Array.from({length:bins},(_,i)=>frame(i/hz))
 if(grid.length)add('ar_scene','AR · scripted road and cues',seconds,hz,stimulus,grid)
 if(stops.length){
  const {fields,rows}=answers(stops)
  add('ar_answers','Browser answers · at freeze times',
   'Time key is the stimulus shown. Durations use the monotonic browser clock in ms. No wall-clock alignment.',null,fields,rows,true)
 }
 if(end<length){
  // Prefix the duplicate state names so the two authority strips in Review
  // always refer to the regular timeline, even for an abbreviated pilot.
  const instant=grid.length?stimulus.map(([name,...rest])=>['end_'+name,...rest]):stimulus
  add('ar_last','AR · interrupted frame',seconds,null,instant,[frame(end)])
 }
 const summary=probes(run),evidence=runRows(run).filter(r=>r.stop)
 const objectFields=[label('exposure_eligible'),label('exposure_reason'),label('exposure_view'),
  ['visible_fraction','normalized'],['angular_size_deg','deg'],['exposure_ms','ms'],['prior_exposure_ms','ms'],
  ['cue_overlap_fraction','normalized'],label('false_detection'),label('display_stale_after_exit'),label('kind_match'),label('zone_match')]
 if(run.manifest&&evidence.length){
  const totals=['world_n','world_recalled','exposed_n','exposed_recalled','exposure_unknown_n']
  const ids=objectIds.filter(id=>evidence.some(row=>row.item===id))
  const fields=[...totals.map(k=>[k,'count']),...ids.flatMap(id=>objectFields.map(([k,...rest])=>[channel(id)+'_'+k,...rest]))]
  const rows=summary.map(p=>{
   const set=evidence.filter(r=>r.stop===p.stop)
   return [p.frame_s,...totals.map(key=>set[0]?.[key]),...ids.flatMap(id=>{
    const row=set.find(r=>r.item===id)
    return objectFields.map(([key])=>row?.[key]===''?null:row?.[key])
   })]
  })
  add('ar_exposure','AR · exposure and recall','Derived per submitted freeze from simulated geometry and answers. No eye measurement.',null,fields,rows)
  sources.at(-1).provenance='ESTIMATED'
 }
 // The plan is retained in full. Only reached sections belong on a run's
 // timeline, and an interrupted section ends on the last submitted frame.
 if(journey)for(const section of journey){
  if(section.start_s>=end)break
  const {kind,number,scenario}=section
  annotations.push({id:'journey_'+kind+'_'+number,type:'state',start:section.start_s,end:Math.min(section.end_s,end),rater:'DriverScope',
   label:scenario?(drive.sameRoad?'Section ':'Drive ')+number+' · '+scenario:'Connector '+number+' · '+section.length_m+' m',
   notes:'Simulated road. Planned distance '+section.length_m.toFixed(1)+' m.'+(end<section.end_s?' Section incomplete.':'')})
  if(drive.sameRoad&&section.event_trigger_s<=end)annotations.push({
   id:'event_trigger_'+number,type:'point',start:section.event_trigger_s,end:null,rater:'DriverScope',
   label:'Trigger '+number+' · '+scenario+(section.event_weather?' · '+section.event_weather:''),
   notes:'Simulated trigger at '+section.event_station_m+' m. Road reference at '+section.event_reference_m+' m. Visibility and cue timing may differ.'})
 }
 for(const [i,t] of recipe.stops.entries()){
  if(t>end)break
  const p=summary[i]
  const event={id:'freeze_'+(i+1),type:'point',start:p?.frame_s??t,end:null,rater:'DriverScope',
   label:'Freeze '+(i+1)+(p?' · submitted':' · no submission'),
   notes:p?'Programmed steering / pedals: '+p.steering+' / '+p.pedals+'. Browser answer: '+(p.believed_steering||'—')+' / '+(p.believed_pedals||'—')+'. Response row '+(i+1)+' uses stimulus time.':'No submitted answer. Exclude from response scoring.'}
  const count=evidence.find(r=>r.stop===p?.stop)
  if(p?.weather_blend!=null)event.notes+=' Simulated weather at pause: '+p.weather+'.'
  if(count)event.notes+=' World recall '+count.world_recalled+'/'+count.world_n+'. Forward recall '+count.exposed_recalled+'/'+count.exposed_n+'. '+evidence.filter(r=>r.stop===p.stop&&r.exposure_reason).map(r=>r.item+' · '+r.exposure_reason).join('. ')
  annotations.push(event)
 }
 if(run.capture&&run.manifest?.task.active){
  const {onset,inputs}=run.capture
  const point=(id,start,label,notes)=>annotations.push({id,type:'point',start,end:null,rater:'DriverScope',label,notes})
  if(onset)point('active_onset',onset.scene_s,'First eligible frame · '+run.manifest.task.target,'Modeled forward frame '+onset.frame+'. Browser submission '+onset.submitted_ms+' ms.'+
   (drive.sameRoad?' Object from event '+onset.leg+' in section '+onset.section_number+'.':''))
  inputs.forEach((q,i)=>point('active_input_'+i,q.scene_s,'Report · '+q.result,'Last submitted frame '+q.frame+'. Browser clock '+q.browser_ms+' ms. No vehicle control.'))
 }
 for(const row of grid){
  const mode=row[4],last=conditions.at(-1)
  if(last?.mode===mode)continue
  if(last)last.end=row[0]
  conditions.push({id:'segment_'+(conditions.length+1),label:condition+' · '+styles[setup.style]+' · '+mode,mode,start:row[0],end})
 }
 const ar={id,participant,session,condition,started,finished,reason,phase,practice:run.practice??null,assignment:run.assignment??null,
  recipe,setupID,...(journey?{journey}:{}),shownTime:run.shownTime,elapsed:run.elapsed??null,exportedThrough:end,
  ...(drive.sameRoad?{spacing:'events',event_gaps_m:recipe.scene.journey.gaps}:{}),
  ...(drive.weatherByEvent?{weather_plan:weatherPlan(drive)}:{}),
  stimulusClock:seconds,responseClock:'Browser durations from question onset. Frame time identifies the stimulus only.',
  coordinates:'Road x right, z forward in metres. Cue x/y are screen fractions from top left. Report x is a position on the response line.',
  manualInput:'UNKNOWN',hardwareAlignment:'UNKNOWN',browserTiming:{origin:'Begin · monotonic milliseconds including pauses',elapsedMs:run.elapsedMs??null,submittedFrames:run.draws??null,maxIntervalMs:run.maxFrameMs??null,clampedMs:run.clippedMs??null}}
 Object.assign(ar,{exposureRule,probeEvidence:evidence,experiment:run.manifest??null,capture:run.capture??null,
  taskResult:responseStats(run),policyDecisions:setup.opt.labs?policyLog(setup,end):null})
 return {schema:'driverscope.wet/1',name:'AR windscreen · '+participant+' · '+condition,code:id,
  sources,conditions,annotations,audit:[],ar}
}
