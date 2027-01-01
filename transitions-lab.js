import {icon} from './icons.js'
import {warningChime} from './warning-chime.js'
import {mountDriver} from './wet-dwam-driver.js'
import {bindStudyRig} from './ar-study-world.js'
import {modes} from './transitions-engine.js'
import {preset,signals,drivingSession} from './transitions-session.js'
import {options,editPlan,byId,timeline,roads} from './transitions-editor.js'
import {review,roles,traces,trackNote} from './transitions-charts.js'

let saved
const icons={steering:'wheel',pedals:'pedal',monitoring:'eye',fallback:'hand'}
const phases={inside:'Within limits',approaching:'Limit ahead',unknown:'Unknown',outside:'Outside limits'}
const hints={
 manual:'The driver handles all four tasks.',
 steering:'The system steers. The driver controls speed and watches the road.',
 pedal:'The system controls speed. The driver steers and watches the road.',
 combined:'The system steers and controls speed. The driver still watches the road.',
 conditional:'The system watches the road. Be ready to take control on request.',
 automated:'The system handles a stop if it reaches its operating limits.',
 future:'Future concept. The system handles all four tasks, including faults.'
}
const heading={drive:'Drive',setup:'Set up',review:'Review'}
const cap=v=>v[0].toUpperCase()+v.slice(1)
const views={orbit:'Whole driver',eyes:'Eyes',hands:'Hands',legs:'Legs',feet:'Pedals'}
function liveMarkup(){
 return `<div id="ct-replay" hidden><strong></strong><button id="ct-return">Back to comparison</button></div>
 <div class="ct-card ct-live">
 <div class="ct-livebar ct-line">
   <h2 id="ct-title"></h2><small id="ct-weather"></small>
   <select id="ct-ar" aria-label="Windscreen AR" title="Windscreen display · independent of driving mode">${options({none:'AR off',line:'AR · Line only',quiet:'AR · One marker',all:'AR · All markers'})}</select>
   <button id="ct-chime" aria-label="Warning chime"></button>
   <button id="ct-charts" aria-pressed="false" aria-controls="ct-signals">${icon('pulse')} Workload</button>
 </div>
 <div class="ct-stage">
  <div id="ct-screen"><canvas id="ct-road" width="1280" height="720" aria-label="Simulated driver’s-eye view"></canvas><div class="ct-glance"><span id="ct-speed"></span><span id="ct-nav" hidden></span></div><button id="ct-alert" hidden></button></div>
  <div class="ct-rig"><div id="dw-driver"></div>
   <div class="ct-views"><select id="ct-view" aria-label="Driver camera">${options(views,'orbit')}</select>
   <button id="ct-guides" aria-pressed="true">Guides</button></div>
  </div>
 </div>
 <div class="ct-clock"><button id="ct-play" aria-label="Play">${icon('play')}</button><button id="ct-reset" aria-label="Replay from start" title="Replay from start">${icon('reset')}</button>
  <div><input type="range" id="ct-time" min="0" value="0" step="0.01" aria-label="Drive time in seconds"></div>
  <output id="ct-clock"></output></div>
 <div id="ct-schedule"></div>
 </div>
 <div class="ct-actions">
  <section class="ct-card ct-command">
   <div class="ct-line"><h2 id="ct-mode"></h2><span id="ct-status"></span></div>
   <div role="status" id="ct-message"></div>
   <div class="ct-line ct-buttons">
    <select id="ct-request" aria-label="Request a driving mode"><option value="">Change mode…</option>${options(modes)}</select>
    <button id="ct-take" class="ct-primary">${icon('wheel')} Take control</button>
   </div>
  </section>
  <section class="ct-card ct-owners">
   <div class="ct-line"><h2>Who is responsible?</h2><button id="ct-check">Check understanding</button></div>
   <div>${Object.entries(roles).map(([k,v])=>`<div><span>${icon(icons[k])}${v}</span><b data-owner="${k}"></b></div>`).join('')}</div>
   <small id="ct-reason"></small>
  </section>
 </div>
 <section class="ct-card" id="ct-signals" hidden>
  <div class="ct-line"><h2>Workload · illustrative</h2><select aria-label="Workload track" id="ct-track">
  ${options({all:'All tracks',V:'VWI · Visual',head:'PWR · Head',upper:'PWR · Upper body',lower:'PWR · Lower body'},'all')}</select></div>
  <div class="ct-plots"></div>${trackNote}
 </section>
 <p class="ct-foot">Press T to take control. The timeline shows the plan. Review shows the actual changes. Playback and response times use the simulation clock.</p>`
}
export function mountTransitions(dialog,{stage,page,leave}){
 const q=s=>dialog.querySelector(s)
 dialog.innerHTML=`<div class="dw-shell ct"><div class="dw-top">
  <div><h1 id="dw-heading">Control transitions</h1><span>Simulated</span></div>
  <div class="dw-tabs" role="group" aria-label="Control transitions">${Object.entries(heading).map(([k,v])=>`<button data-page="${k}">${v}</button>`).join('')}</div>
  <div class="dw-actions"><button id="ct-close" aria-label="Return to simulation" title="Return to simulation">${icon('close')}</button></div>
 </div>
 <div id="ct-drive">${liveMarkup()}</div><div id="ct-setup" hidden></div><div id="ct-review" hidden></div></div>
 <dialog class="ct-prompt" aria-labelledby="ct-question"></dialog>`
 bindStudyRig(stage.withStudyRig)
 const signalAt=signals()
 const commute=page==='commute'
 if(commute)page='drive'
 let run=drivingSession(saved?.plan??preset(commute?'commute':'planned'),signalAt)
 if(saved){run.inputs.push(...saved.inputs);run.beliefs.push(...saved.beliefs)}
 let t=saved?.t??0,limit=run.limit(),playing=false,prior=0,lastFrame=-1,changed=true,lastChart=''
 let sound=false,seen=saved?.seen??t,replay=null
 const view={key:'mean',width:5,index:null,phase:'during',selections:new Map()}
 const driver=mountDriver(q('#dw-driver'),signalAt(run.at(t).state,t).row,stage)
 driver.view('orbit')
 const clock=q('#ct-time'),play=q('#ct-play'),chime=warningChime((enabled,available)=>{
  const b=q('#ct-chime')
  sound=enabled
  b.disabled=!available;b.title=!available?'Sound unavailable':enabled?'Mute warning chime':'Enable warning chime'
  b.setAttribute('aria-pressed',String(enabled))
  b.innerHTML=icon(enabled?'sound':'mute')
 })
 if(sound)chime.toggle()
 function pause(){
  playing=false;prior=0;play.innerHTML=icon('play');play.setAttribute('aria-label','Play');chime.silence()
 }
 function schedule(){
  clock.max=String(Math.max(run.road.duration,limit))
  const points=[...run.plan.cues]
  const entry=run.road.highwayAt
  if(entry!=null){
   const mode=run.steps.find(s=>s.t===entry).mode
   const i=points.findIndex(c=>c.t===entry)
   if(i!==-1)points.splice(i,1)
   points[0]={...points[0],label:'Suburb · Manual'}
   points.push({t:entry,label:'Highway · '+modes[mode]})
   points.sort((a,b)=>a.t-b.t)
  }
  q('#ct-schedule').innerHTML=timeline(points,+clock.max,false,run.plan.clips.length>1)
  for(const b of dialog.querySelectorAll('#ct-schedule [data-jump]'))b.onclick=()=>seek(points[+b.dataset.jump].t)
  changed=true;lastChart=''
  q('#ct-check').textContent='Check understanding'+(run.beliefs.length?' ('+run.beliefs.length+')':'')
 }
 function seek(time){
  pause();t=Math.min(limit,Math.max(0,time));changed=true
  update()
 }
 function windscreen(arStyle){
  if(replay||t>=limit||arStyle===run.at(t).state.arStyle)return
  // Changing the overlay during review preserves later responses and
  // check-ins. The next recorded display change takes effect as before.
  run.inputs.push({type:'display',arStyle,t,playback:playing?'playing':'paused',
   ...(t<seen?{editedAfter:seen}:{})})
  run.inputs.sort((a,b)=>a.t-b.t)
  changed=true;update()
 }
 function command(mode){
  if(replay||!mode||t>=limit)return
  if([...run.inputs,...run.beliefs].some(r=>r.t>t)){
   pause()
   if(!confirm('Replace later responses, display changes and check-ins from this point?'))return
   for(const list of [run.inputs,run.beliefs]){
    const i=list.findIndex(r=>r.t>t)
    if(i>=0)list.splice(i)
   }
  }
  seen=t
  run.inputs.push({t,mode,arStyleAtInput:run.at(t).state.arStyle,playback:playing?'playing':'paused'})
  limit=run.limit()
  schedule();update()
 }
 function restore(){
  if(!replay)return
  ;({run,t,seen,limit}=replay)
  replay=null
  q('#ct-replay').hidden=true
  q('#ct-check').disabled=false
  schedule()
 }
 function watch({track,run:report,kind,profile,delay}){
  replay={run,t,seen,limit}
  run=track
  limit=report.elapsed
  t=Math.max(0,profile.request-3)
  seen=t
  q('#ct-replay').hidden=false
  q('#ct-replay strong').textContent=kind==='attempt'?'Your drive · replay':kind==='answered'?'Example · response after '+delay+' s':'Example · no response'
  q('#ct-check').disabled=true
  schedule()
  change('drive')
  play.click()
  q('#ct-return').focus({preventScroll:true})
 }
 function change(key){
  page=key;pause()
  if(key!=='drive')restore()
  for(const b of dialog.querySelectorAll('[data-page]')){
   const id=b.dataset.page
   b.setAttribute('aria-pressed',String(key===id));q('#ct-'+id).hidden=key!==id
  }
  q('#ct-setup').replaceChildren();q('#ct-review').replaceChildren()
  if(key==='setup')editPlan(q('#ct-setup'),run.plan,p=>{
   if((run.inputs.length||run.beliefs.length)&&!confirm('Start a new drive? This replaces the current responses and check-ins.'))return
   const next=drivingSession(p,signalAt)
   run.dispose();run=next;t=seen=0;limit=run.limit();view.index=null;view.selections.clear()
   schedule();change('drive')
  })
  if(key==='review')review(q('#ct-review'),run.report(seen,'request'),at=>{change('drive');seek(at)},()=>{
   if((run.inputs.length||run.beliefs.length)&&!confirm('Clear these responses and check-ins for another attempt?'))return
   run.inputs.length=run.beliefs.length=0
   seen=t=0;limit=run.limit();view.index=null;schedule();change('drive')
  },{session:run,view,watch})
  if(key==='drive'){
   changed=true;update()
   if(!dialog.contains(document.activeElement)||document.activeElement===dialog)play.focus({preventScroll:true})
  }
  dialog.scrollTop=0
 }
 function update(){
  seen=Math.max(seen,t)
  const {state:s,events}=run.at(t)
  const r=run.road.environmentAt(run.frame(t,s)),last=events.findLast(e=>e.type!=='display')
  const glass=q('#ct-ar')
  if(glass.value!==s.arStyle)glass.value=s.arStyle
  glass.disabled=!!replay||t>=limit
  const stop=s.phase==='stopped',braking=s.phase==='braking',requested=s.phase==='request'
  const set=(id,value)=>{const el=q('#ct-'+id);if(el.textContent!==value)el.textContent=value}
  clock.value=String(t)
  clock.style.setProperty('--fill',100*t/+clock.max+'%')
  q('#ct-schedule i').style.left=100*t/+clock.max+'%'
  set('title',byId[r.id].name)
  set('weather',t>run.road.duration?'Road clip ended · held frame':roads[r.road]+' · '+(r.blend>0&&r.blend<1?cap(r.from)+' → '+cap(r.to):cap(r.weather)))
  set('clock',t.toFixed(1)+' / '+Number(clock.max).toFixed(1)+' s')
  set('speed',Math.round(s.speed)+' km/h')
  const activeMode=stop?'Stopped':braking?'Automatic stop':modes[s.mode]
  set('mode',activeMode)
  const nav=q('#ct-nav')
  nav.hidden=run.road.highwayAt==null||!['quiet','all'].includes(s.arStyle)
  if(!nav.hidden){
   const remaining=run.road.highwayStart-run.road.distanceAt(run.frame(t,s))
   set('nav',remaining>0?'↑ Highway · '+Math.ceil(remaining)+' m':activeMode)
  }
  set('status',r.road==='suburb'?'Manual only':phases[s.odd])
  q('#ct-status').dataset.odd=s.odd
  q('.ct-command').dataset.phase=s.phase
  const denied=last.type==='denied'&&t-last.t<=4
  const msg=stop?'Stationary. Replay the drive or change the setup.':
   braking?'System braking · '+Math.max(0,s.stopTime-t).toFixed(1)+' s to stop':
   requested?'Take control · '+Math.max(0,s.deadline-t).toFixed(1)+' s remaining':
   denied?last.detail:last.type==='takeover'&&t-last.t<4?last.detail+(last.latency!=null?' · '+last.latency.toFixed(2)+' s after request':''):
   s.odd==='approaching'&&s.mode==='automated'?'System will stop at the upcoming limit.':r.road==='suburb'?
   'At the highway, the simulation requests '+modes[run.steps.find(x=>x.t===run.road.highwayAt).mode].toLowerCase()+'.':hints[s.mode]
  set('message',msg)
  const overlay=q('#ct-alert')
  overlay.hidden=!requested&&!braking&&!stop
  overlay.disabled=!!replay||stop
  if(!overlay.hidden)set('alert',stop?'Stopped':braking?'Automatic stop · Take control':'Take control · '+Math.max(0,s.deadline-t).toFixed(1)+' s')
  q('#ct-message').classList.toggle('ct-denied',denied)
  const reason=requested?s.requestReason:s.reason
  set('reason',braking||stop?'Stop triggered by '+(s.requestReason??reason).toLowerCase():
   r.road==='suburb'?'Windscreen AR and vehicle control are independent.':
   s.odd==='inside'&&!requested?(s.mode==='manual'?'Support is available on request.':'Fallback means handling a limit or failure.'):reason)
  for(const b of dialog.querySelectorAll('[data-owner]')){
   const v=s[b.dataset.owner]
   if(b.textContent!==v){b.textContent=v;b.classList.toggle('system',v==='System')}
  }
  q('#ct-take').disabled=!!replay||s.mode==='manual'||t>=limit
  q('#ct-request').disabled=!!replay||t>=limit||t>=run.road.duration
  const key=Math.floor(t)+'-'+run.inputs.length
  if(!q('#ct-signals').hidden&&key!==lastChart){
   q('#ct-signals .ct-plots').innerHTML=traces(run.report(t),+clock.max,q('#ct-track').value)
   lastChart=key
  }
  if(playing)chime.play(s.phase,t-s.since)
  return s
 }
 function check(){
  pause()
  const modal=q('.ct-prompt'),{state}=run.at(t)
  modal.innerHTML=`<form><h2 id="ct-question">Who had control at ${t.toFixed(1)} s?</h2>
   <p>Choose what you understood at that moment.</p>
   ${Object.entries(roles).map(([k,v])=>`<label>${v}<select name="${k}" required><option value="">Choose…</option><option>Driver</option><option>System</option><option>Unsure</option></select></label>`).join('')}
   <label>Confidence (%)<input name="confidence" type="number" min="0" max="100" placeholder="Optional"></label>
   <div class="ct-line"><button type="button">Cancel</button><button class="ct-primary">Save check-in</button></div></form>`
  modal.querySelector('button').onclick=()=>modal.close()
  modal.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(e.target))
   run.beliefs.push({...data,t,confidence:data.confidence===''?null:+data.confidence,
    actual:{...Object.fromEntries(Object.keys(roles).map(k=>[k,state[k]])),arStyle:state.arStyle,road:state.road}})
   run.beliefs.sort((a,b)=>a.t-b.t)
   modal.close()
   q('#ct-check').textContent='Check understanding ('+run.beliefs.length+')'
  }
  modal.showModal()
 }
 for(const b of dialog.querySelectorAll('[data-page]'))b.onclick=()=>{if(b.dataset.page!==page)change(b.dataset.page)}
 q('#ct-return').onclick=()=>change('review')
 q('#ct-close').onclick=leave
 q('#ct-check').onclick=check
 q('#ct-chime').onclick=chime.toggle
 q('#ct-reset').onclick=()=>seek(0)
 q('#ct-alert').onclick=q('#ct-take').onclick=()=>command('manual')
 q('#ct-ar').onchange=e=>windscreen(e.target.value)
 q('#ct-request').onchange=e=>{const mode=e.target.value;e.target.value='';command(mode)}
 q('#ct-view').onchange=e=>{driver.view(e.target.value);changed=true}
 q('#ct-guides').onclick=e=>{
  const b=e.currentTarget,on=b.getAttribute('aria-pressed')!=='true'
  b.setAttribute('aria-pressed',String(on));driver.guides({gaze:on,head:on,body:on});changed=true
 }
 q('#ct-charts').onclick=e=>{
  const panel=q('#ct-signals')
  panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-pressed',String(!panel.hidden))
  update()
  if(!panel.hidden)panel.scrollIntoView({block:'nearest'})
 }
 q('#ct-track').onchange=()=>{lastChart='';update()}
 clock.oninput=()=>seek(+clock.value)
 play.onclick=()=>{
  if(playing){pause();return}
  if(t>=limit)t=0
  playing=true;prior=performance.now();chime.unlock()
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause');changed=true
 }
 const shortcut=e=>{
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||page!=='drive'||q('.ct-prompt').open||
    e.target.closest('select,input:not([type=range]),textarea'))return
  if(e.key.toLowerCase()==='t'){e.preventDefault();q('#ct-take').click()}
 }
 dialog.addEventListener('keydown',shortcut)
 const hidden=()=>{if(document.hidden)pause()}
 document.addEventListener('visibilitychange',hidden)
 schedule();change(page)
 return {
  tick(now){
   if(page!=='drive')return
   if(playing){
    t=Math.min(limit,t+Math.max(0,now-prior)/1000)
    prior=now
    if(t>=limit){pause();changed=true}
   }
   if(changed||playing&&now-lastFrame>=50){
    const s=update(),at=run.frame(t,s)
    const {row,local}=signalAt(s,t)
    run.road.draw(q('#ct-road'),at,s)
    const wheel=run.road.poseAt(at,s)
    driver.update(row,local,{...wheel,...pedalPose(run.road,at,s),speed:s.speed})
    changed=false;lastFrame=now
   }
   driver.render(now)
  },
  dispose(){
   restore()
   saved={plan:run.plan,inputs:run.inputs,beliefs:run.beliefs,t,seen}
   document.removeEventListener('visibilitychange',hidden)
   dialog.removeEventListener('keydown',shortcut)
   chime.close();driver.dispose();run.dispose()
  }
 }
}

// The road script supplies speed, never measured pedal commands. Use the
// approach to each scripted slowdown for the shoe animation only. No estimate
// from this visual pose is written to the Workbench telemetry.
function pedalPose(road,t,state){
 if(state.pedals==='System')return {footRest:1,throttle:0,brake:0,lift:0,transfer:0}
 const v=at=>road.speedAt(Math.min(road.duration,Math.max(0,at)))
 const braking=at=>v(at)<.1||v(at+.15)-v(at-.15)<-.28
 let transfer=0
 for(let i=-6;i<=6;i++)if(braking(t+i/10))transfer=Math.max(transfer,1-Math.abs(i)/6)
 const accel=(v(t+.15)-v(t-.15))/1.08
 return {transfer,lift:Math.sin(Math.PI*transfer),footRest:0,
  throttle:transfer===0?Math.min(.65,.18+Math.max(0,accel)*.1):0,
  brake:transfer===1?v(t)<.1?.32:Math.min(.72,Math.max(0,-accel)*.14):0}
}
