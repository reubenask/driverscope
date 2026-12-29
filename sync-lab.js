import {parseTwinCSV,TWIN_LIMITS} from './twin-data.js';
import {header,limits,syntheticCSV,parseSignals} from './sync-data.js';
import {sync,syncCSV,windowFor} from './sync-study.js';
import {events,eventCSV} from './sync-events.js';
import {icon} from './icons.js';
const labels={foot:'Foot transfer',brake:'Brake travel',speed:'Speed',decel:'Deceleration'};
const status={missing:'Missing',unavailable:'Unavailable',dropped:'Dropped',unaligned:'No clock offset'};
const defaults=()=>({selected:'brake',delayMs:350,factor:1,loss:'none'});
const bound=(t,{start,end})=>Math.min(Math.round((end-start)*20)-1,Math.max(0,Math.round((t-start)*20)));
const fixed={start:30,end:38};
const round=t=>Math.round(t*20)/20;
const clockText=t=>Number(t.toFixed(6))+' s';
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
  <svg viewBox="0 0 ${raw.length} 60" preserveAspectRatio="none" aria-hidden="true">${paths.join('')}</svg>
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
 <p><b>Replay</b> · raw uses recorded times plus the simulated delay. Aligned subtracts the delay and declared clock offset. Decimation keeps every second or fourth sample before loss. The gap starts two seconds into the window and lasts one second. In windows shorter than four seconds it spans the third quarter. It uses scenario time, or recorded time for an unknown offset.</p>
 <p><b>Window</b> · start included, end excluded. Each 20 Hz reading holds for less than one effective sample period. No interpolation or clock drift correction. Short samples between grid ticks can be absent on the graph. Inspect the source samples below it for the original times.</p>
 <p><b>Event timing</b> · compare the first observed full foot transfer (100%) with brake travel rising above zero. Times come from native samples. A positive difference places the foot event later. A transition already underway or obscured by a gap may be unavailable. This is a timing demonstration, independent of real foot contact.</p>
 </details>`;
}
export function mountSync(host,{memory,download,params,openReplay}){
 let model=memory.sync??=base();
 const fromTwin=params.get('fromTwin')==='1';
 if(fromTwin){
  const delay=Number(params.get('delay'));
  model=base();
  const enabled=params.get('enabled')||'1111';
  model.channels.forEach((row,i)=>{if(enabled[i]==='0')row.samples=[]});
  model.config={...defaults(),selected:'foot',delayMs:Number.isFinite(delay)?Math.max(0,Math.min(1000,Math.round(delay/10)*10)):240};
 }
 if(params.has('time')&&Number.isFinite(+params.get('time')))model.bin=bound(+params.get('time'),fixed);
 const $=s=>host.querySelector(s);
 let data,playing=false,origin,request=0;
 host.innerHTML=`<div id="syncLab">
 ${intro()}
 <div class="spBridge" ${fromTwin?'':'hidden'}><span>Twin Signals preview · time, camera delay and enabled channels carried over. Both time bases are shown.</span><button id="backToDataset">Return to dataset</button></div>
 <div id="syncError" role="alert" hidden></div>
 <div class="spMeta"></div>
 <div class="labCard spWindow" hidden>
  <form id="spRange">
   <label>Start (s)<input id="spStart" type="number" min="0" max="86399" step="0.05" required></label>
   <label>Length (s)<input id="spLength" type="number" min="1" max="30" step="0.05" required></label>
   <div><button class="primary" id="spApply">Apply</button><button type="button" id="spPrev" aria-label="Previous window">${icon('left')}</button><button type="button" id="spNext" aria-label="Next window">${icon('right')}</button><button type="button" id="spFit">First data</button></div>
   <span id="spExtent"></span>
  </form>
  <div id="spOverlap" role="status"></div>
 </div>
 <div class="labCard spInputs">
  <label>Channel<select id="syncSelect"></select></label>
  <label><span>Added delay <output id="syncLag"></output></span><input type="range" min="0" max="1000" step="10" id="syncDelay"></label>
  <label>Sampling<select id="syncFactor"><option value="1">Source rate</option><option value="2">Half rate</option><option value="4">Quarter rate</option></select></label>
  <label>Signal loss<select id="syncLoss"><option value="none">None</option><option value="gap">Gap</option><option value="channel">Entire channel</option></select></label>
 </div>
 <div class="labCard spBoard">
  <div class="spClock"><button id="syncPlay" class="primary" aria-label="Play signals">${icon('play')}</button>
   <output id="syncTime"></output><input id="syncScrub" type="range" step="0.05" aria-label="Comparison time">
   <span>20 Hz grid</span></div>
  <div class="spLegend"><span>Raw</span><span>Aligned</span><span>No reading</span><em>Top and bottom marks show raw and aligned gaps.</em></div>
  <div id="spRows"></div>
  <div class="spAxis"></div>
  <div id="spVerdict"></div>
  <div id="spEvents" hidden></div>
  <details id="spNative" hidden><summary>Inspect original samples</summary>
   <div><label>Source sample <input type="number" id="spSample" min="1" step="1"></label>
   <button id="spLocate">Nearest to cursor</button><span id="spOriginal"></span></div>
  </details>
 </div>
 ${inputGuide()}
 <p class="labNote">Alignment depends on the declared clock offset. Missing readings stay blank in the comparison export. To animate the driver, use a synchronized drive CSV with steering, hands, right foot, pedals and speed. <button id="syncDrive">360° drive replay</button></p>
 </div>`;
 function intro(){
  return `<div class="labIntro"><div><h1>Signal synchronization</h1><p>Compare arrival times with the same samples on the scenario clock.</p></div>
   <div class="labActions"><select aria-label="Signal source" id="syncExample"><option value="clean">Synthetic · clean</option><option value="gaps">Synthetic · gaps</option><option value="events">Synthetic · timing</option><option value="file" disabled>Local CSV</option></select>
   <button id="sampleCSV" title="Download selected synthetic input">Example CSV</button>
   <input id="syncFile" type="file" accept=".csv,text/csv" hidden><button id="importSignal">Import CSV</button>
   <button id="syncReset">${icon('reset')} Reset</button><button class="primary" id="syncExport">${icon('save')} Export</button></div></div>`;
 }
 const ui={selected:$('#syncSelect'),delayMs:$('#syncDelay'),loss:$('#syncLoss'),factor:$('#syncFactor')};
 const play=$('#syncPlay'),slider=$('#syncScrub'),file=$('#syncFile'),error=$('#syncError');
 function pause(){playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play signals')}
 function seek(t){pause();model.bin=bound(t,data);paint()}
 function refresh(){
  data=sync(model.channels,model.config);
  const {start,end,times,gapStart,gapEnd}=data;
  model.bin=Math.max(0,Math.min(times.length-1,model.bin));
  slider.min=start;slider.max=times.at(-1);
  ui.loss.querySelector('[value=gap]').textContent=`Gap · ${gapStart}–${gapEnd} s`;
  const ticks=end>999||end-start<4?2:4;
  $('.spAxis').innerHTML=Array.from({length:ticks+1},(_,i)=>`<span>${clockText(start+(end-start)*i/ticks)}</span>`).join('');
  const {selected,delayMs}=model.config;
  $('#syncLag').textContent=delayMs+' ms';ui.delayMs.style.setProperty('--fill',delayMs/10+'%');
  $('#spRows').innerHTML=data.rows.map(graphRow).join('');
  for(const el of host.querySelectorAll('[data-stream]')){
   el.classList.toggle('spSelected',el.dataset.stream===selected);
   const graph=el.querySelector('.spGraph');
   graph.onclick=e=>{
    const r=graph.getBoundingClientRect();
    seek(start+(end-start)*(e.clientX-r.x)/r.width);
   };
  }
  const row=data.rows.find(r=>r.id===selected);
  const count=a=>a.filter(r=>r.status==='ok').length;
  const offsets=data.rows.filter(r=>r.offsetMs===null).map(r=>labels[r.id]);
  $('#spVerdict').textContent=`${labels[selected]} · usable readings out of ${times.length}  ·  Raw ${count(row.raw)}  /  Aligned ${count(row.aligned)}`+
    (offsets.length?'  ·  Cannot align without a clock offset — '+offsets.join(', '):'');
  displayWindow(row,offsets);
  showEvents();
  paint();
 }
 function paint(){
  const i=model.bin,t=data.times[i];
  $('#syncTime').textContent=time(t);slider.value=t;
  slider.style.setProperty('--fill',100*i/(data.times.length-1)+'%');
  $('#spRows').style.setProperty('--playhead',100*i/data.times.length+'%');
  for(const row of data.rows)for(const name of ['raw','aligned']){
   const cell=$('[data-stream='+row.id+'] .'+name+'Reading'),r=row[name][i];
   cell.dataset.status=r.status;cell.dataset.value=r.value??'';
   cell.querySelector('b').textContent=r.status==='ok'?r.value.toFixed(2)+' '+unit(row.unit):status[r.status];
   cell.querySelector('span').textContent=r.sampleTime==null?'—':'Source '+r.sampleTime.toFixed(3)+' s';
  }
 }
 function setupImport(csv,imported){
  const channels=parseSignals(csv);
  if(!channels.length)throw Error('No supported channels found.');
  const extent=windowFor(channels);
  const first=channels.find(r=>r.offsetMs!==null&&r.samples.some(s=>s.t-r.offsetMs/1000>=extent.start&&s.t-r.offsetMs/1000<extent.end));
  const config={...defaults(),selected:(first||channels[0]).id,delayMs:0,start:extent.start,end:extent.end};
  // Start with unmodified observations. Never carry a dropped channel or a
  // simulated delay over to an unrelated recording.
  const next={example:imported?'file':'events',channels,extent,config,original:imported?csv:null,bin:0};
  if(!imported)next.bin=bound(2.1,config);
  if(model===memory.sync){
   memory.sync=next;
   if(imported)memory.lastInput=next;
  }
  model=next;
  load();
 }
 function move(start,end){
  pause();error.hidden=true;
  model.config.start=round(start);model.config.end=round(end);model.bin=0;
  refresh();
 }
 $('#spRange').onsubmit=e=>{
  e.preventDefault();
  const start=+$('#spStart').value,end=round(start+Number($('#spLength').value));
  if(end>86400){
   error.hidden=false;error.textContent='Choose an end time at or before 86,400 s.';return;
  }
  move(start,end);
 };
 function translate(sign){
  const width=round(data.end-data.start);
  const left=Math.min(86400-width,Math.max(0,data.start+sign*width));
  move(left,left+width);
 }
 $('#spPrev').onclick=()=>translate(-1);
 $('#spNext').onclick=()=>translate(1);
 $('#spFit').onclick=()=>move(model.extent.start,model.extent.end);
 const selectedRow=()=>data.rows.find(row=>row.id===model.config.selected);
 const sampleIndex=$('#spSample');
 function inspectSample(){
  const row=selectedRow(),index=sampleIndex.valueAsNumber-1;
  const sample=row.samples[index];
  if(!sample){$('#spOriginal').textContent='Choose a sample from 1 to '+row.samples.length+'.';return}
  const {t,status:state,value}=sample;
  const corrected=row.offsetMs===null?'Unknown clock':clockText(t-row.offsetMs/1000);
  const reading=state==='ok'?Number(value.toFixed(6))+' '+unit(row.unit):status[state];
  $('#spOriginal').textContent=`${labels[row.id]} · ${index+1} of ${row.samples.length} · Recorded ${clockText(t)} · Corrected ${corrected} · ${reading}`;
 }
 function nearest(){
  const row=selectedRow(),samples=row.samples;
  const t=data.times[model.bin]+(row.offsetMs??0)/1000;
  let lo=0,hi=samples.length;
  while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(samples[mid].t<t)lo=mid+1;else hi=mid;
  }
  if(lo>0&&(lo===samples.length||t-samples[lo-1].t<samples[lo].t-t))lo--;
  sampleIndex.max=samples.length;sampleIndex.value=lo+1;
  inspectSample();
 }
 sampleIndex.oninput=inspectSample;
 $('#spLocate').onclick=nearest;
 function displayWindow(row,unknown){
  const {start,end}=data,extent=model.extent;
  $('.spWindow').hidden=!extent;
  $('#spNative').hidden=!extent;
  if(!extent)return;
  $('#spStart').value=start;$('#spLength').value=round(end-start);
  $('#spPrev').disabled=start<=0;$('#spNext').disabled=end>=86400;
  $('#spExtent').textContent=extent.known?
   `Known clocks · ${clockText(extent.min)} to ${clockText(extent.max)}`:'Raw clock preview only';
  const overlap=$('#spOverlap');
  const inWindow=t=>t>=start-1e-9&&t<end-1e-9;
  let count=0,rawCount=0;
  const outside=[];
  for(const r of data.rows){
   const added=r.id===model.config.selected?model.config.delayMs/1000:0;
   const known=r.offsetMs!==null;
   let matches=0;
   for(const sample of r.samples){
    if(inWindow(sample.t+added))rawCount++;
    if(known&&inWindow(sample.t-r.offsetMs/1000))matches++;
   }
   if(known&&!matches)outside.push(labels[r.id]);
   if(matches)count++;
  }
  const available=data.rows.length-unknown.length;
  const warnings=[];
  if(outside.length)warnings.push('No overlap on '+outside.join(', '));
  if(unknown.length)warnings.push('Unknown clock offset on '+unknown.join(', '));
  if(!rawCount)warnings.push('No raw overlap');
  const knownRows=data.rows.filter(r=>r.offsetMs!==null);
  if(knownRows.length>1&&count===available&&!data.times.some((_,i)=>knownRows.every(r=>r.aligned[i].status==='ok'))){
   warnings.push('No shared valid tick across aligned channels');
  }
  if(!row.aligned.some(r=>r.status==='ok')&&!row.raw.some(r=>r.status==='ok')){
   warnings.push('No usable grid readings for '+labels[row.id]+'. Inspect original samples below.');
  }
  const message=!available?'Alignment unavailable':!count?'No overlap with known clocks':`Overlap on ${count} of ${available} known clocks`;
  overlap.dataset.warning=warnings.length>0;
  overlap.textContent=[`[${start}, ${end}) s`,message,...warnings].join(' · ');
  nearest();
 }
 function showEvents(){
  const panel=$('#spEvents');
  panel.hidden=!['foot','brake'].every(id=>data.rows.some(r=>r.id===id));
  if(panel.hidden)return;
  const result=events(data);
  const timing=(name,r)=>{
   const ms=r.deltaMs;
   const offset=ms===null?'Unavailable':ms===0?'Simultaneous':`${ms>0?'+':''}${Number(ms.toFixed(3))} ms · ${ms>0?'after':'before'}`;
   const at=t=>t===null?'—':t.toFixed(3)+' s';
   return `<div><span>${name}</span><b>${offset}</b><small>Foot ${at(r.foot)} · Brake ${at(r.brake)}</small></div>`;
  };
  panel.innerHTML=`<strong>Foot transfer vs. brake onset<small>Native samples</small></strong>${timing('Raw',result.raw)}${timing('Aligned',result.aligned)}`;
 }
 function load(){
  pause();error.hidden=true;
  const channels=model.channels;
  if(!channels.some(r=>r.id===model.config.selected))model.config.selected=channels[0].id;
  ui.selected.innerHTML=channels.map(r=>`<option value="${r.id}">${labels[r.id]}</option>`).join('');
  for(const [k,control] of Object.entries(ui))control.value=model.config[k];
  $('#syncExample').value=model.example;
  $('#syncExample option[value=file]').disabled=!memory.lastInput||model!==memory.sync;
  $('#sampleCSV').textContent=model.example==='file'?'Original CSV':'Example CSV';
  $('#sampleCSV').title=model.example==='file'?'Download the original source before corrections':'Download selected synthetic input';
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
  request++;
  const example=e.target.value;
  if(example==='file'&&memory.lastInput){
   model=memory.sync=memory.lastInput;load();
  }else if(example==='events'){
   setupImport(eventCSV(),false);
  }else{
   if(model.extent){
    const temporary=model!==memory.sync;
    model=base();
    if(!temporary)memory.sync=model;
   }
   model.example=example;model.channels=parseSignals(syntheticCSV(example));load();
  }
 };
 $('#backToDataset').onclick=()=>{
  request++;model=memory.sync;$('.spBridge').hidden=true;
  load();
 };
 $('#syncReset').onclick=()=>{
  request++;
  const temporary=model!==memory.sync;
  model=base();
  if(!temporary){memory.sync=model;delete memory.lastInput}
  load();
 };
 $('#sampleCSV').onclick=()=>model.example==='file'?download('original-signals.csv',model.original):
  download('synthetic-'+model.example+'.csv',model.example==='events'?eventCSV():syntheticCSV(model.example));
 $('#syncExport').onclick=()=>download('DriverScope-sync.csv',syncCSV(data));
 $('#syncDrive').onclick=()=>openReplay();
 $('#importSignal').onclick=()=>file.click();
 file.onchange=async()=>{
  const blob=file.files[0],id=++request;
  if(!blob)return;
  file.value='';
  try{
   if(blob.size>TWIN_LIMITS.bytes)throw Error('Use up to 2 MiB for signals or 4 MiB for a drive CSV.');
   const csv=await blob.text();
   if(id!==request)return;
   if(/^\s*"?time_s"?\s*,/.test(csv)){
    openReplay(parseTwinCSV(csv),blob.name);return;
   }
   if(blob.size>limits.bytes)throw Error('The file exceeds 2 MiB.');
   setupImport(csv,true);
  }catch(e){
   if(id===request){error.hidden=false;error.textContent='Import failed. '+e.message+' The current dataset is unchanged.'}
  }
 };
 slider.oninput=()=>seek(+slider.value);
 play.onclick=()=>{
  if(playing)return pause();
  if(model.bin===data.times.length-1)model.bin=0;
  origin=performance.now()-model.bin*50;playing=true;
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause signals');
 };
 if(params.get('example')==='events'&&!fromTwin)setupImport(eventCSV(),false);
 else load();
 return {get exampleTime(){return model.example==='file'?null:data.times[model.bin]},tick(now){
  if(!playing)return;
  const i=Math.max(0,Math.floor((now-origin)/50));
  if(model.bin!==i){model.bin=Math.min(data.times.length-1,i);paint()}
  if(i>=data.times.length)pause();
 },close(){request++}};
}
