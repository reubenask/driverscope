import {icon} from './icons.js';
import {speedLabel} from './orbit-stop.js';
import {inDriveThresholds} from './orbit-monitor.js';
import {warningChime,pulseIntensity} from './warning-chime.js';

const $=id=>document.getElementById(id);
const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
const actions=['hands','gaze'];
const defaults=[3,5,10];
const colors={monitor:'blue',request:'amber',escalated:'red',direct:'red'};
export function orbitAlerts({clock,playing,refresh,closeMenus,restart,prefs,journal}){
 const box=$('alertBox'),banner=$('orbitWarning'),lamp=$('alertLamp');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let hands=false,gaze=false,grip='timeline';
 const respond=$('alertRespond'),active=$('alertActive'),info=$('alertInfo');
 const fields=['alertFirst','alertSecond','alertThird'].map($);
 const tests=box.querySelector('.alertChoices');
 let warnings=true,timing=defaults,lastControls;
 let enabled=false,laneMode=false,warning,taking,previous,stopped=false,stop=null,flashStart=null;
 const lanePanel=$('lanePanel');
 const sound=warningChime((on,available)=>{
  $('alertSound').innerHTML=icon(on?'sound':'mute');
  $('alertSound').title=available?(on?'Mute warning chime':'Enable warning chime'):'Sound unavailable';
  $('alertSound').disabled=!available;
  $('alertSound').setAttribute('aria-pressed',String(on));
 });
 function lighting(){
  $('alertPulse').setAttribute('aria-pressed',String(prefs.pulse??!reduce.matches));
  refresh();
 }
 reduce.addEventListener('change',lighting);
 $('alertPulse').onclick=()=>{prefs.pulse=!(prefs.pulse??!reduce.matches);lighting()};
 $('alertSound').onclick=()=>{
  sound.toggle();prefs.muted=$('alertSound').getAttribute('aria-pressed')==='false';
  refresh();
 };
 function restoreSettings(){
  const muted=$('alertSound').getAttribute('aria-pressed')==='false';
  if(!$('alertSound').disabled&&muted!==!!prefs.muted)sound.toggle();
  lighting();
 }
 // Only expose increasing deadlines. The user can set any whole-second
 // sequence up to 30 seconds, without typing numbers or submitting a form.
 for(const field of fields){
  field.onchange=()=>{
   const next=fields.map(f=>+f.value);
   journal.command(clock(),'timing',next);refresh();
  };
 }
 active.onclick=()=>{
  if(playing()&&!warnings&&(enabled||laneMode))sound.unlock();
  if(!warnings)prepareLapse();
  journal.command(clock(),'warnings',!warnings);
  if(warnings)sound.silence();
  refresh();
 };
 $('alertClose').onclick=dismiss;
 function dismiss(){
  closeMenus();$('alertButton').focus({preventScroll:true});
 }
 function controls(){
  const key=[enabled,laneMode,warnings,timing,grip,hands,gaze,warning?.trigger,warning?.phase,!!stop,stopped,taking].join('|');
  if(key===lastControls)return;
  lastControls=key;
  const held=enabled&&(hands||gaze||!!warning);
  const busy=!!stop||taking!=null;
  const locked=busy||(held&&warnings);
  active.disabled=busy;
  active.setAttribute('aria-pressed',String(warnings));
  const status=!warnings?'Off':(!enabled&&!laneMode)||stopped?'Standby':'Active';
  write(active.querySelector('span'),status==='Standby'?'On · Standby':status);
  box.dataset.status=status;
  $('alertButton').title='Warnings · '+status;
  $('alertButton').setAttribute('aria-label','Warnings, '+status);
  // Keep the schedule available before choosing a support mode or turning
  // warnings on. Old shared exercises keep their own read-only deadlines.
  const legacy=!timing&&locked;
  const trigger=warning?.trigger||journal.current?.signals.warningTrigger||(gaze?'gaze':'hands');
  const limits=inDriveThresholds(trigger,warning?.first??journal.current?.delay??5,timing??(legacy?null:defaults));
  const values=timing??defaults;
  fields.forEach((f,i)=>{
   f.disabled=locked;
   if(legacy){
    const seconds=[limits.first,limits.escalation,limits.direct][i];
    const label=Number.isFinite(seconds)?seconds+' s':'None';
    f.replaceChildren(new Option(label,Number.isFinite(seconds)?String(seconds):''));
    return;
   }
   const low=i?values[i-1]+1:1,high=i===2?30:values[i+1]-1;
   if(f.options.length!==high-low+1||+f.options[0]?.value!==low){
    f.replaceChildren(...Array.from({length:high-low+1},(_,n)=>new Option((low+n)+' s',String(low+n))));
   }
   f.value=values[i];
  });
  write($('alertTiming'),legacy?'Replay · '+(trigger==='hands'?'Hands off':'Looking away')+' · Braking at '+limits.intervention+' s.':
   !enabled?'These times apply in Steering Support and Combined Support.':
   'From both hands off or looking away. Without a response, braking starts at '+limits.intervention+' s.');
  $('alertHands').setAttribute('aria-pressed',String(hands));
  for(const button of tests.querySelectorAll('[data-release]')){
   const selected=grip===button.dataset.release;
   button.setAttribute('aria-pressed',String(selected));
   button.title=selected?'Return both hands to the wheel':'Release only the '+button.dataset.release+' hand';
  }
  $('alertGaze').setAttribute('aria-pressed',String(gaze));
  write($('alertHands').querySelector('span'),hands?'Return hands':'Both hands off');
  write($('alertGaze').querySelector('span'),gaze?'Look ahead':'Look away');
  tests.hidden=!enabled||busy||stopped||(!warnings&&!held)||warning?.phase==='direct';
  $('alertHands').disabled=!warnings&&!hands;
  $('alertGaze').disabled=!warnings&&!gaze;
  write(info,stopped?'Restart the drive to try a warning.':stop?'Emergency braking is in progress.':
   laneMode?(warnings?'Pedal Support alerts when a tyre is within 0.50 m of the line.':'The 0.50 m edge alert is off. Steering corrections continue.'):
   !warnings?'Warnings are off. You can still set the times.':!enabled?'Manual records drift silently.':
   taking!=null?'Returning control to the driver.':warning?.phase==='direct'?'Take over on the main screen to resume steering.':
   held?'Respond before changing the times.':
   grip==='left'||grip==='right'?'One hand on · Tap the selection to return both.':'The hand timer starts when both hands are off.');
 }
 function reset(){
  sound.silence();warning=taking=previous=stop=null;stopped=hands=gaze=false;grip='timeline';
  flashStart=null;delete banner.dataset.hazards;
  respond.hidden=respond.disabled=false;
  lanePanel.hidden=banner.hidden=true;box.dataset.color='green';
  lastControls=null;
  controls();
 }
 function mode(active,lane=false){
  enabled=active;laneMode=lane;
  if((active||lane)&&warnings&&playing())sound.unlock();
  controls();
 }
 // Keep the original deadlines while replaying an old link. Once idle,
 // any new lapse must use the editable schedule, whichever control starts it.
 function prepareLapse(){
  if(!timing&&!stop&&taking==null&&(!warnings||!enabled||(!hands&&!gaze&&!warning)))
   journal.command(clock(),'timing',defaults);
 }
 function simulate(id,initial=false,inspectStop=false){
  if(!enabled||stop||stopped||!actions.includes(id)||taking!=null)return;
  if(playing()&&warnings)sound.unlock();
  if(!initial)prepareLapse();
  journal.command(clock(),id,!(id==='hands'?hands:gaze),inspectStop||!initial&&!playing());
  if(!initial)dismiss();
  refresh();
  return inspectStop?inDriveThresholds(id,5,journal.current.timing).intervention+5:null;
 }
 $('alertHands').onclick=()=>simulate('hands');
 for(const button of tests.querySelectorAll('[data-release]')){
  button.onclick=()=>{
   if(!enabled||stop||stopped||taking!=null)return;
   const side=button.dataset.release;
   journal.command(clock(),'grip',side===grip?'on':side,!playing());
   dismiss();refresh();
  };
 }
 $('alertGaze').onclick=()=>simulate('gaze');
 respond.onclick=()=>{
  if(stop&&stopped){restart();return}
  journal.command(clock(),'respond',!!stop||warning?.phase==='direct',!playing());
  refresh();
 };
 function update(frame){
  const was=stop;
  ({warning,stop,taking,hands,gaze,grip,warnings,timing}=frame);
  if(was&&!stop||(!enabled&&!laneMode||!warnings)&&!stop||laneMode&&!stop&&!banner.hidden){
   if(was||previous||!banner.hidden){
    sound.silence();previous=flashStart=null;
    delete banner.dataset.hazards;banner.hidden=true;box.dataset.color='green';
    respond.hidden=respond.disabled=false;
   }
  }
  stopped=frame.signals.speed<=0;
  controls();
 }
 function syncPlay(){
  if(playing()&&(enabled||laneMode)&&warnings)sound.unlock();
  else sound.silence();
 }
 // Keep a single real-time flasher across takeover, pause and brake hold.
 // It starts lit on the first braking frame, even at 2× playback.
 function hazards(now){
  if(!stop)return false;
  flashStart??=now;
  const lit=!(prefs.pulse??!reduce.matches)||(now-flashStart)%800<400;
  const value=lit?'on':'off';
  if(banner.dataset.hazards!==value)banner.dataset.hazards=value;
  return lit;
 }
 function indicate(phase,age,audible=true,pulseAge=age){
  const intensity=pulseIntensity(phase,pulseAge,prefs.pulse??!reduce.matches);
  if(!stop)lamp.style.setProperty('--intensity',intensity.toFixed(3));
  box.style.setProperty('--intensity',intensity.toFixed(3));
  if(playing()&&!document.hidden&&audible)sound.play(phase,age);
  else sound.silence();
 }
 function paintStop(s){
  stopped=s.t>=stop.end;
  const phase=stopped?'stopped':'braking';
  if(previous!==phase){
   previous=phase;
   banner.hidden=false;banner.dataset.phase=phase;
   box.dataset.color=banner.dataset.color=stopped?'amber':'red';
   lamp.style.removeProperty('--intensity');
   lamp.innerHTML=icon('hazards');

   banner.title='Hazard lights active · Speed and distance since automatic braking began';
   controls();
  }
  write($('alertPrompt'),stopped?'Stopped in '+s.travel.toFixed(1)+' m':'Emergency stop');
  const speed=speedLabel(s)+' km/h';
  write($('alertStage'),stopped?speed+' · Brake hold':speed+' · '+s.travel.toFixed(1)+' m');
  banner.style.setProperty('--progress',s.progress);
  respond.disabled=!stopped&&taking!=null;
  respond.hidden=!stopped&&!s.systemSteering;
  write(respond,stopped?'Restart':taking!=null?'Taking…':'Take over');
  indicate(phase,s.t-stop.start,!stopped&&s.systemSteering);
 }
 function laneCue(s){
  const {offset,heading,clearance,edge,signal,side,crossed,trim}=s.lane;
  lanePanel.dataset.cue=signal?'edge':'steady';
  $('laneCar').setAttribute('transform','translate('+(32+offset*40/3.6).toFixed(2)+' 21) rotate('+(heading*180/Math.PI).toFixed(2)+')');
  const name=side==='right'?'Right':'Left';
  lanePanel.dataset.side=edge?name[0]:'';
  write($('laneTitle'),s.speed<=0?'Stopped':crossed?name+' line crossed':edge?name+' edge':'Pedal Support');
  write($('laneReading'),Math.abs(clearance).toFixed(2)+' m '+(crossed?'over':'clear'));
  lanePanel.title='Simulated outer tyre clearance · Added steering '+(trim*180/Math.PI).toFixed(1)+'°';
  if(signal){
   box.dataset.color='amber';previous='lane';
   indicate('request',0,true,s.t);
  }else{
   sound.silence();previous=null;box.dataset.color=s.speed?'green':'idle';
  }
 }
 function paint(s){
  lanePanel.hidden=!laneMode||!!stop;
  if(laneMode&&!stop){laneCue(s);return}
  if(previous==='lane'){previous=null;sound.silence();box.dataset.color='green'}
  if(stop){paintStop(s);return}
  if(!enabled||!warnings)return;
  if(stopped){
   sound.silence();previous=null;banner.hidden=true;box.dataset.color='idle';return;
  }
  if(box.dataset.color==='idle')box.dataset.color='green';
  const queued=hands?'hands':gaze?'gaze':null;
  // Suppress a transient release while a normal mode handover is settling.
  const visible=queued||warning&&(warning.elapsed>=.8||previous);
  if(!visible){
   if(!banner.hidden){banner.hidden=true;box.dataset.color='green';controls()}
   previous=null;sound.silence();return;
  }
  const {trigger,phase,age,first,elapsed}=warning??{
   trigger:queued,phase:'monitor',age:0,first:timing?.[0]??5,elapsed:0
  };
  const manualCue=trigger==='hands',direct=phase==='direct';
  const id=trigger+phase;
  if(previous!==id){
   previous=id;
   banner.removeAttribute('title');
   banner.hidden=false;banner.dataset.phase=phase;
   box.dataset.color=banner.dataset.color=colors[phase];
   lamp.innerHTML=icon(direct?'wheel':manualCue?'hand':'eye');
   const cue=manualCue?'Hold the wheel':'Look ahead';
   write($('alertPrompt'),direct?'Take steering control':phase==='monitor'?
    manualCue?'Both hands off':'Looking away':phase==='escalated'?cue+' now':cue);
   controls();
  }
  const remaining=Math.ceil((first-elapsed)*10)/10;
  const countdown=warning?Math.max(0,Math.ceil((warning.brakeAt-s.t)*10)/10):0;
  const planned=!s.driveDuration&&warning?.brakeAt>=32;
  write($('alertStage'),taking!=null?'Returning control':phase==='monitor'?
   !warning&&!playing()?'On play':'Alert in '+remaining.toFixed(1)+' s':
   phase==='request'?'Reminder':planned?'Planned stop':
   phase==='escalated'&&!manualCue?'Urgent warning':'Braking in '+countdown.toFixed(1)+' s');
  respond.disabled=taking!=null;
  write(respond,direct?'Take over':'Respond');
  indicate(phase,age);
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.silence()});
 window.addEventListener('pagehide',sound.silence);
 lighting();
 return {mode,reset,simulate,prepareLapse,syncPlay,update,hazards,paint,restoreSettings,silence:sound.silence,
  settings(legacy){return {warnings,timing:legacy?null:timing??defaults}},
  get stop(){return stop},
  get label(){
   if(stop)return stopped?'Vehicle stopped':'Emergency stop';
   if(!enabled||!warnings||stopped)return '';
   if(warning?.phase==='direct')return 'Take control';
   return gaze?'Looking away':hands?'Both hands off':'';
  }};
}
