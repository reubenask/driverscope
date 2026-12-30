import {items,styles,fresh,plan,outcome,length,switches,drives,driveOf} from './ar-drive.js'
import {drawDrive} from './ar-line.js'
import {answers,makeRecipe,readRecipe,recipeID,setupFrom,toCode,fromCode,maxStops} from './ar-recipe.js'
import {settings,labels,allocation} from './ar-schedule.js'
import {runDrive} from './ar-run.js'
import {showResults,persist,recover} from './ar-results.js'
import {gallery} from './ar-library.js'
import {validCode} from './research-codes.js'
import {icon} from './icons.js'
const options=o=>Object.entries(o).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')
const menu=(key,title)=>`<label>${title}<select data-ar="${key}">${options(labels[key])}</select></label>`
function diagram(id){
 const marks=id==='quiet'?[26]:id==='all'?[12,26]:[]
 return `<svg width="40" height="22" viewBox="0 0 40 22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
 <path d="M4 20 14 2M36 20 26 2M20 20v-4m0-5V9" opacity=".35"/>
 ${id==='none'?'':'<path d="M1 15h6q5 -6 10 0h4q5 -9 10 0h8"/>'}
 ${marks.map(x=>`<circle cx="${x}" cy="6" r="3.1"/>`).join('')}</svg>`
}
const page=`<section id="arLab">
 <div class="labIntro"><div><h1>AR windscreen</h1><p>60 s simulated drive · An unmarked hazard can still be present.</p></div>
  <div class="labActions"><button data-page="build">Build</button><button data-page="compare">Compare</button><button data-page="library">Scene library</button><button data-page="results">Results</button></div></div>
 <p id="arNote" role="status"></p>
 <div id="arBuild">
  <div class="arTop">
   <div class="labCard arView">
    <div class="arWindscreens">
     <div><div class="arLens"><b>A</b><strong id="arFirst"></strong><small>Study setup</small></div>
     <canvas id="arRoad" width="1600" height="900" role="img" aria-label="Driver’s view with a simulated windscreen"></canvas></div>
     <div id="arSecond" hidden><label class="arLens"><b>B</b><select aria-label="Comparison display" id="arAlt">${options(styles)}</select><small>Preview only</small></label>
     <canvas id="arRoadB" width="1600" height="900" role="img" aria-label="Same drive with comparison display"></canvas></div>
    </div>
    <div class="arPlayer">
     <button id="arPlay" aria-label="Play">${icon('play')}</button>
     <div class="arSeek"><input id="arTime" type="range" min="0" max="${length}" step=".1" aria-label="Time in the drive"><div id="arTicks"></div></div>
     <output id="arClock"></output><span> / 60 s</span>
    </div>
    <div id="arNow"></div>
    <div id="arCompareFoot" hidden><span>Same clock, scene, detections and controls. Only A is used in participant runs.</span><div id="arJumps"></div></div>
   </div>
   <aside class="labCard arSide">
    <label class="arTry">Try a case<select id="arPreset"><option value="">Select…</option><option value="normal">All items detected</option><option value="unmarked">Unmarked motorbike</option><option value="miss">Missed pedestrian</option><option value="false">False alarm</option><option value="wrong">Wrong marker</option><option value="request">Declined request</option></select></label>
    <h2>Display</h2><div id="arStyles">${Object.entries(styles).map(([id,n])=>`<button data-style="${id}">${diagram(id)}${n}</button>`).join('')}</div>
    <details id="arAdjust"><summary>Display &amp; detection faults</summary>
     <div class="arPair">${menu('registration','Marker')}${menu('field','Marker field')}</div>
     ${menu('fault','Display fault')}
     <label>AR delay (ms)<input type="number" step="1" min="0" max="1500" data-ar="latency"></label>
     <div class="arPair"><label>Confidence (%)<input type="number" min="0" max="100" data-ar="confidence"></label><label>Show from (%)<input type="number" min="0" max="100" data-ar="threshold"></label></div>
     <small>Confidence applies to all detections. Below threshold the AR cues disappear. Narrow field and eye box affect markers only. Glare lowers AR opacity to 24%. Wrong lock needs two forward objects and a road marker.</small>
     <button id="arResetFaults">Reset display faults</button>
    </details>
    <div class="arRunHead"><h2>Freeze points</h2><button id="arAdd"></button></div><div class="arChoice" id="arStops"></div>
    <details id="arProtocol"><summary>Questions &amp; study order</summary>
     <label>Recall format<select id="arAnswer">${options(answers)}</select></label>
     ${menu('target','Target for scoring')}${menu('authority','Control scenario')}
     <div class="arPair"><label>Study seed<input id="arSeed" type="number" value="171" min="1" max="2147483647"></label><label>Roster position<input id="arSlot" type="number" value="1" min="1" max="99999"></label></div>
     <div id="arOrder"></div><small>Pick a period to apply its display, drive and four pauses. Each study drive has an unmarked road user, one the car misses, a false alarm and an empty road. Use one roster position per person. Complete blocks of four balance display order. Sixteen balance display and drive pairs. Use a single exposure if learning matters.</small>
    </details>
    <div class="arRunHead"><h2>Participant run</h2><small id="arAssign"></small></div>
    <button id="arNext">Use the study order</button>
    <label>Participant code<input id="arPerson" autocomplete="off" maxlength="32" placeholder="e.g. P01"></label>
    <details id="arCodes"><summary>Session, condition &amp; storage</summary>
    <div class="arPair"><label>Session code<input id="arSession" autocomplete="off" maxlength="32" value="S01"></label>
    <label>Condition code<input id="arCondition" autocomplete="off" maxlength="32"></label></div>
    <label class="arRemember"><input type="checkbox" id="arRemember">Keep runs in this browser</label></details>
    <label class="arRemember"><input type="checkbox" id="arPractice">Practice clip first</label>
    <button id="arStart" class="primary">Start the run</button>
    <div class="arFiles"><button id="arLink">Copy setup link</button><button id="arFile">Save setup</button><button id="arOpen">Open setup</button><input id="arLoad" hidden type="file" accept=".json"></div>
    <small class="arSetupHash">Setup <b id="arID"></b></small>
   </aside></div>
  <section class="labCard arItems">
   <div class="arHead"><h2>In this drive</h2><span id="arHint">Select an item to isolate it.</span>
    <button id="arEvery">Show the full drive</button><select id="arRest" aria-label="The other items"><option value="gone">Others: removed</option><option value="unshown">Others: in the road, not shown</option></select>
   </div>
   <div id="arRows"></div>
   <p class="labNote">The three switches set object presence, detection and permission to show a cue. The preview above shows what actually reaches the display. Isolating an item leaves the scripted dashboard limit unchanged. The white line spans the surroundings. Its ends represent the sides and rear. Amber signals caution and red signals urgency.</p>
  </section>
  <details class="arMethod"><summary>About this pilot</summary><p class="labNote">A scripted drive for stationary research. All speeds, detection scores, roles and display faults are illustrative. A missing marker does not establish safety. People watch, recall objects and report their beliefs. The study cannot measure actual driving response. Try a practice session and check comprehension before collecting results. Use codes only. On shared devices keep browser storage off. Export results before reloading.</p></details>
 </div>
 <div id="arLibrary" hidden></div><div id="arResults" hidden></div></section>`

export function mountAR(host,{params,memory,download}){
 host.innerHTML=page
 const $=id=>host.querySelector('#ar'+id),dialog=host.closest('dialog')
 const state=memory.ar??={setup:{...fresh(),opt:settings()},stops:[26,39],answer:'list',remember:false,practice:true,t:26,person:'',session:'S01',condition:'',seed:171,slot:1}
 // Compact tool switcher is local to this research surface.
 const switcher=document.createElement('div')
 switcher.className='arSwitchTool'
 const toolTabs=[...dialog.querySelectorAll('.labTabs button')]
 const tools=document.createElement('select')
 tools.setAttribute('aria-label','Switch tool')
 for(const b of toolTabs)tools.add(new Option(b.textContent,b.dataset.lab))
 tools.value='ar'
 tools.onchange=()=>{
  const tab=toolTabs.find(b=>b.dataset.lab===tools.value)
  if(tab){tab.click();tab.focus()}
 }
 switcher.innerHTML='<span>'+icon('down')+'Tools</span><strong id="arWho">Researcher setup</strong>'
 switcher.firstChild.append(tools)
 dialog.querySelector('.labBar').prepend(switcher)
 const {runs,invalid}=memory.arData??=recover()
 // Reloading loses runs that are neither kept in the browser nor exported. Ask first.
 const exported=memory.arExported??=new Map()
 if(!memory.arGuard){
  memory.arGuard=true
  addEventListener('beforeunload',e=>{
   if(runs.some(r=>!r.local&&r.stops.length&&exported.get(r.id)!==r.stops.length)){e.preventDefault();e.returnValue=''}
  })
 }
 const library=gallery($('Library'))
 let steps,playing=false,last=0,frame=0,live=null,closed=false,stamp='',comparing=false
 const say=text=>{$('Note').textContent=text}
 if(invalid)say('Some local runs could not be recovered. Check your backup.')
 const code=params?.get('recipe')
 function load(r){
  Object.assign(state,{setup:setupFrom(r),stops:r.stops,answer:r.answer,assignment:null,t:r.stops[0]??26,condition:''})
 }
 if(code&&memory.arCode!==code){
  memory.arCode=code
  try{load(fromCode(code));say('Setup loaded from the link.')}catch(e){say(e.message+' Setup unchanged.')}
 }
 const recipe=()=>makeRecipe(state.setup,state.stops,state.answer)
 const rows={}
 for(const [id,o] of Object.entries(items)){
  const row=document.createElement('div');row.className='arRow'
  row.innerHTML=`<button class="arName">${o.name}</button><div class="arTrack"><i></i><b></b></div><div class="arSwitch"><button data-k="road">In the road</button><button data-k="car">Car notices</button><button data-k="driver">Driver is told</button></div><span></span>`
  row.querySelector('.arName').onclick=()=>{
   state.setup.focus=state.setup.focus===id?null:id
   if(state.setup.focus){const {from,to}=driveOf(state.setup).items[id];state.t=(from+to)/2}
   pause();change()
  }
  for(const b of row.querySelectorAll('[data-k]'))b.onclick=()=>{const s=state.setup.items[id];s[b.dataset.k]=!s[b.dataset.k];change()}
  $('Rows').append(row);rows[id]=row
 }
 const alternate=$('Alt')
 alternate.onchange=()=>paint()
 function paint(){
  const s=drawDrive($('Road'),state.t,state.setup,steps)
  const second=comparing?drawDrive($('RoadB'),state.t,{...state.setup,style:alternate.value},steps):null
  $('Time').value=state.t;$('Clock').textContent=state.t.toFixed(1)+' s'
  for(const r of Object.values(rows))r.querySelector('.arTrack b').style.left=state.t/length*100+'%'
  // The comparison may still be showing a delayed cue after the object
  // has left the road, even when the study display has no AR at all.
  const shown=o=>!o?'No cue':(o.shown==='nothing'?'Hidden':o.shown==='line'?'Line':'Marker')+' · '+o.reason
  const roadItems=second?[...s.list,...second.list.filter(o=>!s.list.some(a=>a.id===o.id))]:s.list
  const summary=roadItems.map(o=>[
   o.id==='motorbike'?'Motorbike':o.id==='ambulance'?'Ambulance':items[o.id].name,
   o.road?(o.z<0?'Behind':'Ahead'):'Absent',
   o.car?'Detected '+Math.round(o.confidence*100)+'%':o.road?'Missed':'No detection',
   shown(s.list.find(a=>a.id===o.id)),
   ...(second?[shown(second.list.find(b=>b.id===o.id))]:[])
  ])
  const sig=JSON.stringify([comparing,summary])
  if(stamp!==sig){
   stamp=sig;$('Now').replaceChildren()
   if(!summary.length)$('Now').textContent='No scenario items at this instant.'
   if(summary.length)summary.unshift(['Road item','Position','Detection',...(second?['A · Study display','B · Comparison']:['Display'])])
   for(const values of summary){
    const row=document.createElement('div')
    for(const v of values){const el=document.createElement('span');el.textContent=v;row.append(el)}
    $('Now').append(row)
   }
  }
  $('Add').textContent='+ Add at '+state.t.toFixed(1)+' s';$('Add').disabled=state.stops.length>=maxStops||state.t<1||state.t>length-1||state.stops.includes(Math.round(state.t*10)/10)
 }
 function order(){
  const seed=+$('Seed').value,slot=+$('Slot').value
  $('Order').replaceChildren()
  let schedule
  try{schedule=allocation(seed,slot)}catch(e){$('Order').textContent=e.message;return}
  state.seed=seed;state.slot=slot
  for(const q of schedule){
   const b=document.createElement('button')
   b.textContent=q.period+' · '+styles[q.style]+' · Drive '+drives[q.variant].name
   b.setAttribute('aria-pressed',String(state.assignment?.period===q.period&&state.assignment?.slot===slot&&state.assignment?.seed===seed))
   b.onclick=()=>{
    pause();assign(q.period);change()
   }
   $('Order').append(b)
  }
 }
 function assign(period){
  const {seed,slot,setup}=state,q=allocation(seed,slot)[period-1]
  state.assignment={seed,slot,period};state.stops=q.stops;state.t=q.stops[0];state.condition=''
  Object.assign(setup,{style:q.style,items:q.items,focus:null})
  setup.opt.variant=q.variant;setup.opt.target=q.target
 }
 $('Next').onclick=()=>{pause();assign(1);change()}
 $('Seed').value=state.seed;$('Slot').value=state.slot
 $('Seed').oninput=$('Slot').oninput=()=>{
  state.assignment=null
  order();showAllocation()
 }
 function showAllocation(){
  const q=state.assignment
  $('Next').hidden=!!q
  $('Assign').textContent='Drive '+drives[state.setup.opt.variant].name+(q?' · Slot '+q.slot+' · Period '+q.period:' · Unscheduled')
 }
 function change(){
  const {setup}=state,script=driveOf(setup).items
  if(setup.focus&&!script[setup.focus])setup.focus=null
  steps=plan(setup)
  if(state.assignment){
   const {seed,slot,period}=state.assignment,q=allocation(seed,slot)[period-1]
   if(q.style!==setup.style||q.variant!==setup.opt.variant||setup.focus||setup.opt.target!==q.target||String(state.stops)!==String(q.stops)||JSON.stringify(setup.items)!==JSON.stringify(q.items))state.assignment=null
  }
  order()
  for(const b of $('Styles').children)b.setAttribute('aria-pressed',String(b.dataset.style===setup.style))
  for(const el of host.querySelectorAll('[data-ar]'))el.value=setup.opt[el.dataset.ar]
  $('Every').hidden=$('Rest').hidden=!setup.focus;$('Hint').hidden=!!setup.focus;$('Rest').value=setup.rest;$('Answer').value=state.answer
  for(const [id,row] of Object.entries(rows)){
   row.hidden=!script[id];if(row.hidden)continue
   const active=!setup.focus||setup.focus===id,s=switches(id,setup),{from,to}=script[id]
   const range=row.querySelector('i');range.style.left=from/length*100+'%';range.style.width=(to-from)/length*100+'%'
   row.classList.toggle('dim',!active);row.querySelector('.arName').setAttribute('aria-pressed',String(setup.focus===id))
   for(const b of row.querySelectorAll('[data-k]')){b.setAttribute('aria-pressed',String(s[b.dataset.k]));b.disabled=!active||b.dataset.k==='driver'&&!s.car}
   row.lastChild.textContent=s.driver&&setup.style==='none'?'No AR selected':s.driver&&setup.opt.confidence<setup.opt.threshold?'Below threshold':outcome(s)
  }
  $('Jumps').replaceChildren(...state.stops.map(t=>{
   const jump=document.createElement('button')
   jump.textContent=t+' s';jump.onclick=()=>{pause();state.t=t;paint()}
   return jump
  }))
  $('Ticks').replaceChildren()
  $('Stops').replaceChildren(...state.stops.map(t=>{
   const tick=document.createElement('i');tick.style.left=t/length*100+'%';$('Ticks').append(tick)
   const wrap=document.createElement('div'),jump=document.createElement('button'),remove=document.createElement('button')
   jump.textContent=t+' s';jump.onclick=()=>{pause();state.t=t;paint()}
   remove.textContent='×';remove.setAttribute('aria-label','Remove the stop at '+t+' seconds');remove.onclick=()=>{state.stops=state.stops.filter(q=>q!==t);change()}
   wrap.append(jump,remove);return wrap
  }))
  const id=recipeID(recipe())
  $('Start').disabled=!state.stops.length;$('ID').textContent=id;$('Condition').value=state.condition||'AR_'+id
  showAllocation()
  paint()
 }
 function pause(){playing=false;cancelAnimationFrame(frame);$('Play').innerHTML=icon('play');$('Play').setAttribute('aria-label','Play')}
 function tick(now){if(!playing)return;state.t=(state.t+Math.min(.1,Math.max(0,(now-last)/1000)))%length;last=now;paint();frame=requestAnimationFrame(tick)}
 $('Play').onclick=()=>{if(playing)return pause();playing=true;$('Play').innerHTML=icon('pause');$('Play').setAttribute('aria-label','Pause');last=performance.now();frame=requestAnimationFrame(tick)}
 $('Time').oninput=e=>{pause();state.t=+e.target.value;paint()}
 $('Styles').onclick=e=>{const b=e.target.closest('[data-style]');if(b){state.setup.style=b.dataset.style;change()}}
 $('Every').onclick=()=>{state.setup.focus=null;change()}
 $('Rest').onchange=e=>{state.setup.rest=e.target.value;change()}
 $('Answer').onchange=e=>{state.answer=e.target.value;change()}
 $('Add').onclick=()=>{state.stops=[...state.stops,Math.round(state.t*10)/10].sort((a,b)=>a-b);change()}
 for(const el of host.querySelectorAll('[data-ar]'))el.onchange=()=>{
  const k=el.dataset.ar
  try{state.setup.opt=settings({...state.setup.opt,[k]:el.type==='number'?el.valueAsNumber:el.value});say('')}
  catch(e){say(e.message+' Previous value restored.')}
  change()
 }
 $('ResetFaults').onclick=()=>{const {variant,target,authority}=state.setup.opt;state.setup.opt=settings({variant,target,authority});change()}
 $('Preset').onchange=e=>{
  const id=e.target.value;e.target.value='';if(!id)return
  pause();const setup={...fresh(),opt:settings()}
  if(id==='unmarked')setup.items.motorbike.driver=false
  if(id==='miss')setup.items.person.car=false
  if(id==='false')setup.items.person.road=false
  if(id==='wrong')setup.opt.fault='wrong'
  if(id==='request')setup.opt.authority='declined'
  if(['miss','false'].includes(id))setup.opt.target='person'
  load(makeRecipe(setup,[26,39],state.answer));state.t=setup.opt.target==='person'?39:26;change();host.scrollTop=0
 }
 for(const k of ['Remember','Practice']){
  const el=$(k);el.checked=state[k.toLowerCase()];el.onchange=()=>{state[k.toLowerCase()]=el.checked}
 }
 for(const k of ['person','session','condition']){
  const el=$(k[0].toUpperCase()+k.slice(1));el.value=state[k];el.oninput=e=>{state[k]=e.target.value.trim()}
 }
 $('File').onclick=()=>download('ar-setup-'+recipeID(recipe())+'.json',JSON.stringify(recipe(),null,1))
 $('Open').onclick=()=>$('Load').click()
 $('Load').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return
  try{if(f.size>16000)throw Error();const r=readRecipe(JSON.parse(await f.text()));if(closed||live)return;pause();load(r);change();say('Setup loaded.')}
  catch{say('Invalid setup file. The current drive is unchanged.')}
 }
 $('Link').onclick=async()=>{
  const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('lab','ar');url.searchParams.set('recipe',toCode(recipe()))
  try{await navigator.clipboard.writeText(url.href);say('Link copied without participant codes.')}catch{prompt('Copy this link',url.href)}
 }
 $('Start').onclick=()=>{
  for(const key of ['Person','Session','Condition']){
   if(!validCode($(key).value.trim())){if(key!=='Person')$('Codes').open=true;say('Enter a '+(key==='Person'?'participant':key.toLowerCase())+' code. Start with a letter or number and use only letters, numbers, - or _.');$(key).focus();return}
  }
  pause();say('')
  const run={id:crypto.randomUUID().replaceAll('-',''),participant:state.person,session:state.session,condition:$('Condition').value.trim(),assignment:state.assignment,
   started:new Date().toISOString(),finished:false,reason:'in-progress',practice:$('Practice').checked?'yes':'no',local:$('Remember').checked,recipe:recipe(),stops:[]}
  const keep=()=>{try{persist(run)}catch{run.local=false;try{localStorage.removeItem('driverscope.ar.pilot.2.'+run.id)}catch{}say('Save failed. Export this run before reloading.')}}
  runs.push(run);keep()
  live=runDrive(dialog,run.recipe,{practice:$('Practice').checked,save(answer){run.stops.push(answer);run.shownTime=run.elapsed=answer.shownTime;keep()},
   done(complete,reason,detail){live=null;Object.assign(run,detail,{finished:complete,reason});keep()
    // A finished period moves on by itself. A stopped one stays loaded, ready to repeat.
    const q=run.assignment
    let next=null
    if(!q)state.person=''
    else if(complete){
     if(q.period<4)next=q.period+1
     else{state.person='';state.slot=Math.min(99999,q.slot+1)}
     state.seed=q.seed
     assign(next??1)
    }
    if(closed)return
    $('Person').value=state.person;$('Seed').value=state.seed;$('Slot').value=state.slot
    handoff(next)
   }})
 }
 function handoff(next){
  const shield=document.createElement('section'),panel=document.createElement('div')
  shield.className='arRun';panel.className='arAsk'
  const behind=[...dialog.children].filter(n=>!n.inert)
  for(const n of behind)n.inert=true
  panel.innerHTML='<h2 tabindex="-1">The run has ended</h2><p>Please return the device to the researcher.</p><button data-to="results">Researcher · Review results</button>'+(next?'<button data-to="build">Researcher · Set up period '+next+'</button>':'')
  shield.append(panel);dialog.append(shield);panel.querySelector('h2').focus()
  const back=()=>{
   for(const n of behind)n.inert=false
   shield.remove();live=null
  }
  live={close:back}
  for(const b of panel.querySelectorAll('button'))b.onclick=()=>{const to=b.dataset.to;back();turn(to);(to==='build'?$('Start'):host.querySelector('[data-page=results]')).focus()}
 }
 function turn(name){
  pause();library.pause()
  comparing=name==='compare'
  $('Lab').classList.toggle('comparing',comparing)
  switcher.lastChild.textContent=({build:'Researcher setup',compare:'Researcher comparison',library:'Scene library',results:'Researcher review'})[name]
  $('Second').hidden=$('CompareFoot').hidden=!comparing
  if(comparing){
   const style=state.setup.style
   $('First').textContent=styles[style]
   for(const opt of alternate.options)opt.disabled=opt.value===style
   if(alternate.value===style)alternate.value=style==='none'?'quiet':'none'
  }
  for(const key of ['Build','Results','Library'])$(key).hidden=(comparing?'build':name)!==key.toLowerCase()
  for(const b of host.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String(b.dataset.page===name))
  if(name==='results')showResults($('Results'),runs,download,say,r=>{load(r);turn('build')},()=>{for(const r of runs)exported.set(r.id,r.stops.length)})
  else if(name==='library')library.load()
  else change()
  host.scrollTop=0
 }
 for(const b of host.querySelectorAll('[data-page]'))b.onclick=()=>{say('');turn(b.dataset.page)}
 turn(params?.get('compare')==='displays'?'compare':'build')
 return {close(){closed=true;switcher.remove();pause();library.pause();live?.close();live=null}}
}
