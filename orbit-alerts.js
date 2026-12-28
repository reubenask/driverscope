import {icon} from './icons.js';
import {engagementMonitor,lapseMotion} from './orbit-monitor.js';
import {warningChime,pulseIntensity} from './warning-chime.js';

const $=id=>document.getElementById(id);
const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
const actions=['hands','gaze'];
const colors={monitor:'blue',request:'amber',escalated:'red',direct:'red'};

export function orbitAlerts({clock,playing,refresh,closeMenus,takeWheel,prefs}){
 const box=$('alertBox'),banner=$('orbitWarning'),lamp=$('alertLamp');
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const motion=lapseMotion(),monitor=engagementMonitor();
 const delay=$('alertDelay'),respond=$('alertRespond');
 const info=$('alertInfo'),explanation=info.textContent;
 let enabled=false,warning,taking,previous,stopped=false;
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
  delay.disabled=motion.hands.held||motion.gaze.held||!!warning;
  $('alertHands').disabled=$('alertGaze').disabled=stopped||taking!=null;
  write(info,stopped?'Drive stopped. Restart playback to try a warning.':explanation);
 }
 function reset(){
  motion.clear(clock(),true);monitor.reset();sound.silence();
  warning=taking=previous=null;stopped=false;
  banner.hidden=true;box.dataset.color='green';
  controls();
 }
 function mode(active){
  if(active!==enabled)reset();
  enabled=active;
  box.hidden=!active;
  $('gripBox').hidden=active;
  if(active&&playing())sound.unlock();
 }
 function simulate(id,initial=false){
  if(!enabled||stopped||!actions.includes(id)||taking!=null)return;
  if(playing())sound.unlock();
  motion[id].set(!motion[id].held,clock(),!initial&&!playing());
  controls();
  if(!initial)dismiss();
  refresh();
 }
 $('alertHands').onclick=()=>simulate('hands');
 $('alertGaze').onclick=()=>simulate('gaze');
 respond.onclick=()=>{
  const take=warning?.phase==='direct';
  if(!playing()){
   reset();
   if(take)takeWheel();
  }else{
   motion.clear(clock());
   if(take)taking=clock()+.8;
   controls();
  }
  refresh();
 };
 function beforePose(t){
  if(taking!=null&&t>=taking)takeWheel();
 }
 function syncPlay(){
  if(playing()&&enabled)sound.unlock();
  else sound.silence();
 }
 function paint(s){
  if(!enabled)return;
  if(stopped!==(s.speed<=0)){
   stopped=s.speed<=0;
   // End the warning at standstill, without inventing a driver response.
   monitor.reset();sound.silence();warning=previous=null;
   banner.hidden=true;box.dataset.color=stopped?'idle':'green';
   controls();
  }
  if(stopped)return;
  warning=monitor.read(s,+delay.value);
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
   banner.hidden=false;banner.dataset.phase=phase;
   box.dataset.color=banner.dataset.color=colors[phase];
   lamp.innerHTML=icon(direct?'wheel':hands?'hand':'eye');
   const cue=hands?'Hold the wheel':'Look ahead';
   write($('alertPrompt'),direct?'Take the wheel':phase==='monitor'?
    hands?'Both hands off':'Looking away':phase==='escalated'?cue+' now':cue);
   controls();
  }
  const remaining=Math.ceil((first-elapsed)*10)/10;
  write($('alertStage'),taking!=null?'Returning control':phase==='monitor'?
   !warning&&!playing()?'On play':'Alert in '+remaining.toFixed(1)+' s':
   phase==='request'?'Reminder':direct?'Take control':'Urgent warning');
  respond.disabled=taking!=null;
  write(respond,direct?'Take over':'Respond');
  const intensity=pulseIntensity(phase,age,prefs.pulse??!reduce.matches);
  lamp.style.setProperty('--intensity',intensity.toFixed(3));
  box.style.setProperty('--intensity',intensity.toFixed(3));
  if(playing()&&!document.hidden)sound.play(phase,age);
  else sound.silence();
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sound.silence()});
 window.addEventListener('pagehide',sound.silence);
 lighting();
 return {mode,reset,simulate,syncPlay,beforePose,paint,restoreSettings,labParams,silence:sound.silence,
  get label(){
   if(!enabled||stopped)return '';
   if(warning?.phase==='direct')return 'Take control';
   return motion.gaze.held?'Looking away':motion.hands.held?'Both hands off':'';
  },
  apply(pose){if(enabled)motion.apply(pose)}};
}
