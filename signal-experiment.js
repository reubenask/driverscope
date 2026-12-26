import {pedalsAt,duration} from './motion.js';

const start=30, span=duration-start;
const percent=t=>(t-start)*100/span;
// The final stop has one transfer and one brake application. Read the
// events from the same model as the avatar, independent of replay rate.
function onset(predicate){
 let a=start,b=duration;
 for(let j=0;j<32;j++){
  const t=(a+b)/2;
  if(predicate(pedalsAt(t)))b=t;else a=t;
 }
 return Math.round(b*1000);
}
const landing=onset(s=>s.feet.right.state==='Brake');
const press=onset(s=>s.brake>0);
// Forward difference over one simulated millisecond. This is a separate
// synthetic channel, never a claim about a real vehicle or accelerometer.
const decel=(s,t)=>Math.max(0,(s.speed-pedalsAt(Math.min(t+.001,duration)).speed)/.0036);
const channels=[
 {name:'Footwell camera',color:'#037f73',max:1,top:'Brake',bottom:'Gas',
  read:s=>s.transfer,format:s=>s.feet.right.state},
 {name:'Brake travel',color:'#c25a29',max:1,top:'100%',bottom:'0%',
  read:s=>s.brake,format:s=>Math.round(s.brake*100)+'%'},
 {name:'Vehicle speed',color:'#30639b',max:36,top:'36',bottom:'0',
  read:s=>s.speed,format:s=>s.speed.toFixed(1)+' km/h'},
 {name:'Deceleration',color:'#6d53a3',max:3.5,top:'3.5',bottom:'0',
  read:decel,format:(s,t)=>decel(s,t).toFixed(2)+' m/s²'}
];

const styles=`
.dsTwin{width:100%;height:100%;min-width:0;container-type:inline-size;color:#173244;font-size:12px;font-variant-numeric:tabular-nums;line-height:1.3}
.dsTwin .stBody{display:flex;flex-direction:column;height:100%;gap:10px;padding:4px 3px;--labels:158px;--axis:40px}
.dsTwin .stHead,.dsTwin .stAdjust,.dsTwin .stSwitch{display:flex;align-items:center;gap:9px}
.dsTwin .stHead{justify-content:space-between;flex-wrap:wrap}
.dsTwin .stHead b{font-weight:600;font-size:13px}
.dsTwin .stHead span{color:#51687c;font-size:11.5px}
.dsTwin .stGraph{flex:1;min-height:187px;display:grid;grid-template-columns:var(--labels) minmax(0,1fr) var(--axis);grid-template-rows:repeat(4,1fr) 18px;position:relative}
.dsTwin .stSwitch{cursor:pointer;height:100%;margin-right:6px;line-height:1.25;color:#576e7f;font-size:11.5px}
.dsTwin .stSwitch strong{display:block;font-size:13px;color:var(--tone);font-weight:620;margin-top:2px}
.dsTwin .stSwitch input,.dsTwin .stAdjust input[type=checkbox]{flex:none}
.dsTwin .stSwitch:has(:checked) input{background:var(--tone)}
.dsTwin .stSwitch input:not(:checked)+span strong{color:#657c8d;font-weight:450}
.dsTwin .stRow{display:flex;position:relative;align-items:center;border-bottom:1px solid #e0e8ed;background:linear-gradient(90deg,#e5edf1 1px,transparent 1px) left/25% 100%,#f8fbfc}
.dsTwin .stRow svg{width:100%;height:100%;position:absolute;inset:0;overflow:visible}
.dsTwin .stRow:before{content:'';position:absolute;height:1px;width:100%;background:#eaf0f4;top:50%}
.dsTwin .stRow.stMissing{background:repeating-linear-gradient(-45deg,#f6f9fb,#f6f9fb 5px,#edf2f5 5px,#edf2f5 6px)}
.dsTwin .stRow.stMissing>*{visibility:hidden}
.dsTwin .stRow.stMissing+.stBounds{visibility:hidden}
.dsTwin .stMarker{position:absolute;left:var(--event);top:7%;bottom:7%;border-left:1px dashed var(--tone)}
.dsTwin .stDot{position:absolute;width:9px;height:9px;transform:translate(-50%,-50%);left:var(--clock);background:var(--tone);border:1.5px solid white;box-shadow:0 0 0 1px var(--tone);border-radius:50%;z-index:1}
.dsTwin .stBounds{display:flex;flex-direction:column;justify-content:space-between;text-align:right;color:#647a89;padding:3px 0;font-size:10px}
.dsTwin .stSeek{position:absolute;inset:0 var(--axis) 18px var(--labels);touch-action:pan-y}
.dsTwin .stSeek:before{content:'';position:absolute;top:0;bottom:0;width:1px;background:#163048;left:var(--clock)}
.dsTwin .stTicks{grid-column:2;display:flex;position:relative;font-size:10.5px;color:#5c7282;padding-top:4px}
.dsTwin .stTicks span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.dsTwin .stTicks span:first-child{transform:none}
.dsTwin .stTicks span:last-child{transform:translateX(-100%)}
.dsTwin .stAdjust{display:grid;grid-template-columns:auto minmax(52px,1fr) auto;gap:10px 15px;padding:3px 0}
.dsTwin .stAdjust label{display:flex;gap:7px;align-items:center;cursor:pointer;white-space:nowrap;font-weight:520;min-height:26px}
.dsTwin .stAdjust output{color:var(--teal);min-width:45px;text-align:right}
.dsTwin .stAdjust label:has(:disabled),.dsTwin .stAdjust input:disabled{cursor:default;opacity:.6}
.dsTwin .stNote{background:#e9f6f3;color:#125f58;padding:10px 12px;border-radius:9px;line-height:1.4}
.dsTwin .stNote[data-state=late]{background:#fff3e6;color:#924407}
.dsTwin .stNote[data-state=missing]{background:#eef3f6;color:#475e70}
.dsTwin .stNote b{font-weight:630}
.dsTwin .stNote span{display:block;font-size:11.5px;margin-top:3px}
@container (max-width:500px){
 .dsTwin .stBody{--labels:127px;--axis:33px;gap:7px}
 .dsTwin .stHead{gap:3px 8px}
 .dsTwin .stHead b{font-size:12px}
 .dsTwin .stSwitch{font-size:10.5px;gap:6px}
 .dsTwin .stSwitch strong{font-size:12px}
 .dsTwin .stAdjust{gap:0 12px;padding:0}
 .dsTwin .stAdjust label:last-child{grid-column:1/-1}
 .dsTwin .stNote{padding:7px 9px}
 .dsTwin .stNote span{font-size:11px}
 .dsTwin .stTicks{font-size:10px}
}
@container (max-width:355px){
 .dsTwin .stBody{--labels:118px;--axis:33px}
 .dsTwin .stSwitch{font-size:10px;gap:5px}
 .dsTwin .stTicks span:nth-child(even){display:none}
}
`;

export function createSignalExperiment(host,onSeek){
 host.innerHTML=`<style>${styles}</style><div class="dsTwin">
   <div class="stBody">
    <div class="stHead"><b>Simulated signals</b><span>Stop sequence · <span class="stNow"></span></span></div>
    <div class="stGraph">
     ${channels.map(({name,color,top,bottom})=>`
      <label class="stSwitch" style="--tone:${color}">
       <input type="checkbox" checked aria-label="Enable ${name.toLowerCase()} signal">
       <span>${name}<strong></strong></span>
      </label>
      <div class="stRow" style="--tone:${color}" aria-hidden="true">
       <svg viewBox="0 0 800 100" preserveAspectRatio="none">
        <path fill="${color}" fill-opacity=".09"/>
        <path stroke="${color}" fill="none" stroke-linejoin="round" stroke-width="1.8" vector-effect="non-scaling-stroke"/>
       </svg>
       <div class="stMarker"></div><div class="stDot"></div>
      </div>
      <div class="stBounds" aria-hidden="true"><span>${top}</span><span>${bottom}</span></div>`).join('')}
     <div class="stTicks">${[30,32,34,36,38].map(t=>`<span style="left:${percent(t)}%">${t} s</span>`).join('')}</div>
     <div class="stSeek"></div>
    </div>
    <div class="stAdjust">
     <label for="stLag">Camera delay <output for="stLag"></output></label>
     <input id="stLag" aria-label="Camera delay in milliseconds" type="range" min="0" max="600" step="20">
     <label><input class="stCorrect" type="checkbox">Align by capture time</label>
    </div>
    <div class="stNote" role="status"><b></b><span></span></div>
   </div>
  </div>`;
 const find=sel=>host.querySelector(sel);
 const graph=find('.stGraph'),lag=find('#stLag'),align=find('.stCorrect');
 const note=find('.stNote'),now=find('.stNow');
 const rows=Array.from(host.querySelectorAll('.stRow'),(row,i)=>{
  const label=row.previousElementSibling;
  return {row,toggle:label.querySelector('input'),value:label.querySelector('strong'),
   dot:row.querySelector('.stDot'),...channels[i]};
 });
 let time=start;
 const delay=()=>align.checked?0:+lag.value;
 const y=(row,data,t)=>90-80*row.read(data,t)/row.max;
 function draw(row,offset){
  // The captured frame precedes receipt by the chosen transport delay.
  // Sample the existing cruise leading into the window for its left edge.
  const points=Array.from({length:401},(_,i)=>{
   const t=start+span*i/400-offset/1000;
   return (i*2)+' '+y(row,pedalsAt(t),t).toFixed(2);
  }).join('L');
  const [fill,line]=row.row.querySelectorAll('path');
  fill.setAttribute('d','M0 90L'+points+'V90Z');
  line.setAttribute('d','M'+points);
 }
 function update(state){
  time=Math.max(start,Math.min(duration,state.t));
  graph.style.setProperty('--clock',percent(time)+'%');
  now.textContent=time.toFixed(2)+' s';
  const current=time===state.t?state:pedalsAt(time);
  rows.forEach((row,i)=>{
   if(!row.toggle.checked)return;
   const t=i===0?time-delay()/1000:time;
   const data=t===time?current:pedalsAt(t);
   const reading=row.format(data,t);
   if(row.value.textContent!==reading)row.value.textContent=reading;
   row.dot.style.top=y(row,data,t)+'%';
  });
 }
 function refresh(){
  const camera=rows[0].toggle.checked,brake=rows[1].toggle.checked;
  lag.disabled=align.disabled=!camera;
  lag.style.setProperty('--fill',(+lag.value/+lag.max)*100+'%');
  lag.setAttribute('aria-valuetext',lag.value+' milliseconds');
  find('.stAdjust output').value=lag.value+' ms';
  rows.forEach((row,i)=>{
   row.row.classList.toggle('stMissing',!row.toggle.checked);
   if(!row.toggle.checked)row.value.textContent='Unavailable';
   const eventTime=i?press:landing+delay();
   row.row.style.setProperty('--event',percent(eventTime/1000)+'%');
   row.row.querySelector('.stMarker').hidden=i>1;
  });
  draw(rows[0],delay());
  const diff=landing+delay()-press,missing=!camera||!brake;
  note.dataset.state=missing?'missing':diff>0?'late':'aligned';
  note.querySelector('b').textContent=missing?'Event order unavailable':diff===0?'Both events appear simultaneous':
   'Foot contact appears '+Math.abs(diff)+' ms '+(diff<0?'before':'after')+' brake input';
  note.querySelector('span').textContent=missing?'Enable both the footwell camera and brake travel to compare timing.':
   'Camera '+((landing+delay())/1000).toFixed(2)+' s · Pedal '+(press/1000).toFixed(2)+' s · '+
   (delay()?'Arrival times include the camera delay.':'Capture times follow the scripted stop.');
  update({t:time,...pedalsAt(time)});
 }
 const surface=find('.stSeek');
 if(onSeek){
  surface.style.cursor='ew-resize';
  const seek=e=>{
   const r=surface.getBoundingClientRect();
   onSeek(start+span*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)));
  };
  surface.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   surface.setPointerCapture(e.pointerId);seek(e);
  };
  surface.onpointermove=e=>{if(surface.hasPointerCapture(e.pointerId))seek(e)};
 }
 rows.forEach((row,i)=>{
  if(i)draw(row,0);
  row.toggle.onchange=refresh;
 });
 lag.oninput=align.onchange=refresh;
 function reset(){
  rows.forEach(row=>row.toggle.checked=true);
  lag.value='240';align.checked=false;refresh();
 }
 reset();
 return {update,reset};
}
