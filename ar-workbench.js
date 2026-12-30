// One AR run per Workbench file. This module is part of Illustration and has
// no dependency on the Workbench parsers, renderer or spreadsheet libraries.
import {items,length,plan,styles} from './ar-drive.js'
import {readRecipe,recipeID,setupFrom} from './ar-recipe.js'
import {presentation} from './ar-presentation.js'
import {probes,placeOf} from './ar-study.js'

const hz=10
const label=key=>[key,'label','categorical']
const axis=owner=>owner==='Driver'?'human':owner==='System'?'machine':null
const objectSignals=[
 ['road','state'],['detected','state'],['confidence','normalized'],['x_m','m'],['z_m','m'],
 label('view_channel'),label('shown'),label('cue_reason'),['cue_source_s','s'],['cue_x','normalized'],['cue_y','normalized'],
 ['cue_confidence','normalized'],['delayed','state'],label('locked_to'),label('cue_text'),['cue_planned','state']
]
const objectIds=Object.keys(items)
const stimulus=[
 ['speed','km/h'],label('lateral_authority'),label('longitudinal_authority'),label('mode'),
 ['road_count','count'],['detection_count','count'],['cue_count','count'],label('confirmation'),
 ['scene_s','s'],['limit_display','km/h'],label('setup_id'),label('condition'),label('display'),
 ...objectIds.flatMap(id=>objectSignals.map(([name,...rest])=>[id+'_'+name,...rest]))
]
function worldRow(t,setup,steps,setupID,condition){
 const s=presentation(t,setup,steps),{steering,pedals,message}=s.authority
 const mode=steering==='System'?(pedals==='System'?'combined':'steering'):(pedals==='System'?'pedal':'manual')
 const objects=new Map(s.list.map(o=>[o.id,o]))
 return [t,s.speed,axis(steering),axis(pedals),mode,s.list.filter(o=>o.road).length,s.list.filter(o=>o.car).length,
  s.told.length,message||null,s.sceneTime,s.limit,setupID,condition,setup.style,
  ...objectIds.flatMap(id=>{
   const o=objects.get(id)
   return [o?.road?1:0,o?.car?1:0,o?.confidence,o?.road?o.x:null,o?.road?o.z:null,
    o?.viewChannel??'absent',o?.shown??'nothing',o?.reason,o?.cueTime,o?.cueX,o?.cueY,o?.cueConfidence,
    o?.cueTime==null?null:Number(o.stale),o?.lockedTo,o?.cueText,o?.driver?1:0]
  })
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
 const end=Math.min(length,run.shownTime,run.elapsed??length)
 if(!Number.isFinite(end)||end<0)throw Error('Invalid run duration.')
 const recipe=readRecipe(run.recipe),setup=setupFrom(recipe),steps=plan(setup),setupID=recipeID(recipe)
 const {id,participant,session,condition,started,finished,reason,phase,stops}=run
 if(!Array.isArray(stops)||stops.some((s,i)=>!s||s.t!==recipe.stops[i]||!Number.isFinite(s.shownTime??s.t)||
  (s.shownTime??s.t)>end||(s.shownTime??s.t)<0||(i&&(s.shownTime??s.t)<=(stops[i-1].shownTime??stops[i-1].t))||
  !Array.isArray(s.said)||s.said.length>200))throw Error('Check the recorded probes and their frame times.')
 const sources=[],conditions=[],annotations=[]
 function add(key,label,clockLabel,rateHz,fields,rows,recorded=false){
  sources.push({id:key,label,clockLabel,trial:id,participantId:participant,sessionId:session,runId:id,condition,setupID,
   filename:'ar-'+id+'.json',sheet:key,category:recorded?'event':'vehicle',provenance:recorded?'RECORDED':'SIMULATED',
   epoch:'Elapsed',timeIndex:0,timeUnit:'s',rateHz,anchors:[{local:0,study:0}],
   headers:[recorded?'freeze_frame_s':'stimulus_s',...fields.map(([name])=>name)],
   channels:fields.map(([key,unit,type='scalar'],i)=>({key,unit,type,column:i+1,validityIndex:null})),
   rows:rows.map(row=>row.map(cell=>cell??null))})
 }
 const frame=t=>worldRow(t,setup,steps,setupID,condition)
 const seconds='Scripted clip seconds, excluding probe pauses. Authored states, no measured controls or frame rate.'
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
 const summary=probes(run)
 for(const [i,t] of recipe.stops.entries()){
  if(t>end)break
  const p=summary[i]
  const event={id:'freeze_'+(i+1),type:'point',start:p?.frame_s??t,end:null,rater:'DriverScope',
   label:'Freeze '+(i+1)+(p?' · submitted':' · no submission'),
   notes:p?'Programmed steering / pedals: '+p.steering+' / '+p.pedals+'. Browser answer: '+(p.believed_steering||'—')+' / '+(p.believed_pedals||'—')+'. Response row '+(i+1)+' uses stimulus time.':'No submitted answer. Exclude from response scoring.'}
  annotations.push(event)
 }
 for(const row of grid){
  const mode=row[4],last=conditions.at(-1)
  if(last?.mode===mode)continue
  if(last)last.end=row[0]
  conditions.push({id:'segment_'+(conditions.length+1),label:condition+' · '+styles[setup.style]+' · '+mode,mode,start:row[0],end})
 }
 const ar={id,participant,session,condition,started,finished,reason,phase,practice:run.practice??null,assignment:run.assignment??null,
  recipe,setupID,shownTime:run.shownTime,elapsed:run.elapsed??null,exportedThrough:end,
  stimulusClock:seconds,responseClock:'Browser durations from question onset. Frame time identifies the stimulus only.',
  coordinates:'Road x right, z forward in metres. Cue x/y are screen fractions from top left. Report x is a position on the response line.',
  manualInput:'UNKNOWN',hardwareAlignment:'UNKNOWN',browserTiming:{origin:'Begin · monotonic milliseconds including pauses',elapsedMs:run.elapsedMs??null,submittedFrames:run.draws??null,maxIntervalMs:run.maxFrameMs??null,clampedMs:run.clippedMs??null}}
 return {schema:'driverscope.wet/1',name:'AR windscreen · '+participant+' · '+condition,code:id,
  sources,conditions,annotations,audit:[],ar}
}
