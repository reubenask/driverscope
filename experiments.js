import {icon} from './icons.js';
import {sample} from './motion.js';
import {createIllustration,postureFit} from './posture-illustration.js';
import {configurations,postureAt,periodSummary,studyCSV,phases,phaseAt} from './posture-study.js';
import {eyeTest,visibilityState} from './driver-visibility.js';
import {createEyeStudy} from './driver-visibility-view.js';
import {createGazeView} from './gaze-view.js';
import {createSignalExperiment} from './signal-experiment.js';

const $=id=>document.getElementById(id);
const pages={
 posture:['Posture','torso','One stop, two ways to reach the brake','Switch between A and B at the same instant. Force cues are hypothetical.'],
 fit:['Seat fit','seat','How far is the head from the restraint?','Illustrative geometry. Match the pedal reach of a 175 cm reference driver or slide the seat manually.'],
 driver:['3D driver','cube','Inspect the driving position','Fixed 175 cm reference driver. Drag to orbit, scroll or pinch to zoom.'],
 visibility:['Driver visibility','eye','Can the driver see the wheel light?','Test the lit rim at different eye positions. Drag to look around. The camera follows head turns.'],
 period:['Over time','time','How long does the driver lean forward?','The selected posture drives these durations. Changing a pad alone has no assumed health benefit.'],
 cameras:['Placement sketch','video','What could each camera see?','Proposed mounting points on a stationary simulator. Sightlines are schematic.'],
 signals:['Twin signals','pulse','How does the twin see a stop?','Switch off a source or delay the camera. All inputs are simulated locally.']
};
const sign=n=>n>0?'+'+n:String(n);
const metric=(title,id)=>`<div><span>${title}</span><strong id="ex${id}"></strong></div>`;
const slider=(id,label,min,max,step=1)=>`<div class="exSlider"><label for="ex${id}">${label}<output id="ex${id}Value"></output></label>
 <input id="ex${id}" type="range" min="${min}" max="${max}" step="${step}" data-setting="${id}"></div>`;
const group=(name,entries,key)=>`<div class="exGroup" role="group" aria-label="${name}">${entries.map(([val,label])=>`<button data-${key}="${val}">${label}</button>`).join('')}</div>`;
const checkbox=(id,label)=>`<label class="exCheck">${label}<input type="checkbox" id="ex${id}" data-setting="${id}"></label>`;
function eyeControls(){
 return `<div id="exEyeControls" hidden>
   <div class="exSlider"><label for="exTurn">Wheel angle<output id="exTurnValue"></output></label>
    <input id="exTurn" type="range" min="-75" max="75" step="1"></div>
   ${group('Wheel position',[[-55,'Left 55°'],[0,'Straight'],[55,'Right 55°']],'turn')}
   <div class="exField">Hands</div>
   ${group('Hand pose',[['Held','Fixed on rim'],['Resting','On lap']],'grip-pose')}
   <div class="exSlider"><label for="exEyeHeight">Eye height offset<output id="exEyeHeightValue"></output></label>
    <input id="exEyeHeight" type="range" min="-90" max="90" step="5"></div>
   <div class="exField">Gaze target</div>
   ${group('Gaze target',[['Road','Road'],['Mirror','Rearview'],['Dash','Dash']],'look')}
   <div class="exField">Lighting preview</div>
   ${group('Lighting preview',[['Day','Day'],['Dusk','Dusk'],['Night','Night']],'light')}
  </div>`;
}
const eyeMetrics=()=>['Left','Right'].map(side=>`<div><span>${side} eye clear</span><strong id="ex${side}Clear"></strong>
 <div id="ex${side}Paths" aria-hidden="true" class="eyePaths"></div></div>`).join('')+metric('Nearest to gaze','GazeAngle');
const clipMetrics=()=>metric('Torso tilt','Tilt')+metric('Right foot','Foot')+metric('Brake travel','Brake');
function contents(){
 return `<div class="exTop">
  <h1 id="exTitle">${icon('flask')}Tools</h1><span class="exSim">Simulation</span>
  <button id="exReset" title="Reset both setups" aria-label="Reset both setups">${icon('reset')}<span>Reset</span></button>
  <button id="exExport" title="Export both posture setups and the stop sequence" aria-label="Export posture CSV">${icon('save')}<span>Posture </span>CSV</button>
  <button id="exClose" aria-label="Close simulation tools" title="Return to simulation (Esc)">${icon('close')}</button>
 </div>
 <div class="exTabs" role="group" aria-label="Simulation tools">${Object.entries(pages).map(([id,[label,symbol]])=>`<button data-expage="${id}">${icon(symbol)}${label}</button>`).join('')}</div>
 <div id="exVisibilityBar" hidden>
  <div class="exGroup" role="group" aria-label="Driver visibility study">
   <button id="exSightMode" aria-pressed="true">${icon('cone')}Sightlines</button>
   <button id="exGazeMode" aria-pressed="false">${icon('focus')}Gaze analysis</button>
  </div>
  <div id="gzTools" hidden></div>
 </div>
 <div id="gzLab" hidden></div>
 <div class="exScroll">
 <div class="exBody">
  <section class="exMain">
   <div class="exHeadline"><h2 id="exHeading"></h2><p id="exHint"></p></div>
   <div id="exScene">
    <div id="exDiagram"></div>
    <div id="exStage" hidden><button id="exSide" title="Reset side view">${icon('reset')} Side view</button></div>
    <div id="exPeriod" hidden></div>
    <div id="exSignals" hidden></div>
   </div>
   <div id="exBlockers" hidden></div>
   <div class="exMetrics" id="exReadings">${clipMetrics()}</div>
   <div id="exPlayback">
    <div class="exTransport">
     <button id="exPlay" aria-label="Play stop"></button>
     <output id="exTime" for="exScrub"></output>
     <input type="range" min="30" max="38" step="0.01" value="31.60" id="exScrub" aria-label="Stop sequence">
     <button id="exRate" aria-label="Change stop speed">0.5×</button>
    </div>
    <div class="exCues" role="group" aria-label="Jump to a moment">${phases.map(([t,name])=>`<button data-moment="${t}">${name}</button>`).join('')}</div>
   </div>
  </section>
  <div class="exRail">
   <section id="exAdjust">
    <div class="exRow"><h2>Compare setups</h2><button id="exCopy" title="Copy this setup to the other slot"></button></div>
    ${group('Active setup',[[0,'<b>A</b><span>Seated back</span>'],[1,'<b>B</b><span>Forward reach</span>']],'slot')}
    ${eyeControls()}
    <div id="exDuration">
     ${slider('minutes','Session length',1,60)}
     <div class="exField">One stop every</div>
     ${group('Stop interval',[[15,'15 s'],[30,'30 s'],[60,'60 s']],'interval')}
    </div>
    <div id="exPerson">
     ${slider('height','Driver height',155,195)}
     ${group('Driver height',[[155,'155 cm'],[175,'175 cm'],[195,'195 cm']],'height')}
    </div>
    <div id="exProfile">
     <div class="exField">Posture presets</div>
     ${group('Posture preset',[['back','Seated back'],['forward','Forward'],['recline','Reclined']],'preset')}
    </div>
    ${slider('slide','Seat position',-20,35)}
    <button id="exMatch">${icon('seat')}Match pedal reach</button>
    <div id="exHead">
     <div class="exField">Head restraint</div>
     ${slider('headHeight','Height offset',-30,60,5)}
     ${slider('headForward','Move toward head',0,60,5)}
     ${checkbox('headRest','Lean head back')}
    </div>
    ${slider('back','Backrest from vertical',10,23)}
    ${slider('forward','Forward lean',0,12)}
    ${checkbox('hold','Hold lean throughout')}
    <div id="exSupport">
     <div class="exField">Added back support</div>
     ${group('Added back support',[['none','None'],['lumbar','Lumbar'],['full','Full back']],'pad')}
    </div>
    <p id="exNote"></p>
   </section>
   <section id="exSources" hidden>
    <h2>From rig to screen</h2>
    <p>In a physical rig each reading would come from a different source.</p>
    ${[['camera','Footwell camera','Shoe movement and pedal contact estimates'],['pedal','Pedal sensor','Travel from a position sensor. Force needs a load cell.'],['road','Vehicle telemetry','Speed and response from the simulator'],['pulse','Motion sensor','Longitudinal acceleration in a moving car']].map(([key,name,desc])=>`<div>${icon(key)}<span><b>${name}</b>${desc}</span></div>`).join('')}
    <p>A local receiver would pair samples by capture time. No devices are connected or recorded here.</p>
    <button class="pill" id="openSync">Open Signal timing</button>
   </section>
  </div>
 </div>
 </div>`;
}

function sessionHTML(configs,minutes,interval){
 const data=configs.map(c=>periodSummary(c,minutes,interval));
 const fmt=s=>{const rounded=Math.round(s*10)/10;return rounded>=60?Math.floor(rounded/60)+' min '+(rounded%60).toFixed(1)+' s':rounded.toFixed(1)+' s'};
 const track=data.map((result,i)=>{
  const c=configs[i],fraction=100*result.leanSeconds/result.seconds;
  const type={none:'No added pad',lumbar:'Lumbar pad',full:'Full back pad'}[c.supportType];
  return `<div class="exBar"><div class="exRow"><b>${i?'B':'A'} · ${c.forward?(c.forward+'° lean '+(c.hold?'held':'on reach')):'Seated back'}</b><strong>${fmt(result.leanSeconds)}</strong></div>
   <div class="exTrack"><i style="width:${fraction}%"></i></div>
   <div class="exRow"><span>${c.back}° backrest · ${type}</span><span>${fraction.toFixed(1)}% of session</span></div>
   <div class="exAverages">Mean torso tilt <b>${result.meanAngle.toFixed(1)}°</b> · Mean head gap <b>${result.meanGap.toFixed(0)} mm</b></div></div>`;
 }).join('');
 return `<div class="exSummary"><div class="exRow"><h3>Time leaning 5° or more</h3><span>${minutes} min · ${data[0].stops} stops</span></div>
 ${track}
 <p>Lean is measured relative to the backrest. Each interval repeats the eight-second stop and holds the starting posture for the remaining time. The 5° cutoff is for comparison only.</p>
 <div class="exQuestion"><b>Study question</b>Does added support change reported comfort at the same reach and seat angle? Keep the geometry fixed and compare comfort ratings across sessions.</div>
 </div>`;
}

// Borrow the existing WebGL surface only for the orbit experiment. Freeze
// the main timeline and restore its lens, orbit and layers on return.
function orbitExperiment(stage){
 const canvas=$('webgl'),viewer=$('viewer'),holder=$('exStage');
 let saved,pose,needsResize=true,changed=true,eyeStudy,eyeFrame;
 const observer=new ResizeObserver(()=>needsResize=true);
 const onChange=()=>changed=true;
 function side(){
  if(eyeFrame){
   stage.setup('cockpit',true);stage.camera.zoom=1;changed=true;return;
  }
  stage.setup('side',true);
  const offset=stage.controls.target.clone();
  stage.controls.target.set(0,.58,.32);
  stage.camera.position.add(stage.controls.target).sub(offset);
  stage.camera.zoom=1.12;stage.camera.updateProjectionMatrix();stage.controls.update();changed=true;
 }
 function resize(){
  stage.resize({scale:Math.min(devicePixelRatio,3),top:0});
  changed=true;needsResize=false;
 }
 $('exSide').onclick=side;
 return {
  enter(view,eye){
   eyeFrame=null;
   if(eye)eyeStudy??=createEyeStudy(stage);
   $('exSide').innerHTML=icon('reset')+(eye?' Recenter':' Side view');
   $('exSide').title=eye?'Reset the driver’s-eye camera':'Reset side view';
   if(saved)return;
   saved={view,camera:stage.camera.clone(),target:stage.controls.target.clone(),spin:stage.controls.autoRotate,
      parent:canvas.parentNode,next:viewer.nextSibling,seat:stage.seat.visible,belt:stage.belt.visible};
   stage.controls.autoRotate=false;
   stage.seat.visible=stage.belt.visible=true;
   stage.camModel.setVisibility(0);
   holder.append(canvas,viewer);viewer.removeAttribute('title');delete viewer.dataset.hit;
   observer.observe(holder);stage.controls.addEventListener('change',onChange);
   resize();
   if(eye){stage.setup('cockpit',true);stage.camera.zoom=1}
   else side();
  },
  exit(){
   if(!saved)return;
   observer.disconnect();stage.controls.removeEventListener('change',onChange);
   saved.parent.insertBefore(canvas,saved.next);saved.parent.insertBefore(viewer,saved.next);
   stage.resize();stage.setup(saved.view,true);
   stage.camera.copy(saved.camera);stage.controls.target.copy(saved.target);
   stage.controls.update();stage.controls.autoRotate=saved.spin;
   stage.seat.visible=saved.seat;stage.belt.visible=saved.belt;
   saved=null;pose=null;eyeFrame=null;
  },
  csv(){return eyeStudy?.export()},
  update(state,now,test,slot){
   if(needsResize)resize();
   if(state){
    eyeFrame=test?{state,test,slot}:null;
    pose=stage.driver.pose(state);stage.pedals.setPose(state);changed=true;
   }
   if((stage.update(now)||changed)&&pose){
    if(eyeFrame)eyeStudy.render(pose,eyeFrame.state,eyeFrame.test,eyeFrame.slot);
    else stage.render(pose,null);
    changed=false;
   }
  }
 };
}

export function createExperiments(stage,onOpen,onClose,onSync){
 const modal=$('experiments');
 modal.innerHTML=contents();
 const all=s=>[...modal.querySelectorAll(s)];
 const show=(id,yes)=>$(id).hidden=!yes;
 const set=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
 const pressed=(key,value)=>all('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',b.getAttribute('data-'+key)===String(value)));
 const bind=(key,handler)=>all('[data-'+key+']').forEach(b=>b.onclick=()=>handler(b.getAttribute('data-'+key)));
 const scene=orbitExperiment(stage);
 let gaze,analysing=false;
 let page='posture',slot=1,configs=configurations(),time=31.6,minutes=15,interval=30,speed=.5;
 let renderDiagram,signals,previous=0,playing=false,dirty=true,savedView;
 const active=()=>configs[slot];
 let trials=[eyeTest(),eyeTest()];
 const referenceReach=postureFit({height:175}).reach;
 const offsetFor=height=>referenceReach-postureFit({height}).reach;
 // Allow the schematic seat to accommodate different statures. The
 // reference avatar uses its own verified range around the center.
 const rail=height=>[Math.min(-20,offsetFor(height)-20),Math.max(35,offsetFor(height)+35)];
 const clampSeat=(n,height)=>{const [min,max]=rail(height);return Math.min(max,Math.max(min,n))};
 const setHeight=height=>{
  const c=active();c.height=height;c.slide=clampSeat(c.slide,height);controls();
 };
 const modes=c=>c.forward>0?'forward':c.back>=19?'recline':'back';
 const labels={back:'Seated back',forward:'Forward reach',recline:'Reclined'};
 const format={back:v=>v+'°',forward:v=>v+'°',slide:v=>v===0?'Centered':Math.abs(v)+' mm '+(v>0?'forward':'back'),
  height:v=>v+' cm',headHeight:v=>sign(v)+' mm',headForward:v=>v+' mm',minutes:v=>v+' min'};
 function range(input,n,readout){
  input.value=n;
  input.style.setProperty('--fill',100*(n-input.min)/(input.max-input.min)+'%');
  input.setAttribute('aria-valuetext',readout);
 }
 function controls(){
  const c=active();
  pressed('slot',slot);pressed('pad',c.supportType);pressed('interval',interval);
  pressed('preset',modes(c));pressed('height',c.height);
  all('[data-slot] span').forEach((s,i)=>s.textContent=page==='fit'?configs[i].height+' cm':labels[modes(configs[i])]);
  const visible=page==='visibility',driver=page==='driver',height=driver||visible?175:c.height;
  if(visible){
   const test=trials[slot];
   pressed('turn',test.turn);pressed('look',test.gaze);pressed('light',test.light);pressed('grip-pose',test.grip);
   for(const [id,n,label] of [['exTurn',test.turn,sign(test.turn)+'°'],['exEyeHeight',test.height,sign(test.height)+' mm']]){
    range($(id),n,label);set(id+'Value',label)
   }
  }
  const slide=clampSeat(c.slide,height);
  [$('exslide').min,$('exslide').max]=rail(height);
  if(driver)set('exHint','Fixed 175 cm driver · '+(c.slide!==slide?'Seat travel limited to '+format.slide(slide)+' here. ':'')+'Drag to orbit, scroll or pinch to zoom.');
  const gap=postureFit(c).reach;
  const short=!['driver','period','signals','visibility'].includes(page)&&gap<0;
  $('exHint').classList.toggle('exWarning',short);
  if(!driver)set('exHint',short?`Brake out of reach by ${Math.abs(gap)} mm in the diagram. The pedal follows the script independently.`:pages[page][3]);
  modal.querySelector('[data-moment="31.98"]').textContent=short?'Target':'Contact';
  set('exCopy',slot?'Copy B to A':'Copy A to B');
  for(const input of all('[data-setting]')){
   const key=input.dataset.setting;
   if(input.type==='checkbox'){input.checked=c[key];continue}
   const value=key==='minutes'?minutes:key==='slide'?slide:c[key],display=format[key](value);
   range(input,value,display);set('ex'+key+'Value',display);
  }
  if(page==='period')$('exPeriod').innerHTML=sessionHTML(configs,minutes,interval);
  dirty=true;
 }
 function play(on){
  playing=on;previous=performance.now();
  $('exPlay').innerHTML=icon(playing?'pause':'play');
  $('exPlay').setAttribute('aria-label',playing?'Pause stop':'Play stop');
 }
 function toggle(){
  if(time>=38)time=30;
  play(!playing);
 }
 function scrub(t){play(false);time=Math.min(38,Math.max(30,t));dirty=true}
 function rate(s){speed=s;set('exRate',speed+'×')}
 function select(which,study,at,params){
  const wasPeriod=page==='period';
  if(analysing)gaze.exit();
  else if(page==='driver'||page==='visibility')scene.exit();
  page=which;modal.dataset.page=page;
  const period=page==='period',twin=page==='signals',fit=page==='fit',visible=page==='visibility',driver=page==='driver'||visible;
  analysing=visible&&study==='gaze';
  modal.classList.toggle('analysing',analysing);
  show('exVisibilityBar',visible);show('gzTools',analysing);show('gzLab',analysing);
  modal.querySelector('.exScroll').hidden=analysing;
  $('exSightMode').setAttribute('aria-pressed',!analysing);
  $('exGazeMode').setAttribute('aria-pressed',analysing);
  const reset=analysing?'Reset gaze replay and both cameras':'Reset both setups';
  $('exReset').setAttribute('aria-label',reset);$('exReset').title=reset;
  pressed('expage',page);
  for(const id of ['cameras','signals']){
   modal.querySelector('[data-expage='+id+']').hidden=page!==id;
  }
  $('exExport').disabled=false;
  if(analysing){
   play(false);
   $('exExport').title='Export the full 38-second simulated gaze trace';
   $('exExport').setAttribute('aria-label','Export simulated gaze CSV');
   $('exExport').querySelector('span').textContent='Gaze ';
   gaze??=createGazeView(stage);
   gaze.enter(at,params);return;
  }
  show('exEyeControls',visible);show('exBlockers',visible);
  show('exSupport',!visible);
  $('exExport').title=visible?'Export the active eye position and all 24 rays at this frame':'Export both posture setups and the stop sequence';
  $('exExport').setAttribute('aria-label',visible?'Export sightlines CSV':'Export posture CSV');
  $('exExport').querySelector('span').textContent=visible?'Sightlines ':'Posture ';
  if(period)play(false);
  set('exHeading',pages[page][2]);set('exHint',pages[page][3]);
  show('exDiagram',!period&&!twin&&!driver);show('exStage',driver);
  show('exSignals',twin);show('exSources',twin);show('exAdjust',!twin);
  show('exPeriod',period);show('exDuration',period);show('exPlayback',!period);show('exReadings',!period&&!twin);
  show('exPerson',fit);show('exMatch',fit);show('exProfile',!fit);show('exHead',fit||page==='driver');
  const note=visible?'The test light stays on. Teal paths are clear, slate paths meet the wheel, and amber paths meet a hand or arm. Each eye tests 12 points. The angle measures gaze to the nearest point, even when blocked. Eye offset shifts only the test viewpoint of the 175 cm model. Lighting and blinking do not change the geometry. No perception or glare response is predicted.':
    fit?'These are illustrative clearances. A reach gap means the foot falls short of the pedal. The scripted stop still plays.':
    period?'The pad changes the setup label. Only the chosen posture changes the durations. No health effects are predicted.':
    driver?'Seat travel and support are illustrative. Stature changes apply to Seat fit only.':
    page==='cameras'?'Camera locations are illustrative. Choose Camera coverage in Tools to move 3D cameras.':
    'Forward lean is relative to the backrest. Added support changes the seat, while you control the driver’s response.';
  set('exNote',note);
  if(twin)signals??=createSignalExperiment($('exSignals'),scrub);
  else if(driver)scene.enter(savedView,visible);
  else if(!period)renderDiagram??=createIllustration($('exDiagram'));
  $('exReadings').innerHTML=visible?eyeMetrics():fit?metric('Head gap','Gap')+metric('Pad center','Alignment')+metric('Knee angle','Knee'):clipMetrics();
  modal.querySelector('.exScroll').scrollTop=0;
  modal.querySelector('.exRail').scrollTop=0;
  controls();
  if(wasPeriod||period)previous=performance.now();
 }
 function draw(now){
  if(analysing){gaze.tick(now);return}
  if(playing){
   if(!document.hidden)time=Math.min(38,time+Math.max(0,Math.min((now-previous)/1000,.25))*speed);
   if(time>=38)play(false);
   dirty=true;
  }
  previous=now;
  if(!dirty||page==='period'){if(page==='driver'||page==='visibility')scene.update(null,now);return}
  dirty=false;
  const state=sample(time),posture=postureAt(active(),time);
  const label=time.toFixed(2)+' s',phase=phaseAt(time);
  set('exTime',label);
  range($('exScrub'),time,label+', '+phases[phase][1]);
  all('[data-moment]').forEach((b,i)=>b.setAttribute('aria-current',String(i===phase)));
  if(page==='signals'){signals.update(state);return}
  if(page==='visibility'){
   const test=trials[slot];
   const input=visibilityState({...state,posture:{...posture,slide:clampSeat(posture.slide,175)}},test);
   scene.update(input,now,test,slot);return;
  }
  if(page==='driver')scene.update({...state,posture:{...posture,slide:clampSeat(posture.slide,175)}},now);
  else renderDiagram({...posture,state,mode:page==='posture'?'forces':page});
  if(page==='fit'){
   const fit=postureFit(posture,state);
   set('exGap',fit.gap+' mm');set('exAlignment',fit.alignment?Math.abs(fit.alignment)+' mm '+(fit.alignment>0?'high':'low'):'Level');
   set('exKnee',fit.knee+'°');
  }else{
   const tilt=posture.angle;
   set('exTilt',Math.abs(tilt)<.05?'Upright':Math.abs(tilt).toFixed(1)+'° '+(tilt<0?'forward':'back'));
   const shortfall=page!=='driver'&&postureFit(posture).reach<0;
   set('exFoot',shortfall?'Out of reach':state.feet.right.state);
   set('exBrake',(state.brake*100).toFixed(1)+'%');
  }
 }
 for(const [key,prop] of [['look','gaze'],['grip-pose','grip'],['light','light'],['turn','turn']]){
  bind(key,v=>{trials[slot][prop]=prop==='turn'?+v:v;controls()});
 }
 $('exTurn').oninput=e=>{trials[slot].turn=e.target.valueAsNumber;controls()};
 $('exEyeHeight').oninput=e=>{trials[slot].height=e.target.valueAsNumber;controls()};
 bind('slot',v=>{slot=+v;controls()});
 bind('expage',which=>{if(which!==page)select(which)});
 $('exGazeMode').onclick=()=>{if(!analysing)select('visibility','gaze')};
 $('exSightMode').onclick=()=>{if(analysing)select('visibility')};
 bind('moment',v=>scrub(+v));
 bind('interval',v=>{interval=+v;controls()});
 bind('pad',v=>{active().supportType=v;controls()});
 bind('height',v=>setHeight(+v));
 $('exMatch').onclick=()=>{active().slide=offsetFor(active().height);controls()};
 bind('preset',v=>{
  const c=active();
  c.back=v==='recline'?22:14;c.forward=v==='forward'?10:0;c.hold=false;
  controls();
 });
 for(const input of all('[data-setting]')){
  input.oninput=()=>{
   const key=input.dataset.setting;
   if(key==='height'){setHeight(+input.value);return}
   if(key==='minutes')minutes=+input.value;
   else active()[key]=input.type==='checkbox'?input.checked:+input.value;
   controls();
  };
 }
 $('exCopy').onclick=()=>{configs[1-slot]={...active()};trials[1-slot]={...trials[slot]};slot=1-slot;controls()};
 $('exPlay').onclick=toggle;
 $('exScrub').oninput=e=>scrub(+e.target.value);
 $('exRate').onclick=()=>{const rates=[.25,.5,1,2];rate(rates[(rates.indexOf(speed)+1)%rates.length])};
 $('exReset').onclick=()=>{
  if(analysing){gaze.reset();return}
  configs=configurations();trials=[eyeTest(),eyeTest()];minutes=15;interval=30;slot=1;
  scrub(31.6);rate(.5);signals?.reset();controls();
  if(page==='driver'||page==='visibility')$('exSide').click();
 };
 $('exExport').onclick=()=>{
  const visible=page==='visibility';
  if(visible&&!analysing){play(false);draw(performance.now())}
  const data=analysing?gaze.csv():visible?scene.csv():studyCSV(configs,minutes,interval);
  if(!data)return;
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));
  a.download='DriverScope-simulated-'+(analysing?'gaze':visible?'sightlines':'postures')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 function close(){
  if(!modal.open)return;
  if(analysing){gaze.exit();analysing=false}
  else scene.exit();
  play(false);modal.close();onClose();
  $('toolsButton').focus({preventScroll:true});
 }
 $('exClose').onclick=close;
 $('openSync').onclick=()=>{
  const lag=$('stLag').value;
  const enabled=all('#exSignals .stSwitch input').map(el=>Number(el.checked)).join('');
  close();onSync(time,lag,enabled);
 };
 modal.oncancel=e=>{e.preventDefault();close()};
 modal.onclick=e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}};
 return {
  get active(){return modal.open},
  open(which,at,study,params){
   savedView=onOpen();modal.showModal();
   if(!(which==='visibility'&&study==='gaze')&&at!=null&&Number.isFinite(+at)&&+at>=30&&+at<=38)time=+at;
   play(false);select(Object.hasOwn(pages,which)?which:'posture',study,at,params);
   modal.querySelector('[data-expage][aria-pressed=true]').focus({preventScroll:true});
   draw(performance.now());
  },
  tick:draw,
  key(e){
   if(analysing&&gaze.key(e))return;
   if(e.key==='Escape'){e.preventDefault();close();return}
   if(analysing)return;
   if(page==='period'||e.target.tagName==='INPUT')return;
   if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();toggle()}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();scrub(time+(e.key==='ArrowLeft'?-.05:.05))}
  }
 };
}
