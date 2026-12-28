import {icon} from './icons.js';
import {speedLabel} from './orbit-stop.js';
import {warningThresholds} from './warning-study.js';
import {warningChime,pulseIntensity} from './warning-chime.js';

const $=id=>document.getElementById(id);
const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
const actions=['hands','gaze'];
const colors={monitor:'blue',request:'amber',escalated:'red',direct:'red'};
export function orbitAlerts({clock,playing,refresh,closeMenus,restart,prefs,journal}){
 const box=$('alertBox'),banner=$('orbitWarning'),lamp=$('alertLamp');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 let hands=false,gaze=false;
 const delay=$('alertDelay'),respond=$('alertRespond');
 const info=$('alertInfo'),explanation=info.textContent;
 let enabled=false,warning,taking,previous,stopped=false,stop=null,flashStart=null;
 const sound=warningChime((on,available)=>{
  $('alertSound').innerHTML=icon(on?'sound':'mute')+(available?'Sound':'Unavailable');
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
 function labParams(){
  const trigger=warning?.trigger??(gaze?'gaze':'hands');
  return new URLSearchParams({trigger,delay:gaze?'5':delay.value});
 }
 delay.onchange=()=>{journal.command(clock(),'delay',+delay.value);refresh()};
 $('alertClose').onclick=dismiss;
 $('alertLab').onclick=()=>$('openWarnings').click();
 function dismiss(){
  closeMenus();$('alertButton').focus({preventScroll:true});
 }
 function controls(){
  $('alertHands').setAttribute('aria-pressed',String(hands));
  $('alertGaze').setAttribute('aria-pressed',String(gaze));
  delay.disabled=hands||gaze||!!warning||!!stop;
  $('alertHands').disabled=$('alertGaze').disabled=stopped||!!stop||taking!=null;
  write(info,stopped?'Drive stopped. Restart playback to try a warning.':stop?
   'The system is braking. Taking the wheel returns steering to the driver while braking continues.':explanation);
 }
 function reset(){
  sound.silence();warning=taking=previous=stop=null;stopped=hands=gaze=false;
  flashStart=null;delete banner.dataset.hazards;
  respond.hidden=respond.disabled=false;
  banner.hidden=true;box.dataset.color='green';
  controls();
 }
 function mode(active){
  enabled=active;
  box.hidden=!active;
  $('gripBox').hidden=active;
  if(active&&playing())sound.unlock();
 }
 function simulate(id,initial=false,inspectStop=false){
  if(!enabled||stop||stopped||!actions.includes(id)||taking!=null)return;
  if(playing())sound.unlock();
  journal.command(clock(),id,!(id==='hands'?hands:gaze),inspectStop||!initial&&!playing());
  if(!initial)dismiss();
  refresh();
  return inspectStop?warningThresholds(id,+delay.value).intervention+5:null;
 }
 $('alertHands').onclick=()=>simulate('hands');
 $('alertGaze').onclick=()=>simulate('gaze');
 respond.onclick=()=>{
  if(stop&&stopped){restart();return}
  journal.command(clock(),'respond',!!stop||warning?.phase==='direct',!playing());
  refresh();
 };
 function update(frame){
  const was=stop;
  ({warning,stop,taking,hands,gaze}=frame);
  if(was&&!stop||!enabled&&!stop){
   if(was||previous||!banner.hidden){
    sound.silence();previous=flashStart=null;
    delete banner.dataset.hazards;banner.hidden=true;box.dataset.color='green';
    respond.hidden=respond.disabled=false;
   }
  }
  stopped=frame.signals.speed<=0;
  if(+delay.value!==frame.delay)delay.value=String(frame.delay);
  controls();
 }
 function syncPlay(){
  if(playing()&&enabled)sound.unlock();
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
 function indicate(phase,age,audible=true){
  const intensity=pulseIntensity(phase,age,prefs.pulse??!reduce.matches);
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
 function paint(s){
  if(stop){paintStop(s);return}
  if(!enabled)return;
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
   trigger:queued,phase:'monitor',age:0,first:queued==='hands'?+delay.value:5,elapsed:0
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
 return {mode,reset,simulate,syncPlay,update,hazards,paint,restoreSettings,labParams,silence:sound.silence,
  get stop(){return stop},
  get label(){
   if(stop)return stopped?'Vehicle stopped':'Emergency stop';
   if(!enabled||stopped)return '';
   if(warning?.phase==='direct')return 'Take control';
   return gaze?'Looking away':hands?'Both hands off':'';
  }};
}
