import {icon} from './icons.js';
import {engagementMonitor,lapseMotion} from './orbit-monitor.js';
import {emergencyStop,speedLabel} from './orbit-stop.js';
import {warningThresholds} from './warning-study.js';
import {pedalsAt} from './motion.js';
import {warningChime,pulseIntensity} from './warning-chime.js';

const $=id=>document.getElementById(id);
const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
const actions=['hands','gaze'];
const colors={monitor:'blue',request:'amber',escalated:'red',direct:'red'};
// Once the short drive is already braking for its scheduled stop, keep
// that earlier stop and don't credit it to an outstanding warning.
const plannedFirst=(vehicle,at)=>vehicle===pedalsAt&&at>=32;

export function orbitAlerts({clock,playing,refresh,closeMenus,takeWheel,restart,prefs}){
 const box=$('alertBox'),banner=$('orbitWarning'),lamp=$('alertLamp');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const motion=lapseMotion(),monitor=engagementMonitor();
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
  const trigger=warning?.trigger??(motion.gaze.held?'gaze':'hands');
  return new URLSearchParams({trigger,delay:motion.gaze.held?'5':delay.value});
 }
 $('alertDelay').onchange=refresh;
 $('alertClose').onclick=dismiss;
 $('alertLab').onclick=()=>$('openWarnings').click();
 function dismiss(){
  closeMenus();$('alertButton').focus({preventScroll:true});
 }
 function controls(){
  $('alertHands').setAttribute('aria-pressed',String(motion.hands.held));
  $('alertGaze').setAttribute('aria-pressed',String(motion.gaze.held));
  delay.disabled=motion.hands.held||motion.gaze.held||!!warning||!!stop;
  $('alertHands').disabled=$('alertGaze').disabled=stopped||!!stop||taking!=null;
  write(info,stopped?'Drive stopped. Restart playback to try a warning.':stop?
   'The system is braking. Taking the wheel returns steering to the driver while braking continues.':explanation);
 }
 function reset(){
  motion.clear(clock(),true);monitor.reset();sound.silence();
  warning=taking=previous=stop=null;stopped=false;
  flashStart=null;delete banner.dataset.hazards;
  respond.hidden=respond.disabled=false;
  banner.hidden=true;box.dataset.color='green';
  controls();
 }
 function mode(active){
  // An intervention already in progress owns the brakes through standstill.
  // Even a confirmed return of steering must not resume cruise speed.
  if(active!==enabled){
   if(!stop)reset();
   else if(!active){motion.clear(clock(),true);taking=null;sound.silence()}
  }
  enabled=active;
  box.hidden=!active;
  $('gripBox').hidden=active;
  if(active&&playing())sound.unlock();
 }
 function simulate(id,initial=false,inspectStop=false){
  if(!enabled||stop||stopped||!actions.includes(id)||taking!=null)return;
  if(playing())sound.unlock();
  motion[id].set(!motion[id].held,clock(),inspectStop||!initial&&!playing());
  // A shareable still of the short demo assumes a confirmed lapse from
  // zero. Use the same deadlines and braking curve without playing audio.
  if(inspectStop)stop=emergencyStop(warningThresholds(id,+delay.value).intervention,pedalsAt);
  controls();
  if(!initial)dismiss();
  refresh();
 }
 $('alertHands').onclick=()=>simulate('hands');
 $('alertGaze').onclick=()=>simulate('gaze');
 respond.onclick=()=>{
  if(stop&&stopped){restart();return}
  const take=!!stop||warning?.phase==='direct';
  if(!playing()){
   if(stop)motion.clear(clock(),true);
   else reset();
   if(take)takeWheel();
  }else{
   motion.clear(clock());
   if(take)taking=clock()+.8;
   controls();
  }
  refresh();
 };
 function beforePose(t,vehicle){
  if(taking!=null&&t>=taking){
   // A slow frame can cross the braking and takeover deadlines together.
   if(!stop&&warning?.brakeAt<taking&&!plannedFirst(vehicle,warning.brakeAt)){
    stop=emergencyStop(warning.brakeAt,vehicle);
   }
   takeWheel();
  }
 }
 function update(frame,vehicle){
  const s=frame.signals;
  if(enabled&&!stop){
   warning=monitor.read(s,+delay.value);
   if(warning&&s.t>=warning.brakeAt&&!plannedFirst(vehicle,warning.brakeAt)){
    stop=emergencyStop(warning.brakeAt,vehicle);
   }
  }
  stop?.apply(frame);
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
   write($('alertPrompt'),stopped?'Stopped in '+s.travel.toFixed(1)+' m':'Emergency stop');
   banner.title='Hazard lights active · Speed and distance since automatic braking began';
   controls();
  }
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
  if(stopped!==(s.speed<=0)){
   stopped=s.speed<=0;
   // End the warning at standstill, without inventing a driver response.
   monitor.reset();sound.silence();warning=previous=null;
   banner.hidden=true;box.dataset.color=stopped?'idle':'green';
   controls();
  }
  if(stopped)return;
  const queued=motion.hands.held?'hands':motion.gaze.held?'gaze':null;
  // Suppress a transient release while a normal mode handover is settling.
  const visible=queued||warning&&(warning.elapsed>=.8||previous);
  if(!visible){
   if(!banner.hidden){banner.hidden=true;box.dataset.color='green';controls()}
   previous=null;sound.silence();return;
  }
  const {trigger,phase,age,first,elapsed}=warning??{
   trigger:queued,phase:'monitor',age:0,first:queued==='hands'?+delay.value:5,elapsed:0
  };
  const hands=trigger==='hands',direct=phase==='direct';
  const id=trigger+phase;
  if(previous!==id){
   previous=id;
   banner.removeAttribute('title');
   banner.hidden=false;banner.dataset.phase=phase;
   box.dataset.color=banner.dataset.color=colors[phase];
   lamp.innerHTML=icon(direct?'wheel':hands?'hand':'eye');
   const cue=hands?'Hold the wheel':'Look ahead';
   write($('alertPrompt'),direct?'Take the wheel':phase==='monitor'?
    hands?'Both hands off':'Looking away':phase==='escalated'?cue+' now':cue);
   controls();
  }
  const remaining=Math.ceil((first-elapsed)*10)/10;
  const countdown=warning?Math.max(0,Math.ceil((warning.brakeAt-s.t)*10)/10):0;
  const planned=!s.driveDuration&&warning?.brakeAt>=32;
  write($('alertStage'),taking!=null?'Returning control':phase==='monitor'?
   !warning&&!playing()?'On play':'Alert in '+remaining.toFixed(1)+' s':
   phase==='request'?'Reminder':planned?'Planned stop':
   phase==='escalated'&&!hands?'Urgent warning':'Braking in '+countdown.toFixed(1)+' s');
  respond.disabled=taking!=null;
  write(respond,direct?'Take over':'Respond');
  indicate(phase,age);
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.silence()});
 window.addEventListener('pagehide',sound.silence);
 lighting();
 return {mode,reset,simulate,syncPlay,beforePose,update,hazards,paint,restoreSettings,labParams,silence:sound.silence,
  get stop(){return stop},
  get label(){
   if(stop)return stopped?'Vehicle stopped':'Emergency stop';
   if(!enabled||stopped)return '';
   if(warning?.phase==='direct')return 'Take control';
   return motion.gaze.held?'Looking away':motion.hands.held?'Both hands off':'';
  },
  apply(pose){if(enabled)motion.apply(pose)}};
}
