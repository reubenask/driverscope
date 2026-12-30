import {items,styles,fresh,plan,length,switches,drives,driveOf} from './ar-drive.js'
import {drawDrive} from './ar-line.js'
import {answers,makeRecipe,readRecipe,recipeID,setupFrom,toCode,fromCode,maxStops} from './ar-recipe.js'
import {settings,labels,allocation,defaults} from './ar-schedule.js'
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
 <div class="labIntro"><div><h1>AR windscreen</h1><p id="arSubtitle"></p></div>
  <div class="labActions" role="group" aria-label="AR windscreen views">
   <button data-page="drive" title="Return to the 3D home simulation">${icon('wheel')}Drive</button><button data-page="build">${icon('tune')}Setup</button><button data-page="compare">${icon('split')}Compare</button><button data-page="library">${icon('road')}Scene library</button><button data-page="results">${icon('compareData')}Results</button>
  </div></div>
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
    <div class="arPauses">
     <h2>Question pauses</h2><div class="arChoice" id="arStops"></div><button id="arAdd"></button>
    </div>
    <div id="arNow" role="table" aria-label="Current scene and simulated detections"></div>
    <div id="arCompareFoot" hidden><span>Both views follow the same drive. Only display A is used in the run.</span><div id="arJumps" role="group" aria-label="Jump to a question"></div></div>
   </div>
   <aside class="arSide" aria-label="Researcher controls">
    <section class="labCard arPanel">
     <div class="arMode" role="group" aria-label="Run format">
      <button id="arSingle">Single drive</button><button id="arNext">4-drive study</button>
     </div>
     <label class="arTry" id="arExample">Scenario<select id="arPreset"><option value="" disabled>Custom setup</option><option value="normal">All objects detected</option><option value="unmarked">Unmarked motorbike</option><option value="miss">Missed pedestrian</option><option value="false">False alarm</option><option value="wrong">Misplaced marker</option><option value="request">Assist request declined</option></select></label>
     <div class="arProgress" hidden id="arProgress"><span id="arDrive"></span><div id="arPeriods" role="group" aria-label="Select study period"></div></div>
     <small id="arAssign" role="status"></small>
     <h2 id="arDisplayTitle">Windscreen display</h2><div id="arStyles" role="group" aria-labelledby="arDisplayTitle">${Object.entries(styles).map(([id,n])=>`<button data-style="${id}">${diagram(id)}${n}</button>`).join('')}</div>
     <details id="arAdjust"><summary>Display &amp; detection<span id="arFaultCount"></span></summary>
      <div class="arPair">${menu('registration','Marker position')}${menu('field','Display area')}</div>
      ${menu('fault','Simulated display fault')}
      <label>Cue delay (ms)<input type="number" step="1" min="0" max="1500" data-ar="latency"></label>
      <div class="arPair"><label>Confidence (%)<input type="number" min="0" max="100" data-ar="confidence"></label><label>Minimum to show (%)<input type="number" min="0" max="100" data-ar="threshold"></label></div>
      <small>All detections share this confidence. Below the minimum, no AR cues appear. The display area limits markers only. Glare reduces opacity to 24%. A wrong lock requires two objects ahead and a road marker.</small>
      <button id="arResetFaults">Restore display defaults</button>
     </details>
     <details id="arProtocol"><summary>Questions &amp; study order</summary>
      <label>How participants recall objects<select id="arAnswer">${options(answers)}</select></label>
      ${menu('target','Scoring target')}${menu('authority','Steering and pedal control')}
      <h2>Four-drive sequence</h2>
      <small>Keep the seed fixed for the study. Give each participant a different roster slot. Select a period to load its drive, display and four question times.</small>
      <div class="arPair"><label>Study seed<input id="arSeed" type="number" value="171" min="1" max="2147483647" required></label><label>Roster slot<input id="arSlot" type="number" value="1" min="1" max="99999" required></label></div>
      <div id="arOrder" role="group" aria-label="Drive order"></div>
      <small>Each drive includes an unmarked road user, a missed detection, a false alarm and an empty road. Blocks of four participants balance display order. Blocks of 16 balance display and drive pairs. Use a single drive to study first exposure.</small>
     </details>
    </section>
    <section class="labCard arPanel arParticipant">
     <div class="arRunHead"><h2>Participant run</h2><small id="arRetention"></small></div>
     <label class="arTry">Participant code<input id="arPerson" autocomplete="off" maxlength="32" placeholder="e.g. P01"></label>
     <label class="arRemember"><input type="checkbox" id="arPractice">Start with unscored practice</label>
     <details id="arCodes"><summary>Session, condition &amp; storage</summary>
      <div class="arPair"><label>Session code<input id="arSession" autocomplete="off" maxlength="32" value="S01"></label>
      <label>Condition code<input id="arCondition" autocomplete="off" maxlength="32"></label></div>
      <label class="arRemember"><input type="checkbox" id="arRemember">Save responses in this browser</label>
      <small>Leave this off on shared devices. Export responses from Results before closing the tab.</small>
     </details>
     <small id="arIssue" role="alert"></small>
     <div id="arResolve" hidden><button id="arRestore"></button><button id="arCustom">Use as single drive</button></div>
     <button id="arStart" class="primary">${icon('play')}Start participant run</button>
    </section>
    <div class="arFiles"><button id="arLink">Copy setup link</button><button id="arFile">Save setup</button><button id="arOpen">Open setup</button><input id="arLoad" hidden type="file" accept=".json"></div>
    <small class="arSetupHash">Setup <b id="arID"></b> · Drive settings only</small>
   </aside></div>
  <section class="labCard arItems">
   <div class="arHead"><h2>Scene events</h2><span id="arHint">Choose an object to view it alone.</span>
    <button id="arEvery">Show all events</button><select id="arRest" aria-label="Other events"><option value="gone">Hide other objects</option><option value="unshown">Keep others without cues</option></select>
   </div>
   <div id="arRows"></div>
   <p class="labNote">Choose which objects appear on the road, which the car detects and which can trigger a cue. Check the preview for what appears on the windscreen. The dashboard speed limit follows the script even when you isolate an event.</p>
  </section>
  <details class="arMethod"><summary>How to read this simulation</summary><p class="labNote">The ends of the white line represent the sides and rear. Amber signals caution and red signals urgency. Hazards can appear without a cue. All speeds, detection scores, roles and faults are simulated. Participants watch a scripted drive and report what they recall. Their answers cannot establish how they would drive. Pilot the questions before collecting responses. Use participant codes only.</p></details>
 </div>
 <div id="arLibrary" hidden></div><div id="arResults" hidden></div></section>`

export function mountAR(host,{params,memory,download,openWindscreen}){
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
  Object.assign(state,{setup:setupFrom(r),stops:r.stops,answer:r.answer,assignment:null,pending:null,resumePeriod:1,single:null,t:r.stops[0]??26,condition:''})
 }
 if(code&&memory.arCode!==code){
  memory.arCode=code
  try{load(fromCode(code));say('Setup loaded from the link.')}catch(e){say(e.message+' Setup unchanged.')}
 }
 const recipe=()=>makeRecipe(state.setup,state.stops,state.answer)
 const rows={}
 const fields={road:'Present',car:'Detected',driver:'Allow cue'}
 for(const [id,o] of Object.entries(items)){
  const row=document.createElement('div');row.className='arRow'
  row.innerHTML=`<button class="arName">${o.name}</button><div class="arTrack"><i></i><b></b></div><div class="arSwitch" role="group" aria-label="${o.name}">${Object.entries(fields).map(([k,v])=>`<button data-k="${k}"><i></i>${v}</button>`).join('')}</div><span></span>`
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
  const shown=o=>{
   if(!o)return 'No cue'
   if(o.shown==='nothing')return 'No cue · '+o.reason
   if(o.shown==='line'&&o.reason==='Ambient cue')return 'Ambient line'
   if(o.shown==='line'&&o.reason==='Peripheral cue')return 'Peripheral line'
   if(o.shown==='line'&&o.reason!=='Line only')return 'Line · '+o.reason
   return o.reason
  }
  const roadItems=second?[...s.list,...second.list.filter(o=>!s.list.some(a=>a.id===o.id))]:s.list
  const summary=roadItems.map(o=>[
   o.id==='motorbike'?'Motorbike':o.id==='ambulance'?'Ambulance':items[o.id].name,
   o.road?(o.z<0?'Behind':'Ahead'):'Absent',
   o.car?'Detected · '+Math.round(o.confidence*100)+'%':o.road?'Missed':'No detection',
   shown(s.list.find(a=>a.id===o.id)),
   ...(second?[shown(second.list.find(b=>b.id===o.id))]:[])
  ])
  const sig=JSON.stringify([comparing,summary])
  if(stamp!==sig){
   stamp=sig;$('Now').replaceChildren()
   const headers=['Object','Position','Detection',...(second?['A · Study display','B · Comparison']:['Windscreen cue'])]
   for(const [i,values] of [headers,...summary].entries()){
    const row=document.createElement('div')
    row.setAttribute('role','row')
    values.forEach((v,j)=>{
     const el=document.createElement('span');el.setAttribute('role',i?'cell':'columnheader')
     el.textContent=v
     if(i&&['Absent','Missed','No detection'].includes(v))el.className='arException'
     row.append(el)
    })
    $('Now').append(row)
   }
   if(!summary.length){
    const empty=document.createElement('p');empty.textContent='No objects or cues at this time.';$('Now').append(empty)
   }
  }
  const time=Math.round(state.t*10)/10,here=state.stops.indexOf(time),full=state.stops.length>=maxStops
  for(const [i,stop] of [...$('Stops').children].entries())stop.classList.toggle('atTime',i===here)
  $('Add').textContent=here>=0?'Move slider to add':full?'6 pauses set':time<1||time>length-1?'Choose 1–59 s':'+ Add at '+time.toFixed(1)+' s'
  $('Add').disabled=full||time<1||time>length-1||here>=0
  $('Add').title=here>=0?'Move the timeline to add another question pause':''
 }
 function validOrder(){
  return $('Seed').validity.valid&&$('Slot').validity.valid
 }
 function order(){
  const seed=+$('Seed').value,slot=+$('Slot').value
  const focus=document.activeElement
  const focusIndex=[...$('Order').children].indexOf(focus)
  $('Order').replaceChildren()
  $('Next').disabled=!validOrder()
  if(!validOrder()){
   $('Order').textContent='Use a whole number from 1 to 2,147,483,647 for the seed and 1 to 99,999 for the slot.'
   return
  }
  state.seed=seed;state.slot=slot
  const schedule=allocation(seed,slot)
  for(const q of schedule){
   const b=document.createElement('button')
   b.innerHTML=`<b>${q.period}</b><span>${styles[q.style]}</span><small>Drive ${drives[q.variant].name}</small>`
   b.setAttribute('aria-pressed',String(state.assignment?.period===q.period))
   b.onclick=()=>selectPeriod(q.period)
   $('Order').append(b)
  }
  if(focusIndex>=0)$('Order').children[focusIndex].focus({preventScroll:true})
 }
 function selectPeriod(period){
  if(!validOrder())return
  pause()
  if(!state.assignment&&!state.pending){
   const {setup,stops,t,condition}=state
   state.single=structuredClone({setup,stops,t,condition})
  }
  assign(period);change()
 }
 function assign(period){
  const {seed,slot,setup}=state,q=allocation(seed,slot)[period-1]
  state.pending=null;state.assignment={seed,slot,period};state.resumePeriod=period;state.stops=q.stops;state.t=q.stops[0];state.condition=''
  delete setup.legacyVariant
  Object.assign(setup,{style:q.style,items:q.items,focus:null,rest:'gone'})
  setup.opt.variant=q.variant;setup.opt.target=q.target
 }
 for(let n=1;n<=4;n++){
  const b=document.createElement('button')
  b.textContent=n;b.onclick=()=>selectPeriod(n)
  $('Periods').append(b)
 }
 $('Next').onclick=()=>{if(!state.assignment)selectPeriod(state.resumePeriod||1)}
 $('Restore').onclick=()=>selectPeriod(state.resumePeriod||1)
 $('Custom').onclick=()=>{
  state.assignment=null;state.pending=null;state.single=null;state.condition=''
  change()
 }
 $('Single').onclick=()=>{
  if(!state.assignment&&!state.pending)return
  pause()
  Object.assign(state,state.single??{setup:{...fresh(),opt:settings()},stops:[26,39],t:26,condition:''},{assignment:null,single:null,pending:null})
  change()
 }
 $('Seed').value=state.seed;$('Slot').value=state.slot
 $('Seed').oninput=$('Slot').oninput=e=>{
  if(state.assignment||state.pending){
   // A previous roster member's drive must never become an unassigned trial by accident.
   if(e.target===$('Slot')&&+$('Slot').value!==state.slot)state.person=$('Person').value=''
   state.pending='order'
  }
  state.assignment=null;state.resumePeriod=1
  order();showAllocation()
 }
 function showAllocation(){
  const q=state.assignment,drive=driveOf(state.setup),study=!!(q||state.pending)
  $('Single').setAttribute('aria-pressed',String(!study));$('Next').setAttribute('aria-pressed',String(study))
  $('Progress').hidden=!study;$('Example').hidden=study
  $('Next').title='Load period '+(state.resumePeriod||1)+' of the study order'
  $('Drive').textContent=q?'Drive '+drive.name:'Choose period'
  const schedule=validOrder()?allocation(state.seed,state.slot):null
  for(const [i,b] of [...$('Periods').children].entries()){
   const d=schedule?.[i]
   b.disabled=!d
   b.setAttribute('aria-pressed',String(q?.period===d?.period&&!!q))
   b.title=d?'Period '+d.period+' · Drive '+drives[d.variant].name+' · '+styles[d.style]:'Period '+(i+1)
   b.setAttribute('aria-label',b.title)
  }
  $('Assign').textContent=q?'Roster slot '+q.slot+' · Period '+q.period+' of 4':state.pending?'Drive '+drive.name+' · Outside study order':state.setup.opt.variant?'Drive '+drive.name+' · Single drive':state.setup.legacyVariant?drive.name:''
  $('Resolve').hidden=!state.pending||!schedule
  $('Restore').textContent=state.pending==='order'?'Load period 1':'Restore period '+state.resumePeriod
  $('Custom').hidden=state.pending==='order'
  const issue=!schedule?'Check the seed and roster slot in Questions & study order.':
   state.pending==='order'?'The order changed. Select a period to load the new assignment.':
   state.pending?'Your edits changed the study drive. Restore the assigned period or use these settings for a single drive.':
   !state.stops.length?'Add a question pause on the timeline before starting.':
   !drive.items[state.setup.opt.target]?'Choose a scoring target in this drive under Questions & study order.':''
  $('Issue').textContent=issue
  $('Start').disabled=!!issue
 }
 function example(id){
  const setup={...fresh(),opt:settings()}
  if(id==='unmarked')setup.items.motorbike.driver=false
  if(id==='miss')setup.items.person.car=false
  if(id==='false')setup.items.person.road=false
  if(id==='wrong')setup.opt.fault='wrong'
  if(id==='request')setup.opt.authority='declined'
  if(['miss','false'].includes(id))setup.opt.target='person'
  return setup
 }
 // The road scenario is independent of the display style and question schedule.
 const scenarioKey=setup=>JSON.stringify(makeRecipe({...setup,style:'quiet',rest:'gone'},[]))
 const presets=[...$('Preset').options].filter(o=>o.value).map(o=>[o.value,scenarioKey(example(o.value))])
 function eventStatus(s,setup){
  if(!s.car)return s.road?'Missed detection':'Absent'
  if(!s.driver)return s.road?'Cue withheld':'False detection · hidden'
  if(setup.style==='none')return 'AR off'
  if(setup.opt.confidence<setup.opt.threshold)return 'Below threshold'
  return s.road?'Cue allowed':'False alarm'
 }
 function change(){
  const {setup}=state,script=driveOf(setup).items
  if(setup.focus&&!script[setup.focus])setup.focus=null
  steps=plan(setup)
  if(state.assignment){
   const {seed,slot,period}=state.assignment,q=allocation(seed,slot)[period-1]
   if(q.style!==setup.style||q.variant!==setup.opt.variant||setup.focus||setup.opt.target!==q.target||String(state.stops)!==String(q.stops)||JSON.stringify(setup.items)!==JSON.stringify(q.items)){
    state.assignment=null;state.pending='edited'
   }
  }
  order()
  const target=host.querySelector('[data-ar="target"]')
  for(const opt of target.options)opt.disabled=!script[opt.value]
  const mode=host.querySelector('[data-ar="authority"]')
  for(const opt of mode.options)opt.textContent=opt.value==='manual'?'Manual · driver controls both':labels.authority[opt.value].replace(' at 24 s',setup.legacyVariant?'':' at 24 s')
  const faults=Object.keys(defaults).filter(k=>!['target','authority','variant'].includes(k)&&setup.opt[k]!==defaults[k])
  $('FaultCount').textContent=faults.length?faults.length+' changed':''
  for(const b of $('Styles').children)b.setAttribute('aria-pressed',String(b.dataset.style===setup.style))
  for(const el of host.querySelectorAll('[data-ar]'))el.value=setup.opt[el.dataset.ar]
  $('Every').hidden=$('Rest').hidden=!setup.focus;$('Hint').hidden=!!setup.focus;$('Rest').value=setup.rest;$('Answer').value=state.answer
  for(const [id,row] of Object.entries(rows)){
   row.hidden=!script[id];if(row.hidden)continue
   const active=!setup.focus||setup.focus===id,s=switches(id,setup),{from,to}=script[id]
   const range=row.querySelector('i');range.style.left=from/length*100+'%';range.style.width=(to-from)/length*100+'%'
   row.classList.toggle('dim',!active);row.querySelector('.arName').setAttribute('aria-pressed',String(setup.focus===id))
   for(const b of row.querySelectorAll('[data-k]')){b.setAttribute('aria-pressed',String(s[b.dataset.k]));b.disabled=!active||b.dataset.k==='driver'&&!s.car}
   row.lastChild.textContent=eventStatus(s,setup)
   row.querySelector('.arTrack').title=from+'–'+to+' s'
   row.querySelector('.arName').title=(setup.focus===id?'Show all events':'Isolate this event')+' · '+from+'–'+to+' s'
  }
  $('Jumps').replaceChildren(...state.stops.map(t=>{
   const jump=document.createElement('button')
   jump.textContent=t+' s';jump.title='Preview at '+t+' seconds';jump.onclick=()=>{pause();state.t=t;paint()}
   return jump
  }))
  $('Ticks').replaceChildren()
  $('Stops').replaceChildren(...state.stops.map(t=>{
   const tick=document.createElement('i');tick.style.left=t/length*100+'%';$('Ticks').append(tick)
   const wrap=document.createElement('div'),jump=document.createElement('button'),remove=document.createElement('button')
   jump.textContent=t+' s';jump.title='Preview at '+t+' seconds';jump.onclick=()=>{pause();state.t=t;paint()}
   remove.textContent='×';remove.setAttribute('aria-label','Remove the stop at '+t+' seconds');remove.onclick=()=>{const index=state.stops.indexOf(t);state.stops=state.stops.filter(q=>q!==t);change();($('Stops').children[index]?.firstChild??$('Stops').lastChild?.firstChild??$('Time')).focus({preventScroll:true})}
   wrap.append(jump,remove);return wrap
  }))
  const id=recipeID(recipe())
  const current=scenarioKey(setup)
  $('Preset').value=presets.find(([,value])=>value===current)?.[0]??''
  $('ID').textContent=id;$('Condition').value=state.condition||'AR_'+id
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
  const id=e.target.value;if(!id)return
  pause()
  // Question times belong to a particular script. The demo has different
  // events from the four study drives and the old, time-shifted links.
  const sameDrive=driveOf(state.setup)===drives[0],setup=example(id)
  if(sameDrive)setup.style=state.setup.style
  load(makeRecipe(setup,sameDrive?state.stops:[26,39],state.answer))
  state.t=setup.opt.target==='person'?39:26
  change();host.scrollTop=0
  say(sameDrive?'':'Demo loaded with its own display and question pauses at 26 and 39 seconds.')
 }
 function storageLabel(){
  $('Retention').textContent=state.remember?'Save in browser':'This tab only'
 }
 for(const k of ['Remember','Practice']){
  const el=$(k);el.checked=state[k.toLowerCase()];el.onchange=()=>{state[k.toLowerCase()]=el.checked;storageLabel()}
 }
 storageLabel()
 for(const k of ['person','session','condition']){
  const el=$(k[0].toUpperCase()+k.slice(1));el.value=state[k];el.oninput=e=>{
   state[k]=e.target.value.trim()
   if(el.getAttribute('aria-invalid')&&validCode(state[k])){el.removeAttribute('aria-invalid');say('');showAllocation()}
  }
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
   if(!validCode($(key).value.trim())){if(key!=='Person')$('Codes').open=true;const msg='Enter a '+(key==='Person'?'participant':key.toLowerCase())+' code. Start with a letter or number. Use letters, numbers, hyphens or underscores.';$(key).setAttribute('aria-invalid','true');$(key).setAttribute('aria-describedby','arIssue');$('Issue').textContent=msg;$(key).focus();return}
  }
  pause();say('')
  state.person=$('Person').value.trim();state.session=$('Session').value.trim()
  const run={id:crypto.randomUUID().replaceAll('-',''),participant:state.person,session:state.session,condition:$('Condition').value.trim(),assignment:state.assignment,
   started:new Date().toISOString(),finished:false,reason:'in-progress',practice:$('Practice').checked?'yes':'no',local:$('Remember').checked,recipe:recipe(),stops:[]}
  const keep=()=>{try{persist(run)}catch{run.local=false;state.remember=$('Remember').checked=false;storageLabel();try{localStorage.removeItem('driverscope.ar.pilot.2.'+run.id)}catch{}say('Save failed. Export this run before reloading.')}}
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
  panel.innerHTML='<div class="arStep">Participant run</div><h2 tabindex="-1">Run finished</h2><p>Please return the device to the researcher.</p><button data-to="results">Researcher · Review results</button>'+(next?'<button data-to="build">Researcher · Set up period '+next+'</button>':'')
  shield.append(panel);dialog.append(shield);panel.querySelector('h2').focus()
  const back=()=>{
   for(const n of behind)n.inert=false
   shield.remove();live=null
  }
  live={close:back}
  for(const b of panel.querySelectorAll('button'))b.onclick=()=>{const to=b.dataset.to;back();turn(to);(to==='build'?$('Start'):host.querySelector('[data-page=results]')).focus()}
 }
 function turn(name,example=false){
  pause();library.pause()
  comparing=name==='compare'
  $('Lab').classList.toggle('comparing',comparing)
  $('Subtitle').textContent=({build:'60-second simulation · Hazards can appear without a cue.',compare:'Compare two displays at the same moment in the drive.',library:'Explore visual concepts separately from participant runs.',results:'Review what appeared on the road and what participants reported.'})[name]
  switcher.lastChild.textContent=({build:'Researcher setup',compare:'Researcher comparison',library:'Scene library',results:'Researcher review'})[name]
  $('Second').hidden=$('CompareFoot').hidden=!comparing
  if(comparing){
   const style=state.setup.style
   $('First').textContent=styles[style]
   for(const opt of alternate.options)opt.disabled=opt.value===style
   if(alternate.value===style)alternate.value=style==='none'?'quiet':'none'
  }
  for(const key of ['Build','Results','Library'])$(key).hidden=(comparing?'build':name)!==key.toLowerCase()
  for(const b of host.querySelectorAll('[data-page]:not([data-page=drive])'))b.setAttribute('aria-pressed',String(b.dataset.page===name))
  if(name==='results')showResults($('Results'),runs,download,say,r=>{load(r);turn('build')},()=>{for(const r of runs)exported.set(r.id,r.stops.length)},example)
  else if(name==='library')library.load()
  else change()
  host.scrollTop=0
 }
 for(const b of host.querySelectorAll('[data-page]'))b.onclick=()=>{
  if(b.dataset.page==='drive'){
   dialog.close();openWindscreen();return
  }
  say('');turn(b.dataset.page)
 }
 if(params?.get('review')==='example')turn('results',true)
 else turn(params?.get('compare')==='displays'?'compare':'build')
 return {close(){closed=true;switcher.remove();pause();library.pause();live?.close();live=null}}
}
