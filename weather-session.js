import {conditions,conditionLabel,conditionPatch} from './environment-weather.js';
import {sessionDuration,weatherAt,weatherSequence,windTravel} from './weather-sequence.js';
import {FRAMES,FPS} from './environment-study.js';
import {icon} from './icons.js';

const cycle=FRAMES/FPS;
const targets=['Surprise',...conditions.filter(n=>n!=='Clear')];
const pad=n=>String(Math.floor(n)).padStart(2,'0');
const stamp=s=>pad(s/60)+':'+pad(s%60);
export function sessionLayout(){
 return `<details id="changingWeather"><summary>${icon('time')} Changing weather <span>10 min</span></summary>
 <div class="wxProgram">
 <div id="wxActive" hidden>
  <div class="wxTime"><b id="wxNow"></b><span>Run <output id="wxElapsed" for="wxSeek"></output></span></div>
  <input type="range" id="wxSeek" aria-label="Weather session elapsed seconds" min="0" max="${sessionDuration}" step="0.1">
  <div class="wxActions"><button id="wxRestart">Replay</button><button id="wxJump">See onset</button><button id="wxStop">End</button></div>
 </div>
 <label>Event<select id="wxTarget">${targets.map(name=>`<option>${name}</option>`).join('')}</select></label>
 <label id="wxStartRow" hidden>Start after (s)<input id="wxStart" type="number" min="0" max="540" step="1" value="300" required></label>
 <p id="wxHint"></p>
 <button id="wxRun"></button>
 <p>Starts clear. Driver motion repeats every 38 s. Weather changes the view only.</p>
 </div></details>`;
}

// The 10-minute demonstration has its own time coordinate. The driving
// controls address the current 38-second cycle. No trace edits are made.
export function createWeatherSession({base,activate,stop,jump,close}){
 const $=id=>document.getElementById(id);
 const panel=$('changingWeather'),target=$('wxTarget'),start=$('wxStart'),seek=$('wxSeek');
 let run=null,elapsed=0,displayed;
 function form(){
  const surprise=target.value==='Surprise';
  $('wxStartRow').hidden=surprise;
  $('wxHint').textContent=surprise?'Intermittent changes at unpredictable times. Replay repeats the same sequence.':
    start.validity.valid?`${target.value} at ${stamp(start.valueAsNumber)} for 45 s, with a gradual start and finish.`:'Enter a whole number from 0 to 540 seconds.';
  $('wxRun').textContent=surprise?'Start new surprise run':'Start scheduled run';
  $('wxRun').disabled=!surprise&&!start.validity.valid;
 }
 target.onchange=start.oninput=form;
 form();
 function move(t,play){
  elapsed=Math.max(0,Math.min(sessionDuration,t));
  jump(elapsed%cycle,play);
 }
 function begin(name,after,seed,t=0,play=true){
  const settings={...base(),...conditionPatch('Clear')};
  run={settings,events:weatherSequence({target:name,start:after,seed}),name,seed};
  displayed=null;
  panel.open=true;
  document.body.classList.add('weatherRun');
  $('wxActive').hidden=false;
  activate();
  move(t,play);
 }
 $('wxRun').onclick=()=>{
  if($('wxRun').disabled)return;
  begin(target.value,target.value==='Surprise'?300:start.valueAsNumber,crypto.getRandomValues(new Uint32Array(1))[0]);
  close();
 };
 $('wxRestart').onclick=()=>{move(0,true);close()};
 $('wxJump').onclick=()=>{
  const next=run.events.find(e=>e.start>elapsed+2)??run.events[0];
  move(Math.max(0,next.start-2),true);close();
 };
 $('wxStop').onclick=()=>{move(elapsed,false);stop(run.settings)};
 seek.oninput=()=>move(seek.valueAsNumber,false);
 function initialize(params){
  const name=targets.find(v=>v.toLowerCase()===params.get('event')?.toLowerCase());
  if(!name)return;
  const integer=(key,limit,fallback)=>{
   const n=Number(params.get(key));
   return params.has(key)&&Number.isInteger(n)&&n>=0&&n<=limit?n:fallback;
  };
  target.value=name;start.value=integer('after',540,300);form();
  begin(name,start.valueAsNumber,integer('seed',4294967295,1),integer('elapsed',sessionDuration,0),false);
 }
 function refresh(settings){
  const label=run.events.find(e=>elapsed>e.start&&elapsed<e.end)?.name||conditionLabel(settings),clock=stamp(elapsed);
  if(displayed!==label+clock){
   displayed=label+clock;
   $('wxNow').textContent=label+' · '+run.settings.period;
   $('wxElapsed').textContent=clock+' / 10:00';
   $('wxJump').textContent=run.name==='Surprise'?'Next change':'See onset';
   $('wxJump').title='Play from two seconds before the change';
   $('weatherButton').querySelector('span').textContent=label+' · Run '+clock;
   $('weatherButton').dataset.clock=clock;
   $('weatherButton').querySelector('i').innerHTML=icon('wx'+(conditions.includes(label)?label:'Clear'));
   $('weatherButton').setAttribute('aria-label','Changing weather · '+label+' · '+clock);
   $('weatherButton').title='Changing weather · '+label+' · '+clock+' · 38 s driver loop';
  }
  if(!panel.open||$('weatherMenu').hidden)return;
  seek.value=elapsed;
  seek.style.setProperty('--fill',100*elapsed/sessionDuration+'%');
 }
 return {
  initialize,refresh,
  clear(){run=null;document.body.classList.remove('weatherRun');$('wxActive').hidden=true;panel.open=false},
  pause(){move(elapsed,false)},
  get active(){return !!run},
  get elapsed(){return elapsed},
  get laps(){return Math.floor(elapsed/cycle)},
  get drift(){return windTravel(run.settings,run.events,elapsed)},
  get appearance(){return weatherAt(run.settings,run.events,elapsed)},
  get ended(){return elapsed>=sessionDuration},
  seekDrive(time){
   // Scrubbing to the right edge stays inside this cycle, even on repeated input.
   elapsed=Math.min(sessionDuration,Math.floor(elapsed/cycle)*cycle+Math.min(time,cycle-.001));
   return elapsed%cycle;
  },
  advance(dt,loop){
   elapsed+=dt;
   if(elapsed>=sessionDuration)elapsed=loop?elapsed%sessionDuration:sessionDuration;
   return elapsed%cycle;
  },
  replay(){move(0,true)}
 };
}
