import {duration,sample} from './motion.js';
import {icon} from './icons.js';
import {createGazeStudy} from './gaze-study.js';
import {createGazeScene} from './gaze-scene.js';

const $=id=>document.getElementById(id);
const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const button=(id,symbol,label)=>'<button id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+'</button>';
const defaults={point:true,ray:true,ring:true,trail:true,mapped:true,strength:50};
const lines={point:'Gaze point',ray:'Observer ray',ring:'Fixation ring',trail:'Recent path'};
const chips=['road','closed','mirror','left','right','tune','eye','brake'];
const fmt=t=>t.toFixed(2)+' s';
const areaLabel=label=>label==='Instruments'?'Dashboard':label;
const elapsed=(event,t)=>event?fmt(Math.max(0,t-event.start)):'—';

function areaTable(study){
 const rows=study.areaTotals(0).map(({area})=>`
  <tr data-area="${area}">
   <th scope="row"><i aria-hidden="true"></i>${areaLabel(area)}</th>
   <td></td><td><span aria-hidden="true"></span><b></b></td>
  </tr>`);
 return `<table id="gzTotals" aria-label="Simulated gaze totals by area up to the playhead">
  <thead><tr><th scope="col">Area</th><th scope="col">Visits</th><th scope="col">Total fixation</th></tr></thead>
  <tbody>${rows.join('')}</tbody>
 </table>`;
}

function markup(study){
 const metric=(symbol,label,id)=>'<div>'+icon(symbol)+'<div><span>'+label+'</span><strong id="gz'+id+'"></strong><small id="gz'+id+'Note"></small></div></div>';
 $('gzTools').innerHTML=`
  <button id="gzMap" aria-pressed="true" title="Toggle scripted areas of interest" aria-label="Show scripted areas of interest">${icon('focus')}<span>Areas on</span></button>
  <div id="gzLayers">
   <button id="gzOptions" aria-controls="gzMenu" aria-expanded="false" aria-label="Gaze overlays" title="Gaze overlays">${icon('layers')}<span>Overlays</span>${icon('down')}</button>
   <div id="gzMenu" hidden>
    ${Object.entries(lines).map(([id,label])=>'<label>'+label+'<input type="checkbox" data-gz="'+id+'" checked></label>').join('')}
    <label for="gzStrength">Overlay strength<output id="gzIntensity"></output></label>
    <input id="gzStrength" type="range" min="0" max="100" step="5" value="50">
    <p>Drag either view to look around. Double-click to recenter.</p>
   </div>
  </div>
  ${button('gzExpand','expand','Expand both views')}`;
 $('gzLab').innerHTML=`
  <div id="gzWorkspace">
   <div id="gzStage" role="group" aria-label="Synchronized simulated gaze views"></div>
   <div id="gzMetrics">
    ${metric('eye','Gaze','Gaze')}
    ${metric('focus','Current fixation','Fix')}
    ${metric('time','Current visit','Visit')}
    ${metric('closed','Blinks','Blink')}
   </div>
   ${areaTable(study)}
   <div id="gzTransport">
    ${button('gzPlay','play','Play gaze replay')}
    <output id="gzTime" for="gzScrub"></output>
    <div id="gzTrack">
     <canvas aria-hidden="true" id="gzTrace"></canvas>
     <i id="gzCursor"></i>
     <input id="gzScrub" min="0" max="${duration}" step="0.01" value="0" type="range" aria-label="Gaze playback time">
    </div>
    <span class="gzEnd">${duration} s</span>
    <button id="gzRate" title="Change playback speed" aria-label="Change gaze playback speed">1×</button>
   </div>
   <div id="gzEvents" role="group" aria-label="Jump to a scripted moment">
    ${study.events.map(({label,time},i)=>'<button data-gz-time="'+time+'" title="'+areaLabel(label)+' · '+fmt(time)+'">'+icon(chips[i])+areaLabel(label)+'</button>').join('')}
   </div>
   <div id="gzNotes"><b>Simulated gaze</b><span>Drag either view to rotate. The trace shows horizontal gaze direction.</span>
    <button id="gzInfo" aria-controls="gzMethod" aria-expanded="false">${icon('help')}How it works</button></div>
   <div id="gzMethod" hidden>
    <b>Scripted 38-second drive</b>
    <p>The cameras share one pose and clock. Drag either view independently, pinch or scroll to zoom, and double-click to reset. Rotating a camera never changes the gaze data.</p>
    <p>The trace samples direction at 100 Hz from a fixed reference eye. Up means left and down means right. Gaps mark blinks and the longer eye closure. The fading path covers the last 0.62 seconds.</p>
    <p>For this illustration, the amber ring marks a fixation when the target moves at 10°/s or less for at least 100 ms. Its arc shows progress through the fixation.</p>
    <p>Scripted areas are on by default. Select <b>Areas on</b> to switch to free gaze. Dashed outlines are approximate. A visit lasts while the eyes are open and settled in one named area. Blinks, closures and transitions break visits.</p>
    <p><b>Visits</b> counts entries up to the playhead, including the current one. <b>Total fixation</b> adds only the seconds spent fixating within each area. A fixation can begin before the gaze settles in an area. Bars show each area's share of mapped fixation time. Dashboard refers to the instrument cluster.</p>
    <p>All values are simulated. No eye tracker is connected. Pupil diameter is unavailable. Gaze alone cannot tell us whether a driver understood a warning.</p>
   </div>
  </div>`;
}

// Draw once at each layout size. The playhead moves independently of the
// trace, and a missing sample creates a real break in the line.
function trace(study){
 const el=$('gzTrace'),w=el.clientWidth,h=el.clientHeight;
 const scale=Math.min(devicePixelRatio,3);
 const width=Math.round(w*scale),height=Math.round(h*scale);
 if(!w||!h||el.width===width&&el.height===height)return;
 el.width=width;el.height=height;
 const c=el.getContext('2d');c.scale(scale,scale);
 for(const gap of [...study.blinks,...study.closures]){
  c.fillStyle=study.closures.includes(gap)?'#e7d6b958':'#cbd7df66';
  c.fillRect(w*gap.start/duration,1,Math.max(1,w*(gap.end-gap.start)/duration),h-2);
 }
 let connected=false;
 c.beginPath();c.strokeStyle='#699a9b';c.lineWidth=1.35;
 for(let i=0;i<duration*100;i++){
  const p=study.at(i/100).direction;
  if(!p){connected=false;continue}
  const angle=Math.atan2(p.x,p.z);
  const x=i/(duration*100)*w,y=h*(.5-angle*.39);
  if(connected)c.lineTo(x,y);else c.moveTo(x,y);
  connected=true;
 }
 c.stroke();
}

export function createGazeView(stage){
 const study=createGazeStudy();
 markup(study);
 const options={...defaults};
 const root=$('experiments'),menu=$('gzMenu'),info=$('gzMethod'),scrub=$('gzScrub');
 const jumps=[...$('gzEvents').querySelectorAll('button')];
 const rows=[...menu.querySelectorAll('input[type=checkbox]')];
 const totals=$('gzTotals');
 const areaRows=Array.from(totals.tBodies[0].rows,row=>({
  row,visits:row.cells[1],time:row.cells[2].querySelector('b'),bar:row.cells[2].querySelector('span')
 }));
 function updateTotals(instant,current){
  if(totals.hidden)return;
  const areas=study.areaTotals(instant);
  const total=areas.reduce((sum,a)=>sum+a.fixationSeconds,0);
  areas.forEach(({area,visits,fixationSeconds},i)=>{
   const cells=areaRows[i],count=String(visits),time=fmt(fixationSeconds);
   if(cells.row.hasAttribute('aria-current')!==(area===current)){
    if(area===current)cells.row.setAttribute('aria-current','true');
    else cells.row.removeAttribute('aria-current');
   }
   if(cells.visits.textContent!==count)cells.visits.textContent=count;
   if(cells.time.textContent!==time)cells.time.textContent=time;
   cells.bar.style.setProperty('--share',total?fixationSeconds/total:0);
  });
 }
 let t=0,previous=0,playing=false,rate=1,dirty=true;
 const invalidate=()=>dirty=true;
 const scene=createGazeScene(stage,study,invalidate);
 const layout=new ResizeObserver(invalidate);
 function play(on){
  playing=on;previous=performance.now();
  const title=on?'Pause gaze replay':'Play gaze replay';
  $('gzPlay').title=title;$('gzPlay').setAttribute('aria-label',title);
  $('gzPlay').innerHTML=icon(on?'pause':'play');
 }
 function seek(time){
  play(false);t=Math.max(0,Math.min(duration,time));invalidate();
 }
 function toggle(){
  if(t>=duration)t=0;
  play(!playing);invalidate();
 }
 function expand(on){
  root.classList.toggle('gzExpanded',on);
  const title=on?'Restore both views':'Expand both views';
  const btn=$('gzExpand');btn.title=title;btn.setAttribute('aria-label',title);
  btn.setAttribute('aria-expanded',on);btn.innerHTML=icon(on?'shrink':'expand');
  invalidate();
 }
 function pop(which,on){
  for(const [panel,trigger] of [[menu,'gzOptions'],[info,'gzInfo']]){
   panel.hidden=panel!==which||!on;
   $(trigger).setAttribute('aria-expanded',!panel.hidden);
  }
 }
 function updateOptions(){
  totals.hidden=!options.mapped;
  $('gzMap').setAttribute('aria-pressed',options.mapped);
  $('gzMap').querySelector('span').textContent=options.mapped?'Areas on':'Show areas';
  for(const row of rows)row.checked=options[row.dataset.gz];
  const value=options.strength;
  $('gzStrength').value=value;
  $('gzStrength').style.setProperty('--fill',value+'%');
  set('gzIntensity',value+'%');
  invalidate();
 }
 function setRate(n){rate=n;set('gzRate',n+'×')}
 $('gzMap').onclick=()=>{options.mapped=!options.mapped;updateOptions()};
 for(const row of rows)row.onchange=()=>{options[row.dataset.gz]=row.checked;invalidate()};
 $('gzStrength').oninput=e=>{options.strength=e.target.valueAsNumber;updateOptions()};
 $('gzOptions').onclick=()=>pop(menu,menu.hidden);
 $('gzInfo').onclick=()=>pop(info,info.hidden);
 root.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#gzLayers,#gzInfo,#gzMethod'))pop();
 });
 $('gzExpand').onclick=()=>expand(!root.classList.contains('gzExpanded'));
 $('gzPlay').onclick=toggle;
 $('gzRate').onclick=()=>setRate(rate===2?.25:rate*2);
 scrub.oninput=()=>seek(scrub.valueAsNumber);
 for(const button of jumps)button.onclick=()=>seek(+button.dataset.gzTime);
 function key(e){
  if(e.key==='Escape'){
   if(!menu.hidden||!info.hidden){$(menu.hidden?'gzInfo':'gzOptions').focus();pop()}
   else if(root.classList.contains('gzExpanded'))expand(false);
   else return false;
  }else if(e.target.tagName==='INPUT')return false;
  else if(e.code==='Space'&&!e.target.closest('button'))toggle();
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(t+(e.key==='ArrowLeft'?-.05:.05));
  else return false;
  e.preventDefault();return true;
 }
 function tick(now){
  if(playing){
   if(!document.hidden)t=Math.min(duration,t+Math.max(0,Math.min(.25,(now-previous)/1000))*rate);
   if(t>=duration)play(false);
   invalidate();
  }
  previous=now;
  if(!dirty)return;
  dirty=false;
  // Pose, overlay and counters share the export's capture bin.
  const instant=Math.floor(t*100+1e-8)/100;
  const state=sample(instant),frame=study.at(instant);
  scene.draw(state,frame,options);
  const {direction,fixation,visit,blink,closure}=frame;
  const angle=direction?Math.round(Math.atan2(direction.x,direction.z)*180/Math.PI):0;
  const pitch=direction?Math.round(Math.asin(direction.y)*180/Math.PI):0;
  const horizontal=angle?Math.abs(angle)+'° '+(angle>0?'left':'right'):'0° horizontal';
  const vertical=pitch?Math.abs(pitch)+'° '+(pitch>0?'up':'down'):'0° vertical';
  const pitchFirst=Math.abs(pitch)>Math.abs(angle);
  const gaze=closure?'Eyes closed':blink?'Blinking':options.mapped?frame.area||'Between areas':pitchFirst?vertical:horizontal;
  set('gzGaze',areaLabel(gaze));
  set('gzGazeNote',!frame.valid?'Gaze unavailable':options.mapped?'Scripted target':pitchFirst?horizontal:vertical);
  set('gzFix',elapsed(fixation,instant));
  set('gzFixNote',frame.fixationCount+' in replay');
  set('gzVisit',options.mapped?elapsed(visit,instant):'Free gaze');
  set('gzVisitNote',options.mapped?frame.visitCount+' in replay':'Enable scripted areas');
  updateTotals(instant,frame.area);
  set('gzBlink',String(frame.blinkCount));
  set('gzBlinkNote',closure?'Long closure · '+elapsed(closure,instant):blink?'Blink · '+elapsed(blink,instant):'Eyes open');
  set('gzTime',fmt(instant));
  scrub.value=instant;
  scrub.setAttribute('aria-valuetext',fmt(instant)+' · '+gaze);
  $('gzTrack').style.setProperty('--at',instant/duration*100+'%');
  trace(study);
  const active=state.chapter===7?7:closure?6:blink?1:
   ({'Road ahead':0,'Rearview mirror':2,'Left mirror':3,'Right mirror':4,'Instruments':5})[frame.area];
  jumps.forEach((b,i)=>{
   if(b.getAttribute('aria-current')!==String(i===active))b.setAttribute('aria-current',i===active);
  });
 }
 function reset(){
  seek(0);setRate(1);scene.reset();
  Object.assign(options,defaults);updateOptions();pop();
 }
 return {tick,key,reset,csv:()=>study.csv(options.mapped),
  enter(at){
   options.mapped=defaults.mapped;
   if(at!=null&&at!==''&&Number.isFinite(+at))seek(+at);
   else play(false);
   updateOptions();layout.observe($('gzTrace'));scene.enter();
  },
  exit(){play(false);pop();expand(false);layout.disconnect();scene.exit()}
 };
}
