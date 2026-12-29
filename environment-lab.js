import {cameraPair,lens} from './camera-lab.js';
import {assessSet} from './visibility.js';
import {renderFeeds} from './lab-feeds.js';
import {authority,modes} from './interaction-study.js';
import {interactionMotion} from './interaction-pose.js';
import {chapters} from './motion.js';
import {mountResults} from './environment-results.js';
import {scenarioCSV} from './environment-analysis.js';
import {difference,distanceAt,freshScenario,initialEnvironment,lightingPreset,pairAt} from './environment-clock.js';
import {conditionButtons,conditionLabel,conditionName,conditions,conditionPatch,markCondition} from './environment-weather.js';
import {icon} from './icons.js';
import {FPS,FRAMES,maxTraceBytes,syntheticTrace,missingWeatherTrace,originalWeatherLabel,captureAt,editAt,decodeTrace,encodeTrace} from './environment-study.js';
import {cabinPreview} from './environment-light.js';
import {drawRoad} from './environment-road.js';
import {bodyViews} from './environment-views.js';
import {createContinuousRun,driveFromQuery,driveTargets,driveSchema,driveJSON,parseDrive} from './continuous-run.js';
import {analyzeDrive} from './continuous-analysis.js';
import {defaultStart,latestStart,maxDuration,windTravel} from './weather-sequence.js';
import {stamp} from './weather-session.js';

const periods=['Day','Dawn','Dusk','Night'];
const outdoor=[
 ['azimuth','Sun bearing',0,360],['altitude','Altitude',-90,90],
 ['cloud','Cloud'],['glare','Glare'],['rain','Rain'],['fog','Fog'],['snow','Snow'],['wind','Wind']
];
const cabin=[['interior','Interior light'],['dash','Dashboard']];
const comparison=[['period','Lighting'],...outdoor,['lamps','Exterior lamps'],...cabin,['shirt','Shirt'],['visor','Sun visor']];
function reading(settings,key){
 const value=settings?.[key];
 if(value==null)return 'not recorded';
 if(typeof value==='boolean')return value?'On':'Off';
 if(typeof value==='number')return value+(['azimuth','altitude'].includes(key)?'°':'%');
 return value;
}
const names=['L eye','R eye','L palm','R palm','L instep','R instep'];
const status={visible:'Clear',outside:'Outside',blocked:'Blocked',invalid:'Invalid',unknown:'Unknown'};
const sec=t=>t==null?'not recorded':t.toFixed(3)+' s';
const id=k=>'env'+k[0].toUpperCase()+k.slice(1);
const options=items=>items.map(x=>`<option>${x}</option>`).join('');
const tag=(index,title)=>`<h2><span>0${index}</span>${title}</h2>`;
function range([key,name,min=0,max=100]){
 return `<label class="enRange"><span>${name}</span><input id="${id(key)}" type="range" min="${min}" max="${max}" step="any" aria-label="${name}"><output></output></label>`;
}
const sides=['A','B'];
const roadWidth=1160;
function feed(i,rigs){
 const side=sides[i],kind='Scenario '+side;
 return `<section class="enFeed labCard" data-side="${side}" aria-label="${kind} view">
 <div class="enHead">
 <button data-edit="${side}" aria-label="Edit ${kind}">${kind}</button>
 <select id="envLight${side}" aria-label="${kind} lighting">${options(periods)}</select>
 <select id="envWeather${side}" aria-label="${kind} weather"><option value="Custom" disabled hidden>Custom</option>${options(conditions)}</select>
 <select id="envLens${i}" aria-label="${kind} camera">${rigs.map(r=>`<option value="${r.id}">${r.name}</option>`).join('')}</select>
 </div>
 <div class="enFlags"><b hidden>Baseline</b><span hidden></span></div>
 <canvas class="enRoad" width="${roadWidth}" height="210" aria-label="${kind} exterior illustration"></canvas>
 <div class="enCab"><canvas id="${i?'envRight':'envLeft'}" aria-label="${kind} RGB preview" width="800" height="450"></canvas></div>
 <div class="enCaption"><span class="enFov"></span><span class="enSky"></span><span class="enPoints"></span></div>
 </section>`;
}
function layout(rigs){
 return `<div id="environmentLab">
 <div class="labIntro"><div><h1>Environment &amp; scenario</h1>
 <p id="envIntro"></p>
 <div class="enDriveSwitch" role="group" aria-label="Drive type">
 <button id="envScripted">38 s replay</button><button id="envContinuous">Continuous drive</button>
 </div></div>
 <div class="labActions">
 <input id="envImport" type="file" accept=".json,application/json" hidden>
 <div class="enFileBox">
 <button id="envFiles" aria-expanded="false" aria-controls="envActions">Scenario files ${icon('down')}</button>
 <div id="envActions">
 <button id="envReset">${icon('reset')}<span></span></button>
 <button id="envLoad">${icon('upload')}<span id="envLoadText"></span><span data-editor></span></button>
 <button id="envExport" title="Save replay settings and original source as JSON">${icon('save')}<span id="envSaveText"></span><span data-editor></span></button>
 <button id="envCsv" title="Export the full scripted drive for analysis at 30 Hz">${icon('save')}<span id="envCsvText"></span></button>
 </div></div>
 <button id="envCompare">${icon('compareData')}<span></span></button>
 <button id="envOrbit" class="primary" title="Show the selected scenario in the main 3D viewer at this frame">${icon('spin')}<span data-editor></span><span id="envOrbitText"></span></button></div></div>
 <div id="envNotice" role="status" hidden></div>
 <div class="enPlan labCard" hidden>
 <label>Duration<select id="envDuration">${Array.from({length:maxDuration/60},(_,i)=>`<option value="${i+1}">${i+1} min</option>`).join('')}</select></label>
 <label>Weather<select id="envTarget">${options(driveTargets)}</select></label>
 <label>Start after (s)<input id="envAfter" type="number" min="0" step="1" required></label>
 <label>Driver response<select id="envResponse"><option value="modeled">Modeled</option><option value="fixed">Weather only</option></select></label>
 </div>
 <div class="enStrategy">
 <div class="enModes" role="group" aria-label="Comparison mode">
 <button id="envExplore" title="Compare without a baseline">Explore</button>
 <button id="envBaselineMode">With baseline</button>
 </div>
 <label class="enBase" hidden>Baseline<select id="envBaseline"><option value="A">Scenario A</option><option value="B">Scenario B</option></select></label>
 <span id="envRule"></span>
 <label class="enLink"><span></span><select id="envReference" aria-label="Link scenario conditions">
 <option value="independent">Edit separately</option><option value="match">Match A</option>
 <optgroup label="Change lighting only"><option value="auto">Auto</option>${options(periods)}</optgroup>
 <optgroup label="Change weather only">${options(conditions)}</optgroup></select></label>
 </div>
 <div class="enTransport labCard">
 <button id="envPlay" class="primary" aria-label="Play scenario">${icon('play')}</button>
 <output id="envStamp"></output>
 <div class="enRail"><input id="envScrub" type="range" min="0" max="${FRAMES-1}" step="1" aria-label="Capture frame"><div></div></div>
 <span class="enDuration">38 s</span>
 <button id="envOnset" title="Seek to two seconds before the change" hidden>${icon('time')} <span></span></button>
 <select id="envChapter" aria-label="Jump to chapter">${options(chapters.map(c=>c[0]))}</select>
 <span class="enSteps"><button id="env119"></button><button id="env120"></button></span>
 <button id="envTop" aria-label="Show camera previews" title="Show camera previews">${icon('toTop')}</button>
 </div>
 <div class="enWorkspace">
 <div class="enView">
 <div class="enPair">${[0,1].map(i=>feed(i,rigs)).join('')}</div>
 <div id="envPace" hidden>
 <div><span>Simulated speed</span><strong id="envDriveSpeed"></strong></div>
 <div><span>Matched dry drive</span><strong id="envDrySpeed"></strong></div>
 <div><span>Difference</span><strong id="envLiveDelta"></strong></div>
 </div>
 <details class="enCompare labCard">
 <summary><span id="envDifference"></span><span id="envLensNote"></span></summary>
 <table aria-label="Current replay settings by scenario">
 <thead><tr><th>Setting</th><th>Scenario A</th><th>Scenario B</th><th id="envDelta"></th></tr></thead>
 <tbody>${comparison.map(([key,label])=>`<tr data-compare="${key}"><th scope="row">${label}</th><td></td><td></td><td></td></tr>`).join('')}</tbody>
 </table>
 <p>Replay settings at this frame. A change in percentage points (pp) describes a visual setting. Sun bearing uses the shortest turn.</p>
 </details>
 <details class="enEvidence">
 <summary class="enInfo"><span id="envSource"></span><span id="envOriginal"></span><span id="envEvent"></span><span id="envArrival"></span><b>Source details</b></summary>
 <div class="labCard"><table aria-label="Original and replay settings">
 <thead><tr><th>Setting</th><th>Original</th><th>Replay</th></tr></thead>
 <tbody>${comparison.map(([key,label])=>`<tr data-setting="${key}"><th scope="row">${label}</th><td></td><td></td></tr>`).join('')}</tbody>
 </table><div><div id="envJumps">First change </div><p id="envProvenance"></p><p id="envContents"></p>
 <p>The original column shows only supplied values. Edits affect the replay until its next event.</p>
 <button id="envMissing">Try missing weather</button></div></div>
 </details>
 </div>
 <div class="enPanels">
 <section class="labCard enOutdoor">
 ${tag(1,'Environment <small>Editing <span data-editor></span> · <b id="envPeriod"></b></small>')}
 <button id="envAdjust" class="enDisclosure" aria-controls="envFine" aria-expanded="false">${icon('weather')} Weather &amp; lighting ${icon('down')}</button>
 <div id="envFine">
 <div class="enPeriods">${periods.map(p=>`<button data-period="${p}">${p}</button>`).join('')}</div>
 ${conditionButtons()}
 <div class="enLevels">${outdoor.map(range).join('')}</div>
 <label class="enField">Exterior lamps<input id="envLamps" type="checkbox"></label>
 <p>Edits change the replay from this frame until the next event.</p></div>
 </section>
 <section class="labCard enInside">
 ${tag(2,'Cabin <small>Editing <span data-editor></span></small>')}
 <button id="envCabin" class="enDisclosure" aria-controls="envTrim" aria-expanded="false">${icon('seat')} Cabin &amp; camera ${icon('down')}</button>
 <div id="envTrim">
 ${cabin.map(range).join('')}
 <label class="enField">Shirt<select id="envShirt">${options(['Rust','Slate','Ivory'])}</select></label>
 <label class="enField">Lower sun visor<input type="checkbox" id="envVisor"></label>
 <div id="envLux" class="enField">Measured illuminance<b></b></div>
 <details><summary>Camera geometry &amp; sightlines</summary>
 <p>These readings and the analysis CSV use the selected mounted camera. Rotating a body view leaves that camera in place. Matching lens positions and settings are grouped in Camera view.</p>
 <div id="envGeometry"><table><thead><tr><th>Point</th><th>Scenario A</th><th>Scenario B</th></tr></thead>
 <tbody>${names.map(n=>`<tr><th>${n}</th><td></td><td></td></tr>`).join('')}</tbody></table>
 <div></div><div></div></div>
 <button id="envEditCamera">Edit in Camera coverage</button></details></div>
 </section>
 <section class="labCard enSystem">
 ${tag(3,'Behaviour &amp; system <small>Shared</small>')}
 <div id="envModel">
 <label class="enField"><span id="envCommand">Scripted mode</span><select id="envMode">${options(modes)}</select></label>
 ${['Steering','Pedals','Gaze','Head','Speed'].map(key=>`<div class="enField">${key}<b id="en${key}"></b></div>`).join('')}
 </div>
 <div id="envDriveNote" hidden><b id="envPhase"></b><p></p></div>
 <p id="envFixedNote">This replay keeps driving behaviour fixed. Choose Continuous drive for a modeled weather response.</p>
 <p id="envActual">Measured pose, gaze and commands · not recorded</p>
 </section>
 </div>
 </div>
 <div class="labNote">RGB illustration only. Clear points count geometric sightlines. Only the visor adds an obstruction. Other tools keep their original lighting. No detection rates or infrared performance are estimated.</div>
 <details class="enDriveGuide labCard" hidden><summary>Continuous drive method</summary>
 <p>Scheduled weather lasts 45 seconds with a four-second fade at each end. Surprise uses a repeatable sequence. Steady holds your selected weather throughout. Lighting and cabin settings apply to the whole drive.</p>
 <p>The modeled driver responds to rain, snow, fog or wind using a preset speed reduction. In rain, the driver eases off the accelerator after 1.1 seconds and reaches a 10 km/h reduction over the next 10.4 seconds. Speed recovers gradually after the rain ends. Steering corrections and glance durations also change. The brake stays released. Weather only keeps the dry driving pattern.</p>
 <p>The dry drive shares the same clock, cruise variation, lighting, command mode and planned glances. Compare data samples both drives every 0.2 seconds. Values are illustrative and do not predict a real driver’s reactions.</p>
 <p>Save the setup as JSON to restore timing, weather, lighting, cabin and mode. Camera selection stays in this tab. The analysis CSV includes the current camera geometry and simulated output for the full duration, even if playback is paused.</p></details>
 <details class="enGuide labCard"><summary>Scenario settings &amp; replay method</summary>
 <p>Save JSON to reopen the weather and cabin timeline. Analysis CSV samples the entire 38-second script at 30 Hz with the current camera and control mode, including frames you have not played. These are simulated values. Keep the JSON with the CSV for source details.</p>
 <p>Use the capture frame at 30 Hz to select the latest event. Camera arrival is separate. To try the lighting change at 4 s, download the synthetic example below and import it. In that file, F119 arrives after F120.</p>
 <p>Sun bearing is clockwise from straight ahead. Wind moves clouds and precipitation. Fog reduces distant contrast. The road uses distance from scripted speed. Cabin lighting is illustrative and independent of supplied lux readings. Use the same lens to isolate one change.</p>
 <div class="enPairGuide"><p>Explore shows both scenarios equally. With baseline adds the difference from the chosen scenario. Both timelines stay editable and keep moving. Each edit lasts until the next event on that side.</p>
 <p>Edit separately keeps two separate replays. A preview link temporarily shows the other side as a copy of the selected scenario. Match copies all settings. Auto changes only lighting, pairing night with day and other times with night. A weather or lighting preset replaces just that part. Choose Edit separately to restore both replays.</p>
 <p>Import, export and 360° follow the selected editor. Export each scenario separately to save both.</p></div>
 <p>Export preserves the source, replay edits, supplied light readings and arrival times. Earlier files with overwritten weather show a gap until the next intact observation. JSON stores the environment alone. Lens codes such as A1 refer to Camera coverage setups. Viewer lenses appear when coverage is active in 3D. The scripted mode is shared with Interaction.</p>
 <button id="envViews">${icon('split')} Side-by-side preview</button>
 <button id="envExample">${icon('save')} Synthetic example</button>
 </details></div>`;
}

function setRange(input,n){
 input.value=n;
 input.style.setProperty('--fill',100*(n-input.min)/(input.max-input.min)+'%');
}
function configure(stage,memory,viewer){
 stage.belt.visible=stage.seat.visible=true;stage.camModel.setVisibility(0);stage.updateSeat();
 const {state}=authority('Manual',0);
 stage.wheel.setSteer(stage.driver.pose(state).steer);stage.pedals.setPose(state);
 const labels={wheel:'Upper body',face:'Face',feet:'Footwell'};
 return Object.entries(cameraPair(memory,viewer)).flatMap(([key,setup])=>setup.lenses.map((cfg,j)=>({
  id:key+(j+1),name:`${key}${j+1} · ${labels[cfg.aim]}`,...lens(cfg,stage)
 })));
}
export function mountEnvironment(host,{stage,memory,params,download,open,getSensors,showOrbit}){
 const data=memory.environment??=initialEnvironment();
 const drive=memory.continuous??={enabled:false,elapsed:0,run:null};
 const interaction=memory.interaction??={mode:modes[0],t:0};
 const motion=interactionMotion();
 const rigs=configure(stage,memory,getSensors());
 const preview=cabinPreview(stage);
 host.innerHTML=layout(rigs);
 const $=s=>host.querySelector(s),get=key=>$('#'+id(key));
 const lab=$('#environmentLab'),toggle=get('compare');
 const cards=[...host.querySelectorAll('.enFeed')],feeds=cards.map(c=>c.querySelector('.enCab canvas'));
 const play=get('play'),scrub=get('scrub'),chapter=get('chapter'),reference=get('reference');
 const handIndex=chapters.findIndex(c=>c[2]==='hand');
 const file=get('import'),notice=get('notice'),mode=get('mode');
 const sliders=[...outdoor,...cabin].map(([k])=>[k,get(k)]);
 const choices=[get('lens0'),get('lens1')];
 const buttons=[...host.querySelectorAll('[data-period]')];
 const geometry=[...host.querySelectorAll('#envGeometry>div')];
 const points=[...host.querySelectorAll('#envGeometry tbody tr')];
 const readings=[...host.querySelectorAll('.enEvidence tbody tr')];
 const rows=[...host.querySelectorAll('[data-compare]')];
 const editors=[...host.querySelectorAll('[data-editor]')];
 const baseline=get('baseline'),explore=get('explore'),compare=get('baselineMode');
 const files=get('files'),actions=get('actions'),steps=$('.enSteps');
 const duration=get('duration'),target=get('target'),after=get('after'),response=get('response');
 function fileMenu(show){
  files.setAttribute('aria-expanded',show);
  actions.hidden=!show&&!data.comparing;
 }
 files.onclick=()=>fileMenu(actions.hidden);
 $('.enFileBox').onfocusout=e=>{if(!e.currentTarget.contains(e.relatedTarget))fileMenu(false)};
 actions.addEventListener('click',e=>{
  if(data.comparing||!e.target.closest('button'))return;
  fileMenu(false);files.focus({preventScroll:true});
 });
 function dismiss(e){if(!e.target.closest('.enFileBox'))fileMenu(false)}
 function escape(e){
  if(e.key!=='Escape'||actions.hidden||data.comparing)return;
  e.preventDefault();e.stopPropagation();fileMenu(false);files.focus();
 }
 document.addEventListener('pointerdown',dismiss);
 document.addEventListener('keydown',escape,true);
 const fields=sides.map(side=>({
  edit:$('#environmentLab [data-edit="'+side+'"]'),light:get('light'+side),weather:get('weather'+side)
 }));
 let lastPair;
 let playing=false,dirty=true,start,token=0,previousEvent,previousOriginal;
 const observer=bodyViews({lab,stage,memory,params,cards,choices,rigs,invalidate:()=>{dirty=true}});
 let resumeDrive=false,driveRate=1;
 mode.value=interaction.mode;
 if(params.get('compare')==='views'||sides.includes(params.get('baseline'))||sides.includes(params.get('edit')))data.comparing=true;
 if(sides.includes(params.get('baseline')))data.baseline=data.preferred=sides.indexOf(params.get('baseline'));
 if(sides.includes(params.get('edit')))data.active=sides.indexOf(params.get('edit'));
 function beginExample(){
  const {traces,active,frame,link,baseline,preferred,lenses,comparing}=data;
  data.beforeExample??={traces:traces.slice(),active,frame,link,baseline,preferred,comparing,lenses:lenses.slice()};
  data.trace=missingWeatherTrace();data.frame=119;data.link='independent';
 }
 if(params.get('example')==='missing')beginExample();
 if(params.has('frame')&&Number.isInteger(+params.get('frame')))data.frame=Math.max(0,Math.min(FRAMES-1,+params.get('frame')));
 if(params.get('drive')==='continuous'){
  Object.assign(drive,driveFromQuery(params),{enabled:true});data.comparing=false;
 }else if(params.has('frame')||params.get('example')==='missing'||params.get('compare')==='views'){
  drive.enabled=false;
 }else if(memory.incomingDrive){
  const {config,elapsed}=memory.incomingDrive;
  Object.assign(drive,{enabled:true,run:createContinuousRun(config),elapsed});data.comparing=false;
  resumeDrive=memory.incomingDrive.playing;driveRate=memory.incomingDrive.rate;
 }
 delete memory.incomingDrive;
 function message(s,error=false){
  notice.textContent=s;notice.hidden=!s;notice.classList.toggle('error',error);
 }
 function pause(){
  playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play scenario');
 }
 function seek(frame){
  pause();data.frame=frame;dirty=true;
 }
 function markers(){
  const {trace}=data;
  previousEvent=lastPair=null;
  for(const [i,el] of choices.entries())el.value=data.lenses[i];
  const rail=$('.enRail div');
  rail.replaceChildren();
  scrub.max=drive.enabled?drive.run.duration:FRAMES-1;
  scrub.step=drive.enabled?0.1:1;
  scrub.setAttribute('aria-label',drive.enabled?'Drive elapsed seconds':'Capture frame');
  $('.enDuration').textContent=drive.enabled?stamp(drive.run.duration):'38 s';
  if(drive.enabled){
   for(const event of drive.run.events){
    const band=document.createElement('i');
    band.style.left=100*event.start/drive.run.duration+'%';
    band.style.width=100*(event.end-event.start)/drive.run.duration+'%';
    band.title=event.name+' · '+stamp(event.start)+' – '+stamp(event.end);
    rail.append(band);
   }
   return;
  }
  for(const {frame,time,settings} of trace.events){
   if(!frame)continue;
   const mark=document.createElement('i');
   mark.style.left=100*frame/(FRAMES-1)+'%';
   mark.title=sec(time)+' · '+settings.period;
   rail.append(mark);
  }
  const observations=(trace.sourceWeather??trace.events).filter(row=>row.settings);
  const firstWeather=observations.find(row=>originalWeatherLabel(row)!=='not recorded');
  get('provenance').textContent=trace.source+' · '+trace.provenance;
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  get('contents').textContent=[count(observations.length,'source observation'),
   count(trace.events.length,'replay event'),trace.schema].join(' · ');
  get('missing').textContent=data.beforeExample?'Restore my scenarios':'Try missing weather';
  // Keep the first observation reachable even under a continuous override.
  const transition=firstWeather?.frame>0?firstWeather:
   trace.events.find((e,i)=>i&&e.settings.period!==trace.events[i-1].settings.period)??trace.events[1]??trace.sourceWeather?.[1];
  get('jumps').hidden=data.comparing||!transition;
  for(const [i,btn] of [get('119'),get('120')].entries()){
   btn.hidden=!transition;
   if(!transition)continue;
   const n=transition.frame-1+i;
   btn.textContent='F'+n;btn.title=(i?'At transition':'Before transition')+' · '+sec(n/FPS);
   btn.onclick=()=>{seek(n);if(!data.comparing){$('.enEvidence').open=false;host.scrollTop=0}};
  }
 }
 const disclosures=[get('adjust'),get('cabin')];
 function showDetails(){
  for(const button of disclosures){
   button.hidden=data.comparing;
   const content=$('#'+button.getAttribute('aria-controls'));
   content.hidden=!data.comparing&&button.getAttribute('aria-expanded')==='false';
  }
 }
 for(const button of disclosures)button.onclick=()=>{
  button.setAttribute('aria-expanded',button.getAttribute('aria-expanded')!=='true');
  showDetails();
 };
 function updateProgram(){
  const {run,enabled}=drive;
  const scheduled=enabled&&run.name!=='Steady';
  lab.classList.toggle('enContinuous',enabled);
  $('.enDriveSwitch').hidden=data.comparing;
  get('intro').hidden=!data.comparing;
  get('continuous').setAttribute('aria-pressed',enabled);
  get('scripted').setAttribute('aria-pressed',!enabled);
  for(const selector of ['.enPlan','#envPace','#envDriveNote','.enDriveGuide'])$(selector).hidden=!enabled;
  for(const selector of ['.enEvidence','#envChapter','.enGuide'])$(selector).hidden=enabled;
  get('fixedNote').hidden=enabled||data.comparing;
  get('command').textContent=enabled?'Control mode':'Scripted mode';
  get('onset').hidden=!scheduled;
  get('top').hidden=enabled&&scheduled;
  for(const side of fields)side.weather.hidden=scheduled;
  $('.weatherChoices').hidden=scheduled;
  for(const k of ['rain','wind','cloud','snow','fog'])get(k).closest('label').hidden=scheduled;
  $('#envFine p').textContent=enabled?'Settings apply to the entire drive.':'Edits change the replay from this frame until the next event.';
  get('export').title=enabled?'Save continuous drive setup as JSON':'Save replay settings and original source as JSON';
  get('csv').title=enabled?'Export the full continuous drive at 5 Hz':'Export the full scripted drive at 30 Hz';
  if(!enabled)return;
  const {config}=run;
  duration.value=run.duration/60;target.value=config.target;response.value=config.response;
  after.max=latestStart(run.duration);after.value=config.start;
  after.parentElement.hidden=!scheduled||target.value==='Surprise';
  $('#envOnset span').textContent=target.value==='Surprise'?'Next change':'Preview '+target.value.toLowerCase()+' · '+stamp(config.start);
  $('#envReset span').textContent='Reset drive';
  get('reset').title='Reset to a 10-minute drive with rain at 05:00';
  get('saveText').textContent='Save drive JSON';
  get('loadText').textContent='Open scenario JSON';
  $('.enSystem small').textContent='Simulated';
  $('#envLux b').textContent='not recorded';
  const timing=target.value==='Surprise'?'Intermittent weather. ':scheduled?
    target.value+' from '+stamp(config.start)+' to '+stamp(config.start+45)+'. ':'Steady weather. ';
  const effect=config.response==='fixed'?'The Weather only setting keeps the dry speed profile.':
   target.value==='Cloudy'||target.value==='Steady'&&run.vehicle(0).response===0?'This setting leaves speed unchanged.':
   scheduled?'The model reduces throttle to slow down and restores cruise speed as conditions clear.':'The model adjusts cruise speed for the selected weather.';
  $('#envDriveNote p').textContent=timing+effect;
  controls(config.settings);
  setFeed(data.active,config.settings,false);
 }
 function switchDrive(enabled,run=drive.run,elapsed=drive.elapsed){
  pause();token++;message('');
  if(enabled){
   drive.run=run??createContinuousRun({settings:captureAt(data.trace,data.frame).event.settings});
   drive.elapsed=Math.min(elapsed,drive.run.duration);
   data.comparing=false;
  }
  drive.enabled=enabled;
  setView();markers();
 }
 get('continuous').onclick=()=>{if(!drive.enabled)switchDrive(true)};
 get('scripted').onclick=()=>{if(drive.enabled)switchDrive(false)};
 function program(patch,elapsed=drive.elapsed){
  switchDrive(true,createContinuousRun({...drive.run.config,...patch}),elapsed);
 }
 duration.onchange=()=>{
  const seconds=Number(duration.value)*60;
  program({duration:seconds,start:defaultStart(seconds)},0);
 };
 target.onchange=()=>program({target:target.value});
 response.onchange=()=>program({response:response.value});
 after.onchange=()=>{
  if(!after.validity.valid){
   after.value=drive.run.config.start;
   message('Enter 0–'+after.max+' whole seconds to leave room for the 45-second event.',true);
   return;
  }
  program({start:after.valueAsNumber});
 };
 function seekDrive(t){
  pause();drive.elapsed=t;dirty=true;
 }
 get('onset').onclick=()=>{
  const next=drive.run.events.find(e=>e.start>drive.elapsed+2)??drive.run.events[0];
  if(next)seekDrive(Math.max(0,next.start-2));
 };
 function setView(){
  const {comparing,active}=data;
  lab.classList.toggle('enSingle',!comparing);
  showDetails();
  fileMenu(false);
  files.hidden=comparing;
  if(comparing)get('top').before(steps);
  else get('jumps').append(steps);
  get('jumps').hidden=comparing||get('119').hidden;
  get('views').hidden=comparing;
  toggle.title=comparing?'Return to a single scenario':'Compare driving data with a baseline';
  toggle.querySelector('span').textContent=comparing?'Single view':'Compare data';
  get('intro').textContent=comparing?'Two scenarios share the same frame, driver and controls.':'Single scenario · 38-second scripted drive';
  get('reset').querySelector('span').textContent=comparing?'Reset':'New scenario';
  get('reset').title=comparing?'Reset both scenarios':'Start a clear daytime scenario at frame zero';
  get('loadText').textContent=comparing?'Import':'Open replay JSON';
  get('saveText').textContent=comparing?'Save':'Save replay JSON';
  get('csvText').textContent=comparing?'Analysis CSV':'Export analysis CSV';
  get('orbitText').textContent=comparing?'in 360°':'360° view';
  for(const node of editors)node.hidden=!comparing;
  for(const selector of ['.enStrategy','.enCompare','.enPairGuide','.enInside small','.enOutdoor small'])$(selector).hidden=!comparing;
  $('.enSystem small').textContent=comparing?'Shared':'Scripted';

  for(const [i,card] of cards.entries()){
   const visible=comparing||active===i;
   card.hidden=geometry[i].hidden=!visible;
   fields[i].edit.hidden=!comparing;
   const name=comparing?'Scenario '+sides[i]:'Driver';
   card.setAttribute('aria-label',name+' view');
   for(const [el,label] of [[fields[i].light,'lighting'],[fields[i].weather,'weather'],[choices[i],'camera']])
    el.setAttribute('aria-label',name+' '+label);
   for(const el of [card.querySelector('.enRoad'),feeds[i]])el.setAttribute('aria-label',name+(el===feeds[i]?' RGB preview':' exterior illustration'));
   const heading=$('#envGeometry thead tr').cells[i+1];
   heading.textContent=comparing?'Scenario '+sides[i]:'Sightline';
   heading.hidden=!visible;
   for(const row of points)row.cells[i+1].hidden=!visible;
  }
  updateProgram();observer.update(data);refreshPair();
 }
 function visualPair(enabled){
  data.comparing=enabled;
  if(!enabled)data.link='independent';
  $('.enGuide').open=false;
  host.scrollTop=0;message('');setView();
 }
 get('views').onclick=()=>visualPair(true);
 const activeRig=()=>rigs.find(r=>r.id===data.lenses[data.active]);
 const results=mountResults(host,{memory,download,back(pinned){
  lab.hidden=false;host.scrollTop=0;dirty=true;
  message(pinned?'Baseline saved in this tab. Start a new scenario or change the current one.':'');
  toggle.focus({preventScroll:true});
 }});
 toggle.onclick=()=>{
  if(data.comparing)return visualPair(false);
  pause();token++;message('');
  try{
   results.open(data.trace,interaction.mode,activeRig(),drive.enabled?drive.run:null);
   lab.hidden=true;
  }catch(e){message('Unable to compare this scenario. '+e.message,true)}
 };
 function setFeed(i,sky,linked){
  const {light,weather}=fields[i];
  light.value=sky.period;
  weather.options[0].textContent=conditionLabel(sky);
  weather.value=conditionName(sky);
  light.disabled=weather.disabled=linked;
 }
 function updatePair(settings){
  const {active,baseline:base,preferred,link}=data;
  const linked=link!=='independent',neutral=base==null;
  const selected=sides[active],other=sides[1-active];
  const direction=neutral?'':sides[1-base]+' − '+sides[base];
  explore.setAttribute('aria-pressed',neutral);
  compare.setAttribute('aria-pressed',!neutral);
  baseline.parentElement.hidden=neutral;
  baseline.value=sides[preferred];
  get('rule').textContent=neutral?'No baseline':sides[1-base]+' compared with '+sides[base];
  for(const node of editors)node.textContent=selected;
  for(const [i,{edit}] of fields.entries()){
   const sky=settings[i],follows=linked&&i!==active;
   edit.setAttribute('aria-pressed',i===active);
   const action=follows?'Restore and edit':'Edit';
   edit.title=action+' scenario '+sides[i];
   edit.setAttribute('aria-label',edit.title);
   edit.textContent=(follows?'Restore ':i===active?'Editing ':'Edit ')+sides[i];
   setFeed(i,sky,follows);
   const flags=cards[i].querySelector('.enFlags');
   flags.firstChild.hidden=i!==base;
   flags.lastChild.hidden=!follows;
   flags.lastChild.textContent='Linked to '+selected;
  }
  $('.enLink span').textContent=linked?other+' follows '+selected:'Conditions';
  reference.querySelector('[value=match]').textContent='Match '+selected;
  reference.querySelector('[value=auto]').textContent=settings[active].period==='Night'?'Auto · Day':'Auto · Night';
  reference.value=link;
  reference.title=linked?'Temporary preview. Choose Edit separately to restore '+other+'.':'Optionally preview '+other+' using '+selected+' as the source.';
  let count=0;
  const highlights=new Map();
  get('delta').hidden=neutral;
  get('delta').textContent=direction;
  for(const row of rows){
   const key=row.dataset.compare;
   const value=difference(key,settings,base);
   const changed=settings[0][key]!==settings[1][key]&&!(key==='azimuth'&&Math.abs(settings[0][key]-settings[1][key])===360);
   row.classList.toggle('differs',changed);
   row.cells[1].textContent=reading(settings[0],key);
   row.cells[2].textContent=reading(settings[1],key);
   row.cells[3].hidden=neutral;
   row.cells[3].textContent=value;
   if(changed){
    count++;
    if(!neutral)highlights.set(key,row.cells[0].textContent+' '+value);
   }
  }
  const summary=count===0?'Same settings':count===1?'1 setting differs':count+' settings differ';
  const focus=['rain','snow','fog','wind','glare','interior','altitude','cloud','dash','azimuth'].find(key=>highlights.has(key));
  get('difference').textContent=[direction,summary,highlights.get(focus)].filter(Boolean).join(' · ');
  get('lensNote').textContent=data.lenses[0]===data.lenses[1]?'Same camera':'Different cameras';
  get('lensNote').classList.toggle('unmatched',data.lenses[0]!==data.lenses[1]);
 }
 function refreshPair(){lastPair=null;dirty=true}
 function editSide(index){
  if(data.active===index)return;
  token++;message('');
  data.link='independent';data.active=index;
  markers();dirty=true;
 }
 fields.forEach(({edit,light,weather},i)=>{
  edit.onclick=()=>editSide(i);
  light.onchange=()=>{editSide(i);change(lightingPreset(light.value))};
  weather.onchange=()=>{editSide(i);change(conditionPatch(weather.value))};
 });
 explore.onclick=()=>{data.baseline=null;refreshPair()};
 compare.onclick=()=>{data.baseline=data.preferred;refreshPair()};
 baseline.onchange=()=>{data.baseline=data.preferred=baseline.selectedIndex;refreshPair()};
 function change(patch){
  if(drive.enabled)return program({settings:{...drive.run.settings,...patch}});
  pause();message('');token++;
  const before=data.trace;
  data.trace=editAt(before,data.frame,patch);
  if(before.schema!==data.trace.schema||before.events.length!==data.trace.events.length||patch.period)markers();
  dirty=true;
 }
 function controls(settings){
  markCondition(host,settings);
  for(const button of buttons)button.setAttribute('aria-pressed',button.dataset.period===settings.period);
  for(const [key,input] of sliders){
   const n=settings[key];
   setRange(input,n);
   input.nextElementSibling.textContent=Math.round(n*10)/10+(['azimuth','altitude'].includes(key)?'°':'%');
  }
  get('shirt').value=settings.shirt;
  for(const k of ['visor','lamps'])get(k).checked=settings[k];
  get('period').textContent=settings.period;
 }
 for(const b of buttons)b.onclick=()=>change(lightingPreset(b.dataset.period));
 for(const b of host.querySelectorAll('[data-condition]'))b.onclick=()=>change(conditionPatch(b.dataset.condition));
 for(const [key,input] of sliders)input.oninput=()=>change({[key]:Math.round(input.valueAsNumber)});
 for(const key of ['visor','lamps'])get(key).onchange=e=>change({[key]:e.target.checked});
 get('shirt').onchange=e=>change({shirt:e.target.value});
 choices.forEach((el,i)=>{
  if(!rigs.some(rig=>rig.id===data.lenses[i]))data.lenses[i]=rigs[0].id;
  el.value=data.lenses[i];
  el.onchange=()=>{data.lenses[i]=el.value;refreshPair()};
 });
 get('top').onclick=()=>{host.scrollTop=0};
 get('orbit').onclick=()=>showOrbit(data.frame,playing,drive.enabled?{config:drive.run.config,elapsed:drive.elapsed}:null);
 reference.onchange=()=>{data.link=reference.value;refreshPair()};
 mode.onchange=()=>{interaction.mode=mode.value;dirty=true};
 get('editCamera').onclick=()=>open('cameras',new URLSearchParams({time:data.frame/FPS}));
 play.onclick=()=>{
  if(playing)return pause();
  if(drive.enabled){
   if(drive.elapsed>=drive.run.duration)drive.elapsed=0;
   start=performance.now()-drive.elapsed*1000/driveRate;
  }else{
   if(data.frame>=FRAMES-1)data.frame=0;
   start=performance.now()-data.frame*1000/FPS;
  }
  playing=true;play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause scenario');dirty=true;
 };
 scrub.oninput=()=>drive.enabled?seekDrive(scrub.valueAsNumber):seek(scrub.valueAsNumber);
 chapter.onchange=()=>seek(Math.round(chapters[chapter.selectedIndex][1]*FPS));
 get('missing').onclick=()=>{
  token++;message('');
  if(data.beforeExample){
   Object.assign(data,data.beforeExample);delete data.beforeExample;
  }else beginExample();
  seek(data.frame);setView();markers();$('.enEvidence').open=false;host.scrollTop=0;
 };
 get('reset').onclick=()=>{
  if(drive.enabled)return switchDrive(true,createContinuousRun(),0);
  delete data.beforeExample;
  token++;
  if(data.comparing){
   Object.assign(data,initialEnvironment({demo:data.demo}),{comparing:true});
  }else{
   data.trace=freshScenario();
  }
  message('');seek(0);setView();markers();
 };
 get('load').onclick=()=>file.click();
 file.onchange=async()=>{
  const source=file.files[0];file.value='';
  if(!source)return;
  pause();
  const request=++token;
  try{
   if(source.size>maxTraceBytes)throw Error('Maximum size is 2 MiB');
   const text=await source.text();
   if(request!==token)return;
   const doc=JSON.parse(text.replace(/^\uFEFF/,''));
   if(doc?.schema===driveSchema){
    const restored=parseDrive(doc);
    mode.value=interaction.mode=restored.mode;
    switchDrive(true,restored.run,restored.elapsed);
    message('Restored continuous drive from '+source.name+'.');
    return;
   }
   const trace=decodeTrace(text);
   if(drive.enabled)switchDrive(false);
   delete data.beforeExample;
   data.trace=trace;seek(0);markers();
   message(`Loaded ${trace.events.length} replay events from ${source.name}${data.comparing?' into scenario '+sides[data.active]:''}.`);
  }catch(e){if(request===token)message('Import rejected. '+e.message,true)}
 };
 function fileStem(){
  if(drive.enabled)return 'DriverScope-'+drive.run.name+'-'+duration.value+'min-'+response.value;
  if(data.comparing)return 'DriverScope-environment-'+sides[data.active];
  const {settings}=data.trace.events[0];
  return 'DriverScope-'+settings.period+'-'+conditionLabel(settings)+(data.trace.events.length>1?'-sequence':'');
 }
 get('export').onclick=()=>download(fileStem()+'.json',drive.enabled?driveJSON(drive.run,drive.elapsed,interaction.mode):encodeTrace(data.trace));
 get('csv').onclick=()=>{
  const csv=drive.enabled?analyzeDrive(drive.run,interaction.mode,activeRig(),{csv:true}).csv:scenarioCSV(data.trace,interaction.mode,activeRig());
  download(fileStem()+'.csv',csv);
 };
 get('example').onclick=()=>download('synthetic-environment.json',encodeTrace(syntheticTrace()));
 setView();markers();
 if(params.get('compare')==='data'||params.get('compare')==='1')toggle.click();
 else{
  if(params.get('expand')==='1')observer.expand();
  if(params.get('play')==='1'||resumeDrive)play.click();
 }

 function showScript({state,human,output}){
  const owner=active=>active?'Human':'Machine';
  $('#enSteering').textContent=`${owner(human.steeringActive)} · ${output.steer.toFixed(1)}°`;
  $('#enPedals').textContent=`${owner(human.pedalsActive)} · ${Math.round(output.throttle)}% gas · ${Math.round(output.brake)}% brake`;
  $('#enGaze').textContent=state.zone+' · '+state.eyeState;
  const deg=n=>Math.round(180*n/Math.PI)+'°';
  $('#enHead').textContent=`${deg(state.yaw)} yaw · ${deg(state.pitch)} pitch`;
  $('#enSpeed').textContent=output.speed.toFixed(1)+' km/h';
  const handLabel=human.steeringActive?chapters[handIndex][0]:'Hands on wheel';
  if(chapter.options[handIndex].text!==handLabel)chapter.options[handIndex].text=handLabel;
  chapter.selectedIndex=state.chapter;
 }
 function paint(){
  dirty=false;
  if(drive.enabled){
   const {run,elapsed}=drive;
   const script=run.sample(elapsed,false,interaction.mode);
   const dry=run.fixed(elapsed).speed,change=script.output.speed-dry;
   setRange(scrub,elapsed);
   const shown=Math.round(elapsed*10);
   get('stamp').textContent=stamp(shown/10)+'.'+shown%10+(driveRate===1?'':' · '+driveRate+'×');
   get('drySpeed').textContent=dry.toFixed(1)+' km/h';
   get('driveSpeed').textContent=script.output.speed.toFixed(1)+' km/h';
   get('liveDelta').textContent=(change<-.05?'−':change>.05?'+':'')+Math.abs(change).toFixed(1)+' km/h';
   get('phase').textContent=script.state.phase==='Holding speed'?'Reduced cruise speed':script.state.phase;
   return draw(script,[script.settings],[data.active],elapsed,script.state.distance,windTravel(run.settings,run.events,elapsed));
  }
  const {frame,trace}=data;
  const {time,arrival,event,original,cabinLux}=captureAt(trace,frame);
  const current=event.settings;
  if(event!==previousEvent||original!==previousOriginal){
   const source=get('original'),replay=get('event');
   const label=originalWeatherLabel(original);
   source.textContent='Original weather · '+label+(label==='not recorded'?'':` · F${original.frame} · ${sec(original.time)}`);
   source.classList.toggle('unknown',label==='not recorded');
   replay.textContent=`${event.edited?'Replay override':'Replay'} · ${current.period} · F${event.frame} · ${sec(event.time)}`;
   replay.classList.toggle('override',event.edited);
   for(const row of readings){
    const key=row.dataset.setting;
    row.cells[1].textContent=reading(original?.settings,key);
    row.cells[2].textContent=reading(current,key);
    row.classList.toggle('differs',original?.settings[key]!==current[key]);
   }
   previousOriginal=original;
  }
  if(event!==previousEvent){controls(current);previousEvent=event}
  const {active,comparing}=data;
  const indices=comparing?[0,1]:[active];
  const settings=comparing?pairAt(data):[current];
  // The second timeline is sampled and rendered only in comparison.
  if(!lastPair||settings.some((s,i)=>s!==lastPair[i]&&(!comparing||i===active||data.link==='independent'))){
   if(comparing)updatePair(settings);
   else setFeed(active,current,false);
   lastPair=settings;
  }
  setRange(scrub,frame);
  get('stamp').textContent=`F${frame} · ${sec(time)}`;
  get('arrival').textContent='Camera arrival · '+sec(arrival);
  get('source').textContent=(comparing?sides[active]+' · ':'')+trace.source+' · '+FPS+' Hz';
  $('#envLux b').textContent=cabinLux==null?'not recorded':cabinLux+' lx';

  // The short replay shares an unchanged scripted state across cameras.
  const script=authority(interaction.mode,time);
  draw(script,settings,indices,time,distanceAt(frame));
 }
 function draw(script,settings,indices,time,distance,drift){
  const {comparing}=data;
  showScript(script);
  // Both comparisons use the same settled grip and foot placement. Keep
  // this replay's gaze, vehicle commands and weather response unchanged.
  motion.set(script,true);
  const physical=motion.pose(script,script.state);
  const pose=stage.driver.pose(physical);
  stage.pedals.setPose(physical);stage.wheel.setSteer(pose.steer);
  const pair=indices.map(i=>rigs.find(r=>r.id===data.lenses[i])),cameras=pair.map(r=>r.camera);
  const observations=assessSet(cameras,pose,stage);
  if(observer.active)preview.draw(settings[0],()=>observer.draw(pose,physical,settings[0],distance,script.output.speed));
  else renderFeeds(stage,pose,cameras,indices.map(i=>feeds[i]),null,(i,render)=>preview.draw(settings[i],render));
  for(const [index,i] of indices.entries()){
   const card=cards[i],rig=pair[index],sky=settings[index];
   const road=card.querySelector('.enRoad');
   const w=road.clientWidth,h=road.clientHeight;
   if(w&&h){
    // Large-screen presentation zoom changes the displayed width independently of clientWidth.
    const width=lab.classList.contains('enExpanded')?Math.min(3840,Math.round(road.getBoundingClientRect().width*devicePixelRatio)):roadWidth;
    const height=Math.max(1,Math.round(width*h/w));
    if(road.width!==width)road.width=width;
    if(road.height!==height)road.height=height;
    drawRoad(road,sky,time,distance,drift);
   }
   card.dataset.sky=sky.altitude< -8?'Night':sky.altitude>15?'Day':sky.period==='Dusk'?'Dusk':'Dawn';
   card.querySelector('.enFov').textContent=rig.meta.fov+'° FOV';
   card.querySelector('.enSky').textContent=sky.period+' · '+conditionLabel(sky);
   const samples=preview.inspect(observations[index],rig,sky.visor);
   const invalid=samples.find(s=>s.status==='invalid');
   const badge=card.querySelector('.enPoints');
   badge.classList.toggle('invalid',!!invalid);
   badge.textContent=invalid?.reason||samples.filter(s=>s.status==='visible').length+' / 6 points clear';
   const {position,target}=rig.meta;
   geometry[i].textContent=(comparing?'Scenario '+sides[i]+' · ':'')+`${rig.name} · ${rig.meta.fov}°\nMount (${position.map(n=>+(n*100).toFixed(2)).join(', ')}) cm → (${target.map(n=>+(n*100).toFixed(2)).join(', ')}) cm`;
   samples.forEach((sample,j)=>{
    const cell=points[j].cells[i+1];
    cell.textContent=sample.status==='blocked'?sample.reason:status[sample.status];
    cell.title=sample.reason;cell.dataset.sightline=sample.status;
   });
  }
 }
 return {get playing(){return playing},invalidate(){dirty=true},close(){
  token++;results.close();observer.dispose();preview.dispose();
  document.removeEventListener('pointerdown',dismiss);
  document.removeEventListener('keydown',escape,true);
 },tick(now){
  if(lab.hidden)return;
  if(playing&&drive.enabled){
   drive.elapsed=Math.max(0,Math.min(drive.run.duration,(now-start)*driveRate/1000));
   dirty=true;
   if(drive.elapsed>=drive.run.duration)pause();
  }else if(playing){
   const n=Math.max(0,Math.floor((now-start)*FPS/1000));
   if(n!==data.frame){data.frame=Math.min(FRAMES-1,n);dirty=true}
   if(n>=FRAMES)pause();
  }
  if(dirty)paint();
 }};
}
