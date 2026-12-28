import {conditions,conditionLabel} from './environment-weather.js';
import {sessionDuration,maxDuration,defaultStart,latestStart,weatherAt,windTravel} from './weather-sequence.js';
import {createContinuousRun} from './continuous-run.js';
import {icon} from './icons.js';

const targets=['Surprise','Steady',...conditions.filter(n=>n!=='Clear')];
const pad=n=>String(Math.floor(n)).padStart(2,'0');
export const stamp=s=>pad(s/60)+':'+pad(s%60);
export function sessionLayout(){
 return `<details id="changingWeather"><summary>${icon('time')} Continuous drive <span id="wxLength">10 min</span></summary>
 <div class="wxProgram">
 <div id="wxActive" hidden>
  <div class="wxTime"><b id="wxNow"></b><output id="wxElapsed" for="wxSeek"></output></div>
  <input type="range" id="wxSeek" aria-label="Drive elapsed seconds" min="0" max="${sessionDuration}" step="0.1">
  <div class="wxActions"><button id="wxRestart">Replay</button><button id="wxJump">See onset</button><button id="wxStop">End drive</button></div>
 </div>
 <label>Driver response<select id="wxResponse"><option value="modeled">Modeled</option><option value="fixed">Weather only</option></select></label>
 <p id="wxExplanation"></p>
 <div id="wxSetup">
 <strong>New drive</strong>
 <label>Duration<select id="wxDuration">${Array.from({length:maxDuration/60},(_,i)=>`<option value="${i+1}">${i+1} min</option>`).join('')}</select></label>
 <label>Weather<select id="wxTarget">${targets.map(name=>`<option>${name}</option>`).join('')}</select></label>
 <label id="wxStartRow" hidden>Start after (s)<input id="wxStart" type="number" min="0" step="1" value="300" required></label>
 <p id="wxHint"></p>
 <button id="wxRun"></button>
 </div>
 </div></details>`;
}

// The weather and the driver always sample the same absolute time. Changing
// the comparison mode swaps entire simulated histories at that timestamp.
export function createWeatherSession({base,activate,stop,jump,close,clock}){
 const $=id=>document.getElementById(id);
 const panel=$('changingWeather'),target=$('wxTarget'),start=$('wxStart'),seek=$('wxSeek');
 const minutes=$('wxDuration'),response=$('wxResponse');
 const length=()=>Number(minutes.value)*60;
 const adaptive=()=>response.value==='modeled';
 let run=null,displayed,demoTime=0;
 minutes.value=sessionDuration/60;
 function form(){
  const surprise=target.value==='Surprise',steady=target.value==='Steady',scheduled=!surprise&&!steady;
  start.max=latestStart(length());
  $('wxLength').textContent=(run?.duration||length())/60+' min';
  $('wxStartRow').hidden=!scheduled;
  $('wxHint').textContent=surprise?'Starts clear. Replay repeats the same sequence.':
    steady?'Keep the current weather and lighting.':
    start.validity.valid?`Starts clear. ${target.value} at ${stamp(start.valueAsNumber)} for 45 s, with a gradual start and finish.`:'Enter 0–'+start.max+' whole seconds to leave room for the event.';
  $('wxRun').textContent='Start '+minutes.value+' min drive';
  $('wxRun').disabled=scheduled&&!start.validity.valid;
  $('wxExplanation').textContent=adaptive()?'Simulated changes in speed, steering and gaze.':'The same driving pattern in all weather.';
  $('driveCompare').setAttribute('aria-pressed',String(adaptive()));
  $('driveCompare').querySelector('span').textContent=adaptive()?'Modeled response':'Weather only';
  $('activeName').textContent=adaptive()?'Modeled':'Weather only';
  $('comparisonName').textContent=adaptive()?'Weather only':'Modeled';
  $('driveCompare').title=adaptive()?'Pause and compare with weather only':'Pause and show the modeled response';
 }
 target.onchange=start.oninput=form;
 minutes.onchange=()=>{start.value=defaultStart(length());form()};
 function move(t,play){
  jump(Math.max(0,Math.min(run.duration,t)),play);
 }
 function setResponse(){
  form();
  if(run){
   run.vehicle=adaptive()?run.modeled:run.fixed;
   move(clock(),false);
  }
 }
 $('driveCompare').onclick=()=>{response.value=adaptive()?'fixed':'modeled';setResponse()};
 response.onchange=setResponse;
 form();
 function begin(name,after,seed,t=0,play=true,current=base()){
  if(!run)demoTime=clock();
  const duration=length();
  run=createContinuousRun({target:name,start:start.validity.valid?after:defaultStart(duration),
   seed,duration,response:response.value,settings:current});
  const {events}=run;
  // Scheduled events are visible immediately. Reveal surprise events only
  // as they occur, including when seeking backwards.
  const bands=$('weatherSpans');
  bands.replaceChildren(...events.map(e=>{
   const bar=document.createElement('i');
   bar.style.left=100*e.start/duration+'%';
   bar.style.width=100*(e.end-e.start)/duration+'%';
   return bar;
  }));
  bands.classList.toggle('surprise',name==='Surprise');
  displayed=null;
  panel.open=true;
  document.body.classList.add('weatherRun');
  $('wxActive').hidden=false;
  seek.max=duration;
  for(const id of ['wxJump','driveJump']){
   $(id).disabled=!events.length;
   $(id).title=events.length?'Play from two seconds before the change':'Weather stays constant';
  }
  $('wxJump').textContent=name==='Surprise'?'Next change':'See onset';
  $('driveJump').querySelector('span').textContent=$('wxJump').textContent;
  form();
  activate();
  move(t,play);
 }
 $('wxRun').onclick=()=>{
  if($('wxRun').disabled)return;
  begin(target.value,start.valueAsNumber,crypto.getRandomValues(new Uint32Array(1))[0]);
  close();
 };
 $('wxRestart').onclick=()=>{move(0,true);close()};
 $('wxJump').onclick=$('driveJump').onclick=()=>{
  const next=run.events.find(e=>e.start>clock()+2)??run.events[0];
  if(next){move(Math.max(0,next.start-2),true);close()}
 };
 $('wxStop').onclick=()=>stop(run.settings);
 $('driveExit').onclick=()=>{stop(run.settings);close()};
 seek.oninput=()=>move(seek.valueAsNumber,false);
 function initialize(params){
  const name=targets.find(v=>v.toLowerCase()===params.get('event')?.toLowerCase());
  const integer=(key,min,limit,fallback)=>{
   const n=Number(params.get(key));
   return params.has(key)&&Number.isInteger(n)&&n>=min&&n<=limit?n:fallback;
  };
  minutes.value=integer('minutes',1,maxDuration/60,sessionDuration/60);
  response.value=params.get('response')==='fixed'?'fixed':'modeled';
  start.value=integer('after',0,latestStart(length()),defaultStart(length()));
  target.value=name||'Surprise';form();
  if(name)begin(name,start.valueAsNumber,integer('seed',0,4294967295,1),integer('elapsed',0,length(),0),false);
 }
 const appearance=(t=clock())=>weatherAt(run.settings,run.events,t);
 const labelAt=(settings,t)=>run.events.find(e=>t>e.start&&t<e.end)?.name||conditionLabel(settings);
 function refresh(settings){
  const elapsed=Math.min(clock(),run.duration),label=labelAt(settings,elapsed),at=stamp(elapsed);
  if(run.name==='Surprise')$('weatherSpans').style.setProperty('--progress',100*elapsed/run.duration+'%');
  if(displayed!==label+at+settings.period){
   displayed=label+at+settings.period;
   $('wxNow').textContent=label+' · '+settings.period;
   $('wxElapsed').textContent=at+' / '+stamp(run.duration);
   $('weatherButton').querySelector('span').textContent=settings.period+' · '+label;
   $('weatherButton').querySelector('i').innerHTML=icon(conditions.includes(label)?'wx'+label:'weather');
   $('weatherButton').setAttribute('aria-label','Continuous drive · '+settings.period+' · '+label);
   $('weatherButton').title=label+' · '+run.duration/60+' min continuous drive';
  }
  if(!panel.open||$('weatherMenu').hidden)return;
  seek.value=elapsed;
  seek.style.setProperty('--fill',100*elapsed/run.duration+'%');
 }
 return {
  initialize,refresh,
  load(config,t,play){
   target.value=config.target;minutes.value=config.duration/60;response.value=config.response;
   start.value=config.start;form();
   begin(config.target,config.start,config.seed,t,play,config.settings);
  },
  snapshot(){
   return run?{config:{...run.config,response:response.value,settings:{...run.settings}},elapsed:Math.min(clock(),run.duration)}:null;
  },
  clear(){
   run=null;document.body.classList.remove('weatherRun');$('wxActive').hidden=true;
   panel.open=false;form();jump(demoTime,false);
  },
  light(patch){Object.assign(run.settings,patch)},
  get active(){return !!run},
  get duration(){return run?.duration},
  get vehicle(){return run.vehicle},
  get drift(){return windTravel(run.settings,run.events,clock())},
  get appearance(){return appearance()},
  sample(t){
   const state=run.pose(t,run.vehicle(t));
   state.driveDuration=run.duration;
   state.driveWeather=labelAt(appearance(t),t);
   state.modeled=adaptive();
  state.comparison=(adaptive()?run.fixed:run.modeled)(t).speed;
   return state;
  },
  glance(step){
   const at=clock(),g=run.pose.glances;
   const found=step>0?g.find(x=>x.time>at+.25):g.findLast(x=>x.time<at-.25);
   return found?.time??(step>0?run.duration:0);
  }
 };
}
