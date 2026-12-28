import {profiles,study,frames,validSeed,signalCSV,gaze} from './synthetic-study.js';
import {FPS,preset} from './environment-study.js';
import {fullBodyObserver} from './environment-views.js';
import {cabinPreview} from './environment-light.js';
import {drawRoad} from './environment-road.js';
import {gripName,handOff} from './grip.js';
import {icon} from './icons.js';

const seconds=n=>n.toFixed(2)+' s';
const car=`<svg id="syCar" viewBox="0 0 120 90" aria-hidden="true">
 <defs>
  <linearGradient id="syMetal" x2="0" y2="1"><stop stop-color="#f6fbff"/><stop offset=".49" stop-color="#8ca3b8"/><stop offset=".5" stop-color="#c5d6e0"/><stop offset="1" stop-color="#4f6479"/></linearGradient>
  <linearGradient id="syGlass" x2="0" y2="1"><stop stop-color="#698599"/><stop offset="1" stop-color="#172638"/></linearGradient>
 </defs>
 <ellipse cx="60" cy="82" rx="60" ry="7" fill="#132030" opacity=".56"/>
 <path fill="#18232c" d="M8 45h104v36q-1 5-15 2l-1-8H24l-1 8Q9 86 8 81Z"/>
 <g stroke="#324960" stroke-width="2">
  <path fill="url(#syMetal)" d="M10 72Q4 58 8 37L24 10Q30 4 60 4T96 10L112 37Q116 58 110 72L103 77H17Z"/>
  <path fill="url(#syGlass)" d="M18 33L28 12Q60 7 92 12L102 33Q60 30 18 33Z"/>
  <path fill="#384e61" d="M10 37L2 34V28H9L14 33M110 37L118 34V28H111L106 33"/>
 </g>
 <path d="M13 38Q60 34 107 38M17 66H103" stroke="#f4fbff" stroke-width="2" fill="none"/>
 <path d="M13 69H107L99 76H21Z" fill="#263643"/>
 <rect x="45" y="52" width="30" height="9" rx="2" fill="#ecf1f8"/>
 <path fill="#81162d" class="syLamps" d="M11 41L44 43L39 49L12 48ZM109 41L76 43L81 49L108 48ZM44 13H76V16H44Z"/>
</svg>`;

const methods=`<details class="labCard syMethods"><summary>Methods, assumptions &amp; sources</summary>
 <p>These are scripted examples for testing analysis tools. No real driver was measured. Profile names describe the animation. No prediction of attention, impairment or safety has been validated.</p>
 <p><b>Time.</b> Each row represents a 1/30 s interval starting at the displayed frame. Frame 1,139 ends at 38 s. Profile and seed reproduce a run. Original uses the fixed script without manual overrides. The chapter index identifies the original time segment, independent of which events a profile includes.</p>
 <p><b>Gaze.</b> Away includes open-eye mirror and downward targets. A blink, closure or scan interrupts a glance and counts as unclassified. Lids above 65% includes short blinks. Sustained closure counts only the scripted long episode. These animation weights do not measure eyelid aperture.</p>
 <p><b>Controls.</b> A hand counts as off when its release exceeds 0.12. Brake delay starts at the simulated lead car’s brake lights at 30 s and ends at the first new positive brake sample, with up to one frame of rounding. Original has no lead car or cue. NA means unavailable or inapplicable. The phone is a simulated gaze target only. The driver does not operate a device.</p>
 <p><b>Design choices.</b> The <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4917911/" target="_blank" rel="noopener noreferrer">glance study</a> informed the short holds and the 2 s comparison point. The phone target lasts 2–2.4 s. The <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4957187/" target="_blank" rel="noopener noreferrer">closure study</a> informed the slow episode. The <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC4757568/" target="_blank" rel="noopener noreferrer">braking study</a> supplied example group means. Mapping them to profiles, jitter, steering and the scene are illustrative. No probability distribution was fitted.</p>
 </details>`;

function markup(){
 return `<section id="syLab">
  <div class="labIntro">
   <div><h1>Synthetic drivers</h1><p>Simulated behaviour · 38 seconds · 30 Hz</p></div>
   <div class="labActions">
    <label>Profile <select id="syProfile">${profiles.map(p=>`<option>${p}</option>`).join('')}</select></label>
    <label title="Use the same number to recreate a drive">Seed <input id="sySeed" type="number" inputmode="numeric" min="1" max="999999" step="1" aria-describedby="syError" required></label>
    <button id="syNext" title="Next seed" aria-label="Next seed">${icon('plus')}</button>
    <button class="primary" id="syExport">${icon('save')} Full CSV</button>
   </div>
  </div>
  <p id="syError" role="alert" hidden>Enter a whole number from 1 to 999999. The previous run is still displayed.</p>
  <div class="syGrid">
   <div class="labCard syScene">
    <div id="syRoad"><canvas aria-hidden="true"></canvas>${car}<span id="syCue"></span><strong id="sySpeed"></strong><small id="syBrake"></small></div>
    <div class="enObserver" id="syView">
     <span id="syGaze"></span><span id="syGrip"></span>
     <button id="syReset" aria-label="Reset camera" title="Reset camera">${icon('reset')}</button>
    </div>
    <div class="syPlayer">
     <button id="syPlay" class="primary"></button>
     <span id="syStamp"></span><input type="range" min="0" max="${frames-1}" step="1" id="syScrub" aria-label="Simulation frame">
     <span>38 s</span>
    </div>
   </div>
   <aside class="labCard">
    <h2>Run summary <small>1,140 frames</small></h2>
    <div id="sySummary"></div>
    <h2>Jump to event</h2><div id="syEvents"></div>
    <p id="syNote"></p>
   </aside>
  </div>
  <div class="labCard syPlots">
   <div><b>Gaze</b><b>Steering</b><b>Brake</b></div>
   <div class="syTracks"><svg viewBox="0 0 ${frames} 78" preserveAspectRatio="none" aria-hidden="true"></svg><i></i>
    <div class="syScale">${[0,10,20,30,38].map(t=>`<span style="left:${t/38*100}%">${t}</span>`).join('')}</div>
   </div>
   <div id="syNow"><strong></strong><strong></strong><strong></strong></div>
  </div>
  <div class="syKey"><span>Forward</span><span>Mirror</span><span>Down</span><span>Unclassified</span><span id="syMarker">Brake cue</span><span id="syFrame"></span></div>
  ${methods}
 </section>`;
}

function timeline(run){
 const colors={Forward:'#007b70',Mirror:'#4780ba',Down:'#c06424',Unclassified:'#cdd8e1'};
 let svg='',start=0;
 for(let i=1;i<=frames;i++){
  const label=gaze(run.rows[start]);
  if(i===frames||label!==gaze(run.rows[i])){
   svg+=`<rect x="${start}" y="5" width="${i-start}" height="15" fill="${colors[label]}"/>`;
   start=i;
  }
 }
 const path=fn=>run.rows.map((s,i)=>i+','+fn(s).toFixed(3)).join(' ');
 return svg+`<path d="M0 39H${frames}M0 74H${frames}" stroke="#d4dfe8"/>
  <polyline fill="none" stroke="#2b5b88" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${path(s=>39-s.steer*97)}"/>
  <polygon fill="#f3c6a9" points="0,74 ${path(s=>74-s.brake*28)} ${frames},74"/>
  <polyline fill="none" stroke="#b75b21" stroke-width="1.6" vector-effect="non-scaling-stroke" points="${path(s=>74-s.brake*28)}"/>
  ${run.cue==null?'':`<path d="M${run.cue} 0v78" stroke="#ac203c" stroke-dasharray="3 2" vector-effect="non-scaling-stroke"/>`}`;
}

export function mountSynthetic(host,{stage,params,memory,download}){
 host.innerHTML=markup();
 const $=s=>host.querySelector(s),profile=$('#syProfile'),seed=$('#sySeed'),play=$('#syPlay');
 const scrub=$('#syScrub'),road=$('#syRoad canvas'),tracks=$('.syTracks'),view=$('#syView');
 const sky=preset('Day'),lights=cabinPreview(stage);
 const prefs=memory.synthetic??={profile:'Original',seed:42,frame:0};
 const selected=params.get('profile');
 if(profiles.includes(selected))prefs.profile=selected;
 if(validSeed(Number(params.get('seed'))))prefs.seed=Number(params.get('seed'));
 const at=Number(params.get('frame'));
 if(params.has('frame')&&Number.isInteger(at)&&at>=0&&at<frames)prefs.frame=at;
 let run,dirty=true,playing=false,base=0,clock=0;
 const invalidate=()=>{dirty=true};
 const observer=fullBodyObserver(view,invalidate);
 const resize=new ResizeObserver(invalidate);
 resize.observe(view);resize.observe(road);
 stage.belt.visible=stage.seat.visible=true;
 stage.camModel.setVisibility(0);stage.updateSeat();
 function schedule(on){
  playing=on;base=prefs.frame;clock=performance.now();
  play.innerHTML=icon(on?'pause':'play');
  play.setAttribute('aria-label',on?'Pause simulation':'Play simulation');
 }
 function seek(i){
  prefs.frame=Math.max(0,Math.min(frames-1,i));
  schedule(false);invalidate();
 }
 function toggle(){
  if(!playing&&prefs.frame===frames-1)prefs.frame=0;
  schedule(!playing);invalidate();
 }
 function configure(){
  schedule(false);
  const {rows,summary:m,cue}=run=study(prefs.profile,prefs.seed);
  profile.value=prefs.profile;
  seed.disabled=$('#syNext').disabled=cue==null;
  seed.required=!seed.disabled;
  seed.value=cue==null?'':prefs.seed;
  $('#syExport').disabled=false;$('#syError').hidden=true;
  seed.placeholder='Fixed';
  $('#syCar').style.display=cue==null?'none':'';
  $('#syMarker').hidden=cue==null;
  $('#syNote').textContent=cue==null?'Original has no brake cue. Choose another profile to simulate one.':'Brake timing is preset. Earlier glances and closures do not trigger it.';
  tracks.querySelector('svg').innerHTML=timeline(run);
  const stats=[
   ['Gaze away',seconds(m.away)],['Longest glance away',seconds(m.longest)],
   ['Lid closure over 65%',m.closedPct.toFixed(1)+'%'],['Any hand off',seconds(m.off)],
   ['Cue to brake',m.latency==null?'No cue':seconds(m.latency)]
  ];
  $('#sySummary').innerHTML=stats.map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('')+
   `<p>Away includes ${seconds(m.mirror)} at mirrors and ${seconds(m.away-m.mirror)} down.<br>Excluded from gaze totals · ${seconds(m.unknown)} unclassified</p>`;
  const find=f=>rows.findIndex(f);
  const events=[['Mirror check',find(s=>s.zone==='Rearview mirror')],
    [prefs.profile==='Distracted'?'Phone target':'Instrument check',find(s=>gaze(s)==='Down')],
    ['Right hand off',find(s=>handOff(s,'right'))],['Sustained closure',find(s=>s.eyeState==='Closed')],
    ['Lead car brakes',cue],['Brake onset',m.onset]];
  const eventList=$('#syEvents');eventList.replaceChildren();
  for(const [label,i] of events){
   if(i==null||i<0)continue;
   const b=document.createElement('button');b.dataset.frame=i;
   b.innerHTML=`<span>${label}</span><b>${seconds(i/FPS)}</b>`;
   b.onclick=()=>{
    seek(i);
    if(matchMedia('(max-width:805px),(max-height:540px)').matches)$('.syScene').scrollIntoView({block:'nearest'});
   };
   eventList.append(b);
  }
  invalidate();
 }
 play.onclick=toggle;
 observer.surface.addEventListener('keydown',e=>{
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
 });
 $('#syReset').onclick=observer.reset;
 profile.onchange=()=>{prefs.profile=profile.value;configure()};
 seed.oninput=()=>{
  $('#syExport').disabled=!seed.validity.valid;
  $('#syError').hidden=seed.validity.valid;
 };
 seed.onchange=()=>{
  if(!validSeed(seed.valueAsNumber))return;
  prefs.seed=seed.valueAsNumber;
  configure();
 };
 $('#syNext').onclick=()=>{prefs.seed=prefs.seed%999999+1;configure()};
 $('#syExport').onclick=()=>download(`driverscope-${run.profile}-${run.seed??'fixed'}-30hz.csv`,signalCSV(run));
 scrub.oninput=()=>seek(+scrub.value);
 tracks.onclick=e=>{
  const box=tracks.getBoundingClientRect();
  seek(Math.floor((e.clientX-box.left)*frames/box.width));
 };
 configure();
 function render(){
  const i=prefs.frame,s=run.rows[i],d=run.distance[i],active=run.cue!=null&&i>=run.cue;
  const scale=Math.min(3,devicePixelRatio);
  const w=Math.round(road.clientWidth*scale),h=Math.round(road.clientHeight*scale);
  if(w&&h){
   if(road.width!==w||road.height!==h){road.width=w;road.height=h}
   drawRoad(road,sky,s.t,d);
   // Stylised lead car coasts with the driver until the lights come on,
   // then decelerates from 10 m/s to rest over three seconds.
   const dt=Math.max(0,Math.min(3,s.t-30));
   const gap=active?22+10*dt-5*dt*dt/3-(d-run.distance[run.cue]):22;
   $('#syCar').style.width=Math.min(w*.46*1.9/gap,h*.61)/scale+'px';
  }
  $('#syRoad').classList.toggle('syBraking',active);
  $('#syCue').textContent=run.cue==null?'Original · no cue':active?'Brake lights on':'Following';
  $('#sySpeed').textContent=s.speed.toFixed(1)+' km/h';
  $('#syGaze').textContent=s.eyeState!=='Open'?s.eyeState:s.zone==='Phone'?'Phone target':s.zone;
  $('#syGrip').textContent=gripName(s);
  const pose=stage.driver.pose(s);
  stage.pedals.setPose(s);observer.fitView();
  lights.draw(sky,()=>stage.renderObservers(pose,[observer],sky,d,false));
  observer.track(pose,s,true,false);
  scrub.value=i;scrub.style.setProperty('--fill',100*i/(frames-1)+'%');
  scrub.setAttribute('aria-valuetext',seconds(s.t)+', frame '+i);
  $('#syStamp').textContent=seconds(s.t);$('#syFrame').textContent='Frame '+i;
  tracks.style.setProperty('--cursor',100*i/frames+'%');
  const signals=[gaze(s),(s.steer*180/Math.PI).toFixed(1)+'°',s.brake>0&&s.brake<.001?'<0.1%':(s.brake*100).toFixed(1)+'%'];
  $('#syBrake').textContent='Brake '+signals[2];
  $('#syBrake').hidden=s.brake===0&&!active;
  Array.from($('#syNow').children).forEach((el,k)=>el.textContent=signals[k]);
  for(const b of $('#syEvents').children)b.setAttribute('aria-pressed',String(i===+b.dataset.frame));
 }
 return {invalidate,tick(now){
  if(playing){
   const i=base+Math.floor(Math.max(0,now-clock)*FPS/1000);
   if(i!==prefs.frame){prefs.frame=Math.min(frames-1,i);dirty=true}
   if(i>=frames)schedule(false);
  }
  if(dirty){dirty=false;render()}
 },close(){resize.disconnect();observer.controls.dispose();lights.dispose()}};
}
