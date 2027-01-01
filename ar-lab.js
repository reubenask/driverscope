import {catalogue,cardById} from './ar-catalogue.js'
import {conceptKey,crossingConcepts,handback} from './ar-concepts.js'
import {mountGallery} from './ar-gallery.js'
import {mountSeries} from './ar-series.js'
import {mountJourney} from './ar-journey-panel.js'
import {conditions} from './environment-weather.js'
import {gallerySetup} from './ar-gallery-setup.js'
import {scenes as homeScenes} from './ar-scenes.js'
import {encounters} from './ar-encounters.js'
import {canBend,newSequence,sequenceDrive} from './ar-sequence.js'
import {mountSequence} from './ar-sequence-editor.js'
import {sceneEditor,mountEditor} from './ar-scene-editor.js'
import {newScene,newWorks,atDistance,routes} from './ar-scene-config.js'
import {items,styles,fresh,plan,durationOf,length as standardLength,switches,drives,driveOf,advanceTime} from './ar-drive.js'
import {drawDrive} from './ar-line.js'
import {bindStudyRig} from './ar-study-world.js'
import {answers,journeyRoutes,makeRecipe,readRecipe,recipeID,setupFrom,toCode,fromCode,maxStops} from './ar-recipe.js'
import {settings,labels,allocation,defaults} from './ar-schedule.js'
import {runDrive} from './ar-run.js'
import {newCapture,freezeExperiment,displayInfo} from './ar-response.js'
import {inspectFrame} from './ar-observation.js'
import {matchedHTML,matchedPlan,attachPilot} from './ar-matched.js'
import {policyControls,mountPolicies,relayExample} from './ar-policy-panel.js'
import {showResults,persist,recover} from './ar-results.js'
import {gallery} from './ar-library.js'
import {validCode} from './research-codes.js'
import {icon} from './icons.js'
// The stage releases the large model buffers once initialized. Retain only the build metadata.
const arBuild=globalThis.BIN?.arBuild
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
   <button data-page="drive" title="Return to the 3D home simulation">${icon('wheel')}Drive</button><button data-page="build">${icon('tune')}Setup</button><button data-page="compare">${icon('split')}Compare</button><button data-page="library">${icon('road')}Scenarios</button><button data-page="results">${icon('compareData')}Results</button>
  </div></div>
 <p id="arNote" role="status"></p>
 <div id="arBuild">
  <div class="arTop">
   <div class="labCard arView">
    <div class="arLive"><div class="arWindscreens">
     <div><div class="arLens"><b>A</b><strong id="arFirst"></strong><small>Study setup</small></div>
     <canvas id="arRoad" width="1600" height="900" role="img" aria-label="Driver’s view with a simulated windscreen"></canvas></div>
     <div id="arSecond" hidden><label class="arLens"><b>B</b><select aria-label="Comparison display" id="arAlt">${options(styles)}</select><small>Preview only</small></label>
     <canvas id="arRoadB" width="1600" height="900" role="img" aria-label="Same drive with comparison display"></canvas></div>
    </div>
    <div class="arPlayer">
     <button id="arPlay" aria-label="Play">${icon('play')}</button>
     <div class="arSeek"><input id="arTime" type="range" min="0" max="${standardLength}" step=".1" aria-label="Time in the drive"><div id="arTicks"></div></div>
     <output id="arClock"></output><span id="arLength"> / 60 s</span>
     <button id="arStudyExpand" aria-pressed="false" aria-label="Expand this drive" title="Expand this drive">${icon('full')}</button>
    </div>
    </div>
    <div class="arPauses">
     <h2>Question pauses</h2><div class="arChoice" id="arStops"></div><button id="arAdd"></button>
    </div>
    <div id="arNow" role="table" aria-label="Current scene and simulated detections"></div>
    <details id="arExposure"><summary>Check visual exposure</summary><div></div></details>
    <div id="arCompareFoot" hidden><span>Both views follow the same drive. Only display A is used in the run.</span><div id="arJumps" role="group" aria-label="Jump to a question"></div></div>
   </div>
   <aside class="arSide" aria-label="Researcher controls">
    <section class="labCard arPanel">
     <div class="arMode" role="group" aria-label="Run format">
      <button id="arSingle">Single drive</button><button id="arNext">4-drive study</button>
     </div>
     <label class="arTry" id="arExample">Scenario<select id="arPreset"><option value="" disabled>Custom setup</option><option value="normal">All objects detected</option><option value="sequence">Build by event</option><option value="construction">Road construction</option><option value="works">Construction with traffic</option><optgroup label="Road encounters">${options(Object.fromEntries(Object.entries(encounters).map(([id,e])=>[id,e.name])))}</optgroup><optgroup label="Traffic situations">${options(Object.fromEntries(catalogue.filter(c=>c.caseId&&!conceptKey(c.id)).map(c=>[c.id,c.name])))}</optgroup><optgroup label="Concept studies">${options(Object.fromEntries(catalogue.filter(c=>conceptKey(c.id)).map(c=>[c.id,c.name])))}</optgroup><optgroup label="Detection &amp; display"><option value="unmarked">Unmarked motorbike</option><option value="miss">Missed pedestrian</option><option value="false">False alarm</option><option value="wrong">Misplaced marker</option><option value="request">Assist request declined</option></optgroup></select></label>
     <div class="arProgress" hidden id="arProgress"><span id="arDrive"></span><div id="arPeriods" role="group" aria-label="Select study period"></div></div>
     <small id="arAssign" role="status"></small>
     <label id="arCockpitField" class="arTry">View<select id="arCockpit"><option value="driver">Driver’s eye</option><option value="road">Road only</option></select></label>
     ${sceneEditor}
     <h2 id="arDisplayTitle">Windscreen display</h2><div id="arStyles" role="group" aria-labelledby="arDisplayTitle">${Object.entries(styles).map(([id,n])=>`<button data-style="${id}">${diagram(id)}${n}</button>`).join('')}</div>
     <details id="arAdjust"><summary>Display &amp; detection<span id="arFaultCount"></span></summary>
      <div class="arPair">${menu('registration','Marker position')}${menu('field','Display area')}</div>
      ${menu('fault','Simulated display fault')}
      <label>Cue delay (ms)<input type="number" step="1" min="0" max="1500" data-ar="latency"></label>
      <div class="arPair"><label>Confidence (%)<input type="number" min="0" max="100" data-ar="confidence"></label><label>Minimum to show (%)<input type="number" min="0" max="100" data-ar="threshold"></label></div>
      <small>All detections share this confidence. Below the minimum, no AR cues appear. The display area limits markers only. Glare reduces opacity to 24%. A wrong lock requires two objects ahead and a road marker.</small>
      <button id="arResetFaults">Restore display defaults</button>
     </details>
     ${policyControls}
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
     <div class="arRunHead"><h2>Run study</h2><small id="arRetention"></small></div>
     ${matchedHTML}
     <details id="arTask"><summary>Event report &amp; mental effort<span id="arTaskStatus"></span></summary>
      <label class="arRemember"><input type="checkbox" id="arActive">Press F or tap to report the target</label>
      <small id="arReportName"></small>
      <label class="arRemember"><input type="checkbox" id="arEffort">Ask about effort after the drive</label>
      <small>Use a desktop for pilots. Phone playback is illustrative. The reporting task names the target and can influence recall. Presses do not operate the vehicle.</small>
     </details>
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
    <small class="arSetupHash">Setup <b id="arID"></b> · Drive settings only<br>For exchange, open this setup in Workbench → CARLA.</small>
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
 <div id="arLibrary" hidden><div id="arGallery"></div>
 <h2>Home drives</h2><p class="arAbout">Open a 38-second illustration with the driver and vehicle.</p>
 <div id="arHomeLinks">${homeScenes.map(([section,group])=>`<section><h3>${section}</h3>${group.map(([id,n])=>`<a href="?view=ar&amp;scene=${id}&amp;expand=1" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</section>`).join('')}</div>
 <div id="arSketchHeader"><h2 tabindex="-1">Concept sketches</h2><button id="arBackToGallery" type="button">Back to gallery ↑</button></div><div id="arSketches"></div></div><div id="arResults" hidden></div></section>`

export function mountAR(host,{stage,params,memory,download,openWindscreen}){
 bindStudyRig(stage.withStudyRig)
 host.innerHTML=page
 const $=id=>host.querySelector('#ar'+id),dialog=host.closest('dialog')
 const state=memory.ar??={setup:{...fresh(),opt:settings(),scene:newScene()},stops:[26,39],answer:'list',remember:false,practice:true,t:26,person:'',session:'S01',condition:'',seed:171,slot:1}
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
   if(runs.some(r=>!r.local&&(r.stops.length||r.capture?.inputs.length||r.recipe.scene?.journey&&r.draws)&&exported.get(r.id)!==r.stops.length)){e.preventDefault();e.returnValue=''}
  })
 }
 const requestedSketch=params?.get('sketch')
 const at=params?.get('sketchAt')
 let firstPosition=requestedSketch&&at?.trim()&&+at>=0&&+at<=100?+at/100:undefined
 const library=gallery($('Sketches'),requestedSketch,expand)
 $('SketchStudy').onclick=()=>{
  const id='concept-'+$('Sketch').value
  galleryTop=host.scrollTop
  selectScene(id,true)
  turn('build')
  $('StudyExpand').focus({preventScroll:true})
 }
 function showSketch(){
  $('SketchHeader').querySelector('h2').focus({preventScroll:true})
  $('SketchHeader').scrollIntoView({block:'start'})
 }
 $('BackToGallery').onclick=()=>{
  library.pause()
  host.scrollTop=0
  $('GallerySketches').focus({preventScroll:true})
 }
 let refreshGallery
 let galleryTop=0
 function openGallery(){
  if(!refreshGallery)refreshGallery=mountGallery($('Gallery'),id=>{
   if(series.pick(id))return
   galleryTop=host.scrollTop
   selectScene(id,true);turn('build')
   $('StudyExpand').focus({preventScroll:true})
  })
  refreshGallery()
  series.attach()
  $('GallerySketches').onclick=showSketch
  library.load(firstPosition)
  firstPosition=undefined
 }
 let length=standardLength,steps,atPreview=false,playing=false,last=0,frame=0,live=null,closed=false,stamp='',comparing=false
 const say=text=>{$('Note').textContent=text}
 if(invalid)say('Some local runs could not be recovered. Check your backup.')
 const code=params?.get('recipe')
 function load(r){
  state.pilot=null
  state.series=null
  atPreview=false
  $('Editor').open=!!(r.scene?.event||r.scene?.caseId||r.scene?.works||r.scene?.sequence)
  Object.assign(state,{setup:setupFrom(r),stops:r.stops,answer:r.answer,assignment:null,pending:null,resumePeriod:1,single:null,t:r.scene?.journey?0:r.stops[0]??26,condition:''})
 }
 if(code&&memory.arCode!==code){
  memory.arCode=code
  try{load(fromCode(code));say('Setup loaded from the link.')}catch(e){say(e.message+' Setup unchanged.')}
 }
 const recipe=()=>makeRecipe(state.setup,state.stops,state.answer)
 const relayLabel=new Option('Cyclist behind a van','blindcycle')
 $('Preset').append(relayLabel)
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
 let siteIssue=''
 const syncSequence=mountSequence($,state,(rows,index)=>{
  const drive=sequenceDrive(rows),setup=state.setup
  const next=arrange({...setup,scene:{...setup.scene},items:{...setup.items},opt:{...setup.opt}},rows)
  pause();state.setup=next;state.stops=pauses(drive)
  state.t=drive.events[index].preview
  change()
 },(t,play)=>{pause();state.t=t;paint();if(play)$('Play').click()})
 const syncEditor=mountEditor($,state,change,pause,paint)
 const policyPanel=mountPolicies(host,state,change,paint,r=>{pause();load(r);change()})
 const matched=attachPilot($,state,r=>{pause();load(r)},download,change)
 const journey=mountJourney({$,state,load,turn,change,pause,paint,edit:(...args)=>series.editDrive(...args)})
 const series=mountSeries({$,state,example,recipe,load:r=>{pause();load(r);atPreview=true},turn,download,change,
  linkDrive:(clips,gaps,spacing,route,weather)=>journey.start(clips,gaps,false,spacing,route,weather),
  linkDuration:(clips,gaps,spacing)=>durationOf({scene:{journey:{clips,gaps,spacing}}})})
 for(const id of ['Active','Effort']){
  $(id).checked=!!state[id]
  $(id).onchange=()=>{state[id]=$(id).checked;showAllocation()}
 }
 $('AddSequence').onclick=()=>{
  const {scene}=state.setup,kind=crossingConcepts.includes(scene.caseId)?scene.caseId:scene.works?'works':scene.caseId?'door':scene.event.kind
  const side=scene.works?.side||scene.event?.side||'right'
  const setup=arrange(example('sequence'),[{kind,side,gap:54}])
  if(scene.cockpit)setup.scene.cockpit=scene.cockpit
  setup.scene.light=scene.light;setup.scene.weather=scene.weather
  if(crossingConcepts.includes(kind))setup.opt.authority=state.setup.opt.authority
  if(scene.event?.turn)setup.scene.approach=scene.event.turn
  setup.style=state.setup.style
  const route=driveOf(setup)
  pause();load(makeRecipe(setup,pauses(route),state.answer));state.t=route.events[0].preview
  change();$('SeqAdd').focus()
 }
 function expand(on,control=$('StudyExpand')){
  dialog.classList.toggle('arExpanded',on)
  const sketch=control===$('SketchExpand')
  dialog.classList.toggle('arSketchExpanded',on&&sketch)
  const label=on?'Exit expanded view':sketch?'Expand this preview':'Expand this drive'
  control.setAttribute('aria-pressed',String(on))
  control.setAttribute('aria-label',label)
  control.title=label
  control.innerHTML=icon(on?'close':'full')
  control.focus({preventScroll:true})
  if(!on&&sketch)$('Sketches').scrollIntoView({block:'nearest'})
 }
 $('StudyExpand').onclick=()=>expand(!dialog.classList.contains('arExpanded'))
 const contract=e=>{if(dialog.classList.contains('arExpanded')){e.preventDefault();expand(false,dialog.classList.contains('arSketchExpanded')?$('SketchExpand'):$('StudyExpand'))}}
 dialog.addEventListener('cancel',contract)
 alternate.onchange=()=>paint()
 $('Exposure').ontoggle=()=>{if($('Exposure').open)paint()}
 function paint(){
  const previous=$('Road').dataset.roadView
  const s=drawDrive($('Road'),state.t,state.setup,steps)
  journey.track(s)
  if(previous!==$('Road').dataset.roadView)showAllocation()
  policyPanel.paint(s)
  inspectFrame($('Exposure'),s,state.setup)
  const second=comparing?drawDrive($('RoadB'),state.t,policyPanel.compare({...state.setup,style:alternate.value}),steps):null
  $('Play').title=playing?'Pause':atPreview?'Play from the start':'Play'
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
   o.car?'Detected · '+Math.round(o.confidence*100)+'%':o.vanBlocked?'Centre hidden':o.road?'Missed':'No detection',
   shown(s.list.find(a=>a.id===o.id)),
   ...(second?[shown(second.list.find(b=>b.id===o.id))]:[])
  ])
  const sig=JSON.stringify([comparing,summary])
  if(stamp!==sig){
   stamp=sig;$('Now').replaceChildren()
   const headers=['Object','Position','Local detection',...(second?['A · Study display','B · Comparison']:['Display cue'])]
   for(const [i,values] of [headers,...summary].entries()){
    const row=document.createElement('div')
    row.setAttribute('role','row')
    values.forEach((v,j)=>{
     const el=document.createElement('span');el.setAttribute('role',i?'cell':'columnheader')
     el.textContent=v
     if(i&&['Absent','Missed','No detection','Centre hidden'].includes(v))el.className='arException'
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
  $('Add').textContent=here>=0?'Move slider to add':full?'6 pauses set':time<1||time>length-1?'Choose 1–'+(length-1)+' s':'+ Add at '+time.toFixed(1)+' s'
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
  state.pilot=null
  state.series=null
  const {seed,slot,setup}=state,q=allocation(seed,slot)[period-1]
  state.pending=null;state.assignment={seed,slot,period};state.resumePeriod=period;state.stops=q.stops;state.t=q.stops[0];state.condition=''
  delete setup.legacyVariant
  setup.scene=newScene()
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
  Object.assign(state,state.single??{setup:{...fresh(),opt:settings(),scene:newScene()},stops:[26,39],t:26,condition:''},{assignment:null,single:null,pending:null})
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
  matched.update()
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
  const targetName=items[state.setup.opt.target]?.name
  $('TaskStatus').textContent=[$('Active').checked,$('Effort').checked].filter(Boolean).length===2?'Both on':$('Active').checked?'Report on':$('Effort').checked?'Effort on':''
  $('ReportName').textContent='Target · '+targetName+'. The two-second window starts on the first submitted frame with a clear centre, ≥50% of the modeled object and ≥0.5° of projected size. Recall additionally requires 250 ms of exposure.'
  if(drive.journey)$('ReportName').prepend('Report once across the whole drive. ')
  const issue=series.sync()||matched.issue($('ID').textContent)||(!schedule?'Check the seed and roster slot in Questions & study order.':
   state.pending==='order'?'The order changed. Select a period to load the new assignment.':
   state.pending?'Your edits changed the study drive. Restore the assigned period or use these settings for a single drive.':
   siteIssue?siteIssue:
   $('Road').dataset.roadView==='unavailable'?'3D is unavailable. Choose Original illustration in Build your scene.':
   $('Active').checked&&drive.items[state.setup.opt.target]?.at(0)?.site?'Choose an individual object for reporting. The full work zone has no single exposure point.':
   !drive.journey&&!state.stops.length&&!$('Active').checked?'Add a question pause on the timeline before starting.':
   !drive.items[state.setup.opt.target]?'Choose a scoring target in this drive under Questions & study order.':'')
  $('Issue').textContent=issue
  $('Start').disabled=!!issue
 }
 const pauses=drive=>[...new Set(drive.events.map(e=>Math.max(1,Math.min(drive.duration-1,e.preview))))]
 function arrange(setup,rows){
  const script=sequenceDrive(rows)
  const approach=setup.scene.approach
  setup.scene={...newScene(),light:setup.scene.light,weather:setup.scene.weather,route:'alpine',sequence:rows,...(setup.scene.cockpit?{cockpit:'driver'}:{})}
  if(approach&&canBend(rows))setup.scene.approach=approach
  const keys=Object.keys(script.items)
  if(!keys.includes(setup.opt.target))setup.opt.target=keys[0]
  setup.focus=null
  const all={...fresh().items,...Object.fromEntries(keys.map(id=>[id,{road:true,car:true,driver:true}]))}
  setup.items=Object.fromEntries(Object.entries(all).map(([id,flags])=>[id,setup.items[id]??flags]))
  return setup
 }
 function example(id){
  if(id==='blindcycle')return setupFrom(relayExample())
  const setup={...fresh(),opt:settings(),scene:newScene()}
  if(id==='sequence')return arrange(setup,newSequence())
  if(id==='bend-works-door'){
   setup.scene.approach='right'
   return arrange(setup,[{kind:'pedestrian',gap:54,side:'right'},{kind:'works',gap:30,side:'right'},{kind:'door',gap:30,side:'right'}])
  }
  if(Object.hasOwn(cardById,id))return gallerySetup(id)
  if(id==='works')setup.scene.works=newWorks()
  if(id==='unmarked')setup.items.motorbike.driver=false
  if(id==='miss')setup.items.person.car=false
  if(id==='false')setup.items.person.road=false
  if(id==='wrong')setup.opt.fault='wrong'
  if(id==='request')setup.opt.authority='declined'
  if(['miss','false'].includes(id))setup.opt.target='person'
  return setup
 }
 // The road scenario is independent of the display style and question schedule.
 const scenarioKey=setup=>setup.scene?.seconds&&setup.scene?.works?'construction':setup.scene?.caseId?'case-'+setup.scene.caseId:setup.scene?.sequence?'sequence':setup.scene?.event?.kind??JSON.stringify(makeRecipe({...setup,scene:setup.scene?{...newScene(),works:setup.scene.works?newWorks():null}:undefined,style:'quiet',rest:'gone'},[]))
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
  length=durationOf(setup)
  $('Time').max=length;$('Length').textContent=' / '+length+' s'
  if(!comparing)$('Subtitle').textContent=length+'-second simulation · Hazards can appear without a cue.'
  if(setup.focus&&!script[setup.focus])setup.focus=null
  steps=plan(setup)
  if(state.assignment){
   const {seed,slot,period}=state.assignment,q=allocation(seed,slot)[period-1]
   if(q.style!==setup.style||q.variant!==setup.opt.variant||setup.focus||setup.opt.target!==q.target||String(state.stops)!==String(q.stops)||JSON.stringify(setup.items)!==JSON.stringify(q.items)){
    state.assignment=null;state.pending='edited'
   }
  }
  order()
  $('CockpitField').hidden=!setup.scene||!!state.assignment||!!state.pending
  $('Cockpit').value=setup.scene?.cockpit??'road'
  const target=host.querySelector('[data-ar="target"]')
  for(const opt of target.options)opt.disabled=!script[opt.value]
  const mode=host.querySelector('[data-ar="authority"]')
  const transition=handback[conceptKey(setup.scene?.caseId)]
  mode.disabled=!!transition||!!setup.scene?.journey
  mode.closest('label').hidden=!!setup.scene?.journey
  for(const opt of mode.options){
   const later=['accepted','declined'].includes(opt.value)&&length<=24
   opt.disabled=later
   opt.textContent=opt.value==='manual'?'Manual · driver controls both':labels.authority[opt.value].replace(' at 24 s',setup.legacyVariant?'':later?' · needs over 24 s':' at 24 s')
   if(transition&&opt.value==='steering')opt.textContent='Driver takes over at '+(transition-driveOf(setup).offset)+' s'
  }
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
  if(setup.scene?.works){
   const {start,length:extent}=setup.scene.works,route=driveOf(setup)
   const from=atDistance(route,start),to=Math.min(length,atDistance(route,start+15+extent))
   const band=document.createElement('span')
   band.className='arClosure';band.style.left=from/length*100+'%';band.style.width=(to-from)/length*100+'%'
   band.title='Construction · '+from+'–'+to+' s'
   $('Ticks').append(band)
  }
  $('Stops').replaceChildren(...state.stops.map(t=>{
   const tick=document.createElement('i');tick.style.left=t/length*100+'%';$('Ticks').append(tick)
   const wrap=document.createElement('div'),jump=document.createElement('button'),remove=document.createElement('button')
   jump.textContent=t+' s';jump.title='Preview at '+t+' seconds';jump.onclick=()=>{pause();state.t=t;paint()}
   remove.textContent='×';remove.setAttribute('aria-label','Remove the stop at '+t+' seconds');remove.onclick=()=>{const index=state.stops.indexOf(t);state.stops=state.stops.filter(q=>q!==t);change();($('Stops').children[index]?.firstChild??$('Stops').lastChild?.firstChild??$('Time')).focus({preventScroll:true})}
   wrap.append(jump,remove);return wrap
  }))
  const id=recipeID(recipe())
  const current=setup.scene?.journey?'continuous':scenarioKey(setup)
  $('Preset').value=presets.find(([,value])=>value===current)?.[0]??''
  $('ID').textContent=id;$('Condition').value=state.condition||'AR_'+id
  siteIssue=syncEditor();syncSequence()
  journey.sync()
  policyPanel.sync()
  showAllocation()
  paint()
 }
 function pause(){playing=false;$('Play').title=atPreview?'Play from the start':'Play';cancelAnimationFrame(frame);$('Play').innerHTML=icon('play');$('Play').setAttribute('aria-label','Play')}
 function tick(now){
  if(!playing)return
  const next=advanceTime(state.setup,state.t,state.t+Math.min(.1,Math.max(0,(now-last)/1000)))
  const stop=next>=length&&(state.setup.scene?.seconds||state.setup.scene?.sequence||state.setup.scene?.journey)
  state.t=stop?length:next%length
  last=now
  if(stop)pause()
  paint()
  if(playing)frame=requestAnimationFrame(tick)
 }
 $('Play').onclick=()=>{if(playing)return pause()
  if((atPreview&&Math.abs(state.t-driveOf(state.setup).preview)<.05)||state.t>=length){state.t=0;paint()}
  atPreview=false
  playing=true;$('Play').innerHTML=icon('pause');$('Play').setAttribute('aria-label','Pause');last=performance.now();frame=requestAnimationFrame(tick)}
 $('Time').oninput=e=>{pause();atPreview=false;state.t=+e.target.value;paint()}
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
 $('ResetFaults').onclick=()=>{const {variant,target,authority,labs}=state.setup.opt;state.setup.opt=settings({variant,target,authority,...(labs?{labs}:{})});change()}
 function selectScene(id,initial=false){
  if(!id)return
  pause()
  if(id==='blindcycle'){
   load(relayExample());$('Editor').open=false;$('Experiments').open=$('Connected').open=true
   atPreview=true
   return
  }
  const previous=state.setup,setup=example(id)
  const sameDrive=driveOf(previous)===drives[0]&&driveOf(setup)===drives[0]
  if(!initial&&!previous.opt.variant&&!previous.legacyVariant){
   setup.style=previous.style
   if(previous.scene){
    if(!cardById[id]?.light||cardById[id].light==='day')setup.scene.light=previous.scene.light
    if(!cardById[id]?.weather||cardById[id].weather==='Clear')setup.scene.weather=previous.scene.weather
    if(!setup.scene.sequence&&!setup.scene.event&&!setup.scene.caseId){
     if(Object.hasOwn(routes,previous.scene.route))setup.scene.route=previous.scene.route
     if(id==='works'&&previous.scene.works)setup.scene.works=previous.scene.works
    }
   }
  }
  const card=cardById[id]
  const route=driveOf(setup),spec=card
  const stops=route.events?pauses(route):spec?[route.preview]:initial&&id==='works'?[8.6,26,39]:sameDrive?state.stops:[26,39]
  load(makeRecipe(setup,stops,state.answer))
  state.t=route.events?.[0].preview??route.preview??(id==='works'?atDistance(route,setup.scene.works.start):setup.opt.target==='person'?39:26)
  atPreview=!!card
  $('Editor').open=!!(spec||id==='works'||route.events)
  say('')
 }
 $('Preset').onchange=e=>{selectScene(e.target.value);change();host.scrollTop=0}
 $('Cockpit').onchange=()=>{
  if(!state.setup.scene)return
  if($('Cockpit').value==='driver')state.setup.scene.cockpit='driver'
  else delete state.setup.scene.cockpit
  change()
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
  try{if(f.size>32000)throw Error();const r=readRecipe(JSON.parse(await f.text()));if(closed||live)return;pause();load(r);change();say('Setup loaded.')}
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
  const run={id:crypto.randomUUID().replaceAll('-',''),participant:state.person,session:state.session,condition:$('Condition').value.trim(),assignment:state.pilot??state.assignment,
   started:new Date().toISOString(),finished:false,reason:'in-progress',practice:$('Practice').checked?'yes':'no',local:$('Remember').checked,recipe:recipe(),stops:[]}
  if(state.pilot)run.series=matchedPlan(state.pilot.seed,state.pilot.slot)
  else if(state.assignment)run.series=allocation(state.assignment.seed,state.assignment.slot)
  const seriesIssue=series.prepare(run)
  if(seriesIssue){$('Issue').textContent=seriesIssue;return}
  run.manifest=freezeExperiment(run,{active:$('Active').checked,workload:$('Effort').checked},displayInfo(),arBuild)
  run.capture=newCapture()
  const keep=()=>{try{persist(run)}catch{run.local=false;state.remember=$('Remember').checked=false;storageLabel();try{localStorage.removeItem('driverscope.ar.pilot.2.'+run.id)}catch{}say('Save failed. Export this run before reloading.')}}
  runs.push(run);keep()
  live=runDrive(dialog,run.manifest.recipe,{capture:run.capture,task:run.manifest.task,practice:$('Practice').checked,save(answer){run.stops.push(answer);run.shownTime=run.elapsed=answer.shownTime;keep()},
   done(complete,reason,detail){live=null;Object.assign(run,detail,{finished:complete,reason});keep()
    // A finished period moves on by itself. A stopped one stays loaded, ready to repeat.
    const q=run.assignment
    let next=null
    if(q?.protocol==='gallery-series/1')next=series.advance(complete)
    else if(!q)state.person=''
    else if(q.protocol){
     if(complete&&q.period<5){next=q.period+1;matched.select(next)}
     else if(complete){state.person='';state.pilot=null;state.condition=''}
    }else if(complete){
     if(q.period<4)next=q.period+1
     else{state.person='';state.slot=Math.min(99999,q.slot+1)}
     state.seed=q.seed
     assign(next??1)
    }
    if(closed)return
    $('Person').value=state.person;$('Seed').value=state.seed;$('Slot').value=state.slot
    handoff(next,q?.protocol==='gallery-series/1'&&q,complete)
   }})
 }
 function handoff(next,period,complete){
  const shield=document.createElement('section'),panel=document.createElement('div')
  shield.className='arRun';panel.className='arAsk'
  const behind=[...dialog.children].filter(n=>!n.inert)
  for(const n of behind)n.inert=true
  panel.innerHTML='<div class="arStep">Participant run</div><h2 tabindex="-1">Run finished</h2><p>Please return the device to the researcher.</p><button data-to="results">Researcher · Review results</button>'+(next?'<button data-to="build">Researcher · Set up period '+next+'</button>':'')
  if(period){
   if(!complete)panel.querySelector('h2').textContent='Drive stopped'
   if(next)panel.querySelector('[data-to=build]').textContent='Researcher · '+(complete?'Next drive':'Retry drive')+' ('+next+' of '+period.total+')'
  }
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
  $('Subtitle').textContent=({build:'60-second simulation · Hazards can appear without a cue.',compare:'Compare two displays at the same moment in the drive.',library:'Play a 30-second scene or link two or three in one drive.',results:'Review what appeared on the road and what participants reported.'})[name]
  switcher.lastChild.textContent=({build:'Explore · Researcher setup',compare:'Researcher comparison',library:'Scene gallery',results:'Researcher review'})[name]
  $('Second').hidden=$('CompareFoot').hidden=!comparing
  if(comparing){
   $('First').textContent=styles[state.setup.style]
   policyPanel.syncCompare()
  }
  for(const key of ['Build','Results','Library'])$(key).hidden=(comparing?'build':name)!==key.toLowerCase()
  for(const b of host.querySelectorAll('[data-page]:not([data-page=drive])'))b.setAttribute('aria-pressed',String(b.dataset.page===name))
  if(name==='results')showResults($('Results'),runs,download,say,r=>{load(r);turn('build')},()=>{for(const r of runs)exported.set(r.id,r.stops.length)},example)
  else if(name==='library')openGallery()
  else change()
  host.scrollTop=name==='library'?galleryTop:0
 }
 for(const b of host.querySelectorAll('[data-page]'))b.onclick=()=>{
  if(b.dataset.page==='drive'){
   dialog.close();openWindscreen();return
  }
  say('');turn(b.dataset.page)
 }
 const requested=params?.get('scene')
 const environment=params?.get('environment')??'highway'
 const route=environment==='highway'?'alpine':environment
 if(!code&&requested==='blindcycle')selectScene(requested,true)
 if(!code&&(Object.hasOwn(cardById,requested)||requested==='works'||requested==='sequence'||requested==='bend-works-door'))selectScene(requested,true)
 if(!code&&requested==='journey'){
  try{
   const ids=(params.get('scenes')??'walker,construction,doors').split(',')
   if(ids.length<2||ids.length>3)throw Error()
   const gaps=(params.get('gaps')??ids.slice(1).map(()=>30).join(',')).split(',').map(Number)
   const presets=params.get('weather')?.split(',').map(name=>conditions.find(v=>v.toLowerCase()===name.trim().toLowerCase()))
   if(presets?.includes(undefined))throw Error()
   journey.start(ids.map(scene=>{
    const setup=gallerySetup(scene)
    return {scene,recipe:makeRecipe(setup,[driveOf(setup).preview])}
   }),gaps,true,params.get('spacing')==='clips'?'clips':'events',route,presets?.length===1?presets[0]:presets)
  }catch{
   say('This drive link is invalid. Check the road, scenarios, distances and weather.')
   turn('library');$('GalleryContinuous').click()
  }
 }
 else if(params?.get('review')==='example')turn('results',true)
 else if(!code&&requested==='gallery'){
  turn('library')
  if(params?.get('collection')==='concepts'){$('GalleryCategory').value='concepts';refreshGallery()}
  if(params?.get('continuous')==='1'){
   if(params.has('environment')){
    if(Object.hasOwn(journeyRoutes,route))state.seriesEnvironment=route
    else say('Unknown environment. Choose a road for this drive.')
   }
   $('GalleryContinuous').click()
  }
  if(requestedSketch){
   requestAnimationFrame(()=>{if(!closed&&!$('Library').hidden)showSketch()})
  }
 }
 else turn(params?.get('compare')==='displays'?'compare':'build')
 if(params?.get('study')==='exposure'&&!code){
  $('Pilot').open=true
  if(!state.pilot){$('Active').checked=state.Active=true;$('Effort').checked=state.Effort=true;matched.select(1)}
  $('Pilot').scrollIntoView({block:'nearest'})
 }
 return {close(){closed=true;dialog.classList.remove('arExpanded','arSketchExpanded');dialog.removeEventListener('cancel',contract);switcher.remove();pause();library.pause();live?.close();live=null}}
}
