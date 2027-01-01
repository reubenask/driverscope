// Phase summaries use complete, disjoint two-second bins from the signal
// source. The live display's trailing estimates have different time support.
import {resources} from './wet-dwam-model.js'
import {episodes,transferDetails} from './transitions-episodes.js'
import {csv} from './wet-report.js'

export const phases=['before','during','after']
const finite=Number.isFinite
const metrics=fn=>Object.fromEntries(resources.map(key=>[key,fn(key)]))
const mean=values=>values.length?values.reduce((a,v)=>a+v,0)/values.length:null
export function profiles(run,width=5){
 const blocks=run.blocks??[]
 if(!Array.isArray(blocks)||blocks.some((b,i)=>!finite(b?.start)||!finite(b.end)||b.end-b.start!==2||
  b.start<0||b.end>run.elapsed||(i&&blocks[i-1].end>b.start)))throw Error('Check workload block times.')
 return episodes(run,width).map(ep=>{
  const speedAt=type=>run.events.find(e=>e.type===type&&e.t===ep[type])?.speed??null
  const output={...ep,width,grid:run.blockGrid??'mode',requestSpeed:speedAt('request'),brakeSpeed:speedAt('braking')}
  for(const name of phases){
   const span=ep[name]
   if(!span)continue
   const stop=name==='after'&&ep.braking!=null
   const bins=stop?[]:blocks.filter(b=>b.start>=span.start&&b.end<=span.end)
   const scores=metrics(key=>{
    const values=bins.map(b=>b[key]).filter(finite)
    const m=mean(values),before=output.before.scores?.[key].mean
    return {mean:m,n:values.length,change:finite(m)&&finite(before)?m-before:null}
   })
   const reason=stop?'automatic-stop':!bins.length?(run.blocks?'no-full-block':'no-block-data'):null
   output[name]={...span,scores,reason,blocks:bins.map(b=>b.start)}
  }
  return output
 })
}

// Hold commands before this request fixed. Only the selected hypothetical
// command changes. Examples have their own timelines and no self-reports.
const seconds=t=>Math.round(t*1e9)/1e9
export const responseLimit=ep=>seconds(ep.deadline-ep.request)
export function defaultTimes(ep){
 const limit=responseLimit(ep)
 const delays=[2,5].filter(t=>t<=limit)
 if(limit>0&&delays.length<2&&!delays.includes(limit))delays.push(limit)
 return [...delays,null]
}
export function alternatives(session,episode,width=5,delays=defaultTimes(episode)){
 const {request,index}=episode
 // Keep windscreen choices on their original clock in all matched replays.
 const prior=session.inputs.filter(e=>e.t<request||e.type==='display'||e.type==='fault')
 if(!Array.isArray(delays)||delays.some(d=>d!==null&&(!finite(d)||d<=0||d>responseLimit(episode))))
  throw new RangeError('Choose a positive time up to the response deadline.')
 function make(inputs,delay){
  const track=session.fork([...inputs].sort((a,b)=>a.t-b.t))
  const run=track.report(track.limit(),'request')
  const result=profiles(run,width)[index]
  if(!result||result.request!==request||result.deadline!==episode.deadline)return null
  return {track,run,profile:result,delay,kind:delay===null?'unanswered':'answered'}
 }
 const no=make(prior,null)
 if(no?.profile.outcome!=='timeout')return []
 const entries=[]
 for(const delay of new Set(delays)){
  if(delay===null){entries.push(no);continue}
  const t=seconds(request+delay)
  if(t<=request||t>episode.deadline)throw new RangeError('Response time is outside this request.')
  const yes=make([...prior,{t,mode:'manual',playback:'scripted'}],delay)
  if(yes?.profile.outcome==='responded'&&yes.profile.response===t)entries.push(yes)
 }
 return entries
}

export const intervals=[2,4,6,10]
export const assumption='Synthetic signals only. Higher automation modes reuse the combined support template (NOP). Manual control restarts its template. These comparisons cannot establish an AR effect or a causal workload difference.'
const horizon=10
// Use the actual block boundaries. A fractional request or mode change can
// leave a gap. Shifting or filling that gap would change the comparison.
function trajectory({profile:p,run}){
 const origin=p.request
 const next=run.events.filter(e=>e.type==='request')[p.index+1]
 const limit=Math.min(origin+horizon,next?.t??Infinity,p.braking??Infinity,run.elapsed)
 const changes=run.events.filter(e=>e.t>origin&&e.t<limit&&['takeover','intervention','mode','braking','stopped'].includes(e.type))
 return (run.blocks??[]).filter(b=>b.start>=origin&&b.end<=limit&&b.end-b.start===2&&
  !changes.some(e=>b.start<e.t&&e.t<b.end)).map(b=>({
   start:b.start-origin,end:b.end-origin,proxy:b.proxy??null,
   ...metrics(k=>finite(b[k])?b[k]:null)
  }))
}
export function comparisonSnapshot(entries,view={}){
 if(!entries.length)return null
 const {basis='whole',interval=2,metric='V',phase='during',key='mean'}=view
 if(!intervals.includes(interval))throw RangeError('Choose a matched interval of 2, 4, 6 or 10 seconds.')
 if(!['whole','matched'].includes(basis)||!resources.includes(metric))throw Error('Check the comparison settings.')
 const {request,deadline,index,width}=entries[0].profile
 if(entries.some(({profile:p})=>p.request!==request||p.deadline!==deadline||p.index!==index))
  throw Error('Compare cases from the same request.')
 if(entries.some(({run})=>run.workloadSource?.exportable===false||['recorded','live'].includes(run.workloadSource?.kind)))
  throw Error('Scripted comparisons require simulated inputs.')
 const paths=entries.map(trajectory)
 const maps=paths.map(path=>new Map(path.filter(b=>b.end<=interval).map(b=>[b.start,b])))
 const shared=[...maps[0].keys()].filter(start=>maps.every(map=>map.has(start)))
 // Invalidity on one channel only removes that interval for that channel.
 // Never compare different observations merely because their counts match.
 const valid=metrics(k=>entries.length<2?[]:shared.filter(start=>maps.every(map=>finite(map.get(start)[k]))))
 const result=entries.map(({run,profile,kind,delay},i)=>({
  kind,delay:delay??null,profile,inputs:run.inputs??[],transfer:transferDetails(run,profile),trajectory:paths[i],
  matched:metrics(k=>{
   const starts=valid[k],n=starts.length
   return {starts,n,mean:mean(starts.map(t=>maps[i].get(t)[k])),
    reason:n?null:entries.length<2?'one-case':!shared.length?'no-common-block':'missing-signal'}
  })
 }))
 return structuredClone({schema:'driverscope.takeover-comparison/1',provenance:'SIMULATED',assumption,
  settings:{basis,interval,metric,phase,score:basis==='matched'?'mean':key,request,deadline,index,width,trajectorySeconds:horizon},
  method:'Elapsed seconds from request. Matched means use only identical complete two-second intervals within [0, interval) with valid values in every selected case, separately for each measure. Trajectories use all available complete blocks to +10 s, stopping at braking or the next request. Manual confirmation is a simulated input. Stabilization is unmeasured.',
  entries:result})
}

export function comparisonCSV(entries,note,view={}){
 // Keep accepting legacy summaries without a journal in whole-phase mode.
 const snapshot=entries.every(e=>e.run)?comparisonSnapshot(entries,view):null
 const matched=view.basis==='matched'
 if(matched&&!snapshot)throw Error('A matched comparison needs the original block times.')
 const source=note?.kind==='hypothetical'?[note.label,JSON.stringify(note.settings)]:[]
 const header=['provenance','timeline','request_number','request_s','deadline_s','outcome','response_s',
  'braking_s','brake_speed_kmh','stopped_s','window_s','phase','start_s','end_s','complete','block_starts_s','resource','mean','change_from_before','valid_blocks','missing_reason','comparison_case','response_delay_s','block_grid']
 if(source.length)header.push('workload_source','workload_note')
 if(snapshot)header.push('comparison_basis','matched_interval_s','matched_starts_relative_s','matched_valid_blocks','matched_mean','matched_missing_reason',
  'first_input_s','first_input_delay_s','first_input_action','first_input_playback','first_input_result',
  'steering_return_s','steering_return_delay_s','steering_status','pedals_return_s','pedals_return_delay_s','pedals_status',
  'role_transfer_s','role_transfer_delay_s','stabilization','trajectory_json','assumptions')
 const rows=[header]
 for(const [i,{kind,profile:p}] of entries.entries()){
  const data=snapshot?.entries[i],details=data?.transfer,settings=snapshot?.settings
  const wait=p.response==null?null:seconds(p.response-p.request)
  const id=kind==='answered'?'response_'+wait+'s':kind
  for(const phase of matched?['matched']:phases){
   for(const k of resources){
    const m=data?.matched[k]
    const cell=matched?{start:p.request,end:p.request+settings.interval,complete:m.n*2===settings.interval,
     scores:data.matched,blocks:m.starts.map(t=>t+p.request),reason:m.reason}:p[phase]
    const x=cell?.scores[k]
    const extras=snapshot?[settings.basis,settings.interval,m.starts.join(' | '),m.n,m.mean,m.reason,
     details.firstInput?.t,details.firstInput?.delay,details.firstInput?.action,details.firstInput?.playback,details.firstInput?.result,
     details.steering.t,details.steering.delay,details.steering.status,details.pedals.t,details.pedals.delay,details.pedals.status,
     details.complete?.t,details.complete?.delay,details.stabilization,
     JSON.stringify(data.trajectory.map(b=>({start:b.start,end:b.end,value:b[k],proxy:b.proxy}))),assumption]:[]
    rows.push(['SIMULATED',kind,p.index+1,p.request,p.deadline,p.outcome,p.response,p.braking,p.brakeSpeed,p.stopped,
     matched?settings.interval:p.width,phase,cell?.start,cell?.end,cell?.complete,cell?.blocks.join(' | '),k==='V'?'vwi':'pwr_'+k,x?.mean,x?.change,x?.n,
     !cell?'request-pending':cell.reason??(!x?.n?'missing-signal':null),id,wait,p.grid,...source,...extras])
   }
  }
 }
 return csv(rows)
}
