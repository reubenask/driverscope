import {icon} from './icons.js';
import {exampleTwinCSV,parseTwinCSV,TWIN_HEADER,TWIN_LIMITS} from './twin-data.js';
import {createTwinReplay} from './twin-replay.js';
import {gripName} from './grip.js';

const $=id=>document.getElementById(id);
const put=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
const exampleName=key=>key==='one-hand'?'synthetic-one-hand.csv':'synthetic-drive.csv';
const pct=x=>Math.round(x*100)+'%';
const angle=x=>Number((x*180/Math.PI).toFixed(1));
const channels=[
 ['Wheel','Steering','wheel','hands',s=>.5+angle(s.steer)/20],
 ['Grip','Hands','hand','hands'],
 ['Foot','Right foot','pedal','pedals'],
 ['Gas','Accelerator','pedal','pedals',s=>s.throttle],
 ['Brake','Brake','brake','pedals',s=>s.brake],
 ['Speed','Speed','body','orbit']
];
// Draw once per file. The cursor moves on the main clock, including on seek.
function chart(data,read){
 const points=data.trace.map(s=>
  (s.t*100/data.duration).toFixed(3)+','+(24-22*read(s)).toFixed(2));
 return '<svg class="twinTrace" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true">'+
  '<path d="M0 24H100" stroke="#d7e3e9"/><polyline fill="none" points="'+points.join(' ')+'" />'+
  '<line x1="0" x2="0" y1="0" y2="26" /></svg>';
}
export function installTwinPlayer({start,end,pause,seek,inspect,download}){
 const entry=document.createElement('button');
 entry.id='openTwin';
 entry.setAttribute('aria-haspopup','dialog');
 entry.innerHTML=icon('upload')+'Drive replay <small>CSV</small>';
 $('items-signals').append(entry);
 $('supportBox').insertAdjacentHTML('beforeend',`
  <div id="twinBadge" hidden>
   <button id="twinSource" aria-haspopup="dialog" title="View replay data or import a CSV">${icon('compareData')}<span>Synthetic replay</span>${icon('down')}</button>
   <button id="twinExit" title="Exit replay and restore the previous drive" aria-label="Exit drive replay">${icon('close')}</button>
  </div>`);
 const bar=document.createElement('div');
 bar.id='twinBar';bar.hidden=true;
 bar.setAttribute('role','group');bar.setAttribute('aria-label','Drive replay signals. Select a reading to inspect its camera.');
 bar.innerHTML=channels.map(([id,label,key,view])=>
  `<button id="twin${id}" data-camera="${view}" title="Inspect ${label.toLowerCase()}"><span>${icon(key)}<span>${label}</span></span><b id="twin${id}Value"></b></button>`).join('');
 $('driveBar').after(bar);
 for(const b of bar.children)b.onclick=()=>inspect(b.dataset.camera);
 const dialog=document.createElement('dialog');
 dialog.id='twinDialog';
 dialog.setAttribute('aria-labelledby','twinTitle');
 dialog.innerHTML=`
 <div class="twinTitle"><div>${icon('compareData')}<h2 id="twinTitle">Drive replay</h2></div>
  <button id="twinClose" aria-label="Close drive replay settings">${icon('close')}</button></div>
 <div class="twinBody">
  <p class="twinLead">Play a synchronized CSV in the 360° view. Each row moves the wheel, hands, right foot and pedals together.</p>
  <section id="twinCurrent" hidden>
   <div><strong id="twinName"></strong><small id="twinCount"></small></div>
   <p id="twinSample"></p>
   <form id="twinJump"><label for="twinSeek">Time (s)</label><input id="twinSeek" type="number" step="any" min="0" required>
    <button>Go to time</button><button type="button" id="twinDone">End replay</button></form>
  </section>
  <section class="twinExample">
   <div><strong>Synthetic drive</strong><small>24 s · 20 Hz · 481 samples</small></div>
   <select id="twinExample" aria-label="Synthetic drive example">
    <option value="manual">Manual · Both hands in turn</option>
    <option value="one-hand">Steering Support · One hand</option>
   </select>
   <p id="twinDescription"></p>
   <div class="twinActions"><button id="tryTwin">${icon('play')} Play example</button>
    <button id="saveTwin">${icon('save')} Download CSV</button></div>
  </section>
  <input id="twinFile" type="file" accept=".csv,text/csv" hidden>
  <button id="importTwin">${icon('upload')} Import drive CSV <span>or drop a file here</span></button>
  <p id="twinError" role="alert" hidden></p>
  <details><summary>CSV format and modeled motion</summary>
   <code>${TWIN_HEADER}</code>
   <p>Use the downloaded column order. Start at 0 seconds and increase time by at most 0.25 s per row. All eight values are required. Up to 4 MiB, 50,000 samples and 30 min.</p>
   <p>Positive angles turn right (−10° to +10°). Each hand moves from 0% on the wheel to 100% in the lap. With driver steering, center the wheel before releasing both hands.</p>
   <p>Optionally add <b>steering_owner</b> at the end. Use <b>driver</b> or <b>system</b> on every row. Without the column the driver steers. With system steering, the wheel turns beneath resting hands. The owner changes at the supplied timestamp. Replay does not generate warnings.</p>
   <p>Pedal positions run from 0 to 100%. The right foot moves from 0% at the accelerator to 100% at the brake. Release both pedals before transfer and keep them released until landing. Speed is in km/h.</p>
   <p>Values between rows are linearly interpolated. The model calculates joint positions and foot lift. The left foot stays on the footrest. Head, gaze and blinks are simulated. Steering and pedal overrides resume when you end replay.</p>
  </details>
  <p class="twinFine">Files stay in this tab. The figure is animated from control values. Head and eye motion are simulated.</p>
 </div>`;
 document.body.append(dialog);
 const choice=$('twinExample');
 function describe(){
  put('twinDescription',choice.value==='one-hand'?
   'The system steers. The right hand lifts three times while the left rests on the wheel.':
   'The driver steers, releases each hand in turn and brakes twice.');
 }
 choice.onchange=describe;
 describe();
 let active=null,sourceName='',ticket=0,currentTime=0;
 const input=$('twinFile'),error=$('twinError'),drop=$('importTwin'),clock=$('runHistory');
 const gaze=$('gazeLabel');
 const previousLabel=gaze.textContent;
 const original={click:clock.onclick,title:clock.title,label:clock.getAttribute('aria-label')};
 function show(){
  pause();
  error.hidden=true;
  $('twinCurrent').hidden=!active;
  if(active){
   const s=active.sample(currentTime);
   put('twinName',sourceName);
   put('twinCount',active.count.toLocaleString('en-US')+' samples · '+active.duration+' s');
   const point=active.times[s.row]===s.t?'Sample '+(s.row+1):'Between samples '+(s.row+1)+' and '+(s.row+2);
   put('twinSample',point+' · '+(s.systemSteering?'System':'Driver')+' steers · '+angle(s.steer)+'° · L / R release '+pct(s.leftRelease)+' / '+pct(s.rightRelease)+' · Foot to brake '+pct(s.transfer));
   $('twinSeek').max=active.duration;
   $('twinSeek').value=s.t;
  }
  dialog.showModal();
  dialog.scrollTop=0;
 }
 function load(data,name,example,run=true,at=0){
  ++ticket;
  if(dialog.open)dialog.close();
  active=createTwinReplay(data);
  sourceName=name;
  gaze.textContent='Gaze (sim.)';
  document.body.classList.add('twinDrive');
  $('twinBadge').hidden=false;
  $('twinSource').querySelector('span').textContent=example?'Synthetic replay':'CSV replay';
  $('twinSource').title=name+' · Replay data and settings';
  clock.title='View replay time and source samples';
  clock.setAttribute('aria-label',clock.title);clock.onclick=show;
  for(const [id,,,,read] of channels){
   if(!read)continue;
   const cell=$('twin'+id);
   cell.querySelector('.twinTrace')?.remove();
   cell.insertAdjacentHTML('beforeend',chart(active,read));
  }
  currentTime=Math.max(0,Math.min(active.duration,at));
  start(active,run,currentTime);
 }
 function leave(){
  if(!active)return;
  ++ticket;
  if(dialog.open)dialog.close();
  active=null;sourceName='';gaze.textContent=previousLabel;
  document.body.classList.remove('twinDrive');
  bar.hidden=$('twinBadge').hidden=true;
  $('twinSource').removeAttribute('title');
  for(const el of bar.querySelectorAll('.twinTrace'))el.remove();
  for(const id of ['twinName','twinCount','twinSample'])put(id,'');
  clock.title=original.title;clock.setAttribute('aria-label',original.label);clock.onclick=original.click;
  end();
 }
 function example(run=true,at=0,key=choice.value){
  choice.value=key;describe();
  load(parseTwinCSV(exampleTwinCSV(key)),exampleName(key),true,run,at);
 }
 $('tryTwin').onclick=()=>example();
 $('saveTwin').onclick=()=>download(exampleName(choice.value),exampleTwinCSV(choice.value));
 entry.onclick=$('twinSource').onclick=show;
 $('twinClose').onclick=()=>dialog.close();
 $('twinDone').onclick=$('twinExit').onclick=leave;
 $('twinJump').onsubmit=e=>{e.preventDefault();dialog.close();seek($('twinSeek').valueAsNumber)};
 dialog.onclose=()=>{ticket++;drop.classList.remove('accept');drop.disabled=false};
 drop.onclick=()=>input.click();
 input.onchange=()=>{const file=input.files[0];input.value='';if(file)openFile(file)};
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('accept')};
 drop.ondragleave=()=>drop.classList.remove('accept');
 drop.ondrop=e=>{
  e.preventDefault();drop.classList.remove('accept');
  if(e.dataTransfer.files.length)openFile(e.dataTransfer.files[0]);
 };
 async function openFile(file){
  const id=++ticket;
  error.hidden=true;drop.disabled=true;
  try{
   if(file.size>TWIN_LIMITS.bytes)throw Error('Choose a CSV smaller than 4 MiB.');
   const text=await file.text();
   if(id!==ticket||!dialog.open)return;
   load(parseTwinCSV(text),file.name,false);
  }catch(e){
   if(id!==ticket||!dialog.open)return;
   error.hidden=false;error.textContent=e.message+' Your current drive is unchanged.';
   error.scrollIntoView({block:'nearest'});
  }finally{if(id===ticket)drop.disabled=false}
 }
 function paint(s){
  currentTime=s.t;
  const a=angle(s.steer);
  put('twinWheelValue',Math.abs(a)+'°'+(a<0?' L':a>0?' R':''));
  put('twinGripValue',gripName(s));
  put('twinFootValue',s.feet.right.state);
  put('twinGasValue',pct(s.throttle));
  put('twinBrakeValue',pct(s.brake));
  put('twinSpeedValue',s.speed.toFixed(1)+' km/h');
  bar.style.setProperty('--at',(100*s.t/active.duration)+'%');
  put('clock',s.t.toFixed(2)+' s');
 }
 return {get open(){return dialog.open},show,example,load,paint};
}
