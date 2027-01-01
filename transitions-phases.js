// Phase summaries use complete, disjoint two-second bins from the signal
// source. The live display's trailing estimates have different time support.
import {resources} from './wet-dwam-model.js'
import {episodes} from './transitions-episodes.js'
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
  const output={...ep,width,requestSpeed:speedAt('request'),brakeSpeed:speedAt('braking')}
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
export function alternatives(session,episode,width=5){
 const {request,index}=episode
 const prior=session.inputs.filter(e=>e.t<request)
 function make(inputs,kind){
  const track=session.fork(inputs)
  const run=track.report(track.limit())
  const result=profiles(run,width)[index]
  if(!result||result.request!==request)return null
  return {track,run,profile:result,kind}
 }
 const no=make(prior,'unanswered')
 if(!no||no.profile.outcome!=='timeout')return []
 const delay=Math.min(3,(no.profile.deadline-request)/2)
 if(!(delay>0))return [no]
 const yes=make([...prior,{t:request+delay,mode:'manual',playback:'scripted'}],'answered')
 return yes?.profile.outcome==='responded'?[yes,no]:[no]
}

export function comparisonCSV(entries){
 const header=['provenance','timeline','request_number','request_s','deadline_s','outcome','response_s',
  'braking_s','brake_speed_kmh','stopped_s','window_s','phase','start_s','end_s','complete','block_starts_s','resource','mean','change_from_before','valid_blocks','missing_reason']
 const rows=[header]
 for(const {kind,profile:p} of entries){
  for(const phase of phases){
   const cell=p[phase]
   for(const k of resources){
    const x=cell?.scores[k]
    rows.push(['SIMULATED',kind,p.index+1,p.request,p.deadline,p.outcome,p.response,p.braking,p.brakeSpeed,p.stopped,
     p.width,phase,cell?.start,cell?.end,cell?.complete,cell?.blocks.join(' | '),k==='V'?'vwi':'pwr_'+k,x?.mean,x?.change,x?.n,
     !cell?'request-pending':cell.reason??(!x?.n?'missing-signal':null)])
   }
  }
 }
 return csv(rows)
}
