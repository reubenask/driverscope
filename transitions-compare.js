import {icon} from './icons.js'
import {resources,names} from './wet-dwam-model.js'
import {alternatives,defaultTimes,responseLimit,profiles,phases,comparisonCSV,comparisonSnapshot,intervals,assumption} from './transitions-phases.js'
import {transferDetails} from './transitions-episodes.js'
import {privateScores} from './transitions-review.js'

const when=t=>Number(t.toFixed(2))+' s'
const titles={responded:'Driver took control',timeout:'No response',late:'Late takeover',interrupted:'Emergency stop',pending:'Awaiting response'}
const phaseNames={before:'Before',during:'During',after:'After'}
const point=v=>Math.abs(v)<.005?'0.00':(v>0?'+':'−')+Math.abs(v).toFixed(2)
const tone=k=>({V:'#2365a6',head:'#087a71',upper:'#7651a3',lower:'#a45418'})[k]
function partialTime({run,profile:p}){
 return run.events.find(e=>e.requestAt===p.request&&e.partialAt!=null)?.partialAt
}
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
function scoreCell(p,k,name,key,extent){
 const span=p[name],score=span?.scores[k]
  // Show the actual baseline even when the other columns display changes.
  const value=score?.[name==='before'?'mean':key]
  if(!Number.isFinite(value))return '<td class="ct-na" aria-label="Unavailable" title="Unavailable">—</td>'
  const w=Math.min(50,50*Math.abs(value)/extent)
  const desc=score.n+(score.n===1?' valid block':' valid blocks')
  return `<td data-score="${value}" title="${desc}"><b>${point(value)}</b><span class="ct-meter" aria-hidden="true"><i style="left:${value<0?50-w:50}%;width:${w}%"></i></span></td>`
 }

function panel(entry,i,key,extent){
 const {profile:p,kind}=entry
 const delta=key==='change'
 const extra=note(p)
 const tag=kind==='attempt'?'Your drive':'Scripted example'
 const partial=partialTime(entry)
 const text=kind==='answered'?'Response after '+when(entry.delay):
  partial!=null&&p.outcome==='timeout'?'Incomplete takeover':titles[p.outcome]
 return `<article class="ct-outcome" data-kind="${kind}" data-delay="${entry.delay??kind}" data-result="${p.outcome}">
  <div class="ct-outcome-top"><div><small>${tag} · request at ${when(p.request)}</small><h3>${text}</h3></div>
  ${i==null?'':`<button type="button" data-watch="${i}" aria-label="Replay ${tag} · ${text}">${icon('play')} Replay</button>`}</div>
  <div class="ct-result">${partial==null?'':'Partial control at '+when(partial)+' · '}${outcome(p)}</div>
  <table aria-label="${text} · ${delta?'Changes from baseline':'Phase means'}">
   <thead><tr><th>Workload</th>${phases.map(k=>`<th scope="col">${delta?(k==='before'?'Baseline':'Δ '+phaseNames[k]):phaseNames[k]}<small>${timeRange(p[k])}</small></th>`).join('')}</tr></thead>
   <tbody>${resources.map(k=>`<tr data-metric="${k}" style="--ink:${tone(k)}"><th scope="row"><span>${k==='V'?'VWI':'PWR'}</span> ${names[k]}</th>${phases.map(name=>scoreCell(p,k,name,key,extent)).join('')}</tr>`).join('')}</tbody>
   <tfoot><tr><th scope="row">2 s blocks</th>${phases.map(k=>'<td>'+(p[k]?.blocks.length??'—')+'</td>').join('')}</tr></tfoot>
  </table>${extra?'<p class="ct-phase-note">'+extra+'</p>':''}
 </article>`
}


const caseName=e=>e.kind==='attempt'?'Your drive':e.kind==='answered'?when(e.delay):'No response'
const exact=t=>Number(t.toFixed(9))
const metricName=k=>(k==='V'?'VWI':'PWR')+' · '+names[k]
function matchedMatrix({entries,settings}){
 const support=entries[0].matched
 const {interval}=settings
 const count=interval/2
 const reasons=new Set()
 if(entries.length===1)reasons.add('Select at least two cases.')
 else for(const k of resources){
  const row=support[k]
  if(row.reason==='no-common-block')reasons.add('No complete block is shared by all cases in this interval.')
  if(row.reason==='missing-signal')reasons.add('At least one measure lacks valid signals across cases.')
  if(row.n&&row.n<count)reasons.add('Only part of the selected interval has shared data.')
 }
 return `<div class="ct-match-support" role="status">Request +0 to +${interval} s · means from identical two-second blocks, including any after manual control returns.
  ${reasons.size?'<b>'+[...reasons].join(' ')+'</b>':''}</div>
  <div class="ct-response-scroll"><table class="ct-matrix ct-matched" style="--cases:${entries.length}" aria-label="Matched means">
   <thead><tr><th scope="col">Workload</th>${entries.map(e=>`<th scope="col" data-kind="${e.kind}">${caseName(e)}</th>`).join('')}</tr></thead>
   <tbody>${resources.map(k=>{
    const s=support[k]
    const spans=s.starts.map(t=>'+'+exact(t)+'–'+exact(t+2)+' s').join(', ')
    return `<tr data-metric="${k}" style="--ink:${tone(k)}"><th scope="row">${metricName(k)}<small>${s.n} / ${count} blocks</small></th>
     ${entries.map(e=>s.n?`<td data-score="${e.matched[k].mean}"><b>${point(e.matched[k].mean)}</b><small>${spans}</small></td>`:
      '<td class="ct-na">Not comparable</td>').join('')}</tr>`
   }).join('')}</tbody></table></div>`
}

// Elapsed times use the simulator clock, excluding pauses. A control already
// held at the request cannot have an observed return time in this episode.
function transferTable(entries){
 const labels={steer:'Steer',brake:'Brake',accelerate:'Accelerate',manual:'Take control'}
 function at(event){
  if(event?.status==='retained')return 'Already held'
  if(event?.status==='pending')return 'Pending'
  if(event?.status==='unknown')return 'Unknown'
  return event?.t==null?'—':'+'+exact(event.delay)+' s'
 }
 return `<div class="ct-aligned-title"><h3>Control after the request</h3><small>Vehicle stabilization is unmeasured.</small></div>
 <div class="ct-response-scroll"><table class="ct-transfer" aria-label="Time from request to driver input and control">
  <thead><tr><th>Case</th><th>First input</th><th>Steering</th><th>Speed control</th><th>All roles</th></tr></thead>
  <tbody>${entries.map(e=>{
   const {firstInput:f,steering,pedals,complete}=e.transfer
   return `<tr><th scope="row">${caseName(e)}</th><td>${at(f)}${f?`<small>${labels[f.action]??'Input'} · ${f.playback??'Unknown'}${f.result==='denied'?' · denied':''}</small>`:''}</td>
    <td>${at(steering)}</td><td>${at(pedals)}</td><td>${e.profile.outcome==='pending'?'Pending':at(complete)}</td></tr>`
  }).join('')}</tbody></table></div>
 <small class="ct-transfer-note">Simulator seconds. First input counts steering, pedals or Take control. Each axis shows its first return to the driver. A dash means no recorded event. Button presses cannot establish driving performance.</small>`
}

function trajectoryPlot(snapshot){
 const {entries,settings:{metric:k,trajectorySeconds:span,basis}}=snapshot
 const extent=Math.max(.01,...entries.flatMap(e=>e.trajectory.map(b=>Math.abs(b[k]??0))))
 const axis=Array.from({length:span/2+1},(_,i)=>`<span>${i?'+'+i*2:'0'} s</span>`).join('')
 return `<div class="ct-trajectory" style="--ink:${tone(k)}">
  <div class="ct-align-row"><small>Request</small><div class="ct-align-scale">${axis}</div></div>
  ${entries.map(e=>{
   const blocks=e.trajectory.filter(b=>Number.isFinite(b[k]))
   const title=b=>'+'+exact(b.start)+'–'+exact(b.end)+' s · '+point(b[k])
   const description=blocks.map(title).join(', ')||'No available blocks'
   return `<div class="ct-align-row"><div>${caseName(e)}<small>${blocks.length} valid</small></div>
    <svg viewBox="0 0 500 56" preserveAspectRatio="none" role="img" aria-label="${caseName(e)} · ${metricName(k)} · ${description}">
     <path d="M0 28H500" stroke="#b8cad6"/>${blocks.map(b=>{
      const start=500*b.start/span,y=28-22*b[k]/extent
      const included=basis==='whole'||e.matched[k].starts.includes(b.start)
      return `<line class="${included?'ct-included':'ct-excluded'}" x1="${start+1}" y1="${y}" x2="${500*b.end/span-1}" y2="${y}"><title>${title(b)}</title></line>`
     }).join('')}</svg></div>`
  }).join('')}</div>
  <small class="ct-transfer-note">Shared vertical scale ±${extent.toFixed(3)}. Each bar spans one complete block. Gaps show no usable estimate.${basis==='matched'?' Dashed bars are outside the matched mean.':''}</small>`
}
const phaseText={before:'Before the request',during:'Waiting for a response',after:'After takeover or braking'}
function matrix(entries,phase,key,extent){
 const delta=key==='change'&&phase!=='before'
 const reasons=new Set()
 for(const e of entries){
  const sample=e.profile[phase]
  if(!sample)reasons.add('The current request is pending.')
  else if(sample.reason==='automatic-stop')reasons.add('There are no workload signals during automatic braking or at rest.')
  else if(sample.reason==='no-full-block')reasons.add('A dash marks an interval without a complete 2 s block.')
  else if(!sample.complete)reasons.add('Partial window shown.')
 }
 if(phase==='after'&&entries.filter(e=>e.kind==='answered').length>1)
  reasons.add('Manual control restarts the same simulated signals, so post-takeover scores can be identical.')
 const caption=phaseText[phase]+' · '+(delta?'Change from before':phase==='before'?'Baseline means':'Phase means')
 return `<div class="ct-response-scroll">
  <table class="ct-matrix" style="--cases:${entries.length}" aria-label="${caption}">
  <thead><tr><th scope="col">${delta?'Change':'Workload'}</th>${entries.map(e=>`<th scope="col" data-kind="${e.kind}">${caseName(e)}<small>${timeRange(e.profile[phase])}</small></th>`).join('')}</tr></thead>
  <tbody>${resources.map(k=>`<tr data-metric="${k}" style="--ink:${tone(k)}"><th scope="row"><span>${k==='V'?'VWI':'PWR'}</span> ${names[k]}</th>${entries.map(e=>scoreCell(e.profile,k,phase,key,extent)).join('')}</tr>`).join('')}</tbody>
  <tfoot><tr><th scope="row">2 s blocks</th>${entries.map(e=>'<td>'+(e.profile[phase]?.blocks.length??'—')+'</td>').join('')}</tr></tfoot>
 </table></div>${reasons.size?'<div class="ct-response-note">'+[...reasons].join(' ')+'</div>':''}`
}

// The bar length uses the same elapsed-time scale for every outcome.
// A manual input is a simulator event, not a measured recovery interval.
function replayRows(entries){
 const span=Math.max(.01,...entries.map(({profile:p})=>Math.max(p.deadline,p.stopped??0,p.response??0,p.during.end)-p.request))
 const pct=seconds=>100*seconds/span+'%'
 return entries.map((e,i)=>{
  const p=e.profile,waiting=p.during.end-p.request
  const stop=p.stopped??p.response??p.after?.end
  const braking=p.braking!=null?Math.max(0,stop-p.braking):0
  const partial=partialTime(e)
  const summary=p.outcome==='responded'?'Manual at '+when(p.response):p.outcome==='timeout'&&p.stopped!=null?
    'Braked at '+when(p.braking)+' · stopped at '+when(p.stopped):outcome(p)
  return `<div class="ct-replay-line" data-kind="${e.kind}" data-delay="${e.delay??e.kind}" data-result="${p.outcome}">
   <button data-watch="${i}" aria-label="Replay ${caseName(e)}${e.kind==='answered'?' response':''}">${icon('play')}${caseName(e)}</button>
   <div class="ct-delay-line" aria-hidden="true"><i style="width:${pct(waiting)}"></i>${braking?'<b style="width:'+pct(braking)+'"></b>':''}
   <span style="left:${pct(p.deadline-p.request)}"></span></div>
   <div>${partial==null?'':'Partial control at '+when(partial)+' · '}${summary}</div></div>`
 }).join('')
}

// Keep alternative timelines isolated. A pending request never turns into
// a missed response just because a preview has played through to the end.
export function compareTakeovers(host,run,{session,view,watch,download}){
 const observed=profiles(run,view.width)
 if(privateScores(run)){
  // A local stream can only support the history actually supplied. Never
  // fork the signal source into an invented alternative driving condition.
  const extent=Math.max(.1,...observed.flatMap(p=>phases.flatMap(name=>resources.map(k=>Math.abs(p[name]?.scores[k].mean??0)))))
  host.innerHTML=`<h2>Takeover workload · this drive</h2>
   <p>Scripted alternatives are unavailable. Local inputs describe this drive only.</p>
   ${observed.length?`<div class="ct-pair">${observed.map(profile=>panel({profile,run,kind:'attempt'},null,'mean',extent)).join('')}</div>
    ${transferTable(observed.map(profile=>({kind:'attempt',profile,transfer:transferDetails(run,profile)})))}
    <small>Means use available complete two-second blocks within each phase. A dash means unavailable.</small>`:'<small>No takeover request yet.</small>'}`
  return
 }
 let planned
 if(!observed.length){
  const future=session.fork(run.inputs)
  planned=profiles(future.report(future.limit(),'request')).find(p=>p.request>run.elapsed)
 }
 if(!observed.length&&!planned){
  host.innerHTML='<h2>Takeover workload</h2><p>No takeover request in this drive. Choose “Fog ahead” in Set up to compare a response with an automatic stop.</p>'
  return
 }
 if(view.index==null||view.index>=observed.length)view.index=Math.max(0,observed.length-1)
 view.basis??='whole'
 view.interval??=2
 view.metric??='V'
 const select=observed.length>1?`<select aria-label="Takeover request" id="ct-episode">${observed.map(p=>`<option value="${p.index}" ${p.index===view.index?'selected':''}>Request ${p.index+1} · ${when(p.request)}</option>`).join('')}</select>`:''
 host.innerHTML=`<div class="ct-compare-toolbar"><h2>Takeover workload</h2>${select}
  <select aria-label="Score display" id="ct-score"><option value="mean">Phase means</option><option value="change">Change from before</option></select>
  <select aria-label="Time before and after" id="ct-width"><option value="5">5 s either side</option><option value="10">10 s either side</option></select>
  <button id="ct-phase-csv">Comparison CSV</button></div>

  <div class="ct-response-controls">
   <strong>Response time</strong>
   <div id="ct-choices" role="group" aria-label="Compare driver response times"></div>
   <form id="ct-add-delay" novalidate>
    <label><input type="number" step="0.01" min="0.01" required inputmode="decimal" id="ct-delay" aria-label="Custom response time in seconds" placeholder="Time"><span>s</span></label>
    <button type="submit">+ Add</button>
   </form>
   <button id="ct-defaults" type="button">Reset</button>
  </div>
  <div role="status" id="ct-delay-note"></div>
  <div id="ct-outcome-text"></div>
  <div class="ct-basis">
   <div class="dw-switch" role="group" aria-label="Observation time"><button data-basis="whole">Whole phases</button><button data-basis="matched">Matched time</button></div>
   <label id="ct-window-label" hidden>After request
    <select id="ct-match-window">${intervals.map(t=>`<option value="${t}">First ${t} s</option>`).join('')}</select></label>
   <span id="ct-basis-note"></span>
  </div>
  <p class="ct-caution">${assumption}</p>
  <div class="ct-phase-bar">
   <div class="dw-switch" role="group" aria-label="Comparison phase">${Object.entries({...phaseNames,all:'All phases'}).map(([k,label])=>`<button data-phase-view="${k}">${label}</button>`).join('')}</div>
   <small id="ct-phase-label" aria-live="polite"></small>
  </div>
  <div id="ct-cases"></div>
  <div id="ct-aligned">
   <div class="ct-aligned-title"><h3>Workload from the request</h3>
    <select id="ct-trajectory-metric" aria-label="Workload over time">${resources.map(k=>`<option value="${k}">${metricName(k)}</option>`).join('')}</select>
   </div>
   <div id="ct-trajectories"></div>
   <div id="ct-transfers"></div>
  </div>
  <details class="ct-note"><summary>How the comparison works</summary>
   <p>The same road, weather, request and earlier inputs are used for every example. Tap a response time to include or hide it. Add a time up to the deadline. Replay any example without changing your drive. The study file stores comparisons separately from your attempt.</p>
   <p>Matched time starts at the request. Choose the interval before comparing. Each measure uses only complete blocks with the same elapsed start and end and valid values across every selected case. Partial coverage means the estimate describes only the listed blocks. A change of control or automatic braking can leave gaps.</p>
   <p>Before ends at the request. During covers the wait until manual control or automatic braking. After starts at that event. A late override ends the braking window. An unresolved request stays open.</p>
   <p>Each mean uses complete two-second blocks wholly within its phase. Waiting time is scored from the first whole second on or after the request. Before and After keep the timing of the active driving mode. No block crosses a change in control, a signal repeat or a stop. A dash means unavailable.</p>
   <p>Visual Workload Index (VWI) and regional Physical Workload Redistribution (PWR) are separate signed scores. Zero represents the average of four matched control conditions. Change subtracts the Before mean in the same row. The scales are illustrative.</p>
   <p>Signals follow steering and pedal allocation. Manual control restarts the same template, so After values can match across response times. Differences during the wait reflect the included samples and cannot establish a human reaction to the request.</p>
  </details>`
 const q=s=>host.querySelector(s)
 const input=q('#ct-delay')
 q('#ct-score').value=view.key
 q('#ct-width').value=String(view.width)
 q('#ct-match-window').value=String(view.interval)
 q('#ct-trajectory-metric').value=view.metric
 let p,choice,entries=[],extent=1,snapshot=null
 function render(){
  const {phase,key}=view
  const matched=view.basis==='matched'
  snapshot=comparisonSnapshot(entries,view)
  for(const b of host.querySelectorAll('[data-basis]'))b.setAttribute('aria-pressed',String(b.dataset.basis===view.basis))
  q('#ct-window-label').hidden=!matched
  for(const s of ['.ct-phase-bar','#ct-score','#ct-width'])q(s).hidden=matched
  q('#ct-basis-note').textContent=matched?'Compare the same elapsed intervals.':'Wait lengths differ. Use Matched time for equal observation periods.'
  q('#ct-aligned').hidden=!snapshot
  for(const b of host.querySelectorAll('[data-phase-view]'))b.setAttribute('aria-pressed',String(b.dataset.phaseView===phase))
  q('#ct-phase-label').textContent=phase==='all'?'Each response over time':phaseText[phase]
  const display=q('#ct-cases')
  q('#ct-phase-csv').disabled=!entries.length
  if(!entries.length){
   display.innerHTML='<p>Play the drive to inspect the interruption. This request has no matching timeout.</p>'
   return
  }
  display.innerHTML=!matched&&phase==='all'?`<div class="ct-pair">${entries.map((e,i)=>panel(e,i,key,extent)).join('')}</div>`:
   (matched?matchedMatrix(snapshot):matrix(entries,phase,key,extent))+`<div class="ct-replays"><div class="ct-replay-meta"><b>Replay outcomes</b><span>Waiting</span><span>Braking</span><span>Deadline</span></div>${replayRows(entries)}</div>`
  q('#ct-trajectories').innerHTML=trajectoryPlot(snapshot)
  q('#ct-transfers').innerHTML=transferTable(snapshot.entries)
  for(const b of display.querySelectorAll('[data-watch]'))b.onclick=()=>watch(entries[+b.dataset.watch])
 }
 const hint=s=>q('#ct-delay-note').textContent=s
 function update(){
  hint('')
  const current=profiles(run,view.width)[view.index]
  p=current??planned
  const limit=responseLimit(p)
  const id=[p.index,p.request,p.deadline].join('/')
  if(!view.selections.has(id)){
   const times=defaultTimes(p)
   view.selections.set(id,{times,selected:new Set([...times,'attempt'])})
  }
  choice=view.selections.get(id)
  const selected=choice.times.filter(d=>choice.selected.has(d))
  const options=alternatives(session,p,view.width,selected)
  const unavailable=selected.length>0&&!options.length
  q('.ct-response-controls').hidden=unavailable
  if(unavailable&&current)choice.selected.add('attempt')
  entries=[]
  if(current&&choice.selected.has('attempt'))entries.push({run,profile:current,kind:'attempt',track:session})
  entries.push(...options)
  extent=Math.max(.1,...entries.flatMap(({profile})=>phases.flatMap(name=>resources.map(k=>Math.abs(profile[name]?.scores[k][name==='before'?'mean':view.key]??0)))))
  input.max=String(limit)
  input.title='Seconds after the request, up to '+when(limit)
  q('#ct-add-delay').hidden=limit<=0
  const choices=[...(current?['attempt']:[]),...choice.times]
  q('#ct-choices').innerHTML=choices.map(delay=>{
   const label=delay==='attempt'?'Your drive':delay===null?'No response':when(delay)
   return `<button data-choice="${delay??'none'}" aria-pressed="${choice.selected.has(delay)}">${icon('check')}${label}</button>`
  }).join('')
  for(const [i,button] of [...q('#ct-choices').children].entries())button.onclick=()=>{
   const delay=choices[i]
   if(choice.selected.has(delay)){
    if(choices.filter(d=>choice.selected.has(d)).length<=1)return hint('Keep at least one response selected.')
    choice.selected.delete(delay)
   }else choice.selected.add(delay)
   update()
   q('#ct-choices').children[i].focus({preventScroll:true})
  }
  q('#ct-outcome-text').innerHTML=`<span>Request at <b>${when(p.request)}</b> · deadline <b>${when(p.deadline)}</b></span>
   <span>${unavailable?'An interruption prevents a matched comparison.':current?'Your drive uses the simulation clock.':'Scripted examples on the same drive.'}</span>`
  q('#ct-defaults').onclick=()=>{view.selections.delete(id);input.value='';update()}
  render()
 }
 q('#ct-add-delay').onsubmit=e=>{
  e.preventDefault()
  const delay=input.valueAsNumber
  if(!input.checkValidity()||!(delay>0&&delay<=responseLimit(p))){
   hint('Enter a time from 0.01 to '+when(responseLimit(p))+' with up to two decimals.')
   input.focus()
   return
  }
  if(choice.selected.has(delay)){hint(when(delay)+' is already selected.');return}
  if(!choice.times.includes(delay))choice.times=[...choice.times.filter(d=>d!==null),delay].sort((a,b)=>a-b).concat(null)
  choice.selected.add(delay)
  input.value=''
  update()
  hint('Added '+when(delay)+' to the comparison.')
 }
 for(const b of host.querySelectorAll('[data-phase-view]'))b.onclick=()=>{view.phase=b.dataset.phaseView;render()}
 for(const b of host.querySelectorAll('[data-basis]'))b.onclick=()=>{view.basis=b.dataset.basis;render()}
 q('#ct-match-window').onchange=e=>{view.interval=+e.target.value;render()}
 q('#ct-trajectory-metric').onchange=e=>{view.metric=e.target.value;render()}
 q('#ct-score').onchange=e=>{view.key=e.target.value;update()}
 q('#ct-width').onchange=e=>{view.width=+e.target.value;update()}
 if(select)q('#ct-episode').onchange=e=>{view.index=+e.target.value;input.value='';update()}
 q('#ct-phase-csv').onclick=()=>download('comparison.csv','text/csv;charset=utf-8',comparisonCSV(entries,run.workloadSource,view))
 update()
 return ()=>snapshot
}
