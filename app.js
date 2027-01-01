import {mountTransitions} from './transitions-lab.js'
import {mountWorkload} from './wet-dwam.js';
import {scenes,moments} from './ar-scenes.js';
import {observerReplay} from './belief-observer.js';
import {presenter,frame,eyes,follow} from './presentation.js';
import {drawAerial} from './aerial.js';
import {buildStage} from './stage.js';
import {createCoverage} from './coverage.js';
import {createExperiments} from './experiments.js';
import {installTwinPlayer} from './twin-player.js';
import {createLabs,download} from './lab-suite.js';
import {createOrbitEnvironment} from './orbit-environment.js';
import {driveJournal} from './orbit-run.js';
import {runReview} from './run-review.js';
import {orbitAlerts} from './orbit-alerts.js';
import {speedLabel} from './orbit-stop.js';
import {phoneFocus} from './phone-focus.js';
import {installHomeTools} from './home-tools.js';
import {resolveToolLink} from './tool-groups.js';
import {modes,systemControls} from './interaction-study.js';
import {initialEnvironment,distanceAt} from './environment-clock.js';
import {rightTurn,turnFrame} from './ar-turn.js';
import {stamp} from './weather-session.js';
import {FPS} from './environment-study.js';
import {showFallback} from './fallback.js';
import {chapters,duration,sample,pedalsAt} from './motion.js';
import {draw,trackingForView} from './overlay.js';
import {icon} from './icons.js';
import {pickPart} from './picking.js';
import {grips,gripName,gripControl,gripId,handOff} from './grip.js';
const $=id=>document.getElementById(id),text=(id,txt)=>{if($(id).textContent!==txt)$(id).textContent=txt};
// Keep the site's project path, or the original filename in an offline copy.
const homeUrl=new URL(location.href);
homeUrl.search=homeUrl.hash='';
$('brandHome').href=homeUrl.href;
const layers={gaze:true,head:true,face:true,arms:true,legs:true,hands:true,labels:true,belt:true,camera:true,seat:true};
const layerNames=['Gaze ray','Head direction','Eye markers','Arm tracking','Leg tracking','Wheel contact','Target label','Seat belt','Dashboard camera','Driver seat'];
const views={orbit:['Orbit view','cube'],front:['Front','wheel'],side:['Side','right'],top:['Overhead','overhead'],face:['Face close-up','focus'],sensor:['Dash camera','camera'],torso:['Upper body','torso'],pedals:['Footwell','pedal'],eyes:['Eyes','eye'],arms:['Arms','arms'],hands:['Hands','hand'],legs:['Lower body','legs'],cockpit:['Driver’s eye','eye'],aerial:['Aerial','aerial'],ar:['AR windscreen','road']};
const parts=[
 ['orbit','Whole driver','body'],['face','Head','head'],['eyes','Eyes','eye'],['torso','Upper body','torso'],
 ['arms','Arms','arms'],['hands','Hands','hand'],['legs','Lower body','legs'],['pedals','Feet & pedals','pedal']
];
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const guide=$('guide'),concept=$('concept');
const vehicleCaption=$('carCaption').textContent;
const portraitTitle=$('portraitReference').hasAttribute('data-rendered')?'Driver portrait':'Driver reference';
const portraitCaption=$('portraitReference').hasAttribute('data-rendered')?'A close-up of the 3D driver used in the simulation.':'The original front and profile portraits used to fit the animated head.';
function reference(show){
 const image=$(show?'portraitReference':'vehicleImage');
 if(image.dataset.src&&!image.hasAttribute('src'))image.src=image.dataset.src;
 $('vehicleImage').hidden=show;$('portraitReference').hidden=!show;
 text('carTitle',show?portraitTitle:'E-Class seating concept');
 text('referenceSwitch',show?'Vehicle':portraitTitle);
 text('carCaption',show?portraitCaption:vehicleCaption);
}
$('referenceSwitch').onclick=()=>reference($('portraitReference').hidden);
$('vehicle').onclick=()=>{
 reference(false);
 playing=false;syncPlay();closeMenus();if(stage)spin(false);
 concept.showModal();
};
$('closeVehicle').onclick=()=>concept.close();
$('compare').onclick=()=>{concept.close();view('side')};
concept.onclick=e=>{
 const r=concept.getBoundingClientRect();
 if(e.target===concept&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))concept.close();
};
guide.querySelector('pre').textContent=$('licenses').content.textContent;
$('close').onclick=()=>guide.close();
$('help').onclick=()=>{playing=false;syncPlay();guide.showModal()};
guide.onclick=e=>{if(e.target===guide&&e.offsetX<0)guide.close()};
let time=0,playing=false,rate=1,loop=false,last,dirty=true,stage,eyeBox,lastPose,lastState,index=0,doResize=false,currentView="orbit",singleStop=false;
let nextDriveMode=null,twin=null,priorDrive;
const grip=gripControl();
const journal=driveJournal(),support={mode:modes[0],machine:systemControls(modes[0])},interaction={mode:support.mode,t:0};
const warningPrefs={};
const warningProfile=new URLSearchParams(location.search).get('warningProfile');
const explicitProfile=['un','gb','custom'].includes(warningProfile);
const alerts=orbitAlerts({
 profile:explicitProfile?warningProfile:'custom',
 clock:()=>time,playing:()=>playing,closeMenus,prefs:warningPrefs,journal,
 refresh(setup=false){
  if(setup&&(time>=span()||journal.current?.signals.speed===0))nextDriveMode=support.mode;
  lastState=null;dirty=true;
 },
 restart(){freshDrive(true)}
});
const review=runReview(journal,{
 pause(){playing=false;syncPlay();closeMenus()},
 clock:()=>time,seek,
 replay(){singleStop=false;setTime(0);playing=true;syncPlay()},
 fresh:()=>freshDrive(false)
});
let experiments,suite,weather;
const environment=initialEnvironment({demo:new URLSearchParams(location.search).get('example')==='transition'});
let handPreview=false;
let showing=false,automatic=false,manualAngle=false,exporting=false,liveScale=1;
let coverage=null,lab=null;
let signalsOpen=new URLSearchParams(location.search).get('signals')==='on',expandedDriver=false;
function coverageMode(on){
 if(!stage||on===!!coverage)return;
 closeMenus();
 if(on){
  if(currentView==='aerial'||currentView==='ar')view('orbit');
  direct(false);handPreview=false;
  lab??=createCoverage(stage,()=>{dirty=true},()=>{spin(false);direct(false);stage.zoom(1)},()=>{doResize=true});
  coverage=lab;coverage.invalidate();
 }else{
  coverage.expand(false);
  coverage=null;
  $('cameraPin').hidden=$('lowerPin').hidden=true;
 }
 document.body.classList.toggle('covering',on);
 $('aerial').hidden=currentView!=='aerial'||on;
 $('coverageToggle').setAttribute('aria-pressed',String(on));
 $('coverage').hidden=$('coverageTools').hidden=!on;
 // Coverage replaces the legend but still uses the seat and opacity controls.
 if(on)$('weatherBox').before($('layerBox'));
 else legend.append($('layerBox'));
 layoutPanels();
 if(!on)$('toolsButton').focus({preventScroll:true});
 resize();
}
$('coverageToggle').onclick=()=>coverageMode(!coverage);
$('closeCoverage').onclick=()=>coverageMode(false);
function direct(on){
 automatic=on;
 if(on){handPreview=false;spin(false);stage.zoom(1)}
 $('autoCamera').setAttribute('aria-pressed',String(on));
 dirty=true;
}
$('autoCamera').onclick=()=>{if(currentView==='cockpit'||currentView==='aerial'||currentView==='ar')view('orbit');direct(!automatic)};
const output=presenter($('projector'),$('webgl'));
function presentation(enabled){
 if(!stage||enabled===showing)return;
 showing=enabled;closeMenus();
 direct(enabled&&!coverage&&!manualAngle&&!stage.controls.autoRotate&&currentView==='orbit');
 document.body.classList.toggle('show',showing);
 $('projectionTools').hidden=!showing;
 if(showing&&exporting)output.begin();
 if(!showing)$('toolsButton').focus({preventScroll:true});
 resize();
}
$('present').onclick=()=>presentation(true);
$('leaveShow').onclick=()=>presentation(false);
// Temporarily use the print layout with the same camera and pose. Never
// replace the live view with a flat frame or reset the playback position.
$('snapshot').onclick=()=>{
 if(!stage||!lastPose)return;
 const filename='DriverScope 4K - '+(twin?'Drive replay':alerts.label||(lastState.driveDuration?lastState.driveWeather+' '+lastState.phase:chapterName(index)))+' - '+time.toFixed(2)+'s.png';
 try{
  output.begin();
  stage.resize({...frame,capture:true});
  weather.render(lastPose,coverage?coverage.captureBoxes:eyes,coverage,lastState);
  if(coverage)coverage.annotate(stage.camera,lastPose,lastState,frame.scale,output.layers,weather.occluder);
  else if(currentView==='aerial')paintAerial(output.layers);
  else draw(stage,lastPose,lastState,layers,currentView,output.layers);
  output.compose(lastState,layers,currentView,coverage);
 }finally{
  resize(true);
  stage.windscreen.mode=twin?'Replay':support.mode;
  weather.render(lastPose,eyeBox,coverage,lastState);
 }
 $('projector').toBlob(blob=>{
   if(!blob)return;
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 },'image/png');
};
function span(){return twin?.duration??journal.plan?.end??weather?.session.duration??duration}
function timelineModel(){return twin?.vehicle??journal.plan?.sample??vehicleModel()}
function vehicleModel(){return weather?.session.active?weather.session.vehicle:pedalsAt}
function driverAt(t){return weather?.session.active?weather.session.sample(Math.min(t,weather.session.duration)):sample(t)}
function resetJournal(legacyExample=false){
 nextDriveMode=null;
 const session=weather?.session,config=session?.snapshot()?.config;
 journal.reset({vehicle:vehicleModel(),limit:session?.duration??duration,mode:support.mode,
  grip:grip.mode,...alerts.settings(legacyExample),drive:config?driverAt:null,
  scenario:config?['continuous',config.duration,config.target,config.start,config.seed,config.response].join('-'):'script-38'});
 alerts.reset();lastState=null;refreshTimeline();
}
function freshDrive(run){
 if(grip.mode==='both'&&support.machine.steeringActive)selectGrip('timeline',true,false);
 closeMenus();singleStop=false;resetJournal();setTime(0);playing=run;syncPlay();
}
function setTime(t,advancing=false){
 time=Math.max(0,Math.min(span(),t));
 if(!advancing){lastState=null;nextDriveMode=null}
 dirty=true;
}
function syncPlay(){
 alerts.syncPlay();
 $('play').innerHTML=icon(playing?'pause':'play');
 $('play').setAttribute('aria-label',playing?'Pause':'Play');last=performance.now();
}
function toggle(){
 // Mode and warning edits at rest set up the next drive. A plain replay
 // or an explicit history seek still follows the original command log.
 if(!playing&&nextDriveMode===support.mode){freshDrive(true);return}
 if(time===span()||time===alerts.stop?.end){
  if(singleStop){setTime(30);playing=true;syncPlay();return}
  setTime(0);
 }
 playing=!playing;syncPlay();
}
function braking(){
 if(weather?.session.active)return;
 if(journal.plan)resetJournal();
 singleStop=true;if(!automatic&&!coverage&&currentView!=='aerial'&&currentView!=='ar')view('pedals');setTime(30);playing=true;syncPlay();
}
$('replay').onclick=braking;
$('inspect').onclick=()=>view(currentView==='pedals'?'orbit':'pedals');
function seek(t){
 if(t<30)singleStop=false;
 playing=false;syncPlay();setTime(t)
}
function choose(i){
 if(weather?.session.active)return;
 const dest=(i+chapters.length)%chapters.length;
 if(journal.plan)resetJournal();
 if($('viewMenu').hidden)closeMenus();
 if(dest===chapters.length-1){braking();return}
 if(singleStop&&currentView==='pedals'&&!automatic)view('orbit');
 singleStop=false;
 setTime(chapters[dest][3]);
 if(chapters[dest][2]==='hand'){
  if(!automatic&&!manualAngle&&!coverage){view('hands');handPreview=true}
  if(!coverage?.expanded)$('gripButton').click();
 }
 // Keep a running demonstration running, and a paused inspection paused.
 syncPlay();
}
$('play').onclick=toggle;
function scrub(e){
 const t=e.target.valueAsNumber;
 // The last detector tick may fall between two 10 ms slider steps.
 seek(!twin&&journal.plan&&span()-t<.01?span():t);
}
$('time').oninput=scrub;
// Both seek controls sample the same clock as the exported frames. Plot the
// entire exercise once and move just the two cursor elements during playback.
const trace=$('traceTime');
const pedalColors={throttle:'#008c7c',brake:'#d96032'};
let plotModel;
function refreshTimeline(){
 const drive=!twin&&!!weather?.session.active,model=timelineModel();
 if(plotModel===model)return;
 plotModel=model;
 const limit=span();
 $('time').step=trace.step=twin?'any':'.01';
 $('time').max=trace.max=limit;
 text('driveLength','/ '+(twin?limit+' s':stamp(limit)));
 $('ticks').hidden=!!twin||drive||!!journal.plan;
 $('weatherSpans').hidden=!!twin||!!journal.plan;
 $('foldChapters').setAttribute('aria-controls',twin?'twinBar':drive?'driveBar':'chapters');
 for(const key of ['prev','next']){
  const title=(key==='prev'?'Previous':'Next')+(twin?' CSV sample':drive?' glance':journal.plan?' run event':' scenario');
  $(key).title=title;$(key).setAttribute('aria-label',title);
 }
 index=-1;
 document.querySelectorAll('.pedal-plot span').forEach((node,i)=>node.textContent=drive?stamp(limit*i/2):Number((limit*i/2).toFixed(2))+'s');
 const count=drive?900:380;
 const samples=twin?.trace??Array.from({length:count+1},(_,i)=>model(i*limit/count));
 $('traces').replaceChildren();
 for(const [key,color] of Object.entries(pedalColors)){
 const travel=samples.map(s=>s[key]);
 const points=travel.map((v,i)=>((twin?samples[i].t/limit:i/count)*228).toFixed(2)+' '+(41-v*39).toFixed(2));
 const fill='M0 41L'+points.join('L')+'V41Z';
 const curve=points.map((p,i)=>{
  if(travel[i-1]||travel[i]&&i>0)return 'L'+p;
  return travel[i]||travel[i+1]?'M'+p:'';
 }).join('');
 $('traces').insertAdjacentHTML('beforeend','<path d="'+fill+'" fill="'+color+'" fill-opacity=".12"/><path d="'+curve+'" fill="none" stroke="'+color+'" stroke-linejoin="round" stroke-width="1.65"/>');
 }
}
refreshTimeline();
trace.oninput=scrub;
const tip=$('seekTip');
function hint(e){
 const input=e.currentTarget,rect=input.getBoundingClientRect(),inset=input===trace?0:7;
 const portion=Math.max(0,Math.min(1,(e.clientX-rect.left-inset)/(rect.width-2*inset)));
 const t=portion*span(),at=stamp(Math.round(t*10)/10)+'.'+Math.round(t*10)%10;
 const p=plotModel(t);
 const detail=twin?Math.round(p.speed)+' km/h · '+p.action+' · Brake '+Math.round(p.brake*100)+'%':journal.plan&&t>=journal.plan.start?speedLabel({...p,emergency:true})+' km/h · Emergency stop':input===trace?(p.brake?'Brake '+Math.round(100*p.brake)+'%':p.throttle?'Accelerator '+Math.round(100*p.throttle)+'%':support.machine.pedalsActive?'Coasting':p.feet.right.state):weather.session.active?Math.round(p.speed)+' km/h · '+p.phase:chapterName(chapters.findLastIndex(c=>c[1]<=t));
 tip.textContent=at+'  ·  '+detail;
 tip.hidden=false;
 const zoom=document.body.getBoundingClientRect().width/document.body.clientWidth;
 const half=tip.getBoundingClientRect().width/2+8;
 tip.style.left=Math.max(half,Math.min(innerWidth-half,e.clientX))/zoom+'px';
 tip.style.top=rect.top/zoom-8+'px';
}
for(const el of [trace,$('time')]){
 el.onpointermove=el.onpointerdown=hint;
 el.onpointerleave=el.onpointerup=el.onpointercancel=el.onblur=()=>tip.hidden=true;
}
// Consecutive key presses can arrive before the next scene repaint.
function stepScenario(step){
 if(twin){seek(twin.step(time,step));return}
 if(review.step(step))return;
 if(weather?.session.active){setTime(weather.session.glance(step));syncPlay();return}
 choose(chapters.findLastIndex(c=>time>=c[1])+step)
}
$('prev').onclick=()=>stepScenario(-1);
$('next').onclick=()=>stepScenario(1);
function foldChapters(hidden){
 const b=$('foldChapters');
 $('chapters').hidden=!!twin||hidden;
 if(twin)$('twinBar').hidden=hidden;
 b.setAttribute('aria-expanded',!hidden);
 b.title=twin?(hidden?'Show replay data':'Fold replay data'):hidden?'Show all scenarios':'Fold scenarios';
 b.setAttribute('aria-label',b.title);
 doResize=true;
}
const phoneView=matchMedia('(max-width:700px) and (orientation:portrait), (max-width:1100px) and (max-height:580px) and (orientation:landscape)');
const focusPlayer=phoneFocus({
 eligible:()=>stage&&(phoneView.matches||currentView==='ar')&&!coverage&&!showing&&!experiments?.active&&!suite?.active,
 // Resizing clears WebGL pixels. Apply the new bounds on the draw frame,
 // so entering phone full screen keeps the lit wheel visible throughout.
 closeMenus,resize:()=>{doResize=true},updateBody,menuOpen:()=>openFocusMenu(),
 lineOptions:split=>trackingForView(split?'orbit':currentView),
 invalidate:()=>{dirty=true}
});
const shortTimeline=matchMedia('(max-height:599px) and (orientation:landscape), (max-width:700px) and (max-height:740px) and (orientation:portrait)');
// Remember the user's choice for each layout and timeline. Continuous
// drives have their own controls, including the exit button, in this row.
const timelineFolds=new Map();
const timelineKey=()=>[twin?'replay':!!weather?.session.active,shortTimeline.matches].join('/');
function layoutTimeline(){
 foldChapters(timelineFolds.get(timelineKey())??(twin?shortTimeline.matches:!weather.session.active));
}
$('foldChapters').onclick=()=>{
 const hidden=$('foldChapters').getAttribute('aria-expanded')==='true';
 foldChapters(hidden);
 timelineFolds.set(timelineKey(),hidden);
};
phoneView.addEventListener('change',()=>{layoutPanels();doResize=true});
$('speed').onclick=()=>{const speeds=[1,1.5,2,.25,.5,.75];rate=speeds[(speeds.indexOf(rate)+1)%speeds.length];text('speed',rate+'×')};
$('loop').onclick=()=>{$('loop').setAttribute('aria-pressed',loop=!loop)};
chapters.forEach(([name,t,key],i)=>{
 const b=document.createElement('button');b.innerHTML=icon(key==='down'?'lower':key)+'<span>'+name+'</span>';b.onclick=()=>choose(i);b.setAttribute('aria-current',i===0);
 b.title=name;b.setAttribute('aria-label',name);
 if(key==='closed'){
   b.id='closedChapter';
   b.insertAdjacentHTML('beforeend','<small id="closedTravel" hidden></small>');
   b.setAttribute('aria-describedby','closedTravel');
 }
 $('chapters').append(b);
 if(i){const tick=document.createElement('b');tick.style.left=(100*t/duration)+'%';$('ticks').append(tick)}
});
const focusMenus=['body','support','lines','alert','grip'];
const openFocusMenu=()=>focusMenus.find(id=>!$(id+'Menu').hidden);
const menuIds=['tools','view','layer','weather',...focusMenus];
installHomeTools({closeMenus,openTool(params){
 if(twin||!suite||!experiments)return;
 if(params.has('transitions')){openTransitions('setup');return}
 if(params.get('lab')==='ar'){openWindscreen();return}
 if(params.has('lab'))suite.open(params.get('lab'),params);
 else experiments.open(params.get('experiment'),null,params.get('study'),params);
}});
// Preserve the entire current drive (including future history after a seek).
// The CSV has its own clock and cannot append commands to the original run.
const replayUI=installTwinPlayer({
 download,seek,inspect:id=>view(id,true),
 pause(){playing=false;syncPlay();closeMenus()},
 start(data,run,at){
  closeMenus();
  if(coverage)coverageMode(false);
  if(!twin)priorDrive={time,rate,loop,singleStop,nextDriveMode,handPreview};
  twin=data;
  rate=1;loop=false;text('speed','1×');$('loop').setAttribute('aria-pressed','false');
  singleStop=handPreview=false;
  alerts.reset();alerts.mode(false);
  for(const b of handCards)b.disabled=true;
  document.querySelector('#signals .hands').setAttribute('aria-label','Replayed hand contact');
  refreshTimeline();layoutTimeline();
  $('foldChapters').querySelector('span').textContent='Data';
  setTime(at);playing=run;syncPlay();doResize=true;
 },
 end(){
  closeMenus();
  twin=null;
  const prior=priorDrive;priorDrive=null;
  rate=prior.rate;loop=prior.loop;
  text('speed',rate+'×');$('loop').setAttribute('aria-pressed',loop);
  singleStop=prior.singleStop;handPreview=prior.handPreview;
  refreshTimeline();layoutTimeline();setTime(prior.time);
  nextDriveMode=prior.nextDriveMode;
  setSupport(support.mode,true,false);
  document.querySelector('#signals .hands').setAttribute('aria-label','Toggle hands on wheel');
  playing=false;syncPlay();doResize=true;
  $('supportButton').focus({preventScroll:true});
 }
});
function closeMenus(){
 if(openFocusMenu())dirty=true;
 if(!$('alertMenu').hidden)$('lanePanel').before($('orbitWarning'));
 const restoreSignals=!$('viewMenu').hidden&&signalsOpen;
 for(const t of menuIds){$(t+'Menu').hidden=true;$(t+'Button').setAttribute('aria-expanded',false)}
 if(restoreSignals)layoutPanels();
}
for(const t of menuIds)$(t+'Button').onclick=()=>{
 let open=$(t+'Menu').hidden;closeMenus();if(open){$(t+'Menu').hidden=false;$(t+'Button').setAttribute('aria-expanded',true)}
 if(focusMenus.includes(t))dirty=true;
 if(open&&t==='view'){showViewGroup(null);layoutPanels()}
 // Keep the live countdown and the same response control reachable
 // even on narrow screens while the timing table is being inspected.
 if(open&&t==='alert'){
  $('alertSettings').before($('orbitWarning'));
  $('alertMenu').scrollTop=0;
 }
 if(open&&t==='weather')weather?.refresh();
 if(open&&t==='layer')placeLayers();
};
document.addEventListener('pointerdown',e=>{
 const open=menuIds.find(id=>!$(id+'Menu').hidden);
 // View is a demonstration panel. Leave it in place for playback, scrubbing
 // and direct manipulation. Switching tools still dismisses it via closeMenus.
 if(open==='view'||(open==='body'&&$('play').contains(e.target))||
    (open==='lines'&&$('focusTracking').contains(e.target)))return;
 if(open&&!$(open+'Button').contains(e.target)&&!$(open+'Menu').contains(e.target))closeMenus();
});
function chapterName(i){
 const [name,,id]=chapters[i];
 if(id==='closed'&&support.mode!==modes[0])return 'Mirror recheck';
 if(id==='hand'&&support.machine.steeringActive)return 'Wheel contact';
 return name;
}
function setSupport(mode,immediate,record=true){
 if(record)journal.command(time,'mode',mode,immediate);
 support.mode=mode;support.machine=systemControls(mode);
 interaction.mode=mode;
 const {steeringActive}=support.machine;
 const button=$('supportButton');
 text('supportLabel',mode);
 button.dataset.short=mode.split(' ')[0];
 button.title='Driver mode · '+mode;
 button.setAttribute('aria-label','Driver mode, '+mode);
 for(const b of $('supportMenu').querySelectorAll('[data-support]')){
  b.setAttribute('aria-pressed',String(mode===b.dataset.support));
 }
 alerts.mode(steeringActive,mode==='Pedal Support');
 $('gripButton').classList.toggle('manual',grip.mode!=='timeline');
 for(const b of handCards)b.disabled=!!twin;
 // Keep chapter labels and direct jumps consistent with the displayed pose.
 chapters.forEach(([,,id],i)=>{
  if(id!=='closed'&&id!=='hand')return;
  const b=$('chapters').children[i],name=chapterName(i);
  b.title=name;b.setAttribute('aria-label',name);
  b.querySelector('span').textContent=name;
  if(id==='closed')b.firstElementChild.outerHTML=icon(mode===modes[0]?'closed':'mirror');
  if(id==='hand')b.firstElementChild.outerHTML=icon(steeringActive?'wheel':'hand');
 });
 if(index>=0&&!weather.session.active)$('foldChapters').querySelector('span').textContent=alerts.label||chapterName(index);
 lastState=null;dirty=true;
}
for(const b of $('supportMenu').querySelectorAll('[data-support]'))b.onclick=()=>{
 const mode=b.dataset.support;
 const parked=time>=span()||lastState?.speed===0;
 // A handover to driver steering ends a two-hand release. A single
 // release persists independently of either axis of control.
 if(grip.mode==='both'&&(parked||!systemControls(mode).steeringActive))
  selectGrip('on',parked||!playing);
 setSupport(mode,!playing||matchMedia('(prefers-reduced-motion: reduce)').matches);
 nextDriveMode=parked?mode:null;
 closeMenus();$('supportButton').focus({preventScroll:true});
};
// The contact indicator describes the pose on screen. Buttons in the
// menu show the requested target, which may still be in transition.
function selectGrip(id,instant=false,record=true){
 if(!$('gripMenu').hidden&&matchMedia('(max-width:1120px),(max-height:580px)').matches)closeMenus();
 const smooth=!instant&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(record){
  if(id==='both')alerts.prepareLapse();
  journal.command(time,'grip',id,!playing||!smooth);
 }
 grip.select(id,lastState||driverAt(time),performance.now(),!playing&&smooth?720:0);
 lastState=null;
 for(const b of document.querySelectorAll('[data-grip]'))b.setAttribute('aria-pressed',String(b.dataset.grip===id));
 $('gripButton').classList.toggle('manual',id!=='timeline');
 dirty=true;
}
for(const [id,position] of Object.entries(grips)){
 const b=document.createElement('button');
 b.dataset.grip=id;b.setAttribute('aria-pressed','false');
 const wheel=icon('wheel').replace('</svg>', ['left','right'].map((side,i)=>{
  const released=handOff(position,side);
  return '<circle cx="'+(i?20:4)+'" cy="'+(released?19:10)+'" r="3.4" fill="'+(released?'#dc872a':'#008f81')+'" stroke="white" stroke-width="1.2"/>';
 }).join('')+'</svg>');
 b.innerHTML=wheel+position.name;
 b.onclick=()=>selectGrip(id);
 $('gripChoices').append(b);
}
$('followGrip').onclick=()=>selectGrip('timeline');
$('closeGrip').onclick=()=>{closeMenus();$('gripButton').focus({preventScroll:true})};
const handCards=document.querySelectorAll('[data-hand]');
for(const b of handCards)b.onclick=()=>{
 // Toggle the intended target, so rapid clicks can reverse a movement or
 // release the second hand before the first one has reached the lap.
 const from=grips[grip.mode]||lastState||driverAt(time);
 const side=b.dataset.hand;
 selectGrip(gripId({...from,[side+'Release']:handOff(from,side)?0:1}));
};
function updateGrip(s){
 const name=gripName(s);
 text('gripLabel',name);
 $('gripButton').classList.toggle('released',gripId(s)!=='on');
 const lock=twin?'Hand contact follows the drive CSV.':'';
 $('gripButton').title=lock||name+' · '+(grip.mode==='timeline'?'Following timeline':'Selected')+' · Choose wheel contact (H)';
 for(const b of handCards){
  const side=b.dataset.hand,off=handOff(s,side);
  text(side,off?'Off wheel':'On wheel');
  $(side).classList.toggle('off',off);
  const held=String(!off);
  if(b.getAttribute('aria-pressed')!==held)b.setAttribute('aria-pressed',held);
  b.title=lock||(off?'Return '+side+' hand to the wheel':'Take '+side+' hand off the wheel');
 }
}
function spin(on){
 stage.controls.autoRotate=on;
 $('spin').setAttribute('aria-pressed',on);$('spin').title=on?'Stop the automatic orbit':'Rotate continuously around the driver';
 dirty=true;
}
$('spin').onclick=()=>{
 if(!stage)return;
 if(currentView==='cockpit'||currentView==='aerial'||currentView==='ar')view('orbit');
 if(stage.controls.autoRotate){spin(false);return}
 direct(false);handPreview=false;manualAngle=true;
 spin(true);
};
function view(id,keepRotation=false){
 if(!stage)return;
 if((id==='aerial'||id==='ar')&&coverage)coverageMode(false);
 focusPlayer.single();
 handPreview=false;
 direct(false);
 if((!focusPlayer.active&&!keepRotation)||id==='cockpit'||id==='aerial'||id==='ar')spin(false);
 manualAngle=id!=='orbit';
 stage.setup(id,matchMedia('(prefers-reduced-motion: reduce)').matches);
 syncView(id);
 if($('viewMenu').hidden&&$('bodyMenu').hidden)closeMenus();
 dirty=true;
}
function openWindscreen(){
 closeMenus();
 view('ar');
 $('viewer').focus({preventScroll:true});
}
$('arExpand').onclick=()=>{
 if(document.fullscreenElement||document.webkitFullscreenElement)focusPlayer.open();
 else $('full').click();
};
function openWindscreenLab(params){
 closeMenus();
 suite.open('ar',params);
}
$('arStudy').onclick=()=>openWindscreenLab();
$('arOpenGallery').onclick=()=>openWindscreenLab(new URLSearchParams({scene:'gallery'}));
for(const [title,entries] of scenes){
 const group=document.createElement('optgroup');
 group.label=title;
 for(const [id,label] of entries)group.append(new Option(label,id));
 $('arExperience').append(group);
}
function setScene(name){
 if(!Object.hasOwn(moments,name))return;
 stage.windscreen.scene=$('arExperience').value=name;
 dirty=true;
}
$('arExperience').onchange=e=>{
 const scene=e.target.value;
 setScene(scene);
 // Only a deliberate scene jump can seek the standard illustration.
 // Imported drives, longer runs and safety interventions keep their clocks.
 if(!twin&&!weather.session.active&&!journal.plan&&!alerts.stop&&scene!=='city'){
  singleStop=false;setTime(moments[scene]);syncPlay();
 }
};
for(const button of $('windscreenBar').querySelectorAll('[data-glass]')){
 button.onclick=()=>{
  stage.windscreen.display=button.dataset.glass;
  for(const b of $('windscreenBar').querySelectorAll('[data-glass]'))b.setAttribute('aria-pressed',b===button);
  dirty=true;
 };
}
const legend=document.querySelector('.legend');
const legendButtons=legend.querySelectorAll('button[data-track]');
// Short landscape screens have no space beside the brake controls.
const dockLegend=matchMedia('(orientation:landscape) and (max-width:800px), (orientation:landscape) and (max-height:580px)');
function placeLegend(){
 if(dockLegend.matches)document.querySelector('footer').prepend(legend);
 else $('stopPanel').after(legend);
}
// The legend can live in the scene or the landscape phone footer. Anchor
// the settings panel to its button even when the visible lines change.
function placeLayers(){
 const menu=$('layerMenu');
 if(menu.hidden||coverage)return;
 const rect=legend.getBoundingClientRect();
 const zoom=document.body.getBoundingClientRect().width/document.body.clientWidth;
 const spaceAbove=rect.top/zoom-16,spaceBelow=(innerHeight-rect.bottom)/zoom-16;
 const above=spaceAbove>=spaceBelow;
 menu.style.setProperty('--room',Math.floor(Math.max(spaceAbove,spaceBelow))+'px');
 const left=innerWidth>=980&&!dockLegend.matches?rect.left/zoom:rect.right/zoom-menu.offsetWidth;
 menu.style.setProperty('--left',Math.max(8,Math.min(innerWidth/zoom-menu.offsetWidth-8,left))+'px');
 menu.style.setProperty('--top',(above?rect.top/zoom-8-menu.offsetHeight:rect.bottom/zoom+8)+'px');
}
dockLegend.addEventListener('change',placeLegend);
placeLegend();
function syncLegend(){
 const available=trackingForView(currentView);
 const on=$('tracking').checked;
 legend.classList.toggle('tracking-off',!on);
 for(const button of legendButtons){
  const key=button.dataset.track;
  button.hidden=!on||!available[key];
  button.setAttribute('aria-pressed',layers[key]);
  const name=button.getAttribute('aria-label')||button.textContent;
  button.title=(layers[key]?'Hide ':'Show ')+name.toLowerCase();
 }
 placeLayers();
}
// Use the same checkboxes as Layers so the master switch remembers the selection.
for(const button of legendButtons){
 button.onclick=()=>$('toggle-'+button.dataset.track).click();
}
const viewerLabel=$('viewer').getAttribute('aria-label');
function updateBody(){
 const id=focusPlayer.split?'split':currentView;
 const hint=id==='ar'?'Simulated AR windscreen. Drag to look around. The scene and cues are illustrative.':id==='aerial'?'Fixed aerial view. Both measurements use the outer tyres and lane marking centers.':
  id==='split'?'Split view. Drag each driver view to rotate it independently.':
  focusPlayer.active?'Full-screen driver. Drag to rotate, pinch to zoom.':viewerLabel;
 $('viewer').setAttribute('aria-label',hint+(focusPlayer.active?' Tap to hide or show controls.':''));
 $('aerial').hidden=id!=='aerial'||!!coverage;
 const [label,key]=id==='split'?['Split view','split']:bodyViews.get(id)??views[id];
 text('bodyLabel',label);
 $('bodyButton').setAttribute('aria-label','Body view, '+label);
 $('bodyButton').querySelector('i').innerHTML=icon(key);
 for(const b of $('bodyMenu').children)b.setAttribute('aria-pressed',b.dataset.body===id);
}
function syncView(id){
 if(id!==currentView&&phoneView.matches&&!showing)doResize=true;
 if(currentView==='ar'||id==='ar')doResize=true;
 currentView=id;
 document.body.dataset.view=id;
 syncLegend();
 updateBody();
 focusPlayer.refreshLines();
 for(const el of $('partList').children)el.setAttribute('aria-pressed',el.dataset.part===id);
 $('inspect').querySelector('span').textContent=id==='pedals'?'Whole driver':'Footwell';
 $('inspect').querySelector('i').innerHTML=icon(id==='pedals'?'torso':'pedal');
 for(const el of $('viewMenu').querySelectorAll('[data-view]'))el.setAttribute('aria-pressed',el.dataset.view===id);
 $('viewButton').title='View · '+views[id][0];
 $('viewButton').setAttribute('aria-label','View, '+views[id][0]);
 $('viewButton').querySelector('i').innerHTML=icon(views[id][1]);
}
// Both headings stay still while switching groups. Rotation is independent
// so the presenter can orbit one close-up after another without restarting.
const viewGroups=['viewCameras','viewParts'];
function showViewGroup(group){
 for(const id of viewGroups){
  $(id).hidden=id!==group;
  $(id+'Toggle').setAttribute('aria-expanded',id===group);
 }
 $('viewMenu').scrollTop=0;
}
for(const id of viewGroups)$(id+'Toggle').onclick=()=>showViewGroup($(id).hidden?id:null);
$('viewClose').onclick=()=>{closeMenus();$('viewButton').focus({preventScroll:true})};
function viewChoice(group,id,[name,key]=views[id]){
 const b=document.createElement('button'),i=Object.keys(views).indexOf(id);
 b.innerHTML=icon(key)+'<span>'+name+'</span>';
 b.dataset.view=id;
 b.onclick=()=>view(id,group==='viewParts');
 if(i<8)b.dataset.key=i+1;
 $(group).append(b);
}
for(const id of ['ar','aerial','orbit','cockpit','front','side','top','sensor'])viewChoice('viewCameras',id);
for(const [id,name,key] of parts)viewChoice('viewParts',id,id==='face'?views.face:[name,key]);
// Split uses three linked views. Keep the previous single-camera choice
// intact so exiting restores the exact angle the viewer was inspecting.
$('openSplitView').onclick=()=>{
 if(!stage)return;
 if(coverage)coverageMode(false);
 if(showing)presentation(false);
 focusPlayer.openSplit();
};
for(const [id,name,key] of parts){
 const b=document.createElement('button');
 b.innerHTML=icon(key)+'<span>'+name+'</span>';
 b.title=name;b.dataset.part=id;b.setAttribute('aria-label',name);
 b.onclick=()=>view(id);
 $('partList').append(b);
}
// Use the Inspect cameras so a switch changes only the framing, never the clock.
const shortParts={ar:'AR drive',orbit:'Full body',legs:'Legs',pedals:'Pedals'};
const bodyViews=new Map();
for(const id of ['orbit','torso','face','eyes','arms','hands','legs','pedals','cockpit','ar','aerial']){
 const [,name,key]=parts.find(part=>part[0]===id)??[id,...views[id]];
 const label=shortParts[id]??name;
 bodyViews.set(id,[label,key]);
 const b=document.createElement('button');
 b.dataset.body=id;
 b.innerHTML=icon(key)+label;
 b.onclick=()=>{
  view(id);
  if($('bodyMenu').hidden)$('bodyButton').focus({preventScroll:true});
 };
 $('bodyMenu').append(b);
}
syncView('orbit');
document.querySelectorAll('[data-focus]').forEach(b=>b.onclick=()=>view(b.dataset.focus));
const compact=matchMedia('(max-width: 1120px), (max-height: 665px)');
function foldParts(fold){
 document.body.classList.toggle('folded',fold);
 $('foldParts').setAttribute('aria-expanded',!fold);
 dirty=true;
 const label=fold?'Expand body parts':'Collapse body parts';
 $('foldParts').setAttribute('aria-label',label);$('foldParts').title=label;
}
compact.addEventListener('change',()=>foldParts(compact.matches));
foldParts(compact.matches);
$('foldParts').onclick=()=>foldParts(!document.body.classList.contains('folded'));
// Folding the instruments and expanding the scene are independent choices.
// Coverage temporarily owns the right rail without changing either choice.
function layoutPanels(){
 const expanded=expandedDriver&&!coverage;
 // On a phone the two open panels would leave no room for the driver.
 // Borrow the signals space without losing the user's prior preference.
 const choosing=phoneView.matches&&!$('viewMenu').hidden;
 const visible=signalsOpen&&!expanded&&!coverage&&!choosing;
 document.body.classList.toggle('solo',!coverage&&!visible);
 document.body.classList.toggle('driver-expanded',expanded);
 $('signals').hidden=!visible;
 $('showSignals').hidden=!!coverage||visible||expanded;
 $('showSignals').setAttribute('aria-expanded',visible);
 const button=$('expandDriver');
 button.setAttribute('aria-pressed',expanded);
 const title=expanded?'Restore view':'Expand driver';
 button.querySelector('span').textContent=title;
 button.setAttribute('aria-label',title);
 button.querySelector('i').innerHTML=icon(expanded?'shrink':'expand');
 button.title=expanded?'Restore previous panels':'Enlarge the driver and hide side controls';
}
layoutPanels();
function togglePanel(){
 if(!stage)return;
 if(coverage){coverageMode(false);return}
 signalsOpen=$('signals').hidden;
 expandedDriver=false;
 closeMenus();
 layoutPanels();doResize=true;
 $(signalsOpen?'foldSignals':'showSignals').focus({preventScroll:true});
}
$('showSignals').onclick=$('foldSignals').onclick=togglePanel;
$('expandDriver').onclick=()=>{
 if(!stage||coverage)return;
 closeMenus();
 expandedDriver=!expandedDriver;
 layoutPanels();doResize=true;
};
Object.keys(layers).forEach((key,i)=>{
 let label=document.createElement('label');label.textContent=layerNames[i];let check=document.createElement('input');check.type='checkbox';check.checked=true;
 check.onchange=()=>{layers[key]=check.checked;syncLegend();coverage?.invalidate();dirty=true};check.id='toggle-'+key;
 label.append(check);$('layerOptions').append(label)
});
const trackingKeys=['gaze','head','face','arms','legs','hands','labels'];
function showTracking(on){
 $('tracking').checked=on;
 for(const key of trackingKeys){
  const option=$('toggle-'+key);
  option.disabled=!on;
  layers[key]=on&&option.checked;
 }
 syncLegend();
 dirty=true;
}
$('tracking').onchange=e=>showTracking(e.target.checked);
const alpha=$('opacity');
function opacity(){alpha.style.setProperty('--fill',alpha.value+'%');text('alpha',alpha.value+'%');stage?.cabin.setOpacity(+alpha.value/100);dirty=true}
alpha.oninput=opacity;
$('home').onclick=()=>view('orbit');
function zoom(amount){
 if(!stage)return;
 direct(false);handPreview=false;manualAngle=true;stage.zoom(amount);dirty=true;
}
$('zoomIn').onclick=()=>zoom(.83);
$('zoomOut').onclick=()=>zoom(1.2);
window.addEventListener('keydown',e=>{
 if(workload)return;
 if(document.body.classList.contains('belief-observer'))return;
 if(suite?.active||document.body.dataset.ready==='fallback')return;
 if(replayUI.open||review.open||guide.open||concept.open||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
 if(experiments?.active){experiments.key(e);return}
 if(focusPlayer.active){
  if(e.key.toLowerCase()==='t'&&!e.repeat){e.preventDefault();$('focusTracking').click();return}
  if(e.key==='Escape'&&!openFocusMenu()){focusPlayer.exit();return}
  if(e.key==='Tab')focusPlayer.reveal();
  if(e.code!=='Space'&&e.key!==' '&&e.key!=='Escape')return;
 }
 // Let the browser activate the focused control on keyup. A held key in
 // the 3D view should toggle playback just once, even on a slow frame.
 if(e.code==='Space'||e.key===' '){
  if(e.target.closest('button,input,select,textarea,summary,a[href],[contenteditable]'))return;
  e.preventDefault();
  if(!e.repeat)toggle();
  return;
 }
 if(e.key!=='Escape'&&e.target.closest('#weatherBox input,#weatherBox select,#alertMenu select,#driveBar button,#windscreenBar'))return;
 if(twin&&['e','c','h'].includes(e.key.toLowerCase()))return;
 if(e.key.toLowerCase()==='e'&&!e.repeat){e.preventDefault();$('experimental').click();return}
 if(e.key==='Escape'){
  if(menuIds.some(id=>!$(id+'Menu').hidden)){
   const open=menuIds.find(id=>!$(id+'Menu').hidden);
   if(open)$(open+'Button').focus({preventScroll:true});
   closeMenus();
  }
  else if(coverage?.expanded)coverage.expand(false);
  else if(coverage)coverageMode(false);
  else if(showing)presentation(false);
  else if(expandedDriver)$('expandDriver').click();
  return;
 }
 if(e.key.toLowerCase()==='c'&&!e.repeat){e.preventDefault();coverageMode(!coverage);return}
 if(e.key.toLowerCase()==='h'&&!e.repeat){e.preventDefault();coverage?.expand(false);$('gripButton').click();return}
 if(e.key.toLowerCase()==='t'&&!e.repeat){
  e.preventDefault();
  if(coverage)coverage.toggleOverlays();else showTracking(!$('tracking').checked);
  return;
 }
 if(e.key.toLowerCase()==='d'&&!e.repeat){e.preventDefault();togglePanel();return}
 if(e.target.tagName==='INPUT'&&e.target.id!=='time'&&e.target!==trace)return;
 if(e.key.toLowerCase()==='p'&&!e.repeat){e.preventDefault();presentation(!showing);return}
 if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();stepScenario(e.key==='ArrowUp'?-1:1);return}
 if(e.key==='r'||e.key==='R')view('orbit');
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(time+(e.key==='ArrowLeft'?-.1:.1))}
 if(/^[1-8]$/.test(e.key))view(Object.keys(views)[+e.key-1]);
});
let overrideLabel='';
function ui(s){
 const foot=currentView==='pedals';
 const drive=!!s.driveDuration,brakingNow=!twin&&!drive&&!s.emergency&&s.t>=30;
 document.body.classList.toggle('footwell',foot);
 document.body.classList.toggle('braking',brakingNow);
 $('stopPanel').hidden=!!twin||drive||s.emergency||!(foot||brakingNow);
 const speed=speedLabel(s);
 text('pedalLabel',s.systemPedals?'System input':'Pedal travel');
 const seekLabel=s.systemPedals?'Seek by system commands':'Seek by accelerator and brake travel';
 if(trace.getAttribute('aria-label')!==seekLabel)trace.setAttribute('aria-label',seekLabel);
 text('velocity',speed);text('stopSpeed',speed+' km/h');
 text('phoneSpeed',speed+' km/h');
 if(focusPlayer.split){
  text('phoneRoadSpeed',speed+' km/h');
  text('phoneAction',drive?s.phase:s.action);
  text('phoneResponse',twin?$('twinSource').textContent:s.emergency?'Emergency stop':drive?(s.modeled?'Modeled':'Weather only'):'Scripted');
 }
 for(const side of ['left','right']){
  const {state,contacts}=s.feet[side];
  text(side+'Foot',state);
  text(side+'Count',contacts===null?(s.systemPedals?'System control':'Returning'):contacts+(side==='right'?' total':'')+' contact'+(contacts===1?'':'s'));
  $(side+'Count').dataset.count=contacts??'–';
 }
 $('rightCount').title=s.systemPedals?'The system controls speed and braking':'Total contacts with either pedal in the selected script';
 $('footSignals').dataset.position=s.feet.right.state;
 for(const [id,k] of [['gas',s.throttle],['brake',s.brake]]){
  const percentage=Math.round(k*100)+'%'; text(id,id==='brake'&&s.emergency&&!s.speed?'Hold':percentage);
  $(id+'Bar').style.width=percentage;
 }
 text('action',s.action);
 const trip=s.closedTravel;
 const readout=$('closedTravel');
 readout.hidden=!trip;
 if(trip){
   const seconds=trip.seconds.toFixed(2),metres=trip.metres.toFixed(1);
   text('closedTravel',seconds+' s · '+metres+' m');
   readout.setAttribute('aria-label',metres+' metres travelled in '+seconds+' seconds with eyes closed');
 }else if(readout.textContent){
   readout.textContent='';
   readout.removeAttribute('aria-label');
 }
 document.querySelectorAll('.stages i').forEach((el,i)=>el.classList.toggle('on',s.t>=[30.6,31,32,35.6][i]));
 if(twin)replayUI.paint(s);
 else {text('clock',stamp(time));review.paint(span(),s)}
 $('time').value=String(time);$('time').style.setProperty('--fill',(100*time/span())+'%');
 trace.value=$('time').value;
 const x=Math.max(1,Math.min(227,228*time/span()));
 $('cursorLine').setAttribute('transform','translate('+x+' 0)');
 const dot=$('travelDot');
 dot.setAttribute('cx',x);dot.setAttribute('cy',41-Math.max(s.throttle,s.brake)*39);
 dot.setAttribute('fill',s.brake?pedalColors.brake:s.throttle?pedalColors.throttle:'#354c61');
 trace.setAttribute('aria-valuetext',time.toFixed(1)+' seconds, accelerator '+$('gas').textContent+', brake '+$('brake').textContent);
 if(!twin)alerts.paint(s);
 const liveLabel=alerts.label||(currentView==='ar'&&!twin&&!drive?(s.eyeState==='Closed'?'Eyes closed':s.zone):null);
 if(drive){
  text('drivePhase',s.phase);
  text('driveSpeed',speed);
  text('activeName',s.emergency?'Speed':s.modeled?'Modeled':'Weather only');
  text('driveDistance',(s.distance/1000).toFixed(2)+' km');
  text('comparisonName',s.emergency?'Braking distance':s.modeled?'Weather only':'Modeled');
  text('driveBase',s.emergency?s.travel.toFixed(1)+' m':s.comparison.toFixed(1)+' km/h');
  $('foldChapters').querySelector('span').textContent='Drive';
 }else if(!twin&&(index!==s.chapter||liveLabel!==overrideLabel)){
  overrideLabel=liveLabel;
  index=s.chapter;
  $('foldChapters').querySelector('span').textContent=liveLabel||chapterName(index);
  chapters.forEach((c,i)=>$('chapters').children[i].setAttribute('aria-current',!liveLabel&&i===index));
  const el=$('chapters').children[index];
  if(el&&!journal.plan)$('chapters').scrollLeft=el.offsetLeft-$('chapters').offsetLeft-($('chapters').clientWidth-el.offsetWidth)/2;
 }
 const fmt=(angle,a,b,precise=false)=>{const value=precise?Number((angle*180/Math.PI).toFixed(1)):Math.round(angle*180/Math.PI);return Math.abs(value)+'°'+(value>0?' '+a:value<0?' '+b:'')};
 text('gaze',s.zone);text('eyes',s.eyeState);
 text('mouth',s.jaw>.15?'Open':'Closed');
 text('yaw',fmt(s.yaw,'left','right'));text('pitch',fmt(s.pitch,'up','down'));
 text('wheelAngle',fmt(s.steer,'right','left',s.replay));
 text('phoneAngle',$('wheelAngle').textContent);
 document.querySelector('.steer i').style.transform='rotate('+s.steer+'rad)';
 updateGrip(s);
 $('eyes').classList.toggle('off',s.eyeState==='Closed');$('gaze').classList.toggle('off',s.eyeState==='Closed'||s.zone==='Instruments'||s.zone==='Away from road');
}
function resize(capture=false){
 if(exporting){
  stage.resize(frame);eyeBox=eyes;
 }else{
  const canvas=$('webgl'),v=$('viewer');
  const zoom=canvas.getBoundingClientRect().width/canvas.clientWidth;
  liveScale=showing?Math.min(3840/canvas.clientWidth,2160/canvas.clientHeight):Math.min(devicePixelRatio*zoom,4);
  const phone=focusPlayer.active||(phoneView.matches&&!coverage&&!showing);
  // The tighter full-body framing already fills the height on phones.
  const expanded=focusPlayer.active||(!coverage&&expandedDriver);
  stage.camera.zoom=currentView==='ar'?1:expanded?(phone&&currentView==='orbit'?1.035:1.13):1;
  stage.resize({scale:liveScale,top:v.offsetTop,left:v.offsetLeft,capture,phone});
  measureEye();
 }
 dirty=true;doResize=false;
 placeLayers();
}
function measureEye(){
 if(exporting)return;
 const base=$('webgl').getBoundingClientRect();
 const factor=$('webgl').clientWidth/base.width;
 const bounds=node=>{
  const r=node.getBoundingClientRect();
  return {x:(r.left-base.left)*factor,y:(r.top-base.top)*factor,width:r.width*factor,height:r.height*factor};
 };
 eyeBox=coverage?coverage.feeds.map(bounds):bounds($('eyeFrame'));
 dirty=true;
}
function readDrive(now){
 const sampleFrame=journal.read(time);
 const {physical,signals}=sampleFrame;
 time=signals.t;
 if(support.mode!==signals.mode)setSupport(signals.mode,true,false);
 if(grip.mode!==sampleFrame.grip)selectGrip(sampleFrame.grip,true,false);
 if(grip.moving){
  // Ease paused manual adjustments in wall time. The saved pose at
  // this simulation instant is the final selected contact.
  const base={...driverAt(time)};
  if(signals.systemSteering)base.leftRelease=base.rightRelease=0;
  const manual=grip.apply(base,now);
  if(!playing){
   for(const key of ['leftRelease','rightRelease','steer']){
    if(key==='steer'&&(signals.systemSteering||signals.lane?.assisted))continue;
    physical[key]=signals[key]=manual[key];
   }
  }
 }
 alerts.update(sampleFrame);
 return sampleFrame;
}
function paintAerial(output){
 drawAerial(output?.graphics||$('aerial'),lastState,weather.appearance(),output,liveScale);
 draw(stage,lastPose,lastState,layers,'aerial',output,liveScale);
}
// Workload borrows the original renderer and clock. Journals, replay imports,
// continuous routes and warning trials are never sampled for simulated scores.
let workload=null
function openWorkload(){openLayer(false)}
function openTransitions(page){
 if(focusPlayer.active)focusPlayer.exit()
 openLayer(true,page)
}
function openLayer(dynamic,page){
 if(!stage||workload||suite?.active||experiments?.active||focusPlayer.active||showing)return
 closeMenus()
 const dialog=$('dw-layer')
 const original={time,playing,position:stage.camera.position.clone(),target:stage.controls.target.clone(),spin:stage.controls.autoRotate,zoom:stage.camera.zoom}
 const shared=!dynamic&&!twin&&!coverage&&!weather.session.active&&!journal.plan&&span()===duration&&!alerts.label
 const initial=shared&&time<duration?time:0
 playing=false;syncPlay();alerts.silence()
 dialog.showModal()
 const mode={'Manual':'Manual','Pedal Support':'ACC','Steering Support':'LKA','Combined Support':'NOP'}[support.mode]||'Manual'
 const leave=()=>{
  if(!workload)return
  workload.dispose();workload=null
  dialog.onclose=null;dialog.replaceChildren()
  if(dialog.open)dialog.close()
  stage.camera.zoom=original.zoom
  resize()
  stage.setup(currentView,true)
  stage.camera.position.copy(original.position)
  stage.controls.target.copy(original.target)
  stage.controls.autoRotate=original.spin
  stage.controls.update()
  if(!shared)time=original.time
  playing=original.playing&&time<span()
  lastState=null;dirty=true;doResize=true;syncPlay()
  const href=new URL(location.href)
  const query=dynamic?'transitions':'workload'
  if(href.searchParams.has(query)&&href.protocol!=='file:'){
    href.searchParams.delete(query);history.replaceState(null,'',href)
  }
  const b=dynamic?page==='setup'?$('toolsButton'):$('supportButton'):$('dw-open');(b.offsetWidth?b:$('toolsButton')).focus({preventScroll:true})
 }
 workload=dynamic?mountTransitions(dialog,{stage,page,leave}):mountWorkload(dialog,{stage,initial,mode,leave,seek:t=>{if(shared)time=t}})
 dialog.onclose=leave
}
$('dynamic-open').onclick=()=>openTransitions('drive')
$('dw-open').onclick=openWorkload
const workloadNarrow=matchMedia('(max-width:1020px)')
function positionWorkload(){
 if(workloadNarrow.matches)$('toolsUtilities').prepend($('dw-open'))
 else document.querySelector('header .ds-tabs').before($('dw-open'))
}
workloadNarrow.addEventListener('change',positionWorkload)
positionWorkload()
let showingTurn=false;
function tick(now){
 if(document.body.dataset.ready==='fallback')return;
 if(workload){workload.tick(now);last=now;requestAnimationFrame(tick);return}
 if(suite?.active||experiments?.active)alerts.silence();
 if(suite?.active){
  if(doResize){resize();suite.invalidate()}
  suite.tick(now);last=now;requestAnimationFrame(tick);return;
 }
 if(experiments?.active){
  experiments.tick(now);last=now;requestAnimationFrame(tick);return;
 }
 if(doResize)resize();
 if(playing&&!document.hidden)setTime(time+Math.max(0,Math.min((now-last)/1000,.25))*rate,true);
 last=now;
 // Split is a deliberate camera choice. The end of a temporary hand
 // inspection must not send both panes back to the full-body camera.
 if(focusPlayer.split)handPreview=false;
 else if(handPreview&&(time<20||time>=25))view('orbit');
 if(!twin&&grip.moving)dirty=true;
 const moved=focusPlayer.split?focusPlayer.updatePair(now):stage.update(now);
 if(moved||dirty){
  const turning=!twin&&stage.ar&&!coverage&&!focusPlayer.split&&stage.windscreen.scene==='turn';
  if(!lastState||lastState.t!==time||(!twin&&grip.moving)||showingTurn!==turning){
   showingTurn=turning;
   let physical;
   if(twin){
    physical=lastState=twin.sample(time);
   }else{
    const frame=readDrive(now);
    physical=frame.physical;lastState=frame.signals;
    if(plotModel!==timelineModel())refreshTimeline();
   }
   if(turning){
    // Pose a display-only copy. Changing camera or scene, even while paused,
    // restores the original journal sample. Twin data never enters this branch.
    const d=lastState.distance??distanceAt(time*FPS);
    const route=rightTurn(d);
    const display=turnFrame(route,lastState);
    lastState={...lastState,...display,arRoute:route};
    physical={...physical,...display,handSteer:display.steer};
   }
   lastPose=stage.driver.pose(physical);
   stage.pedals.setPose(physical);
  }
  if(playing&&(time===alerts.stop?.end||time>=span())){
   // A standstill stays available for inspection even with Repeat enabled.
   if(loop&&!alerts.stop){
    if(nextDriveMode===support.mode){singleStop=false;resetJournal()}
    setTime(singleStop?30:0);requestAnimationFrame(tick);return;
   }
   playing=false;syncPlay();focusPlayer.reveal();
  }
 }
 // At standstill only the lamps change. Reuse the held pose, road and
 // shadow map and skip the full scene draw between flash edges.
 const hazardsOn=alerts.hazards(now);
 const relight=hazardsOn!==lastState.hazardsOn;
 lastState.hazardsOn=hazardsOn;
 if(moved||dirty||relight){
  const shot=automatic?follow(stage,time,!!twin||!!lastState.driveDuration,lastState.warningPhase):currentView;
  if(automatic&&shot!==currentView)syncView(shot);
  if(dirty)ui(lastState);
  stage.belt.visible=layers.belt;stage.seat.visible=layers.seat;
  if(focusPlayer.split){
   stage.camModel.setVisibility(0);
   weather.render(lastPose,null,null,lastState,frame=>focusPlayer.drawPair(stage,lastPose,lastState,frame));
   dirty=false;
   requestAnimationFrame(tick);
   return;
  }
  // Hide the physical housing when it would obscure the driver's face.
  const cameraPos=stage.camera.position,boom=stage.camModel.position;
  const face=lastPose.center.clone();face.y-=.045;
  const sightline=face.clone().sub(cameraPos).normalize();
  const centerline=boom.clone().sub(cameraPos);
  const obstructs=centerline.dot(sightline)>0&&centerline.length()<face.distanceTo(cameraPos);
  const clear=obstructs?centerline.clone().cross(sightline).length():1;
  const visibility=Math.max(0,Math.min(1,(clear-.105)/.085,(centerline.length()-.09)/.12));
  stage.camModel.setVisibility(!coverage&&layers.camera?visibility*visibility*(3-2*visibility):0);
  stage.windscreen.mode=twin?'Replay':support.mode;
  weather.render(lastPose,eyeBox,coverage,lastState);
  if(coverage)coverage.annotate(stage.camera,lastPose,lastState,liveScale,null,weather.occluder);
  else if(shot==='aerial')paintAerial(exporting?output.layers:null);
  else if(!$('graphics').hidden)draw(stage,lastPose,lastState,focusPlayer.active?focusPlayer.layers:layers,shot,exporting?output.layers:null,liveScale);
  if(exporting)output.compose(lastState,layers,currentView);
  dirty=false;
 }
 requestAnimationFrame(tick)
}
async function run(){
 await document.fonts.ready;
 stage=await buildStage($('webgl'),$('viewer'),(message,progress='')=>{
  text('loadPhase',message);text('loadProgress',progress);
 });
 if(observerReplay(stage))return;
 resize();opacity();$('signals').addEventListener('scroll',measureEye);
 stage.controls.addEventListener('start',()=>{
  if(workload||experiments?.active)return;
  direct(false);manualAngle=true;
  // A tap on the clean scene only toggles the controls. Wait for a drag
  // before handing the camera over from automatic rotation.
  if(!focusPlayer.active)spin(false);
 });
 stage.controls.addEventListener('change',()=>{dirty=true});
 const observer=new ResizeObserver(()=>{if(!exporting)doResize=true});
 observer.observe($('webgl'));observer.observe($('viewer'));observer.observe($('eyeFrame'));
 observer.observe($('sensorMarks'));observer.observe($('coverage'));
 observer.observe($('upperMarks'));observer.observe($('lowerMarks'));
 $('coverage').addEventListener('scroll',measureEye);
 installPicking($('viewer'));
 const params=new URLSearchParams(location.search),preset=params.get('hands'),focus=params.get('view');
 resolveToolLink(params);
 weather=createOrbitEnvironment(stage,environment,{
  clock:()=>time,close:closeMenus,invalidate:()=>{dirty=true},
  jump(t,run){
   singleStop=handPreview=false;lastState=null;
   layoutTimeline();
   if(vehicleModel()!==journal.vehicle)resetJournal();
   setTime(t);playing=run;syncPlay();doResize=true;
  },
  compare(frame){suite.open('environment',new URLSearchParams({frame,play:playing?'1':'0'}))}
 });
 const orbitParams=new URLSearchParams(params);
 if(params.get('lab')==='environment'&&params.get('drive')==='continuous')orbitParams.delete('event');
 weather.initialize(orbitParams);
 layoutTimeline();
 shortTimeline.addEventListener('change',layoutTimeline);
 if(params.has('weather')&&$('weatherButton').dataset.mode!=='Studio')stage.setup('orbit',true);
 if(params.get('tracking')==='off')showTracking(false);
 if(Object.hasOwn(grips,preset)){
  if(!systemControls(modes.includes(params.get('mode'))?params.get('mode'):modes[0]).steeringActive)
   choose(chapters.findIndex(c=>c[2]==='hand'));
  stage.setup('hands',true);selectGrip(preset,true);
 }
 if(params.has('scene'))setScene(params.get('scene'));
 if(Object.hasOwn(views,focus)){
  view(focus);stage.setup(focus,true);
 }
 if(params.has('coverage')){
  coverageMode(true);
  coverage.preset(params.get('coverage'));
  if(params.get('coverage')==='dual'&&params.get('expand')==='1')coverage.expand(true);
  coverage.trace(params.get('point'));
 }
 // Apply the shared script clock after presets, which can select a chapter.
 // Labs and experiments own their own clocks. Continuous drives use elapsed.
 const start=params.get('time')?.trim()??(focus==='ar'&&Object.hasOwn(moments,params.get('scene'))?String(moments[params.get('scene')]):'');
 if(start&&Number.isFinite(+start)&&!params.has('experiment')&&!params.has('lab')&&!weather.session.active)setTime(+start);
 setSupport(modes.includes(params.get('mode'))&&!params.has('experiment')?params.get('mode'):modes[0],true,false);
 // Keep prior demonstration links at their original event times.
 resetJournal(!explicitProfile&&['hands','gaze'].includes(params.get('warning'))&&!params.has('lab')&&!params.has('experiment'));
 if(!params.has('lab')&&!params.has('experiment')){
  const inspect=params.get('inspect')==='stop'&&!weather.session.active&&time===0;
  const inspectEnd=alerts.simulate(params.get('warning'),true,inspect);
  if(inspectEnd){
   setTime(inspectEnd,true);
   if(currentView==='orbit')stage.setup('corner',true);
  }
 }
 experiments=createExperiments(stage,()=>{
  closeMenus();return currentView;
 },()=>{
  last=performance.now();lastState=null;dirty=true;resize();
 },(t,delay,enabled)=>suite.open('sync',new URLSearchParams({time:t,fromTwin:'1',delay,enabled})));
 $('experimental').disabled=false;
 $('experimental').onclick=()=>experiments.open('posture');
 suite=createLabs({
  stage,environment,interaction,warningPrefs,openWindscreen,
  openExample(id,at){experiments.open(id,at)},
  openReplay(data,name){
   if(data)replayUI.load(data,name,false);
   else replayUI.show();
  },
  getSensors:()=>coverage?.sensors,
  getDrive:()=>weather.session.active?{...weather.session.snapshot(),playing,rate}:null,
  resumeDrive(config,t,play){
   // A lab inspection must not replace the drive behind its dialog. A
   // change to the actual scenario deliberately starts a new history.
   const before=weather.session.snapshot();
   if(before&&JSON.stringify(before.config)===JSON.stringify(config)){
    setTime(before.elapsed===t?time:t);
    playing=play&&time<span();syncPlay();
   }else weather.session.load(config,t,play);
  },
  showOrbit(frame,running,drive){
   direct(false);handPreview=false;singleStop=false;
   coverage?.expand(false);
   if(!drive)weather.select('Trace');
   if(!manualAngle||currentView!=='orbit'){stage.setup('orbit',true);syncView('orbit')}
   if(drive){
    selectGrip('timeline',true);
    return weather.session.load(drive.config,drive.elapsed,running);
   }
   resetJournal();setTime(frame/FPS);playing=running;syncPlay();
  },
  resume(){
   if(interaction.mode!==support.mode)setSupport(interaction.mode,true);
   alerts.restoreSettings();
   last=performance.now();lastState=null;dirty=true;resize();
  },
  edit(config,t){
   const mode=grip.mode,prior={seat:layers.seat,belt:layers.belt,support:interaction.mode,time,playing};
   const restoreHistory=journal.suspend();
   resetJournal();
   const setEquipment=values=>{
    for(const [key,show] of Object.entries(values)){
     layers[key]=show;$('toggle-'+key).checked=show;
    }
    coverage?.invalidate();dirty=true;
   };
   coverageMode(true);coverage.loadLens(config);seek(t);
   selectGrip('timeline',true);setSupport(modes[0],true);setEquipment({seat:true,belt:true});
   if(!$('coverage').classList.contains('tuning'))$('tuneSensor').click();
   return ()=>{
    restoreHistory();setTime(prior.time);
    selectGrip(mode,true,false);setSupport(prior.support,true,false);
    setEquipment({seat:prior.seat,belt:prior.belt});
    playing=prior.playing;syncPlay();refreshTimeline();
   };
  }
 });
 $('webgl').addEventListener('webglcontextlost',()=>{
  alerts.reset();
  focusPlayer.exit();
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  showFallback();
 });
 // This link fills the tab. Native full screen still requires a user tap.
 if(!params.has('lab')&&!params.has('experiment')&&!coverage){
  if(params.get('replay')==='synthetic')replayUI.example(false,Number.isFinite(+start)?+start:0);
  else if(params.get('replay')==='one-hand')replayUI.example(false,Number.isFinite(+start)?+start:0,'one-hand');
  else if(params.get('replay')==='import')replayUI.show();
 }
 if(focus==='ar'&&params.get('expand')==='1'&&!coverage&&!params.has('lab')&&!params.has('experiment'))focusPlayer.open();
 if(focus==='split'&&!coverage&&!params.has('lab')&&!params.has('experiment'))focusPlayer.openSplit();
 tick(performance.now());$('loading').hidden=true;document.body.dataset.ready='yes';
 $('dw-open').disabled=false;
 if(params.has('lab'))suite.open(params.get('lab'),params);
 else if(params.has('experiment'))experiments.open(params.get('experiment'),params.get('time'),params.get('study'),params);
 else if(params.has('transitions')){
  const open=params.get('transitions')
  openTransitions(open==='compare'?'review':['setup','commute','journey','designer','conflict','outage'].includes(open)?open:'drive')
 }
 else if(['1','eyes','pwr'].includes(params.get('workload')))openWorkload();
 else if(params.get('warnings')==='open'&&!params.has('replay')&&!coverage)$('alertButton').click();
}
run().catch(err=>{
 console.error(err);
 showFallback();
});

// OrbitControls owns the pointer while dragging. Only a single stationary
// tap selects a part, including on a paused frame. A pinch never selects.
function installPicking(viewer){
 let tap,hover,nextCheck=0;
 const hit=(x,y)=>{
  if(workload||currentView==='aerial'||currentView==='ar')return null;
  const r=viewer.getBoundingClientRect(),u=(x-r.left)/r.width,v=(y-r.top)/r.height;
  if(u<0||u>1||v<0||v>1)return null;
  return pickPart(stage,u,v);
 };
 function clearHover(){
  delete viewer.dataset.hit;
  viewer.removeAttribute('title');
  cancelAnimationFrame(hover);hover=null;
 }
 viewer.addEventListener('pointerdown',e=>{
  clearHover();
  if(workload||experiments?.active||(focusPlayer.active&&openFocusMenu())){tap=null;return}
  tap=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
 },true);
 viewer.addEventListener('pointermove',e=>{
  if(experiments?.active)return;
  if(tap&&Math.hypot(tap.x-e.clientX,tap.y-e.clientY)>5)tap=null;
  if(focusPlayer.active&&e.buttons&&!tap&&stage.controls.autoRotate)spin(false);
  if(focusPlayer.active||e.buttons||e.pointerType!=='mouse'||hover||performance.now()<nextCheck)return;
  hover=requestAnimationFrame(()=>{
   hover=null;nextCheck=performance.now()+65;
   const id=hit(e.clientX,e.clientY);
   if(!id){clearHover();return}
   viewer.dataset.hit=id;viewer.title='Inspect '+views[id][0].toLowerCase();
  });
 });
 viewer.addEventListener('pointerleave',clearHover);
 viewer.addEventListener('pointercancel',()=>{tap=null;clearHover()});
 viewer.addEventListener('pointerup',e=>{
  if(!tap||tap.id!==e.pointerId)return;
  const moved=Math.hypot(tap.x-e.clientX,tap.y-e.clientY);
  tap=null;
  if(moved>5)return;
  if(focusPlayer.active){focusPlayer.toggleControls();return}
  const id=hit(e.clientX,e.clientY);
  if(id)view(id);
 });
}
