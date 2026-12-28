import {PerspectiveCamera} from 'three';
import {authority,authorityCSV,modes} from './interaction-study.js';
import {interactionMotion} from './interaction-pose.js';
import {chapters,duration} from './motion.js';
import {aimLens} from './coverage.js';
import {gripId,gripName} from './grip.js';
import {icon} from './icons.js';
import {renderFeeds} from './lab-feeds.js';

const channels=[
 ['steer','Steering','°',-9,9],['throttle','Accelerator','%',0,100],['brake','Brake','%',0,100],
 ['speed','Speed',' km/h',0,48],['acceleration','Acceleration',' m/s²',-4,4]
];
const format=(k,v,u)=>v.toFixed(k==='acceleration'?2:1)+u;
const instructions={
 'Manual':'The driver steers and operates the pedals.',
 'Steering Support':'The system steers. The driver keeps both hands on the wheel and operates the pedals.',
 'Pedal Support':'The system controls speed and braking. The driver steers and monitors the road.',
 'Combined Support':'The system steers and controls speed. The driver monitors the road with both hands on the wheel.'
};
function handLabel(s,assisted){
 if(assisted)return gripId(s)==='on'?'Hands on wheel':'Reaching for wheel';
 return 'Wheel · '+gripName(s);
}
function footLabel(s,assisted){
 if(s.footRest===1)return 'Right foot resting';
 if(s.footRest>0)return assisted?'Lifting foot away':'Returning to pedals';
 return 'Right foot · '+s.feet.right.state;
}
function source(id,title){
 return `<div data-owner="${id}"><b>${title}</b>${channels.slice(0,3).map(([k])=>
  `<div><small></small><strong data-value="${k}"></strong></div>`).join('')}</div>`;
}
function traces(){
 const samples=Array.from({length:381},(_,i)=>authority(modes[0],i/10).output);
 return channels.map(([key,title,,min,max])=>{
  const y=v=>40-36*(v-min)/(max-min);
  const d=samples.map((s,i)=>`${i?'L':'M'}${i} ${y(s[key]).toFixed(2)}`).join('');
  return `<div class="axTrace" data-channel="${key}"><span>${title}</span>
  <svg viewBox="0 0 380 44" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 ${y(0)}H380" stroke="#bbcbd5" stroke-dasharray="3 2"/>
  <path d="${d}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
  <b data-value="${key}"></b></div>`;
 }).join('');
}
export function mountInteraction(host,{memory,stage,download,params,open}){
 const model=memory.interaction??={mode:modes[0],t:0};
 if(modes.includes(params.get('mode')))model.mode=params.get('mode');
 if(params.has('time')&&Number.isFinite(+params.get('time')))model.t=Math.min(duration,Math.max(0,+params.get('time')));
 const run=model.run??={changes:[{t:0,mode:model.mode}],end:model.t};
 if(run.changes.findLast(c=>c.t<=model.t).mode!==model.mode){
  run.changes=[{t:0,mode:model.mode}];run.end=model.t;
 }
 let playing=false,dirty=true,start;
 host.innerHTML=`<div id="authorityLab">
 <div class="labIntro"><div><h1>Driver–system interaction</h1>
 <p id="axInstruction" aria-live="polite"></p></div>
 <div class="labActions"><button id="axWarnings" aria-label="Driver warnings">${icon('alert')} Warnings</button>
 <button id="exportAuthority" title="All 38 seconds in the selected mode">Fixed mode CSV</button>
 <button class="primary" id="exportInteraction" title="Reconstruct this Interaction run through the furthest time visited">${icon('save')} This run CSV</button></div></div>
 <div class="axModes">${modes.map(m=>`<button data-mode="${m}">${m}</button>`).join('')}</div>
 <div class="labCard axControls"><button id="authorityPlay" class="primary" aria-label="Play drive">${icon('play')}</button>
 <output></output><input id="authorityScrub" type="range" min="0" max="38" step="0.01" aria-label="Drive time">
 <select id="authorityChapter" aria-label="Jump to scenario">${chapters.map(([name,,id,t])=>`<option data-chapter="${id}" value="${id==='brake'?33.2:t}">${id==='closed'?'Mirror recheck':name}</option>`).join('')}</select></div>
 <div class="axGrid">
 <div class="labCard axViews">
 <div><canvas class="driverCam" aria-label="Body and wheel" width="640" height="360"></canvas><span id="axGrip"></span><span id="axGaze"></span></div>
 <div><canvas class="pedalCam" aria-label="Footwell" width="640" height="360"></canvas><span id="axFoot"></span></div>
 </div>
 <div class="axData">
 <div class="labCard axOwners"><h2>Active authority</h2>
 <div class="axLabels"><span>Source</span><span>Steering</span><span>Accelerator</span><span>Brake</span></div>
 ${source('human','Human')}${source('machine','Machine')}
 <p>A dash means inactive. A zero means the active source commands zero.</p></div>
 <div class="labCard axChart" data-owner="output"><h2>Applied commands &amp; vehicle response</h2>
 <div class="axKey"><span>Human</span><span>Machine</span><span>Vehicle</span></div>
 <div class="axTraces">${traces()}</div><div class="axScale"><span>0 s</span><span>19 s</span><span>38 s</span></div>
 </div></div></div>
 <p class="labNote">This simulation keeps the same drive and mirror checks in each mode. The system can turn the wheel and brake with the pedals at rest. Fixed mode CSV applies the selection to all 38 seconds. This run CSV reconstructs this Interaction exercise through the furthest time visited, including mode changes. Play starts recording switches. Editing after a rewind replaces later switches. The clock in 360° exports the separate warning history. These illustrative poses do not measure effort or attention.</p>
 </div>`;
 const $=s=>host.querySelector(s),play=$('#authorityPlay'),scrub=$('#authorityScrub'),chapter=$('#authorityChapter');
 const motion=interactionMotion();
 $('#axWarnings').onclick=()=>open('warnings');
 const settle=()=>motion.set(authority(model.mode,model.t),true);
 function restore(){
  const change=run.changes.findLast(c=>c.t<=model.t);
  if(change.mode!==model.mode){
   model.mode=change.mode;
   motion.set(authority(change.mode,change.t),true);
  }
  run.end=Math.max(run.end,model.t);
 }
 settle();
 // Keep the lap, resting shoe, and controls in frame in every mode.
 const cameras=[new PerspectiveCamera(38,16/9,.015,8),new PerspectiveCamera(66,16/9,.015,8)];
 cameras[0].position.set(-1.32,1.34,.73);cameras[0].lookAt(0,.81,.17);cameras[0].updateMatrixWorld();
 aimLens({camera:cameras[1],cfg:{x:0,y:56,z:51,fov:66,target:[0,.145,.69]}});
 const feeds=[$('.driverCam'),$('.pedalCam')];
 stage.belt.visible=stage.seat.visible=true;stage.camModel.setVisibility(0);
 function pause(){playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play drive')}
 play.onclick=()=>{
  if(playing)return pause();
  if(model.t>=duration){model.t=0;restore();settle()}
  run.started=true;start=performance.now()-model.t*1000;playing=true;
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause drive');
 };
 function seek(t){pause();model.t=Math.max(0,Math.min(duration,t));restore();settle();dirty=true}
 scrub.oninput=()=>seek(+scrub.value);
 chapter.onchange=()=>seek(+chapter.value);
 for(const b of host.querySelectorAll('[data-mode]'))b.onclick=()=>{
  model.mode=b.dataset.mode;
  if(!run.started)run.changes=[{t:0,mode:model.mode}];
  else{
   run.end=model.t;
   run.changes=run.changes.filter(c=>c.t<=model.t);
   run.changes.push({t:model.t,mode:model.mode});
  }
  motion.set(authority(model.mode,model.t),!playing);
  dirty=true;
 };
 $('#exportInteraction').onclick=()=>download('DriverScope-Interaction-run.csv',authorityCSV(model.mode,run));
 $('#exportAuthority').onclick=()=>download('DriverScope-'+model.mode.replaceAll(' ','-')+'.csv',authorityCSV(model.mode));
 for(const row of host.querySelectorAll('.axTrace'))row.querySelector('svg').onclick=e=>{
  const r=e.currentTarget.getBoundingClientRect();seek((e.clientX-r.left)*duration/r.width);
 };
 function paint(){
  dirty=false;
  const {mode,t}=model,frame=authority(mode,t),s=motion.pose(frame);
  const note=$('#axInstruction');
  const copy=t>=35.6?(frame.machine.pedalsActive?'Standstill · The system holds the brake in this exercise.':'Standstill · The driver holds the brake in this exercise.'):instructions[mode];
  if(note.textContent!==copy){
   note.textContent=copy;
   chapter.querySelector('[data-chapter=hand]').textContent=frame.machine.steeringActive?'Hands on wheel':'Hand off';
  }
  for(const b of host.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
  const progress=t/duration*100+'%';scrub.value=t;scrub.style.setProperty('--fill',progress);
  $('.axTraces').style.setProperty('--progress',progress);
  $('.axControls output').textContent=t.toFixed(2)+' s';
  chapter.selectedIndex=chapters.filter(c=>c[1]<=t).length-1;
  $('#axGrip').textContent=handLabel(s,frame.machine.steeringActive);
  $('#axFoot').textContent=footLabel(s,frame.machine.pedalsActive);
  $('#axGaze').textContent=s.eyeState==='Blinking'?'Blink':s.zone;
  for(const owner of ['human','machine']){
   const src=frame[owner],row=$('[data-owner='+owner+']');
   row.dataset.steering=src.steeringActive;row.dataset.pedals=src.pedalsActive;
   for(const [key,,unit] of channels.slice(0,3)){
    const active=key==='steer'?src.steeringActive:src.pedalsActive;
    const el=row.querySelector('[data-value='+key+']');
    el.parentNode.dataset.active=active;el.previousElementSibling.textContent=active?'Active':'Inactive';
    el.textContent=active?format(key,src[key],unit):'—';
   }
  }
  for(const [key,,unit] of channels){
   const row=$('[data-channel='+key+']');
   row.querySelector('b').textContent=format(key,frame.output[key],unit);
   row.dataset.source=['speed','acceleration'].includes(key)?'vehicle':
    (key==='steer'?frame.machine.steeringActive:frame.machine.pedalsActive)?'machine':'human';
  }
  const pose=stage.driver.pose(s);
  stage.pedals.setPose(s);renderFeeds(stage,pose,cameras,feeds);
 }
 return {invalidate(){dirty=true},tick(now){
  if(playing){
   model.t=Math.max(0,Math.min(duration,(now-start)/1000));
   restore();
   if(model.t>=duration){pause();settle()}
   dirty=true;
  }
  if(dirty)paint();
 }};
}
