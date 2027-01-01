import {compareTakeovers} from './transitions-compare.js'
import {icon} from './icons.js'
import {names,resources} from './wet-dwam-model.js'
import {modes} from './transitions-engine.js'
import {summarize,csv,workbench,contextTracks} from './transitions-review.js'

export const roles={steering:'Steering',pedals:'Speed control',monitoring:'Road monitoring',fallback:'Fallback'}
const num=x=>Number.isFinite(x)?x.toFixed(2):'—'
const colors={V:'#2466b1',head:'#007b74',upper:'#7653ac',lower:'#b05f22'}
const label=k=>(k==='V'?'VWI · ':'PWR · ')+names[k]
export const trackNote=`<details class="ct-note"><summary>How to read the workload tracks</summary>
 <p>The same fictional D01 driver supplies the eye and physical signals. Visual Workload Index (VWI) covers the whole display. Physical Workload Redistribution (PWR) keeps the head, upper body and lower body separate. Values are relative, on illustrative scales.</p>
 <p>Each new mode restarts the matched four-condition estimate on the next whole second. It uses up to six seconds of data, with a new physical estimate every two seconds. The source repeats after 38 seconds. Gaps mean insufficient samples or an automatic stop.</p>
 <p>These proxies reflect who steers and who controls speed. Conditional, automated and future modes share the combined-support signal template. They cannot distinguish the effects of AR, monitoring, fog, hazards or automation on a person. No subjective workload or actual gaze is inferred.</p></details>`
function x(t,total){return 100*t/Math.max(.01,total)}
function graph(samples,k,total,events){
 const range=Math.max(.15,...samples.map(s=>Math.abs(s[k]??0)))
 let path='',prior=null,points=''
 for(const s of samples){
  if(!Number.isFinite(s[k])){prior=null;continue}
  const px=x(s.t,total)*8,py=21-18*s[k]/range
  path+=(prior===null?'M':'L')+px.toFixed(2)+' '+py.toFixed(2)
  points+=`<circle cx="${px}" cy="${py}" r="2"><title>${s.t} s · ${num(s[k])}</title></circle>`
  prior=s
 }
 const limits=events.filter(e=>['request','takeover','braking'].includes(e.type)).map(e=>`<path stroke="#98672c" d="M${x(e.t,total)*8} 0v42" stroke-dasharray="3 3"/>`).join('')
 return `<div class="ct-graph" style="color:${colors[k]}"><strong>${label(k)}</strong>
  <svg viewBox="0 0 800 42" preserveAspectRatio="none" role="img" aria-label="${label(k)}, scale plus or minus ${range.toFixed(1)}">
  <path d="M0 21H800" stroke="#d4e0e8"/>${limits}<path d="${path}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/><g fill="currentColor">${points}</g></svg>
  <b>${num(samples.at(-1)?.[k])}</b></div>`
}
export function traces(run,total,key='all'){
 return resources.filter(k=>key==='all'||k===key).map(k=>graph(run.samples,k,total,run.events)).join('')
}
function timeline(run){
 const tag=(from,to,text,style,paint='')=>`<span title="${text} · ${num(from)}–${num(to)} s" style="left:${x(from,run.elapsed)}%;width:${x(to-from,run.elapsed)}%;${paint}" class="${style}">${text}</span>`
 const changes=run.events.filter((e,i)=>e.t!==(run.events[i+1]?.t??run.elapsed))
  .filter((e,i,all)=>!i||all[i-1].mode!==e.mode||all[i-1].phase!==e.phase)
 const actual=changes.map((e,i)=>{
  const end=changes[i+1]?.t??run.elapsed
  const title=e.phase==='driving'?modes[e.mode]:{request:'Take control',braking:'Braking',stopped:'Stopped'}[e.phase]
  return end>e.t?tag(e.t,end,title,'ct-'+(e.phase==='driving'?e.mode:e.phase)):''
 }).join('')
 const context=contextTracks(run).map(({label,key,spans})=>
  `<div class="ct-axis ct-owner-axis ct-context-axis"><strong>${label}</strong><div>${spans.map(({start,end,text,value})=>{
   const fill=text==='Unknown'||value==='none'?'#eef2f6':key==='road'?'#e4eef7':'#e2f2ed'
   return tag(start,end,text,'ct-context','background:'+fill+';box-shadow:inset 1px 0 white')
  }).join('')}</div></div>`).join('')
 const roleRows=Object.entries(roles).map(([key,label])=>{
  const owners=changes.filter((e,i)=>!i||changes[i-1][key]!==e[key])
  return '<div class="ct-axis ct-owner-axis"><strong>'+label+'</strong><div>'+owners.map((e,i)=>
   tag(e.t,owners[i+1]?.t??run.elapsed,e[key],e[key]==='System'?'ct-auto':'ct-human')).join('')+'</div></div>'
 }).join('')
 const belief=run.beliefs.map(b=>`<button data-at="${b.t}" style="left:${x(b.t,run.elapsed)}%" aria-label="Reported control at ${num(b.t)} seconds" title="${num(b.t)} s · ${b.steering} steering, ${b.pedals} pedals"></button>`).join('')
 return `${context}<div class="ct-axis"><strong>Actual mode</strong><div>${actual}</div></div>
 ${roleRows}<div class="ct-axis"><strong>Reported</strong><div>${belief||'<small>No check-ins</small>'}</div></div>
 ${traces(run,run.elapsed)}<div class="ct-axis"><strong>Time</strong><div class="ct-scale"><small>0 s</small><small>${num(run.elapsed/2)} s</small><small>${num(run.elapsed)} s</small></div></div>`
}
function download(file,type,data){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([data],{type}));link.download='DriverScope-transitions.'+file;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),15000)
}
function send(study){
 if(!/^https?:$/.test(location.protocol))throw Error('Use the web edition or open the downloaded JSON file in Workbench.')
 const other=window.open('about:blank','_blank')
 if(!other)throw Error('The browser blocked the new tab. Download the study JSON and open it in Workbench.')
 try{
  other.opener=null
  other.sessionStorage.setItem('driverscope:transitions',JSON.stringify(study))
  other.location.replace(new URL('./workbench.html?transitions=review',location.href).href)
 }catch(error){other.close();throw error}
}
export function review(host,run,seek,restart,comparison){
 const empty=run.elapsed===0&&!run.inputs.length&&!run.beliefs.length
 const {durations,windows,beliefs}=summarize(run)
 const cell=v=>num(v.mean)+' ('+v.n+')'
 host.innerHTML=`<div class="ct-line ct-intro"><h2>Drive review · ${num(run.elapsed)} s</h2>
  <button id="ct-again">${icon('reset')} New attempt</button><button id="ct-csv">${icon('save')} Event CSV</button><button id="ct-json">Study JSON</button>
  <button class="ct-primary" id="ct-bench">Open in Workbench ${icon('right')}</button></div>
  <output role="alert"></output>
  ${run.inputs.some(i=>i.type==='display'&&i.editedAfter>i.t)?'<p id="ct-revised" role="note"><b>AR edited after rewind.</b> The display timeline includes later edits. Earlier responses and check-ins keep their original settings in the study file.</p>':''}
  <section class="ct-card" id="ct-comparison"></section>
  <div id="ct-attempt">
  <section class="ct-card"><div class="ct-line"><h2>Control and workload</h2><small>Simulated · furthest point reviewed</small></div>
   <div class="ct-plots">${timeline(run)}</div>
   <small>AR shows the selected display setting. Detection and driver gaze are unverified. Dots mark check-ins. Vertical lines mark requests, takeovers and braking. Each curve has its own scale.</small>
   <div class="ct-durations">${Object.entries(durations).map(([k,v])=>`<span>${modes[k]} <b>${num(v)} s</b></span>`).join('')}</div>
   <small>Times include requests and automatic stops under the selected mode.</small>
   ${trackNote}
  </section>
  <div class="ct-columns"><section class="ct-card"><h2>Transition log</h2>
   <small>Choose an event to inspect its frame. Elapsed times use the simulation clock and can include seeks.</small>
   ${run.events.filter(e=>e.type!=='environment'||run.events.every(x=>x===e||x.t!==e.t)).map(e=>`<button class="ct-event" data-at="${e.t}"><b>${num(e.t)} s</b><span>${e.detail}${e.latency!=null?' · '+num(e.latency)+' s after request':''}<small>${[e.source,e.trigger,e.playback,e.type].filter(Boolean).join(' · ')}</small></span>${icon('right')}</button>`).join('')}
  </section>
  <section class="ct-card"><h2>Perceived control</h2>
   ${beliefs.n?`<p>${beliefs.matched} of ${beliefs.n} check-ins matched all four roles. ${beliefs.unsure} included Unsure. Mean confidence ${beliefs.confidence==null?'unreported':Math.round(beliefs.confidence)+'%'}.</p>
   ${run.beliefs.map(b=>`<div class="ct-belief"><button data-at="${b.t}">${num(b.t)} s · ${b.confidence==null?'No confidence rating':b.confidence+'% confident'}</button>
    <table><thead><tr><th>Task</th><th>Reported</th><th>Actual</th></tr></thead><tbody>${Object.entries(roles).map(([k,v])=>`<tr><td>${v}</td><td>${b[k]}</td><td>${b.actual[k]}</td></tr>`).join('')}</tbody></table></div>`).join('')}`:
    '<p>Use “Check understanding” during the drive to record who you think is responsible for each task.</p>'}
    <small>These are voluntary reports in an illustration. A button response cannot establish readiness or vehicle stability.</small>
  </section></div>
  <details class="ct-card"><summary>Rolling workload around individual events</summary>
   <p>Means (sample counts) for five seconds before and after each event. Each window includes its start and excludes its end. Physical windows count once. The values describe simulated signals only.</p>
   ${windows.length?`<div class="ct-scroll"><table><thead><tr><th>Event</th>${resources.map(k=>'<th>'+label(k)+'</th>').join('')}</tr></thead><tbody>${windows.map(w=>`<tr><th>${num(w.t)} s · ${w.type}${w.complete?'':' · partial'}</th>${resources.map(k=>`<td>${cell(w.before[k])} → ${cell(w.after[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:'<small>No request or takeover yet.</small>'}
  </details></div>`
 compareTakeovers(host.querySelector('#ct-comparison'),run,{...comparison,download})
 if(empty){
  host.querySelector('#ct-attempt').hidden=true
  host.querySelector('.ct-intro h2').textContent='Drive preview'
  for(const id of ['again','csv','json','bench'])host.querySelector('#ct-'+id).hidden=true
  const back=document.createElement('button')
  back.className='ct-primary'
  back.textContent='Try this drive'
  back.onclick=()=>seek(0)
  host.querySelector('.ct-intro').append(back)
 }
 host.querySelector('#ct-again').onclick=restart
 for(const b of host.querySelectorAll('[data-at]'))b.onclick=()=>seek(+b.dataset.at)
 for(const [id,fn] of Object.entries({
  csv:()=>download('csv','text/csv;charset=utf-8',csv(run)),
  json:()=>download('json','application/json',JSON.stringify(workbench(run,comparison.view.width),null,2)),
  bench:()=>send(workbench(run,comparison.view.width))
 }))host.querySelector('#ct-'+id).onclick=()=>{
  try{fn()}catch(error){host.querySelector('output').textContent=error.message}
 }
}
