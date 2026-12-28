import {icon} from './icons.js';
import {warningTrial} from './warning-study.js';
import {warningScene} from './warning-scene.js';
import {warningResearch} from './warning-research-ui.js';
import {warningChime,pulseIntensity} from './warning-chime.js';
import {drawRoad} from './environment-road.js';
import {preset} from './environment-study.js';

const holding='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17a18 18 0 0 1 34 0M9 34a18 18 0 0 0 30 0M13 21q11-4 22 0m-22 5q9 2 9 15m13-15q-9 2-9 15"/><circle cx="24" cy="25" r="2"/><path d="M5 32q-3-3-2-9l1-4q.6-2 2-2h5q2 0 2 2v3l3-1q2 0 1 3l-5 5-1 4M43 32q3-3 2-9l-1-4q-.6-2-2-2h-5q-2 0-2 2v3l-3-1q-2 0-1 3l5 5 1 4"/></svg>';
const display={
 ready:['green','road','Ready to drive'],
 monitor:['blue','time','Monitoring'],
 request:['amber',null,'Reminder'],
 escalated:['red',null,'Urgent warning'],
 direct:['red','wheel','Direct control alert'],
 braking:['red','alert','No response'],
 stopped:['red','alert','Standstill'],
 recovered:['green','check','Response confirmed'],
 takeover:['green','check','Control returned']
};
const template=`<section id="warningLab" aria-label="Driver warning simulation">
 <div class="wrHead">
  <button id="wrBack" title="Back to interaction" aria-label="Back to interaction">${icon('left')}</button>
  <h1 tabindex="-1">Driver warnings</h1><span>Simulation</span>
  <button id="wrStudy" aria-controls="wrResearch" aria-expanded="false">${icon('compareData')}Study</button>
  <button id="wrSound"></button>
  <button id="wrPulse">${icon('pulse')}<span>Pulse</span></button>
  <button id="wrHelp" aria-label="Timing guide" aria-expanded="false" aria-controls="wrGuide">${icon('help')}</button>
  <button id="wrClose" aria-label="Close warnings">${icon('close')}</button>
 </div>
 <div id="wrGuide" class="labCard" hidden>
  <h2>Timing guide</h2>
  <p>This example starts at 36 km/h. The clock starts when the simulated lapse is confirmed. Times are selected deadlines for a single uninterrupted lapse. Each restart is a fresh trial.</p>
  <p>Green shows an engaged driver. Blue means the lapse timer is running. Amber asks the driver to respond. Red signals an urgent warning or a stop. The same chime repeats more often as urgency rises. <b>Sound</b> mutes the chime and <b>Pulse</b> holds the light steady.</p>
  <p><b>Both hands off.</b> The first reminder comes at 5 s. Choosing 10 s assumes the driver keeps watching the road and mirrors. The warning escalates 10 s after the reminder. With no response, braking starts another 10 s later.</p>
  <p><b>Looking away.</b> A non-driving glance triggers a reminder at 5 s and an urgent warning at 8 s. A return to the road must last 0.2 s. After the direct control alert at 13 s, the driver must also take steering. The UN example counts 10 s from the urgent warning, the GB example from the direct control alert.</p>
  <p><b>Limits.</b> Both examples assume a combined system with risk mitigation. Steering Support illustrates a steering-only phase of that system. Standalone steering products can follow different rules. The five-second stop, lights and chime are design choices. No physical vibration, live sensing, lockout testing or certification.</p>
  <p><a href="https://eur-lex.europa.eu/legal-content/EN/TXT/PDF/?uri=OJ%3AL_202501899#page=22" target="_blank" rel="noopener">UN R171, 01 series §5.5.4.2</a> · <a href="https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=A606486C4B8AFC2BE009FE3705E31B2E" target="_blank" rel="noopener">GB 47955-2026 record</a> · GB timing follows the <a href="https://picpolicy.mofcom.gov.cn/file/20250918/28361758181717694.pdf#page=21" target="_blank" rel="noopener">public consultation text §4.8.3</a>. Final official wording unverified.</p>
 </div>
 <div class="wrConfig">
  <select id="wrMode" aria-label="Support mode"><option>Combined Support</option><option>Steering Support</option></select>
  <div class="wrTabs" role="group" aria-label="Driver action">
   <button data-trigger="hands">${icon('hand')}Both hands off</button>
   <button data-trigger="gaze">${icon('eye')}Look away</button>
  </div>
  <select id="wrProfile" aria-label="Timing example"><option value="un">UN R171</option><option value="gb">GB 47955</option></select>
  <label for="wrDelay">First alert<select id="wrDelay"><option value="5">5 s</option><option value="10">10 s</option></select></label>
 </div>
 <div class="wrStage">
  <div class="wrView labCard">
   <canvas id="wrRoad" aria-label="Simulated road ahead"></canvas>
   <div class="wrDriver"><div id="wrScene"></div>
    <button id="wrCamera" title="Reset driver view" aria-label="Reset driver view">${icon('reset')}</button>
    <small>${icon('drag')} Drag to rotate</small>
   </div>
   <div class="wrSignals">
    <span>${icon('wheel')}<b id="wrHands"></b></span>
    <span>${icon('eye')}<b id="wrEyes"></b></span>
   </div>
  </div>
  <div class="wrInstrument">
   <div class="wrTelemetry"><span><b id="wrSpeed"></b> km/h</span>
    <span id="wrHazard" hidden>${icon('alert')} Hazards on</span><span id="wrAuthority"></span>
   </div>
   <div class="wrAlert">
    <div id="wrLamp" aria-hidden="true"></div>
    <div role="status" aria-atomic="true"><b id="wrStatus"></b><h2 id="wrPrompt"></h2></div>
   </div>
   <div class="wrProgress">
    <div><span id="wrNext"></span><b id="wrRemaining"></b></div>
    <div class="wrMeter"><div></div></div>
   </div>
   <div class="wrResponse">
    <button id="wrReturn"></button><button id="wrTake">Take control</button>
   </div>
  </div>
 </div>
 <div class="wrTransport labCard">
  <div class="wrPlayback">
   <button class="primary" id="wrPlay"></button>
   <button id="wrRestart" title="Reset trial and clear response" aria-label="Reset trial">${icon('reset')}</button>
   <output id="wrTime" for="wrScrub"></output>
   <input id="wrScrub" aria-label="Seconds since disengagement" type="range" min="-1" step=".01">
   <button id="wrRate" aria-label="Playback speed">1×</button>
  </div>
  <div id="wrEvents" role="group" aria-label="Jump to a warning stage"></div>
 </div>
 <p id="wrNote"></p>
</section>`;

export function mountWarnings(host,{stage,open,memory,params,download}){
 host.innerHTML=template;
 const $=id=>host.querySelector('#wr'+id);
 const panel=host.querySelector('#warningLab');
 const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value};
 const mode=$('Mode'),profile=$('Profile'),delay=$('Delay'),scrub=$('Scrub');
 const actions=host.querySelectorAll('[data-trigger]');
 mode.value=(params.get('mode')||memory.interaction?.mode)==='Steering Support'?'Steering Support':'Combined Support';
 profile.value=params.get('profile')==='gb'?'gb':'un';
 let trigger=params.get('trigger')==='gaze'?'gaze':'hands',handsDelay=params.get('delay')==='10'?10:5;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const prefs=memory.warningPrefs??={};
 panel.querySelector('h1').focus({preventScroll:true});
 let trial,playing=false,t=-1,last,dirty=true,rate=1,answers={},events,flashStart=null,branch='',note;
 const invalidate=()=>{dirty=true};
 const scene=warningScene(stage,$('Scene'),invalidate);
 const road=$('Road'),day={...preset('Day'),cloud:14};
 const meter=host.querySelector('.wrMeter div');
 const sound=warningChime((enabled,available)=>{
  const button=$('Sound');
  button.innerHTML=icon(enabled?'sound':'mute')+'<span>Sound</span>';
  button.disabled=!available;
  button.setAttribute('aria-pressed',String(enabled));
  button.title=available?'Warning chime':'Sound unavailable';
  button.setAttribute('aria-label',button.title);
 });
 if(prefs.muted)sound.toggle();
 function lighting(){
  const pulse=prefs.pulse??!reduce.matches;
  panel.dataset.pulse=String(pulse);
  $('Pulse').setAttribute('aria-pressed',String(pulse));
  $('Pulse').title='Pulsing warning light';
  $('Pulse').setAttribute('aria-label',$('Pulse').title);
  invalidate();
 }
 lighting();
 reduce.addEventListener('change',lighting);
 $('Pulse').onclick=()=>{prefs.pulse=panel.dataset.pulse!=='true';lighting()};
 $('Sound').onclick=()=>{sound.toggle();prefs.muted=$('Sound').getAttribute('aria-pressed')==='false'};
 $('Close').onclick=()=>host.closest('dialog').close();
 $('Back').onclick=()=>open('interaction');
 $('Camera').onclick=()=>{scene.reset();invalidate()};
 $('Help').onclick=()=>{
  const visible=$('Guide').hidden;
  if(visible)play(false);
  $('Guide').hidden=!visible;
  $('Help').setAttribute('aria-expanded',String(visible));
  host.scrollTop=0;invalidate();
 };
 function play(on){
  playing=on;last=performance.now();
  if(on)sound.unlock();else sound.silence();
  $('Play').innerHTML=icon(on?'pause':t>=trial.end?'repeat':'play');
  $('Play').setAttribute('aria-label',on?'Pause warning trial':t>=trial.end?'Replay warning trial':'Play warning trial');
  invalidate();
 }
 function seek(value){
  t=Math.min(trial.end,Math.max(-1,value));play(false);
 }
 const research=warningResearch(panel,{memory,download,getTrial:()=>trial,pause:()=>play(false),
  replay:choice=>{
   reset(trial.first-1);answers=choice.answers;branch=choice.label;
   $('Play').focus({preventScroll:true});play(true);
  }
 });
 function reset(start=-1){
  const hands=trigger==='hands';
  for(const button of actions)button.setAttribute('aria-pressed',String(button.dataset.trigger===trigger));
  delay.disabled=!hands;delay.value=String(hands?handsDelay:5);
  delay.title=hands?'10 s requires continued visual engagement':'Looking away always uses 5 s in this example';
  trial=warningTrial({mode:mode.value,profile:profile.value,trigger,delay:+delay.value});
  answers={};branch='';flashStart=null;scrub.max=trial.end;
  $('Events').innerHTML=trial.events.map(([at,id,title])=>`<button data-event="${id}" aria-label="${title} at ${at} seconds"><i></i><b>${at} s</b><span>${title}</span></button>`).join('');
  events=Array.from($('Events').children);
  events.forEach((b,i)=>b.onclick=()=>seek(trial.events[i][0]));
  const scope=mode.value==='Steering Support'?'Steering-only phase of a combined system. ':'';
  const timing=hands?(handsDelay===10?'10 s assumes eyes stay on the road and mirrors. ':'')+'Urgent warning 10 s after the first reminder.':
   (profile.value==='un'?'Braking starts 10 s after escalation.':'Braking starts 10 s after the direct control alert.');
  note=scope+timing+' '+(profile.value==='gb'?'GB example based on the consultation text. ':'')+'See the timing guide for assumptions.';
  seek(start);research.update();
 }
 const change=()=>{const run=playing;reset();if(run)play(true)};
 mode.onchange=profile.onchange=change;
 delay.onchange=()=>{handsDelay=+delay.value;change()};
 for(const action of actions)action.onclick=()=>{
  if(action.dataset.trigger===trigger)return;
  trigger=action.dataset.trigger;change();
 };
 $('Restart').onclick=()=>reset();
 $('Play').onclick=()=>{if(t>=trial.end)reset();play(!playing)};
 $('Rate').onclick=()=>{rate=rate===1?2:rate===2?.5:1;text('Rate',rate+'×')};
 scrub.oninput=()=>seek(+scrub.value);
 // Scrubbing replays the recorded branch. Responding earlier replaces
 // any future tap, without disturbing the part already observed.
 function respond(take){
  if(t<0||t>=trial.stop)return;
  branch='';
  if(take)answers={returnAt:answers.returnAt<=t?answers.returnAt:undefined,takeAt:t};
  else answers={returnAt:t};
  play(true);
 }
 $('Return').onclick=()=>{
  if(t<0){play(true);return}
  if(['recovered','takeover','stopped'].includes(panel.dataset.phase)){reset();play(true);return}
  respond(false);
 };
 $('Take').onclick=()=>respond(true);
 function onKey(e){
  if(research.visible)return;
  if(e.code==='Space'&&!e.target.closest('button,input,select,a')){
   e.preventDefault();if(!e.repeat)$('Play').click();
  }
 }
 function onVisibility(){if(document.hidden){play(false);research.interrupt()}}
 host.addEventListener('keydown',onKey);
 document.addEventListener('visibilitychange',onVisibility);
 const time=params.get('time')?.trim();
 reset(time&&Number.isFinite(+time)?+time:-1);
 if(['compare','cues'].includes(params.get('study')))research.show(true,params.get('study')==='cues');

 function paint(frame){
  dirty=false;
  const {phase,speed,hazards,systemSteering,systemPedals}=frame;
  const hands=trigger==='hands',direct=phase==='direct',braking=phase==='braking';
  const finished=['stopped','recovered','takeover'].includes(phase);
  const [color,glyph,label]=display[phase];
  const step=trial.events.findLastIndex(([at])=>at<=t);
  const at=trial.events[step]?.[0]??-1,next=trial.events[step+1];
  const age=t-at;
  if(panel.dataset.phase!==phase||panel.dataset.trigger!==trigger){
   panel.dataset.phase=phase;panel.dataset.trigger=trigger;panel.dataset.color=color;
   $('Lamp').innerHTML=glyph?icon(glyph):hands?holding:icon('eye');
  }
  text('Status',braking&&!systemSteering?'System braking':label);
  text('Note',branch?'Simulated replay · '+branch+'. Respond to explore another outcome.':note);
  const cue=hands?'Hold the wheel':'Look at the road';
  const prompts={
   ready:'Driver engaged',monitor:hands?'Both hands off':'Looking away',request:cue,escalated:cue+' now',
   direct:'Take steering control',braking:'Vehicle slowing',stopped:'Vehicle stopped',
   recovered:hands?'Hands back on wheel':'Eyes back on road',takeover:'Driver steering'
  };
  text('Prompt',prompts[phase]);
  // Use the playback clock for both the lamp and chime. The message
  // stays fully legible even at the dimmest point of a pulse.
  const intensity=pulseIntensity(phase,age,panel.dataset.pulse==='true');
  $('Lamp').style.setProperty('--intensity',intensity.toFixed(3));
  if(playing)sound.play(phase,age);
  text('Speed',(speed>0?Math.max(.1,speed):0).toFixed(1));
  $('Hazard').hidden=!hazards;
  const authority=hazards?phase==='stopped'?'System brake hold':systemSteering?'System braking':'Driver steers · system brakes':
   !systemSteering?systemPedals?'Driver steers · system speed':'Driver control':
   systemPedals?'System steers & controls speed':'Driver uses pedals';
  text('Authority',authority);
  text('Hands',frame.handsOff?'Both hands off':'Hands on wheel');
  text('Eyes',frame.eyesAway?'Looking away':frame.pose.zone);
  const ready=t<0;
  const nextStage={monitor:'Reminder',request:'Urgent warning',escalated:hands?'Braking':'Takeover alert',direct:'Braking',braking:'Standstill'};
  let nextLabel=nextStage[phase]+' in';
  if(ready)nextLabel=hands?'Driver will release the wheel':'Driver will look away';
  if(finished)nextLabel=hazards?'Hazard lights remain on':'Escalation cancelled';
  if(direct&&!frame.eyesAway)nextLabel='Steering required · braking in';
  text('Next',nextLabel);
  text('Remaining',!finished&&next?(Math.ceil(10*(next[0]-t))/10).toFixed(1)+' s':'');
  meter.style.transform='scaleX('+(finished?1:age/(next[0]-at))+')';
  const respondButton=$('Return');
  respondButton.hidden=braking||direct&&!frame.eyesAway;
  respondButton.disabled=!finished&&(frame.taking||frame.returning);
  text('Return',ready?playing?'Starting…':'Start trial':finished?'Run again':
   frame.returning?hands?'Returning hands…':'Looking ahead…':hands?'Return hands':direct?'Look only':'Look ahead');
  if(ready&&playing)respondButton.disabled=true;
  $('Take').hidden=!direct&&!braking;
  $('Take').disabled=frame.taking||!systemSteering;
  text('Take',!systemSteering?'Driver steering':frame.taking?'Taking control…':'Take control');
  text('Time',ready?'Ready':(Math.floor(t*10)/10).toFixed(1)+' s');
  scrub.value=t;
  scrub.style.setProperty('--fill',100*(t+1)/(trial.end+1)+'%');
  scrub.setAttribute('aria-valuetext',ready?'One second lead-in':t.toFixed(1)+' seconds');
  events.forEach((b,i)=>{
   const cancelled=frame.resolved!==null&&!hazards&&trial.events[i][0]>=frame.resolved;
   b.dataset.state=cancelled?'skipped':i===step?'active':i<step?'past':'future';
  });
  const ratio=Math.min(2,devicePixelRatio);
  const w=Math.round(road.clientWidth*ratio),h=Math.round(road.clientHeight*ratio);
  if(w&&h){
   if(road.width!==w||road.height!==h){road.width=w;road.height=h}
   drawRoad(road,day,t+1,frame.distance);
  }
  scene.draw(frame,panel.dataset.hazards==='on');
 }
 return {invalidate,tick(now){
  if(research.visible){research.tick();return}
  if(playing){
   t=Math.min(trial.end,t+Math.max(0,now-last)*rate/1000);last=now;
   if(t>=trial.end)play(false);
   invalidate();
  }
  // Match Orbit's 800 ms real-time flasher, including paused and held
  // standstill frames. Pulse off keeps the indicator steadily illuminated.
  const frame=dirty?trial.sample(t,answers):null;
  const hazards=frame?.hazards??flashStart!=null;
  if(hazards){
   flashStart??=now;
   const state=panel.dataset.pulse!=='true'||(now-flashStart)%800<400?'on':'off';
   if(panel.dataset.hazards!==state){panel.dataset.hazards=state;invalidate()}
  }else if(panel.dataset.hazards){
   flashStart=null;delete panel.dataset.hazards;invalidate();
  }
  if(dirty)paint(frame??trial.sample(t,answers));
 },close(){
  host.removeEventListener('keydown',onKey);
  document.removeEventListener('visibilitychange',onVisibility);
  reduce.removeEventListener('change',lighting);
  research.close();scene.close();sound.close();
 }};
}
