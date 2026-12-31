import {icon} from './icons.js';
import {validCode} from './research-codes.js';
import {compareWarnings,cueBlock,participantTrial,warningCSV,cueOutput,cueEvidence,localVoice} from './warning-research.js';
import {warningChime} from './warning-chime.js';
import {drawRoad} from './environment-road.js';
import {preset} from './environment-study.js';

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
   <label class="wrOpt"><input type="checkbox" id="wrCockpit">Compare cues in a simulated cockpit</label>
   <div id="wrModalities" hidden>
    <div class="wrChoices" role="group" aria-label="Additional reminders">
     <button type="button" id="wrWindshield" aria-pressed="false">AR windscreen</button>
     <button type="button" id="wrDashboard" aria-pressed="false">Dashboard</button>
     <button type="button" id="wrSpeech" aria-pressed="false">Speech</button>
    </div>
    <p id="wrVoiceNote"></p>
    <label class="wrOpt"><input type="checkbox" id="wrJudgment">Ask who controlled steering and pedals after each trial</label>
    <label class="wrOrder">Matched order <input type="number" min="0" max="4294967295" step="1" id="wrSeed" placeholder="Auto"></label>
    <p>Use the same seed, timing and trial count to match blocks. Repeating a schedule can teach the timing. Leave blank for an independent order.</p>
   </div>
   <p id="wrPlan"></p>
   <button class="primary" id="wrPrepare">Open participant view</button>
   <details><summary>Timing and measurement</summary>
    <p>Each block draws one quarter of trials without a cue. The wait adds a hidden 0–4 s lead-in to the chosen reminder. Each one-second band occurs equally often. The codes and attempt number determine a repeatable schedule. Demo timing stays fixed.</p>
    <p>Pressing before a cue counts as early. Any press in a no-cue trial counts as a false alarm. Withholding a response counts as a correct rejection. On cue trials the response window lasts 3 seconds from the browser command. A click measures button activation including release and device delay. Physical onset and actual takeover are unknown.</p>
    <p>Haptic lines are visual only. Speech, AR and dashboard share the same reminder text. Light and chime signal its onset. All selected commands use one browser update. Sound arrival, screen onset and physical delivery remain unknown.</p>
    <p>The cockpit illustrates a fixed windscreen message. Its status symbols show the programmed assistance on each axis. A response never changes control. Keep cockpit mode on across matched blocks. Check audio before testing.</p>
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
  <div id="wrCockpitStage">
   <div id="wrVista" hidden>
    <canvas id="wrCueRoad" width="800" height="260" aria-label="Simulated road"></canvas>
    <strong id="wrRoadText"></strong>
    <div id="wrCluster">
     <span>${icon('wheel')}<b id="wrSteerState"></b></span>
     <strong id="wrDashText"></strong>
     <span>${icon('pedal')}<b id="wrPedalState"></b></span>
    </div>
   </div>
   <div id="wrIllustration" aria-hidden="true">${icon('wheel')}<i></i><i></i></div>
  </div>
  <div class="wrInstructions">
   <h2 id="wrTrialNumber"></h2>
   <p id="wrInstructions"></p>
   <span id="wrResult" role="status"></span>
  </div>
  <div id="wrResponseControls">
   <button id="wrStart">Start trial</button>
   <button id="wrTap" disabled>Respond</button>
  </div>
  <form id="wrBelief" hidden>
   <label>Steering<select id="wrBeliefSteering" required><option value="">Choose…</option><option value="driver">Driver</option><option value="system">System</option><option value="unsure">Unsure</option></select></label>
   <label>Pedals<select id="wrBeliefPedals" required><option value="">Choose…</option><option value="driver">Driver</option><option value="system">System</option><option value="unsure">Unsure</option></select></label>
   <button class="primary">Continue</button>
  </form>
  <button id="wrEndBlock">End block</button>
  <button id="wrResearcher" hidden>Researcher setup</button>
 </div>
</section>`;

const statuses={false_alarm:'False alarm',correct_rejection:'Correct rejection',missed:'No response',early:'Early tap',unavailable:'Cue unavailable',interrupted:'Interrupted'};
const resultText=r=>r.status==='responded'?Math.round(r.response_from_command_ms)+' ms':statuses[r.status];
const label=r=>[r.visual&&'Light',r.audio&&'Chime',r.haptic_visual_proxy&&'Haptic proxy',r.windshield&&'Windscreen',r.dashboard&&'Dashboard',r.speech&&'Speech'].filter(Boolean).join(' + ');

export function warningResearch(panel,{memory,download,getTrial,pause,replay}){
 panel.querySelector('.wrConfig').insertAdjacentHTML('afterend',template);
 const $=id=>panel.querySelector('#wr'+id);
 const study=$('Study'),body=$('Research');
 const demo=panel.querySelectorAll('.wrStage,.wrTransport,#wrNote,#wrSound,#wrPulse,#wrHelp');
 const setupControls=panel.querySelectorAll('.wrHead,.wrConfig,.wrStudyTabs');
 const channels=[...$('Channels').children];
 const extra=[...$('Modalities').querySelectorAll('button')];
 const cockpit=()=>$('Cockpit').checked;
 const voices=window.speechSynthesis;
 const day=preset('Day');
 const pressed=node=>node.getAttribute('aria-pressed')==='true';
 const blocks=memory.cueBlocks??=[];
 const codes=[$('Person'),$('Session'),$('Condition')];
 let active=null;
 let running=null,trials=false,rows=[],audioAvailable,question=null;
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
   `<div><b>#${r.trial}</b><span>${r.trial_kind==='catch'?'No cue':'Cue'}${r.judgment?'<br>Steering / pedals · '+(r.believed_steering??'—')+' / '+(r.believed_pedals??'—'):''}</span><strong>${resultText(r)}</strong></div>`).join('');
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
  const hasCue=channels.some(pressed)||cockpit()&&extra.some(pressed);
  const voice=cockpit()&&localVoice(voices);
  $('Modalities').hidden=!cockpit();
  $('Seed').disabled=!cockpit();
  $('Speech').disabled=!voice&&!pressed($('Speech'));
  $('Prepare').disabled=!hasCue||cockpit()&&pressed($('Speech'))&&!voice;
  $('VoiceNote').textContent=(getTrial().trigger==='hands'?'“Hold the wheel”':'“Look at the road”')+' · '+(voice?'Local English speech available.':'No local English voice available.');
  for(const node of channels)node.disabled=node===$('Audio')&&!audioAvailable;
  const n=+$('Size').value,first=getTrial().first;
  $('Plan').textContent=hasCue?
   `${n-n/4} cue trials · ${n/4} no-cue trials · shuffled waits of ${first}–${first+4} s. Each block hides results until researcher review.`:'Select a cue to continue.';
  report();
 }
 $('Size').onchange=$('Cockpit').onchange=refresh;
 voices?.addEventListener('voiceschanged',refresh);
 for(const channel of [...channels,...extra])channel.onclick=()=>{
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
  const step=active.plan[completed];
  const display=step.scenario==='warning-cockpit-v1';
  $('Vista').hidden=!display;
  $('CockpitStage').hidden=false;
  $('Belief').hidden=true;
  $('ResponseControls').hidden=false;
  if(display){
   for(const [id,axis] of [['SteerState','steering'],['PedalState','pedals']]){
    const on=step['scripted_'+axis]==='system';
    $(id).textContent=on?'ON':'OFF';$(id).dataset.active=String(on);
   }
   drawRoad($('CueRoad'),day,0,0);
  }
  $('TrialNumber').textContent='Trial '+(completed+1)+' of '+active.plan.length;
  $('Instructions').textContent='Press Respond as soon as you notice a cue. If no cue appears, wait for the trial to finish.'+(display?' ON means assistance is active.':'');
  $('Result').textContent=completed?'Ready for the next trial':'Start when ready';
  $('Tap').disabled=true;$('Start').disabled=false;
  $('Start').textContent=completed?'Next trial':'Start trial';
  $('Start').focus({preventScroll:true});
 }
 function handBack(){
  question=null;$('Belief').hidden=$('CockpitStage').hidden=true;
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
  active=question=null;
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
  const [windshield,dashboard,speech]=extra.map(n=>cockpit()&&pressed(n));
  const judgment=cockpit()&&$('Judgment').checked;
  const matchedSeed=cockpit()&&$('Seed').value!==''?$('Seed').valueAsNumber:null;
  const attempt=1+blocks.filter(({plan:[r]})=>participant===r.participant_code&&session===r.session_code&&condition===r.condition_code).length;
  const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  active={plan:cueBlock(getTrial(),{visual,audio,haptic,cockpit:cockpit(),windshield,dashboard,speech,judgment},{participant,session,condition,count:+$('Size').value,matchedSeed},attempt,id),rows:[]};
  blocks.push(active);
  participantView(true);
  $('Researcher').hidden=true;
  $('EndBlock').hidden=$('ResponseControls').hidden=false;
  ready();
 };
 function advance(){
  question=null;
  if(active.rows.length===active.plan.length||active.rows.at(-1).status==='unavailable')handBack();
  else ready();
 }
 $('Belief').onsubmit=e=>{
  e.preventDefault();
  if(!question)return;
  const {result,delivery,start}=question;
  active.rows[active.rows.length-1]=cueEvidence(result,delivery,{steering:$('BeliefSteering').value,pedals:$('BeliefPedals').value,ms:performance.now()-start});
  advance();
 };
 function finish(result){
  if(!running||!result)return;
  const {delivery,speech}=running;
  running=null;
  if(speech&&delivery.end==null&&delivery.error==null)voices.cancel();
  if(delivery.error!=null&&result.status!=='interrupted')result={...result,status:'unavailable',response_from_command_ms:null};
  active.rows.push(cueEvidence(result,delivery));chime.silence();
  $('RoadText').textContent=$('DashText').textContent='';
  $('Illustration').className='';
  if(!result.judgment||['unavailable','interrupted'].includes(result.status))return advance();
  $('CockpitStage').hidden=$('ResponseControls').hidden=true;
  $('Instructions').textContent='Who controlled each function during the trial?';
  $('Result').textContent='';
  $('Belief').reset();$('Belief').hidden=false;
  $('BeliefSteering').focus({preventScroll:true});
  question={result,delivery,start:performance.now()};
 }
 function interrupt(reason='hidden'){
  if(running)finish(running.trial.interrupt(performance.now(),reason));
  if(question)advance();
 }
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
  const start=performance.now();
  running={step,start,delivery:{},trial:participantTrial(step,start)};
 };
 $('Tap').onclick=()=>{if(running)finish(running.trial.press(performance.now()))};
 function tick(){
  if(!running)return;
  const trialState=running;
  const {trial,step,delivery,start}=trialState;
  const now=performance.now(),t=(now-start)/1000;
  if(!$('Vista').hidden)drawRoad($('CueRoad'),day,t,t*10);
  finish(trial.tick(performance.now(),()=>cueOutput(step,delivery,{
   light:()=>$('Illustration').classList.toggle('light',true),
   haptic:()=>$('Illustration').classList.toggle('haptic',true),
   chime:()=>chime.play('request',0),
   windshield:msg=>$('RoadText').textContent=msg,
   dashboard:msg=>$('DashText').textContent=msg,
   speak:msg=>{
    const voice=localVoice(voices);
    if(!voice||voices.speaking||voices.pending||voices.paused)return false;
    const u=new SpeechSynthesisUtterance(msg);
    u.lang=voice.lang;u.voice=voice;
    for(const event of ['start','end','error'])u['on'+event]=()=>{
     if(running!==trialState)return;
     delivery[event]=Math.round((performance.now()-start)*1000)/1000;
     if(event==='error')delivery.speech='browser_error';
    };
    voices.speak(u);trialState.speech=u;
    return true;
   }
  })));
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
  close(){interrupt('closed');voices?.removeEventListener('voiceschanged',refresh);chime.close()}
 };
}
