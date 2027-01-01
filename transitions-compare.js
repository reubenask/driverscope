import {icon} from './icons.js'
import {resources,names} from './wet-dwam-model.js'
import {alternatives,profiles,phases,comparisonCSV} from './transitions-phases.js'

const when=t=>Number(t.toFixed(2))+' s'
const titles={responded:'Driver took control',timeout:'No response',late:'Late takeover',interrupted:'Emergency stop',pending:'Awaiting response'}
const phaseNames={before:'Before',during:'During',after:'After'}
const point=v=>Math.abs(v)<.005?'0.00':(v>0?'+':'−')+Math.abs(v).toFixed(2)
const tone=k=>({V:'#2365a6',head:'#087a71',upper:'#7651a3',lower:'#a45418'})[k]
function outcome(p){
 const detail=[]
 if(p.outcome==='pending')return 'Request at '+when(p.request)+' · deadline '+when(p.deadline)
 if(p.response!==null&&p.braking===null)detail.push('Manual at '+when(p.response)+' · '+when(p.response-p.request)+' after request')
 if(p.braking!==null){
  detail.push('Braking at '+when(p.braking)+(Number.isFinite(p.brakeSpeed)?' from '+Number(p.brakeSpeed.toFixed(1))+' km/h':''))
  if(p.stopped!==null)detail.push('Stopped at '+when(p.stopped))
  else if(p.response!==null)detail.push('Manual at '+when(p.response))
  else detail.push('Stop in progress')
 }
 return detail.join(' · ')
}
function timeRange(phase){
 return phase?Number(phase.start.toFixed(2))+'–'+when(phase.end):'Pending'
}
function note(p){
 const info=[]
 if(p.outcome==='pending')info.push('Continue the drive to see the outcome.')
 if(p.braking!==null)info.push('Workload is unavailable during the automatic stop.')
 const missing=phases.filter(k=>p[k]?.reason==='no-full-block')
 if(missing.length)info.push('No complete 2 s block in '+missing.map(k=>phaseNames[k]).join(' or ')+'.')
 if(phases.some(k=>p[k]?.reason==='no-block-data'))info.push('Block values are missing from this run.')
 if(!p.before.complete||(p.after&&!p.after.complete&&p.braking===null))info.push('Partial window at the drive or event boundary.')
 return info.join(' ')
}
function panel({profile:p,kind},i,key,extent){
 const delta=key==='change'
 const cell=(k,name)=>{
  const span=p[name],score=span?.scores[k]
  // Show the actual baseline even when the other columns display changes.
  const value=score?.[name==='before'?'mean':key]
  if(!Number.isFinite(value))return '<td class="ct-na" aria-label="Unavailable">—</td>'
  const w=Math.min(50,50*Math.abs(value)/extent)
  const desc=score.n+(score.n===1?' valid block':' valid blocks')
  return `<td data-score="${value}" title="${desc}"><b>${point(value)}</b><span class="ct-meter" aria-hidden="true"><i style="left:${value<0?50-w:50}%;width:${w}%"></i></span></td>`
 }
 const extra=note(p)
 const tag=kind==='attempt'?'Your drive':'Scripted example'
 const text=titles[p.outcome]
 return `<article class="ct-outcome" data-kind="${kind}" data-result="${p.outcome}">
  <div class="ct-outcome-top"><div><small>${tag}</small><h3>${text}</h3></div>
  <button type="button" data-watch="${i}" aria-label="Replay ${tag} · ${text}">${icon('play')} Replay</button></div>
  <div class="ct-result">${outcome(p)}</div>
  <table aria-label="${text} · ${delta?'Changes from baseline':'Phase means'}">
   <thead><tr><th>Workload</th>${phases.map(k=>`<th scope="col">${delta?(k==='before'?'Baseline':'Δ '+phaseNames[k]):phaseNames[k]}<small>${timeRange(p[k])}</small></th>`).join('')}</tr></thead>
   <tbody>${resources.map(k=>`<tr data-metric="${k}" style="--ink:${tone(k)}"><th scope="row"><span>${k==='V'?'VWI':'PWR'}</span> ${names[k]}</th>${phases.map(name=>cell(k,name)).join('')}</tr>`).join('')}</tbody>
   <tfoot><tr><th scope="row">2 s blocks</th>${phases.map(k=>'<td>'+(p[k]?.blocks.length??'—')+'</td>').join('')}</tr></tfoot>
  </table>${extra?'<p class="ct-phase-note">'+extra+'</p>':''}
 </article>`
}

// Keep alternative timelines isolated. A pending request never turns into
// a missed response just because a preview has played through to the end.
export function compareTakeovers(host,run,{session,view,watch,download}){
 const observed=profiles(run)
 let planned
 if(!observed.length){
  const future=session.fork(run.inputs)
  planned=profiles(future.report(future.limit())).find(p=>p.request>run.elapsed)
 }
 if(!observed.length&&!planned){
  host.innerHTML='<h2>Takeover workload</h2><p>No takeover request in this drive. Choose “Fog ahead” in Set up to compare a response with an automatic stop.</p>'
  return
 }
 if(view.index==null||view.index>=observed.length)view.index=Math.max(0,observed.length-1)
 const select=observed.length>1?`<select aria-label="Takeover request" id="ct-episode">${observed.map(p=>`<option value="${p.index}" ${p.index===view.index?'selected':''}>Request ${p.index+1} · ${when(p.request)}</option>`).join('')}</select>`:''
 host.innerHTML=`<div class="ct-compare-toolbar"><h2>Takeover workload</h2>${select}
  <select aria-label="Score display" id="ct-score"><option value="mean">Phase means</option><option value="change">Change from before</option></select>
  <select aria-label="Time before and after" id="ct-width"><option value="5">5 s either side</option><option value="10">10 s either side</option></select>
  <button id="ct-phase-csv">Comparison CSV</button></div>
  <div id="ct-outcome-text" aria-live="polite"></div>
  <div class="ct-pair"></div>
  <p class="ct-distinction">“During” covers the wait for a response. Longer waits can include more blocks. Scores come from simulated eye and body signals.</p>
  <details class="ct-note"><summary>How the comparison works</summary>
   <p>Before ends at the request. During runs from the request until the driver confirms control or automatic braking starts. After starts at that event. A late override ends the braking window. An unresolved request stays open.</p>
   <p>Each column averages complete, non-overlapping two-second blocks entirely within the phase. The grid restarts at the next whole second after a mode change. Blocks crossing a boundary are excluded. The live chart can differ because it uses up to six seconds of history.</p>
   <p>Visual Workload Index (VWI) and regional Physical Workload Redistribution (PWR) are separate signed scores. Change subtracts the Before mean in the same row. Bars share a zero line and scale. A dash means unavailable. Counts describe time blocks for one fictional driver.</p>
   <p>Scripted examples reuse the same road, conditions and earlier inputs. One example uses a response after three seconds, or at the midpoint if the interval is shorter than six seconds. The other gives no response. Examples are excluded from the drive log and study. Zero is the average of the four matched control conditions. The simulator models workload by control allocation only. These numbers cannot establish what a person felt or why they did not respond.</p>
  </details>`
 const q=s=>host.querySelector(s)
 q('#ct-score').value=view.key
 q('#ct-width').value=String(view.width)
 function update(){
  const current=profiles(run,view.width)[view.index],p=current??planned
  const options=alternatives(session,p,view.width)
  const entries=current?[{run,profile:current,kind:'attempt',track:session}]:[]
  if(!current)entries.push(...options)
  else if(current.outcome==='responded'||current.outcome==='pending'||current.outcome==='late'){
   entries.push(...options.filter(o=>o.kind==='unanswered'))
  }else if(current.outcome==='timeout')entries.push(...options.filter(o=>o.kind==='answered'))
  const extent=Math.max(.1,...entries.flatMap(({profile})=>phases.flatMap(name=>resources.map(k=>Math.abs(profile[name]?.scores[k][name==='before'?'mean':view.key]??0)))))
  q('#ct-outcome-text').innerHTML=`<span>Request at <b>${when(p.request)}</b> · deadline <b>${when(p.deadline)}</b></span>
  <span>${current?'Your drive uses the simulation clock.':'Preview only. Play the drive to record your own response.'}</span>`
  if(!entries.length)q('#ct-outcome-text').textContent='Play this drive to inspect the request and any interruption.'
  const pair=q('.ct-pair')
  pair.innerHTML=entries.map((e,i)=>panel(e,i,view.key,extent)).join('')
  for(const b of pair.querySelectorAll('[data-watch]'))b.onclick=()=>watch(entries[+b.dataset.watch])
  q('#ct-phase-csv').disabled=!entries.length
  q('#ct-phase-csv').onclick=()=>download('comparison.csv','text/csv;charset=utf-8',comparisonCSV(entries))
 }
 q('#ct-score').onchange=e=>{view.key=e.target.value;update()}
 q('#ct-width').onchange=e=>{view.width=+e.target.value;update()}
 if(select)q('#ct-episode').onchange=e=>{view.index=+e.target.value;update()}
 update()
}
