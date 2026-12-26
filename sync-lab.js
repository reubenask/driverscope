import {header,limits,syntheticCSV,parseSignals} from './sync-data.js';
import {sync,syncCSV} from './sync-study.js';
import {icon} from './icons.js';
const labels={foot:'Foot transfer',brake:'Brake travel',speed:'Speed',decel:'Deceleration'};
const status={missing:'Missing',unavailable:'Unavailable',dropped:'Dropped',unaligned:'No clock offset'};
const defaults=()=>({selected:'brake',delayMs:350,factor:1,loss:'none'});
const bound=n=>Math.min(159,Math.max(0,Math.round((n-30)*20)));
const base=()=>({example:'clean',channels:parseSignals(syntheticCSV('clean')),config:defaults(),bin:44});
const time=t=>t.toFixed(2)+' s';
const unit=u=>u==='m/s2'?'m/s²':u;
function plot(row){
 const {raw,aligned}=row;
 const top=Math.max(['foot','brake'].includes(row.id)?100:1,...raw.concat(aligned).map(d=>d.value||0));
 const paths=['aligned','raw'].map(name=>{
  const d=row[name];
  let path='',gaps='';
  for(let i=0;i<d.length;i++){
   if(d[i].status!=='ok'){gaps+=`M${i} ${name==='raw'?3:57}h1`;continue}
   const y=53-46*d[i].value/top;
   path+=(d[i-1]?.status==='ok'?'V'+y:'M'+i+' '+y)+'H'+(i+1);
  }
  return `<path class="sp${name}" d="${path}"/><path class="spGap" d="${gaps}"/>`;
 });
 return `<div class="spGraph">
  <svg viewBox="0 0 160 60" preserveAspectRatio="none" aria-hidden="true">${paths.join('')}</svg>
  <span class="spTop">${Number(top.toFixed(2))}</span></div>`;
}
function graphRow(row){
 const off=row.offsetMs;
 const clock=row.clock==='scenario'?'Scenario':'Device · '+(off===null?'offset unknown':(off>0?'+':'')+off+' ms');
 const rates=row.hz===row.effectiveHz?row.hz:row.hz+' → '+row.effectiveHz;
 return `<div class="spRow" data-stream="${row.id}">
 <div class="spLabel"><b>${labels[row.id]}</b><span>${rates} Hz · ${unit(row.sourceUnit)}${row.sourceUnit===row.unit?'':' → '+unit(row.unit)}</span><span>${clock}</span></div>
 ${plot(row)}
 ${['raw','aligned'].map(key=>`<div class="${key}Reading"><small>${key==='raw'?'Raw':'Aligned'}</small><b></b><span></span></div>`).join('')}
 </div>`;
}
function inputGuide(){
 return `<details class="labCard spHelp"><summary>CSV schema &amp; timing assumptions</summary>
 <code>${header}</code>
 <p>Use an authorized, de-identified CSV saved as UTF-8, up to 2 MiB and 32,000 rows. One row per observation. Use decimal points, consistent metadata and strictly increasing timestamps within each channel.</p>
 <p><b>Channels</b> · foot (transfer toward the brake) and brake (travel) accept % or fraction. Speed uses speed in km/h or m/s. Positive slowing uses decel in m/s2 or g. The plot converts to %, km/h and m/s².</p>
 <p><b>Clock</b> · timestamp_s is local elapsed time in seconds. Use scenario and offset 0, or device and its known offset_ms (device time minus scenario time). An unknown device offset stays blank. rate_hz is the nominal source rate, 0.1–1,000 Hz.</p>
 <p><b>Source</b> · synthetic or user. Use status ok with a number, or missing or unavailable with an empty value. A local file stays in this tab. Reset removes the imported data from this lab.</p>
 <p><b>Replay</b> · raw uses recorded times plus the simulated delay. Aligned subtracts the delay and declared clock offset. Decimation keeps every second or fourth sample before loss. The 1 s gap removes samples in [32, 33) on scenario time, or recorded time for an unknown offset. Each reading holds for less than one effective sample period. No interpolation or clock drift correction. The 20 Hz comparison grid spans [30, 38) seconds.</p>
 </details>`;
}
export function mountSync(host,{memory,download,params}){
 let model=memory.sync??=base();
 const fromTwin=params.get('fromTwin')==='1';
 if(fromTwin){
  const delay=Number(params.get('delay'));
  model=base();
  const enabled=params.get('enabled')||'1111';
  model.channels.forEach((row,i)=>{if(enabled[i]==='0')row.samples=[]});
  model.config={...defaults(),selected:'foot',delayMs:Number.isFinite(delay)?Math.max(0,Math.min(1000,Math.round(delay/10)*10)):240};
 }
 if(params.has('time')&&Number.isFinite(+params.get('time')))model.bin=bound(+params.get('time'));
 const $=s=>host.querySelector(s);
 let data,playing=false,origin,request=0;
 host.innerHTML=`<div id="syncLab">
 ${intro()}
 <div class="spBridge" ${fromTwin?'':'hidden'}><span>Twin Signals preview · time, camera delay and enabled channels carried over. Both time bases are shown.</span><button id="backToDataset">Return to dataset</button></div>
 <div id="syncError" role="alert" hidden></div>
 <div class="spMeta"></div>
 <div class="labCard spInputs">
  <label>Channel<select id="syncSelect"></select></label>
  <label><span>Added delay <output id="syncLag"></output></span><input type="range" min="0" max="1000" step="10" id="syncDelay"></label>
  <label>Sampling<select id="syncFactor"><option value="1">Source rate</option><option value="2">Half rate</option><option value="4">Quarter rate</option></select></label>
  <label>Signal loss<select id="syncLoss"><option value="none">None</option><option value="gap">Gap · 32–33 s</option><option value="channel">Entire channel</option></select></label>
 </div>
 <div class="labCard spBoard">
  <div class="spClock"><button id="syncPlay" class="primary" aria-label="Play signals">${icon('play')}</button>
   <output id="syncTime"></output><input id="syncScrub" type="range" min="30" max="37.95" step="0.05" aria-label="Comparison time">
   <span>20 Hz grid</span></div>
  <div class="spLegend"><span>Raw</span><span>Aligned</span><span>No reading</span><em>Top and bottom marks show raw and aligned gaps.</em></div>
  <div id="spRows"></div>
  <div class="spAxis"><span>30 s</span><span>32 s</span><span>34 s</span><span>36 s</span><span>38 s</span></div>
  <div id="spVerdict"></div>
 </div>
 ${inputGuide()}
 <p class="labNote">Twin Signals · the last eight seconds of the stop. Alignment depends on the declared clock offset. Local CSV files do not drive the 3D avatar. Missing values remain blank in the comparison export.</p>
 </div>`;
 function intro(){
  return `<div class="labIntro"><div><h1>Signal synchronization</h1><p>Compare arrival times with the same samples on the scenario clock.</p></div>
   <div class="labActions"><select aria-label="Signal source" id="syncExample"><option value="clean">Synthetic · clean</option><option value="gaps">Synthetic · gaps</option><option value="file" disabled>Local CSV</option></select>
   <button id="sampleCSV" title="Download selected synthetic input">Example CSV</button>
   <input id="syncFile" type="file" accept=".csv,text/csv" hidden><button id="importSignal">Import CSV</button>
   <button id="syncReset">${icon('reset')} Reset</button><button class="primary" id="syncExport">${icon('save')} Export</button></div></div>`;
 }
 const ui={selected:$('#syncSelect'),delayMs:$('#syncDelay'),loss:$('#syncLoss'),factor:$('#syncFactor')};
 const play=$('#syncPlay'),slider=$('#syncScrub'),file=$('#syncFile'),error=$('#syncError');
 function pause(){playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play signals')}
 function seek(t){pause();model.bin=bound(t);paint()}
 function refresh(){
  data=sync(model.channels,model.config);
  const {selected,delayMs}=model.config;
  $('#syncLag').textContent=delayMs+' ms';ui.delayMs.style.setProperty('--fill',delayMs/10+'%');
  $('#spRows').innerHTML=data.rows.map(graphRow).join('');
  for(const el of host.querySelectorAll('[data-stream]')){
   el.classList.toggle('spSelected',el.dataset.stream===selected);
   const graph=el.querySelector('.spGraph');
   graph.onclick=e=>{
    const r=graph.getBoundingClientRect();
    seek(30+8*(e.clientX-r.x)/r.width);
   };
  }
  const row=data.rows.find(r=>r.id===selected);
  const count=a=>a.filter(r=>r.status==='ok').length;
  const offsets=data.rows.filter(r=>r.offsetMs===null).map(r=>labels[r.id]);
  $('#spVerdict').textContent=`${labels[selected]} · usable readings out of 160  ·  Raw ${count(row.raw)}  /  Aligned ${count(row.aligned)}`+
    (offsets.length?'  ·  Cannot align without a clock offset — '+offsets.join(', '):'');
  paint();
 }
 function paint(){
  const i=model.bin,t=data.times[i];
  $('#syncTime').textContent=time(t);slider.value=t;
  slider.style.setProperty('--fill',100*i/159+'%');
  $('#spRows').style.setProperty('--playhead',100*i/160+'%');
  for(const row of data.rows)for(const name of ['raw','aligned']){
   const cell=$('[data-stream='+row.id+'] .'+name+'Reading'),r=row[name][i];
   cell.dataset.status=r.status;cell.dataset.value=r.value??'';
   cell.querySelector('b').textContent=r.status==='ok'?r.value.toFixed(2)+' '+unit(row.unit):status[r.status];
   cell.querySelector('span').textContent=r.sampleTime==null?'—':'Source '+r.sampleTime.toFixed(3)+' s';
  }
 }
 function load(){
  pause();error.hidden=true;
  const channels=model.channels;
  if(!channels.some(r=>r.id===model.config.selected))model.config.selected=channels[0].id;
  ui.selected.innerHTML=channels.map(r=>`<option value="${r.id}">${labels[r.id]}</option>`).join('');
  for(const [k,control] of Object.entries(ui))control.value=model.config[k];
  $('#syncExample').value=model.example;
  $('#sampleCSV').disabled=model.example==='file';
  const absent=Object.keys(labels).filter(k=>!channels.some(r=>r.id===k));
  const provenance=[...new Set(channels.map(r=>r.source))].join(' + ');
  $('.spMeta').textContent=(model.example==='file'?'Local CSV · ':'')+provenance+' · '+channels.length+' channels · '+channels.reduce((n,c)=>n+c.samples.length,0)+' samples'+
   (absent.length?' · Absent — '+absent.map(k=>labels[k]).join(', '):'');
  refresh();
 }
 for(const [k,control] of Object.entries(ui))control.oninput=()=>{
  model.config[k]=['factor','delayMs'].includes(k)?Number(control.value):control.value;
  refresh();
 };
 $('#syncExample').onchange=e=>{
  request++;model.example=e.target.value;model.channels=parseSignals(syntheticCSV(model.example));load();
 };
 $('#backToDataset').onclick=()=>{
  request++;model=memory.sync;$('.spBridge').hidden=true;
  load();
 };
 $('#syncReset').onclick=()=>{
  request++;
  const temporary=model!==memory.sync;
  model=base();
  if(!temporary)memory.sync=model;
  load();
 };
 $('#sampleCSV').onclick=()=>download('synthetic-'+model.example+'.csv',syntheticCSV(model.example));
 $('#syncExport').onclick=()=>download('DriverScope-sync.csv',syncCSV(data));
 $('#importSignal').onclick=()=>file.click();
 file.onchange=async()=>{
  const blob=file.files[0],id=++request;
  if(!blob)return;
  file.value='';
  try{
   if(blob.size>limits.bytes)throw Error('The file exceeds 2 MiB.');
   const csv=await blob.text();
   if(id!==request)return;
   const channels=parseSignals(csv);
   if(!channels.length)throw Error('No supported channels found.');
   model.example='file';model.channels=channels;load();
  }catch(e){
   if(id===request){error.hidden=false;error.textContent='Import failed. '+e.message+' The current dataset is unchanged.'}
  }
 };
 slider.oninput=()=>seek(+slider.value);
 play.onclick=()=>{
  if(playing)return pause();
  if(model.bin===159)model.bin=0;
  origin=performance.now()-model.bin*50;playing=true;
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause signals');
 };
 load();
 return {tick(now){
  if(!playing)return;
  const i=Math.max(0,Math.floor((now-origin)/50));
  if(model.bin!==i){model.bin=Math.min(159,i);paint()}
  if(i>=160)pause();
 },close(){request++}};
}
