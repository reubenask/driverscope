import {icon} from './icons.js';
import {compareWarnings,participantTrial,warningCSV} from './warning-research.js';
import {warningChime} from './warning-chime.js';

const template=`<section id="wrResearch" hidden aria-label="Warning studies">
 <div class="wrStudyTabs">
  <button id="wrCompare">${icon('compareData')}Compare outcomes</button>
  <button id="wrParticipant">${icon('pulse')}Cue trials</button>
 </div>
 <div id="wrMatched" class="labCard wrSheet">
  <div class="wrSheetHead"><h2>Simulated responses</h2><button id="wrExportCompare">${icon('save')}CSV</button></div>
  <p id="wrCompareNote"></p>
  <div id="wrRows"></div>
  <p id="wrMatchScope"></p>
 </div>
 <div id="wrCues" hidden>
  <div class="labCard wrSheet">
   <h2>Participant response</h2>
   <p>Choose the first reminder. Start the trial and press <b>Respond</b> as soon as you notice a cue. The response window lasts 3 seconds.</p>
   <div id="wrChannels" role="group" aria-label="Reminder channels">
    <button id="wrVisual" aria-pressed="true">${icon('eye')}Light</button>
    <button id="wrAudio" aria-pressed="false">${icon('sound')}Chime</button>
    <button id="wrHaptic" aria-pressed="false">${icon('pulse')}Simulated haptics</button>
   </div>
   <div id="wrCueDisplay">
    <div id="wrIllustration" aria-hidden="true">${icon('wheel')}<i></i><i></i></div>
    <span id="wrResult" role="status">Ready</span>
    <div><button id="wrStart">Start trial</button><button id="wrTap" disabled>Respond</button></div>
   </div>
   <p>Haptic pulses appear as lines around the wheel. There is no physical vibration. Chime settings here apply only to cue trials.</p>
  </div>
  <div class="labCard wrSheet">
   <div class="wrSheetHead"><h2>Recorded trials <span id="wrCount"></span></h2><button id="wrExportTaps">${icon('save')}CSV</button></div>
   <p>Elapsed time from the browser cue command to a button press. Hardware delay is unknown and the fixed wait can be anticipated. These results do not establish driving ability.</p>
   <div id="wrLog"></div>
   <p>Saved in this tab until reload. CSV includes all trials, including early taps, misses and interruptions.</p>
  </div>
 </div>
</section>`;

const statuses={missed:'No response',early:'Early tap',unavailable:'Audio unavailable',interrupted:'Interrupted'};
const resultText=r=>r.status==='responded'?Math.round(r.response_from_command_ms)+' ms':statuses[r.status];
const label=r=>[r.visual&&'Light',r.audio&&'Chime',r.haptic_visual_proxy&&'Haptic proxy'].filter(Boolean).join(' + ');

export function warningResearch(panel,{memory,download,getTrial,pause,replay}){
 panel.querySelector('.wrConfig').insertAdjacentHTML('afterend',template);
 const $=id=>panel.querySelector('#wr'+id);
 const study=$('Study'),body=$('Research');
 const demo=panel.querySelectorAll('.wrStage,.wrTransport,#wrNote,#wrSound,#wrPulse,#wrHelp');
 const config=panel.querySelectorAll('.wrConfig button,.wrConfig select');
 const channels=[...$('Channels').children];
 const pressed=node=>node.getAttribute('aria-pressed')==='true';
 const log=memory.cueTrials??=[];
 let running=null,trials=false,rows=[],audioAvailable;
 const chime=warningChime((enabled,available)=>{
  audioAvailable=available;
  if(!available){
   $('Audio').disabled=true;
   $('Audio').title='Audio unavailable in this browser';
   $('Audio').setAttribute('aria-pressed','false');
  }
 });

 function compare(){
  const trial=getTrial();
  rows=compareWarnings(trial);
  const duration=trial.stop-trial.first;
  $('CompareNote').textContent=`Same 36 km/h start. Each delay begins with the first reminder at ${trial.first} s. Compare all four outcomes ${duration} s after that cue.`;
  $('Rows').innerHTML=rows.map(({label,record:r},i)=>{
   const confirmed=r.confirmation_after_reminder_s;
   const stopped=r.outcome==='stopped';
   const message=stopped?'Stopped':r.outcome==='takeover'?'Driver steering':trial.trigger==='gaze'?'Eyes forward':'Grip restored';
   const waiting=stopped?r.braking_after_reminder_s:confirmed;
   const value=stopped?r.braking_distance_m:r.distance_to_confirmation_m;
   return `<article class="wrOutcome" data-stop="${stopped}">
    <div><h3>${label}</h3><span>${message}</span></div>
    <div><b>${waiting} s</b><span>${stopped?'Brake onset':'Confirmed'}</span></div>
    <div><b>${value} m</b><span>${stopped?'Under braking':'To confirmation'}</span></div>
    <div class="wrTravel">
     <div><span>${r.distance_from_reminder_m} m from cue</span><strong>${r.speed_at_matched_time_kmh} km/h</strong></div>
     <div><i style="width:${100*waiting/duration}%"></i><i style="width:${100*(r.distance_from_reminder_m/10-waiting)/duration}%"></i></div>
    </div>
    <button data-replay="${i}" aria-label="Replay simulated outcome · ${label}">${icon('play')}<span>Replay</span></button>
   </article>`;
  }).join('');
  $('MatchScope').textContent=(trial.trigger==='gaze'?'The model confirms a glance back after 0.6 s. After the direct alert it requires steering control, which takes 0.8 s. ':'Grip returns 0.65 s after the simulated press. ')+
   'Blue marks travel before confirmation or braking. Green shows continued driving and orange shows the 5 s stop. Replays start one second before the reminder.';
 }
 $('Rows').onclick=e=>{
  const button=e.target.closest('button[data-replay]');
  if(!button)return;
  const branch=rows[+button.dataset.replay];
  show(false);replay(branch);
 };
 $('ExportCompare').onclick=()=>download('driverscope-simulated-outcomes.csv',warningCSV(rows.map(r=>r.record)));
 function report(){
  $('Count').textContent=log.length;
  $('ExportTaps').disabled=!log.length||!!running;
  $('Log').innerHTML=log.slice(-5).reverse().map(r=>
   `<div><b>#${r.trial}</b><span>${label(r)}</span><strong>${resultText(r)}</strong></div>`).join('');
 }
 $('ExportTaps').onclick=()=>download('driverscope-participant-cues.csv',warningCSV(log));
 function refresh(){
  const some=channels.some(pressed);
  $('Start').disabled=!some;
  $('Start').textContent=running?'Cancel':'Start trial';
  $('Tap').disabled=!running;
  for(const node of channels)node.disabled=!!running||node===$('Audio')&&!audioAvailable;
  for(const node of config)node.disabled=!!running||node===$('Delay')&&getTrial().trigger==='gaze';
  if(!some)$('Result').textContent='Select a cue';
  else if(running)$('Result').textContent='Respond when you notice a cue';
  report();
 }
 for(const channel of channels)channel.onclick=()=>{
  channel.setAttribute('aria-pressed',String(!pressed(channel)));
  $('Result').textContent='Ready';refresh();
 };
 function finish(result){
  if(!running||!result)return;
  running=null;log.push(result);chime.silence();
  $('Illustration').className='';
  $('Result').textContent=resultText(result);
  refresh();
  if(result.status==='unavailable')$('Result').textContent='Audio unavailable · choose another cue';
 }
 function interrupt(){if(running)finish(running.trial.interrupt(performance.now()))}
 $('Start').onclick=()=>{
  if(running){interrupt();return}
  const [visual,audio,haptic]=channels.map(pressed);
  if(audio)chime.unlock();
  running={visual,audio,haptic,trial:participantTrial(getTrial(),{visual,audio,haptic},log.length+1,performance.now())};
  refresh();$('Tap').focus();
 };
 $('Tap').onclick=()=>{if(running)finish(running.trial.press(performance.now()))};
 function tick(){
  if(!running)return;
  const {trial,audio,visual,haptic}=running;
  finish(trial.tick(performance.now(),()=>{
   if(audio&&!chime.play('request',0))return false;
   $('Illustration').classList.toggle('light',visual);
   $('Illustration').classList.toggle('haptic',haptic);
   return true;
  }));
 }
 function tab(participant){
  interrupt();trials=participant;
  $('Compare').setAttribute('aria-pressed',String(!trials));
  $('Participant').setAttribute('aria-pressed',String(trials));
  $('Matched').hidden=trials;$('Cues').hidden=!trials;
  if(trials)refresh();else compare();
 }
 function show(on,participant=trials){
  interrupt();pause();body.hidden=!on;
  study.setAttribute('aria-expanded',String(on));
  study.innerHTML=on?icon('video')+'Demo':icon('compareData')+'Study';
  for(const node of demo)node.hidden=on;
  $('Guide').hidden=true;$('Help').setAttribute('aria-expanded','false');
  if(on)tab(participant);
  panel.parentElement.scrollTop=0;
 }
 study.onclick=()=>show(body.hidden);
 $('Compare').onclick=()=>tab(false);
 $('Participant').onclick=()=>tab(true);
 return {get visible(){return !body.hidden},show,tick,interrupt,
  update(){if(!body.hidden)tab(trials)},
  close(){interrupt();chime.close()}
 };
}
