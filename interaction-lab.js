import {PerspectiveCamera} from 'three';
import {authority,authorityCSV,modes} from './interaction-study.js';
import {chapters,duration} from './motion.js';
import {pairPresets,aimLens} from './coverage.js';
import {gripName} from './grip.js';
import {icon} from './icons.js';
import {renderFeeds} from './lab-feeds.js';

const channels=[
 ['steer','Steering','°',-9,9],['throttle','Accelerator','%',0,100],['brake','Brake','%',0,100],
 ['speed','Speed',' km/h',0,48],['acceleration','Acceleration',' m/s²',-4,4]
];
const format=(k,v,u)=>v.toFixed(k==='acceleration'?2:1)+u;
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
export function mountInteraction(host,{memory,stage,download,params}){
 const model=memory.interaction??={mode:modes[0],t:0};
 if(modes.includes(params.get('mode')))model.mode=params.get('mode');
 if(params.has('time')&&Number.isFinite(+params.get('time')))model.t=Math.min(duration,Math.max(0,+params.get('time')));
 let playing=false,dirty=true,start;
 host.innerHTML=`<div id="authorityLab">
 <div class="labIntro"><div><h1>Driver–system interaction</h1>
 <p>Switch control authority at the same instant. The drive and its response stay fixed.</p></div>
 <button class="primary" id="exportAuthority">${icon('save')} CSV</button></div>
 <div class="axModes">${modes.map(m=>`<button data-mode="${m}">${m}</button>`).join('')}</div>
 <div class="labCard axControls"><button id="authorityPlay" class="primary" aria-label="Play drive">${icon('play')}</button>
 <output></output><input id="authorityScrub" type="range" min="0" max="38" step="0.01" aria-label="Drive time">
 <select id="authorityChapter" aria-label="Jump to scenario">${chapters.map(([name,,,t],i)=>`<option value="${i===7?33.2:t}">${name}</option>`).join('')}</select></div>
 <div class="axGrid">
 <div class="labCard axViews">
 <div><canvas class="driverCam" aria-label="Body and wheel" width="640" height="360"></canvas><span id="axGrip"></span></div>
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
 <p class="labNote">The selected mode assigns one source to steering and one to both pedals for this replay. The scripted hands and feet remain visible in every mode. Contact does not establish authority or measure effort. Positive steering turns right. Acceleration is derived from scripted speed. This exercise cannot establish workload or safety effects.</p>
 </div>`;
 const $=s=>host.querySelector(s),play=$('#authorityPlay'),scrub=$('#authorityScrub'),chapter=$('#authorityChapter');
 const cameras=[new PerspectiveCamera(34,16/9,.015,8),new PerspectiveCamera(63,16/9,.015,8)];
 cameras[0].position.set(-1.08,1.014,1.015);cameras[0].lookAt(0,.878,.208);cameras[0].updateMatrixWorld();
 aimLens({camera:cameras[1],cfg:pairPresets[1]});
 const feeds=[$('.driverCam'),$('.pedalCam')];
 stage.belt.visible=stage.seat.visible=true;stage.camModel.setVisibility(0);
 function pause(){playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play drive')}
 play.onclick=()=>{
  if(playing)return pause();
  if(model.t>=duration)model.t=0;
  start=performance.now()-model.t*1000;playing=true;
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause drive');
 };
 function seek(t){pause();model.t=Math.max(0,Math.min(duration,t));dirty=true}
 scrub.oninput=()=>seek(+scrub.value);
 chapter.onchange=()=>seek(+chapter.value);
 for(const b of host.querySelectorAll('[data-mode]'))b.onclick=()=>{model.mode=b.dataset.mode;dirty=true};
 $('#exportAuthority').onclick=()=>download('DriverScope-'+model.mode.replaceAll(' ','-')+'.csv',authorityCSV(model.mode));
 for(const row of host.querySelectorAll('.axTrace'))row.querySelector('svg').onclick=e=>{
  const r=e.currentTarget.getBoundingClientRect();seek((e.clientX-r.left)*duration/r.width);
 };
 function paint(){
  dirty=false;
  const {mode,t}=model,frame=authority(mode,t),s=frame.state;
  for(const b of host.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(mode===b.dataset.mode));
  const progress=t/duration*100+'%';scrub.value=t;scrub.style.setProperty('--fill',progress);
  $('.axTraces').style.setProperty('--progress',progress);
  $('.axControls output').textContent=t.toFixed(2)+' s';
  chapter.selectedIndex=chapters.filter(c=>c[1]<=t).length-1;
  $('#axGrip').textContent='Wheel · '+gripName(s);
  $('#axFoot').textContent='Right foot · '+s.feet.right.state;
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
   if(model.t>=duration)pause();
   dirty=true;
  }
  if(dirty)paint();
 }};
}
