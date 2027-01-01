import {duration,sample} from './motion.js';
import {icon} from './icons.js';
import {createGazeStudy} from './gaze-study.js';
import {createGazeScene} from './gaze-scene.js';
import {mountPanes} from './view-panes.js';

const $=id=>document.getElementById(id);
const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const button=(id,symbol,label)=>'<button id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+'</button>';
const timingNote='A fixation can begin just before the visit is counted.';
const viewTip='Drag either view to rotate. The trace shows horizontal gaze direction.';
const defaults={point:true,ray:true,ring:true,trail:true,mapped:true,strength:50};
const lines={point:'Gaze point',ray:'Observer ray',ring:'Fixation ring',trail:'Recent path'};
const chips=['road','closed','mirror','left','right','tune','eye','brake'];
const fmt=t=>t.toFixed(2)+' s';
const areaLabel=label=>label==='Instruments'?'Dashboard':label;
const elapsed=(event,t)=>event?fmt(Math.max(0,t-event.start)):'—';
const captureTime=t=>Math.floor(t*100+1e-8)/100;
function bearing(angle,positive,negative){
 const degrees=Math.abs(angle).toFixed(2);
 return degrees==='0.00'?'0.00°':degrees+'° '+(angle>0?positive:negative);
}

function areaTable(study){
 const areas=study.areaTotals(0);
 const rows=areas.map(({area})=>`
  <tr data-area="${area}">
   <th scope="row"><i aria-hidden="true"></i>${areaLabel(area)}</th>
   <td></td><td></td><td><span aria-hidden="true"></span><b></b></td>
  </tr>`);
 const history=study.visits.slice().reverse().map(({id,area,start})=>`
  <tr hidden data-visit="${id}">
   <th scope="row"><button aria-label="Inspect visit ${id}, ${areaLabel(area)}, start ${fmt(start)}" aria-controls="gzInspect">
    <span class="gzNumber">#${id}</span><span>${areaLabel(area)}<small>Start ${fmt(start)}</small></span>${icon('fold')}
   </button></th>
   <td class="gzStart">${fmt(start)}</td><td></td><td></td><td></td>
  </tr>`);
 const fixationHead=scope=>'<th scope="col">Fixations</th><th scope="col" aria-label="Total fixation time in '+scope+'"><span class="gzLong">Fixation time</span><span class="gzShort">Fix. time</span></th>';
 return `<section id="gzBreakdown" aria-label="Simulated gaze through the current time">
  <div id="gzSwitch" role="group" aria-label="Gaze breakdown">
   <button id="gzByArea" aria-pressed="true" aria-controls="gzTotals">Area totals</button>
   <button id="gzByVisit" aria-pressed="false" aria-controls="gzLog">Visit history <span id="gzCount"></span></button>
   <button id="gzEarlier" hidden aria-controls="gzLog"><span></span>${icon('down')}</button>
  </div>
  <table id="gzTotals" aria-label="Simulated gaze totals by area up to the playhead">
   <thead><tr><th scope="col">Area</th><th scope="col">Visits</th>${fixationHead('area')}</tr></thead>
   <tbody>${rows.join('')}</tbody>
  </table>
  <div id="gzLog" hidden tabindex="0" role="region" aria-label="Visit history, newest first">
   <table id="gzHistory" aria-label="Duration and fixations per visit">
    <thead><tr><th scope="col"><select id="gzAreaFilter" aria-label="Filter visits by area">
     <option value="">All areas</option>
     ${areas.map(({area})=>'<option value="'+area+'">'+(area==='Rearview mirror'?'Rearview':areaLabel(area))+'</option>').join('')}
    </select></th><th scope="col" class="gzStart">Start</th><th scope="col">Duration</th>${fixationHead('visit')}</tr></thead>
    <tbody>${history.join('')}</tbody>
   </table>
   <p id="gzEmpty" hidden>No visits here yet.</p>
  </div>
  <div id="gzInspect" role="region" aria-label="Fixations in the selected visit" hidden>
   <div id="gzInspectHead">
    <button id="gzBack" aria-label="Back to visit history">${icon('fold')}Visits</button>
    <strong id="gzVisitName"></strong><span id="gzLength"></span>
   </div>
   <div id="gzFixList">
    <table id="gzFixations" aria-label="Select a fixation to show its midpoint in both views">
     <thead><tr><th scope="col">Fixation</th><th scope="col" aria-label="Start within visit">Start</th><th scope="col" aria-label="Fixation within visit">In visit</th><th scope="col">Horizontal</th><th scope="col">Vertical</th></tr></thead>
     <tbody></tbody>
    </table>
    <p id="gzNoFix" hidden>No fixation in this visit yet.</p>
   </div>
   <div id="gzSampleNote"><span id="gzMidpoint"></span>
    <button id="gzShowMarkers" hidden>Gaze markers hidden · Show</button>
    <span id="gzAsOf"></span>
   </div>
  </div>
 </section>`;
}

function markup(study){
 const metric=(symbol,label,id)=>'<div>'+icon(symbol)+'<div><span>'+label+'</span><strong id="gz'+id+'"></strong>'+
  (id==='Fix'?'<span id="gzElapsed" hidden>so far</span>':'')+'<small id="gz'+id+'Note"></small></div></div>';
 $('gzTools').innerHTML=`
  <div id="gzLayouts">
   <button id="gzViews" aria-controls="gzViewMenu" aria-expanded="false" aria-label="Gaze views" title="Choose gaze views">${icon('split')}<span>Views</span></button>
   <div id="gzViewMenu" hidden>
    <div id="gzPaneBar"></div>
    <button id="gzAnalytics" aria-pressed="true" aria-controls="gzMetrics gzBreakdown">${icon('pulse')} Gaze data</button>
   </div>
  </div>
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
  ${button('gzExpand','expand','Expand gaze workspace')}`;
 $('gzLab').innerHTML=`
  <div id="gzWorkspace">
   <div id="gzStage" role="group" aria-label="Synchronized simulated gaze views"></div>
   <div id="gzMetrics">
    ${metric('eye','Gaze · <b id="gzBlink"></b> <b id="gzBlinkUnit"></b>','Gaze')}
    ${metric('focus','Total fixation duration','Fix')}
    ${metric('time','Visit duration','Visit')}
    ${metric('focus','Fixation within visit','Within')}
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
   <div id="gzNotes"><b>Simulated gaze</b><span id="gzTip">${viewTip}</span>
    <button id="gzInfo" aria-controls="gzMethod" aria-expanded="false">${icon('help')}How it works</button></div>
   <div id="gzMethod" hidden>
    <b>Scripted 38-second drive</b>
    <p>The cameras share one pose and clock. Drag either view independently, pinch or scroll to zoom, and double-click to reset. Rotating a camera never changes the gaze data.</p>
    <p>The trace samples direction at 100 Hz from a fixed reference eye. Up means left and down means right. Gaps mark blinks and the longer eye closure. The fading path covers the last 0.62 seconds.</p>
    <p>For this illustration, the amber ring marks a fixation when the target moves at 10°/s or less for at least 100 ms. Its arc shows progress through the fixation.</p>
    <p>Scripted areas are on by default. Select <b>Areas on</b> to switch to free gaze. Dashed outlines are approximate. A visit lasts while the eyes are open and settled in one named area. Blinks, closures and transitions break visits.</p>
    <p>${timingNote} At 5.45 s, the mirror fixation has lasted 0.98 s. The visit began 0.01 s later, so <b>Fixation within visit</b> shows 0.97 s. “So far” counts time up to the playhead.</p>
    <p><b>Area totals</b> shows visits and distinct fixations in each area up to the playhead. Only the time inside the area contributes to its total. Bars show each area's share of mapped fixation time. Dashboard refers to the instrument cluster.</p>
    <p><b>Visit history</b> lists the latest visit first. Choose an area to filter the list. Duration includes time moving between fixations within the same visit. The highlighted visit is still in progress.</p>
    <p>Select a visit to pause and inspect its fixations. Durations stay frozen at the inspection time as the views move to each midpoint. Table rows show only time inside this visit. Each row shows the direction at its middle sample, measured from straight ahead at the fixed reference eye. Select a row to see that sample in both views. The number matches the fixation ID in the CSV.</p>
    <p><b>Visits</b> returns to your previous time. Play continues from the selected sample. The targets are simulated points in the cabin coordinate system. They do not identify an object in the outside world.</p>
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
 const breakdown=$('gzBreakdown'),totals=$('gzTotals'),log=$('gzLog'),filter=$('gzAreaFilter');
 const areaRows=Array.from(totals.tBodies[0].rows,row=>({
  row,visits:row.cells[1],fixations:row.cells[2],time:row.cells[3].querySelector('b'),bar:row.cells[3].querySelector('span')
 }));
 const visitRows=Array.from($('gzHistory').tBodies[0].rows).reverse();
 const earlier=$('gzEarlier');
 function scrollCue(){
  const max=log.scrollHeight-log.clientHeight;
  earlier.hidden=log.hidden||max<=1;
  const atEnd=log.scrollTop>=max-1;
  earlier.classList.toggle('gzLatest',atEnd);
  earlier.querySelector('span').textContent=atEnd?'Latest':'Earlier';
  earlier.setAttribute('aria-label',atEnd?'Show latest visits':'Show earlier visits');
 }
 const historyLayout=new ResizeObserver(scrollCue);
 log.onscroll=scrollCue;
 earlier.onclick=()=>{
  const step=log.clientHeight-$('gzHistory').tHead.offsetHeight;
  log.scrollTop=earlier.classList.contains('gzLatest')?0:log.scrollTop+step;
 };
 function currentRow(row,on){
  if(on!==row.hasAttribute('aria-current')){
   if(on)row.setAttribute('aria-current','true');
   else row.removeAttribute('aria-current');
  }
 }
 function value(cell,v){
  if(cell.textContent!==String(v))cell.textContent=v;
 }
 function updateVisits(history){
  const area=filter.value;
  let matches=0;
  for(const [i,row] of visitRows.entries()){
   const visit=history[i];
   const hide=!visit||(area!==''&&visit.area!==area);
   if(row.hidden!==hide)row.hidden=hide;
   currentRow(row,!hide&&visit.active);
   if(hide)continue;
   matches++;
   value(row.cells[2],fmt(visit.durationSeconds));
   value(row.cells[3],visit.fixations);
   value(row.cells[4],fmt(visit.fixationSeconds));
  }
  const empty=$('gzEmpty');
  if(empty.hidden!==Boolean(matches))empty.hidden=Boolean(matches);
  set('gzCount',area?matches+' / '+history.length:String(history.length));
 }
 function updateTotals(instant,current){
  const areas=study.areaTotals(instant);
  const total=areas.reduce((sum,a)=>sum+a.fixationSeconds,0);
  areas.forEach(({area,visits,fixations,fixationSeconds},i)=>{
   const cells=areaRows[i];
   currentRow(cells.row,area===current);
   value(cells.visits,visits);
   value(cells.fixations,fixations);
   value(cells.time,fmt(fixationSeconds));
   cells.bar.style.setProperty('--share',total?fixationSeconds/total:0);
  });
 }
 let t=0,previous=0,playing=false,rate=1,dirty=true,inspection=null;
 const invalidate=()=>dirty=true;
 const detail=$('gzInspect'),fixList=$('gzFixations').tBodies[0];
 function markerNote(){
  const hidden=!!inspection?.selected&&(!options.point||!options.strength);
  $('gzMidpoint').hidden=hidden;
  $('gzShowMarkers').hidden=!hidden;
 }
 $('gzShowMarkers').onclick=()=>{
  options.point=true;
  if(!options.strength)options.strength=defaults.strength;
  updateOptions();
  fixList.querySelector('[aria-pressed=true]').focus({preventScroll:true});
 };
 function selectFixation(index){
  const f=inspection.fixes[index];
  inspection.selected=f;
  for(const [i,row] of Array.from(fixList.rows).entries()){
   currentRow(row,i===index);
   row.querySelector('button').setAttribute('aria-pressed',i===index);
  }
  t=f.sampleTime;
  set('gzMidpoint','Midpoint '+fmt(t));
  markerNote();
  invalidate();
 }
 function inspectVisit(id,fixationId){
  // Freeze the breakdown at entry. Looking back at a sample must neither
  // shrink a completed visit nor expose later samples of an ongoing visit.
  const visit=study.visitHistory(t).find(v=>v.id===id);
  if(!visit)return;
  const fixes=study.visitFixations(id,t);
  const index=fixationId==null?0:fixes.findIndex(f=>f.id===fixationId);
  if(index<0)return;
  inspection={visit,fixes,time:t,asOf:captureTime(t),playing,scroll:log.scrollTop,labScroll:$('gzLab').scrollTop};
  play(false);
  $('gzLab').scrollTop=0;
  log.hidden=$('gzSwitch').hidden=true;
  detail.hidden=false;
  set('gzVisitName','#'+id+' · '+areaLabel(visit.area));
  set('gzLength',fmt(visit.durationSeconds)+(visit.active?' so far':''));
  set('gzAsOf','Durations at '+fmt(inspection.asOf));
  fixList.innerHTML=fixes.map(f=>{
   const x=bearing(f.horizontalDeg,'left','right'),y=bearing(f.verticalDeg,'up','down');
   const label='Fixation '+f.id+', '+fmt(f.durationSeconds)+' within visit, '+x+', '+y;
   return `<tr data-fixation="${f.id}">
    <th scope="row"><button aria-label="${label}">${icon('focus')}#${f.id}</button></th>
    <td>${fmt(f.start)}</td><td>${fmt(f.durationSeconds)}</td><td>${x}</td><td>${y}</td>
   </tr>`;
  }).join('');
  $('gzNoFix').hidden=fixes.length>0;
  $('gzFixations').hidden=!fixes.length;
  $('gzFixList').scrollTop=0;
  if(fixes.length)selectFixation(index);
  else{t=visit.start;set('gzMidpoint','');markerNote();invalidate()}
  $('gzBack').focus({preventScroll:true});
 }
 function closeInspection(restore=false){
  if(!inspection)return;
  const saved=inspection;
  inspection=null;
  detail.hidden=true;
  $('gzSwitch').hidden=log.hidden=false;
  if(restore){
   t=saved.time;
   $('gzLab').scrollTop=saved.labScroll;
   log.scrollTop=saved.scroll;
   visitRows[saved.visit.id-1].querySelector('button').focus({preventScroll:true});
   play(saved.playing);
  }else log.scrollTop=0;
  scrollCue();invalidate();
 }
 $('gzHistory').tBodies[0].onclick=e=>{
  const row=e.target.closest('tr[data-visit]');
  if(row)inspectVisit(Number(row.dataset.visit));
 };
 fixList.onclick=e=>{
  const row=e.target.closest('tr[data-fixation]');
  if(row)selectFixation(row.sectionRowIndex);
 };
 $('gzBack').onclick=()=>closeInspection(true);
 function showHistory(on){
  totals.hidden=on;
  log.hidden=!on;
  $('gzByArea').setAttribute('aria-pressed',!on);
  $('gzByVisit').setAttribute('aria-pressed',on);
  log.scrollTop=0;
  if(on)scrollCue();
  else earlier.hidden=true;
  invalidate();
 }
 $('gzByArea').onclick=()=>showHistory(false);
 $('gzByVisit').onclick=()=>showHistory(true);
 filter.onchange=()=>{log.scrollTop=0;invalidate()};
 const scene=createGazeScene(stage,study,invalidate);
 const panes=mountPanes({bar:$('gzPaneBar'),container:$('gzStage'),title:'Gaze views',
  panes:[{id:'driver',label:'Driver’s eye',element:$('gzDriver').parentElement},
   {id:'observer',label:'Observer',element:$('gzObserver').parentElement}],
  initial:['driver','observer'],onChange:invalidate});
 const viewMenu=$('gzViewMenu');
 function analytics(show){
  root.classList.toggle('gzDataFolded',!show);
  $('gzAnalytics').setAttribute('aria-pressed',String(show));
  invalidate();
 }
 $('gzAnalytics').onclick=()=>analytics(root.classList.contains('gzDataFolded'));
 $('gzViews').onclick=()=>pop(viewMenu,viewMenu.hidden);
 const layout=new ResizeObserver(invalidate);
 function play(on){
  playing=on;previous=performance.now();
  const title=on?'Pause gaze replay':'Play gaze replay';
  $('gzPlay').title=title;$('gzPlay').setAttribute('aria-label',title);
  $('gzPlay').innerHTML=icon(on?'pause':'play');
 }
 function seek(time){
  closeInspection();play(false);t=Math.max(0,Math.min(duration,time));log.scrollTop=0;invalidate();
 }
 function toggle(){
  closeInspection();
  if(t>=duration)t=0;
  play(!playing);invalidate();
 }
 function expand(on){
  root.classList.toggle('gzExpanded',on);
  const title=on?'Restore gaze workspace':'Expand gaze workspace';
  const btn=$('gzExpand');btn.title=title;btn.setAttribute('aria-label',title);
  btn.setAttribute('aria-expanded',on);btn.innerHTML=icon(on?'shrink':'expand');
  invalidate();
 }
 function pop(which,on){
  for(const [panel,trigger] of [[menu,'gzOptions'],[info,'gzInfo'],[viewMenu,'gzViews']]){
   panel.hidden=panel!==which||!on;
   $(trigger).setAttribute('aria-expanded',!panel.hidden);
  }
 }
 function updateOptions(){
  breakdown.hidden=!options.mapped;
  markerNote();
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
 $('gzMap').onclick=()=>{closeInspection();options.mapped=!options.mapped;updateOptions()};
 for(const row of rows)row.onchange=()=>{options[row.dataset.gz]=row.checked;markerNote();invalidate()};
 $('gzStrength').oninput=e=>{options.strength=e.target.valueAsNumber;updateOptions()};
 $('gzOptions').onclick=()=>pop(menu,menu.hidden);
 $('gzInfo').onclick=()=>pop(info,info.hidden);
 root.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#gzLayers,#gzInfo,#gzMethod,#gzLayouts'))pop();
 });
 $('gzExpand').onclick=()=>expand(!root.classList.contains('gzExpanded'));
 $('gzPlay').onclick=toggle;
 $('gzRate').onclick=()=>setRate(rate===2?.25:rate*2);
 scrub.oninput=()=>seek(scrub.valueAsNumber);
 for(const button of jumps)button.onclick=()=>seek(+button.dataset.gzTime);
 function key(e){
  if(e.key==='Escape'){
   if(!viewMenu.hidden){$('gzViews').focus();pop()}
   else if(!menu.hidden||!info.hidden){$(menu.hidden?'gzInfo':'gzOptions').focus();pop()}
   else if(root.classList.contains('gzExpanded'))expand(false);
   else if(inspection)closeInspection(true);
   else return false;
  }else if(e.target.matches('input,select'))return false;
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
  const instant=captureTime(t);
  const state=sample(instant),frame=study.at(instant);
  scene.draw(state,frame,options,inspection?.selected);
  const {direction,fixation,visit,blink,closure}=frame;
  const angle=direction?Math.round(Math.atan2(direction.x,direction.z)*180/Math.PI):0;
  const pitch=direction?Math.round(Math.asin(direction.y)*180/Math.PI):0;
  const horizontal=angle?Math.abs(angle)+'° '+(angle>0?'left':'right'):'0° horizontal';
  const vertical=pitch?Math.abs(pitch)+'° '+(pitch>0?'up':'down'):'0° vertical';
  const pitchFirst=Math.abs(pitch)>Math.abs(angle);
  const gaze=closure?'Eyes closed':blink?'Blinking':options.mapped?frame.area||'Between areas':pitchFirst?vertical:horizontal;
  set('gzGaze',areaLabel(gaze));
  set('gzGazeNote',closure?'Long closure · '+elapsed(closure,instant):blink?'Blink · '+elapsed(blink,instant):options.mapped?'Scripted target':pitchFirst?horizontal:vertical);
  set('gzBlink',String(frame.blinkCount));
  set('gzBlinkUnit',frame.blinkCount===1?'blink':'blinks');
  // During inspection the scene shows a midpoint, but both durations
  // stop at the original inspection time, never at a future sample.
  const selected=inspection?.selected;
  const asOf=inspection?.asOf??instant;
  const stop=fixation?Math.min(asOf,fixation.end):null;
  const within=selected?.durationSeconds??(options.mapped&&fixation&&visit?
   Math.max(0,stop-Math.max(fixation.start,visit.start)):null);
  const outside=within==null?0:Math.round((stop-fixation.start-within)*100)/100;
  set('gzTip',outside>0&&visit&&fixation.start<visit.start?timingNote:viewTip);
  set('gzFix',elapsed(fixation,stop));
  $('gzElapsed').hidden=!fixation||asOf>=fixation.end;
  set('gzFixNote',selected?(inspection.fixes.indexOf(selected)+1)+' of '+inspection.fixes.length+' in visit':frame.fixationCount+' in replay');
  set('gzWithin',within==null?'—':fmt(within));
  set('gzWithinNote',!options.mapped?'Areas off':!frame.valid?'Gaze unavailable':!visit?'No current visit':
   !fixation?'No current fixation':outside>0?fmt(outside)+' outside visit':(selected?'Selected':'Current')+' fixation #'+fixation.id);
  set('gzVisit',inspection?fmt(inspection.visit.durationSeconds):options.mapped?elapsed(visit,instant):'Free gaze');
  if(inspection){
   const n=inspection.fixes.length;
   set('gzVisitNote',n+' fixation'+(n===1?'':'s'));
  }else if(options.mapped){
   const history=study.visitHistory(instant),latest=history.at(-1);
   set('gzVisitNote',latest?.active?latest.fixations+' fixation'+(latest.fixations===1?'':'s'):history.length+' in replay');
   if(log.hidden){set('gzCount',String(history.length));updateTotals(instant,frame.area)}
   else updateVisits(history);
  }else set('gzVisitNote','Enable scripted areas');
  set('gzTime',fmt(instant));
  scrub.value=instant;
  scrub.setAttribute('aria-valuetext',fmt(instant)+' · '+areaLabel(gaze));
  $('gzTrack').style.setProperty('--at',instant/duration*100+'%');
  trace(study);
  const active=state.chapter===7?7:closure?6:blink?1:
   ({'Road ahead':0,'Rearview mirror':2,'Left mirror':3,'Right mirror':4,'Instruments':5})[frame.area];
  jumps.forEach((b,i)=>{
   if(b.getAttribute('aria-current')!==String(i===active))b.setAttribute('aria-current',i===active);
  });
 }
 function reset(){
  seek(0);setRate(1);scene.reset();panes.restore();analytics(true);
  filter.value='';showHistory(false);
  Object.assign(options,defaults);updateOptions();pop();
 }
 return {tick,key,reset,csv:()=>study.csv(options.mapped),
  enter(at,params){
   options.mapped=defaults.mapped;
   filter.value='';showHistory(false);
   if(at!=null&&at!==''&&Number.isFinite(+at))seek(+at);
   else play(false);
   if(params?.has('visit')){
    showHistory(true);
    updateVisits(study.visitHistory(t));
    inspectVisit(Number(params.get('visit')),params.has('fixation')?Number(params.get('fixation')):null);
   }
   updateOptions();layout.observe($('gzTrace'));
   historyLayout.observe(log);historyLayout.observe($('gzHistory'));scene.enter();
  },
  exit(){closeInspection();play(false);pop();expand(false);layout.disconnect();historyLayout.disconnect();scene.exit()}
 };
}
