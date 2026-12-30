import {icon} from './icons.js';
import {validCode} from './research-codes.js';
import {compareWarnings,cueBlock,participantTrial,warningCSV} from './warning-research.js';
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
  <form class="labCard wrSheet" id="wrSetup">
   <h2>Set up a cue block</h2>
   <p>Use study codes only. Start with a letter or digit. Letters, digits, hyphens and underscores are allowed up to 32 characters.</p>
   <div class="wrCodes">
    <label>Participant<input id="wrPerson" placeholder="P01" required maxlength="32" autocomplete="off"></label>
    <label>Session<input id="wrSession" placeholder="S01" required maxlength="32" autocomplete="off"></label>
    <label>Condition<input id="wrCondition" placeholder="C01" required maxlength="32" autocomplete="off"></label>
    <label>Trials<select id="wrSize"><option>4</option><option selected>8</option><option>12</option><option>16</option><option>24</option></select></label>
   </div>
   <div id="wrChannels" role="group" aria-label="Reminder channels">
    <button type="button" id="wrVisual" aria-pressed="true">${icon('eye')}Light</button>
    <button type="button" id="wrAudio" aria-pressed="false">${icon('sound')}Chime</button>
    <button type="button" id="wrHaptic" aria-pressed="false">${icon('pulse')}Simulated haptics</button>
   </div>
   <p id="wrPlan"></p>
   <button class="primary" id="wrPrepare">Open participant view</button>
   <details><summary>Timing and measurement</summary>
    <p>Each block draws one quarter of trials without a cue. The wait adds a hidden 0–4 s lead-in to the chosen reminder. Each one-second band occurs equally often. The codes and attempt number determine a repeatable schedule. Demo timing stays fixed.</p>
    <p>Pressing before a cue counts as early. Any press in a no-cue trial counts as a false alarm. Withholding a response counts as a correct rejection. On cue trials the response window lasts 3 seconds from the browser command. A click measures button activation including release and device delay. Physical onset and actual takeover are unknown.</p>
    <p>Haptic lines are visual only. Check audio before testing. The display hides setup, results and block assignments from the participant. Return the device to the researcher after each block.</p>
   </details>
  </form>
  <div class="labCard wrSheet" id="wrRecords">
   <div class="wrSheetHead"><h2>Recorded trials <span id="wrCount"></span></h2><button id="wrExportTaps">${icon('save')}CSV</button></div>
   <label id="wrBlockPicker" hidden>Participant · session · condition · attempt<select id="wrBlocks"></select></label>
   <p id="wrRecordNote"></p>
   <div id="wrLog"></div>
   <p>Export each block before reloading or closing this tab. The CSV includes all attempted trials in the selected block, including interruptions. Nothing is uploaded.</p>
  </div>
 </div>
 <div id="wrCueDisplay" hidden>
  <div id="wrIllustration" aria-hidden="true">${icon('wheel')}<i></i><i></i></div>
  <div class="wrInstructions">
   <h2 id="wrTrialNumber"></h2>
   <p id="wrInstructions"></p>
   <span id="wrResult" role="status"></span>
  </div>
  <div id="wrResponseControls">
   <button id="wrStart">Start trial</button>
   <button id="wrTap" disabled>Respond</button>
  </div>
  <button id="wrEndBlock">End block</button>
  <button id="wrResearcher" hidden>Researcher setup</button>
 </div>
</section>`;

const statuses={false_alarm:'False alarm',correct_rejection:'Correct rejection',missed:'No response',early:'Early tap',unavailable:'Audio unavailable',interrupted:'Interrupted'};
const resultText=r=>r.status==='responded'?Math.round(r.response_from_command_ms)+' ms':statuses[r.status];
const label=r=>[r.visual&&'Light',r.audio&&'Chime',r.haptic_visual_proxy&&'Haptic proxy'].filter(Boolean).join(' + ');

export function warningResearch(panel,{memory,download,getTrial,pause,replay}){
 panel.querySelector('.wrConfig').insertAdjacentHTML('afterend',template);
 const $=id=>panel.querySelector('#wr'+id);
 const study=$('Study'),body=$('Research');
 const demo=panel.querySelectorAll('.wrStage,.wrTransport,#wrNote,#wrSound,#wrPulse,#wrHelp');
 const setupControls=panel.querySelectorAll('.wrHead,.wrConfig,.wrStudyTabs');
 const channels=[...$('Channels').children];
 const pressed=node=>node.getAttribute('aria-pressed')==='true';
 const blocks=memory.cueBlocks??=[];
 const codes=[$('Person'),$('Session'),$('Condition')];
 let active=null;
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
 function selected(){return blocks[$('Blocks').selectedIndex]}
 function report(){
  const block=selected(),log=block?.rows??[];
  $('BlockPicker').hidden=!block;
  $('Count').textContent=log.length;
  $('ExportTaps').disabled=!log.length;
  $('RecordNote').textContent=block?
   log.length+' of '+block.plan.length+' attempted · '+label(block.plan[0])+' · Seed '+block.plan[0].seed:
   'No trials recorded yet. Each participant block has a separate export.';
  $('Log').innerHTML=log.map(r=>
   `<div><b>#${r.trial}</b><span>${r.trial_kind==='catch'?'No cue':'Cue'}</span><strong>${resultText(r)}</strong></div>`).join('');
 }
 function listBlocks(){
  $('Blocks').replaceChildren(...blocks.map(({plan:[r]})=>new Option(
   [r.participant_code,r.session_code,r.condition_code,'Attempt '+r.attempt].join(' · ')
  )));
  $('Blocks').selectedIndex=blocks.length-1;
  report();
 }
 $('Blocks').onchange=report;
 $('ExportTaps').onclick=()=>{
  const {plan:[r],rows}=selected();
  download('driverscope-cues-'+[r.participant_code,r.session_code,r.condition_code,r.attempt,r.block_id].join('-')+'.csv',warningCSV(rows));
 };
 function refresh(){
  $('Prepare').disabled=!channels.some(pressed);
  for(const node of channels)node.disabled=node===$('Audio')&&!audioAvailable;
  const n=+$('Size').value,first=getTrial().first;
  $('Plan').textContent=channels.some(pressed)?
   `${n-n/4} cue trials · ${n/4} no-cue trials · shuffled waits of ${first}–${first+4} s. Each block hides results until researcher review.`:'Select a cue to continue.';
  report();
 }
 $('Size').onchange=refresh;
 for(const channel of channels)channel.onclick=()=>{
  channel.setAttribute('aria-pressed',String(!pressed(channel)));
  refresh();
 };
 function participantView(on){
  for(const element of setupControls)element.hidden=on;
  $('Cues').hidden=on;$('CueDisplay').hidden=!on;
  panel.parentElement.scrollTop=0;
 }
 function ready(){
  const completed=active.rows.length;
  $('TrialNumber').textContent='Trial '+(completed+1)+' of '+active.plan.length;
  $('Instructions').textContent='Press Respond as soon as you notice a cue. If no cue appears, wait for the trial to finish.';
  $('Result').textContent=completed?'Ready for the next trial':'Start when ready';
  $('Tap').disabled=true;$('Start').disabled=false;
  $('Start').textContent=completed?'Next trial':'Start trial';
  $('Start').focus({preventScroll:true});
 }
 function handBack(){
  $('TrialNumber').textContent='Block ended';
  $('Instructions').textContent='Return the device to the researcher.';
  $('Result').textContent='';
  $('EndBlock').hidden=$('ResponseControls').hidden=true;
  $('Researcher').hidden=false;
  $('Researcher').focus({preventScroll:true});
 }
 function leave(){
  if(!active)return;
  interrupt('closed');
  active=null;
  participantView(false);
  listBlocks();refresh();
  for(const field of codes)field.value='';
 }
 $('Researcher').onclick=()=>{leave();$('Person').focus()};
 $('EndBlock').onclick=()=>{interrupt('cancelled');handBack()};
 for(const field of codes)field.oninput=()=>field.setCustomValidity('');
 $('Setup').onsubmit=e=>{
  e.preventDefault();
  if(active||$('Prepare').disabled)return;
  const invalid=codes.find(field=>!validCode(field.value));
  if(invalid){
   invalid.setCustomValidity('Start with a letter or digit. Only letters, digits, hyphens and underscores are allowed.');
   invalid.reportValidity();return;
  }
  const [participant,session,condition]=codes.map(field=>field.value);
  const [visual,audio,haptic]=channels.map(pressed);
  const attempt=1+blocks.filter(({plan:[r]})=>participant===r.participant_code&&session===r.session_code&&condition===r.condition_code).length;
  const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  active={plan:cueBlock(getTrial(),{visual,audio,haptic},{participant,session,condition,count:+$('Size').value},attempt,id),rows:[]};
  blocks.push(active);
  participantView(true);
  $('Researcher').hidden=true;
  $('EndBlock').hidden=$('ResponseControls').hidden=false;
  ready();
 };
 function finish(result){
  if(!running||!result)return;
  running=null;active.rows.push(result);chime.silence();
  $('Illustration').className='';
  if(active.rows.length===active.plan.length||result.status==='unavailable')handBack();
  else ready();
 }
 function interrupt(reason='hidden'){if(running)finish(running.trial.interrupt(performance.now(),reason))}
 // The focused action changes between Start and Respond. Holding the
 // activation key must never count as a second, independent press.
 $('CueDisplay').onkeydown=event=>{
  if(event.repeat&&(event.key==='Enter'||event.key===' '))event.preventDefault();
 };
 $('Start').onclick=()=>{
  if(running||!active||$('EndBlock').hidden)return;
  const step=active.plan[active.rows.length];
  if(step.audio)chime.unlock();
  $('Result').textContent='Trial in progress';
  $('Start').disabled=true;$('Tap').disabled=false;
  $('Tap').focus({preventScroll:true});
  running={step,trial:participantTrial(step,performance.now())};
 };
 $('Tap').onclick=()=>{if(running)finish(running.trial.press(performance.now()))};
 function tick(){
  if(!running)return;
  const {trial,step}=running;
  finish(trial.tick(performance.now(),()=>{
   if(step.audio&&!chime.play('request',0))return false;
   $('Illustration').classList.toggle('light',step.visual);
   $('Illustration').classList.toggle('haptic',step.haptic_visual_proxy);
   return true;
  }));
 }
 listBlocks();
 function tab(participant){
  leave();trials=participant;
  $('Compare').setAttribute('aria-pressed',String(!trials));
  $('Participant').setAttribute('aria-pressed',String(trials));
  $('Matched').hidden=trials;$('Cues').hidden=!trials;
  if(trials)refresh();else compare();
 }
 function show(on,participant=trials){
  leave();pause();body.hidden=!on;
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
  close(){interrupt('closed');chime.close()}
 };
}
