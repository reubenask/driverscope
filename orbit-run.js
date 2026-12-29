import {gripControl,gripId,grips,handOff} from './grip.js';
import {orbitSupport} from './orbit-support.js';
import {engagementMonitor,inDriveThresholds,lapseMotion} from './orbit-monitor.js';
import {checkedTiming} from './warning-profiles.js';
import {emergencyStop} from './orbit-stop.js';
import {duration,pedalsAt} from './motion.js';
import {modes} from './interaction-study.js';
import {laneResponse} from './lane-response.js';
import {distanceAt} from './environment-clock.js';
import {FPS} from './environment-study.js';

// Commands use simulation seconds, not wall time. Reconstruction and export
// use the same cursor as playback. Only redraws and the flasher use wall time.
export const monitorHz=60;
const labels={monitor:'Lapse confirmed',request:'Reminder',escalated:'Urgent warning',direct:'Take steering control'};
const eps=1e-9;
const round=t=>Math.round(t*1e9)/1e9;
const triggerLabel=id=>id==='gaze'?'Gaze away':'Both hands off';

function checkedWarnings(value){
 if(typeof value!=='boolean')throw new TypeError('Warnings must be on or off');
 return value;
}
function timingLabel(timing){
 if(!timing)return 'Default warning times';
 if(Array.isArray(timing))return 'Warnings · '+timing.join(' / ')+' s';
 if(timing.profile==='un')return 'Warnings · UN R171';
 if(timing.profile==='gb')return 'Warnings · GB 47955';
 const times=key=>{
  const {first,escalation,direct,intervention}=inDriveThresholds(key,5,timing);
  return [first,escalation,direct,intervention].join('/')+' s';
 };
 return 'Custom · Hands '+times('hands')+' · Eyes '+times('gaze');
}

function cursor(config,commands,emit){
 const {vehicle,drive,limit}=config;
 let {warnings,timing}=config;
 const grip=gripControl(),support=orbitSupport(grip),motion=lapseMotion(),monitor=engagementMonitor();
 const path=laneResponse(config.mode);
 const distance=(t,state)=>state?.distance??(stop&&t>=stop.start?stop.sample(t).distance:
  vehicle===pedalsAt?distanceAt(t*FPS):vehicle(t).distance??distanceAt(Math.min(t,duration)*FPS));
 let delay=config.delay,pos=0,grid=0,clock=-1,warning,stop,trigger,taking,phase,scheduled=false,watchUntil=-1;
 grip.select(config.grip,{},0,0);
 support.select(config.mode,0,true);
 function clear(t){
  motion.clear(t,true);monitor.reset();warning=taking=phase=null;
 }
 function mode(next,t,instant){
  const was=support.machine.steeringActive;
  path.change(distance(t),stop?'stop':next);
  support.select(next,t,instant);
  if(was!==support.machine.steeringActive)clear(t);
  if(!instant)watchUntil=t+1;
 }
 function pose(t){
  const state=drive?.(Math.min(limit,t));
  if(state)state.t=t;
  const frame=support.at(t,t*1000,state,support.machine.steeringActive?motion.apply:null);
  if(stop)stop.apply(frame);
  return frame;
 }
 // The warning shortcut, hand cards and wheel picker all write to one
 // contact track. A cue cannot silently override the next hand choice.
 function contact(id,t,instant){
  grip.select(id,pose(t).signals,t*1000,instant?0:720);
  watchUntil=t+1;
 }
 function held(trigger){
  return trigger==='hands'?grip.mode==='both':motion.gaze.held;
 }
 function apply(c){
  const {t,type,value,instant}=c;
  if(type==='mode'){
   pose(t); // capture both limbs at this instant before blending
   if(warning&&!stop&&![modes[1],modes[3]].includes(value))emit(t,'cancel','Monitoring ended by mode change');
   mode(value,t,instant);emit(t,type,value);
  }else if(type==='grip'){
   contact(value,t,instant);
   emit(t,type,grips[value]?.name??'Follow scripted grip');
  }else if(type==='delay'){
   delay=value;emit(t,type,'Hands reminder · '+value+' s');
  }else if(type==='warnings'){
   if(warnings===value||stop)return;
   warnings=value;
   // Keep the simulated pose. Re-enabling during a held lapse starts
   // monitoring at this instant, never at the earlier input time.
   monitor.reset();warning=phase=null;
   emit(t,type,value?'Warnings on':'Warnings off');
  }else if(type==='timing'){
   if(warning||stop||taking!=null)return;
   timing=value;
   emit(t,type,timingLabel(timing));
  }else if(type==='respond'){
   emit(t,type,value?'Takeover requested':'Response pressed');
   if(grip.mode==='both'||value)contact('on',t,instant);
   motion.clear(t,instant);
   if(value)taking=instant?t:round(t+.8);
   else if(instant&&warning?.phase!=='direct'){clear(t);emit(t,'recovered','Return confirmed')}
   watchUntil=t+1;
  }else{
   if(type==='hands')contact(value?'both':'on',t,instant);
   else motion.gaze.set(value,t,instant);
   watchUntil=t+1;
   emit(t,'input',value?triggerLabel(type)+' requested':type==='hands'?'Return hands requested':'Return gaze requested');
  }
 }
 function brake(at){
  if(stop||vehicle===pedalsAt&&at>=32)return;
  stop=emergencyStop(at,vehicle);trigger=warning.brakeTrigger??warning.trigger;
  path.change(distance(at),'stop');
  emit(at,'braking','Emergency braking · Hazards active',trigger);
 }
 function check(t){
  if(taking!=null&&taking<=t+eps){
   if(warning&&warning.brakeAt<taking-eps)brake(warning.brakeAt);
   const at=taking;
   grip.select('on',{},at*1000,0);
   pose(at);
   mode(stop||support.machine.pedalsActive?modes[2]:modes[0],at,false);
   emit(at,'takeover','Steering returned to driver');
   taking=null;
  }
  if(stop||!warnings||!support.machine.steeringActive)return;
  const {signals:s}=pose(t);
  const old=warning;
  warning=monitor.read(s,delay,timing);
  if(!warning){
   if(old&&phase&&s.speed)emit(t,'recovered','Return confirmed');
   phase=null;return;
  }
  const key=warning.trigger+warning.phase;
  if(phase!==key&&(warning.elapsed>=.8||held(warning.trigger)||phase)){
   phase=key;
   emit(t,warning.phase,labels[warning.phase]+' · '+triggerLabel(warning.trigger),warning.trigger);
  }
  if(t>=warning.brakeAt-eps)brake(warning.brakeAt);
 }
 function read(target){
  if(target<clock-eps)throw Error('Use a new cursor to rewind');
  // Skip idle stretches (up to 30 minutes) with no lapse or handover.
  // Active detection always walks an absolute grid plus exact input times.
  while(true){
   const next=commands[pos]?.t??Infinity;
   const watching=(!stop&&warnings&&support.machine.steeringActive&&
    (held('hands')||motion.gaze.held||warning||grid/monitorHz<=watchUntil));
   if(!watching)grid=Math.max(grid,Math.floor(Math.min(target,next,taking??Infinity)*monitorHz));
   const deadline=watching&&warning?warning.nextAt:Infinity;
   const at=Math.min(grid/monitorHz,next,taking??Infinity,deadline);
   if(at>target+eps||stop&&at>stop.end+eps)break;
   // An action triggered from a displayed instant occurs *after* due
   // deadlines at that instant. This matters when responding on the
   // first braking frame, including a paused event inspection.
   const due=at>=grid/monitorHz-eps;
   if(due)grid++;
   if(due||deadline<=at+eps||taking!=null&&taking<=at+eps)check(at);
   while(commands[pos]?.t<=at+eps){
    apply(commands[pos++]);check(at);
   }
  }
  const t=stop?Math.min(stop.end,target):target;
  if(stop&&t>=stop.end&&clock<stop.end)emit(stop.end,'stopped','Standstill · Brake hold');
  if(!drive&&!stop&&!scheduled&&t>=35.6){
   scheduled=true;emit(35.6,'standstill','Scheduled standstill');
  }
  clock=t;
  const frame=pose(t);
  const s=frame.signals;
  // Lane trim changes the rim, not the driver's arm command. Use the same
  // pose for all cameras and keep the original steering owner observable.
  const lane=path.sample(distance(t,s));
  lane.baseSteer=s.steer;
  lane.trim=lane.assisted?lane.correction:0;
  lane.signal=lane.edge&&warnings&&s.speed>0&&!stop;
  s.lane=lane;
  if(lane.assisted){
   s.steer=frame.physical.steer=lane.baseSteer+lane.trim;
   frame.physical.handSteer=lane.baseSteer;
  }
  s.warningPhase=stop?(s.speed?'braking':'stopped'):warning?.phase??'';
  s.warningTrigger=trigger??warning?.trigger??'';
  return {...frame,warning,stop,taking,delay,warnings,timing,grip:grip.mode,hands:held('hands'),gaze:motion.gaze.held};
 }
 return {read};
}

export function driveJournal(){
 let config,commands,events,reader,current,end,plan,serial=0;
 function log(t,type,label,trigger){
  events.push({t,type,label,trigger});serial++;
 }
 function reset({vehicle=pedalsAt,limit=duration,mode=modes[0],grip='timeline',delay=5,drive=null,scenario='script-38',warnings=true,timing=null}={}){
  config={vehicle,limit,mode,grip,delay,drive,scenario,warnings:checkedWarnings(warnings),timing:checkedTiming(timing)};
  commands=[];events=[];current=null;end=0;plan=null;
  log(0,'start',mode+' · Start'+(config.timing?.profile?' · '+timingLabel(config.timing):''));
  reader=cursor(config,commands,log);
 }
 reset();
 function read(t){
  if(current&&t<current.signals.t-eps){
   // Preserve the future for review. Logging resumes only beyond its frontier.
   const until=end;
   reader=cursor(config,commands,(at,...args)=>{if(at>until+eps)log(at,...args)});
  }
  current=reader.read(t);
  end=Math.max(end,current.signals.t);
  plan??=current.stop;
  current.signals.runDuration=plan?.end??config.limit;
  return current;
 }
 function command(t,type,value,instant=false){
  if(type==='timing')value=checkedTiming(value);
  if(type==='warnings')value=checkedWarnings(value);
  if(t>end+eps)t=read(t).signals.t;
  // A locked profile edit after rewinding must not erase later events.
  if(type==='timing'){
   const frame=read(t);
   if(frame.warning||frame.stop||frame.taking!=null)return frame;
  }
  if(t<end-eps){
   commands=commands.filter(c=>c.t<=t+eps);
   events=events.filter(e=>e.t<=t+eps);
   end=t;plan=null;serial++;
  }
  // Existing playback cursors can be suppressing already logged events after
  // a seek. Rebuild once on an edit and record the new branch from here.

  let record=false;
  reader=cursor(config,commands,(...args)=>{if(record)log(...args)});
  plan=reader.read(t).stop;
  record=true;
  commands.push({t,type,value,instant});
  return read(t);
 }
 function csv(){
  const columns=['source','scenario','monitor_hz','time_s','events','mode','steering_owner','pedal_owner','warning_trigger','warning_stage','hazards_active','brake_hold','speed_kmh','stop_travel_m','steering_deg','throttle_pct','brake_pct','physical_throttle_pct','physical_brake_pct','wheel_contact','right_foot','gaze','eyes','head_yaw_deg','head_pitch_deg','hands_reminder_s','weather'];
  columns.push('warnings_enabled','warning_timing','hands_urgent_s','hands_takeover_s','hands_braking_s',
   'gaze_reminder_s','gaze_urgent_s','gaze_takeover_s','gaze_braking_s',
   'left_on_wheel','right_on_wheel','left_release_pct','right_release_pct',
   'lane_offset_m','lane_heading_deg','tyre_clearance_m','line_crossed','lane_assist_enabled',
   'base_steering_deg','lane_trim_deg','lane_alert');
  // Match events at the precision written to the file. Retain the original
  // instant for reconstruction, including the exact brake-hold endpoint.
  const rows=[columns.join(',')],ticks=new Map([[0,0]]);
  for(let i=1;i<end*10;i++)ticks.set(i/10,i/10);
  const replay=cursor(config,commands,()=>{});
  const owner=active=>active?'system':'driver';
  const num=n=>Number.isFinite(n)?Number(n.toFixed(5)):'';
  const quote=v=>/[",\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':v;
  const at=new Map();
  for(const e of events){
   const stamp=round(e.t);
   ticks.set(stamp,e.t);
   at.set(stamp,[...(at.get(stamp)??[]),e.label]);
  }
  ticks.set(round(end),end);
  for(const [stamp,t] of [...ticks].sort((a,b)=>a[0]-b[0])){
   const {signals:s,physical:p,delay,warnings,timing}=replay.read(t);
   const hands=inDriveThresholds('hands',delay,timing),gaze=inDriveThresholds('gaze',delay,timing);
   rows.push(['simulation-v5.1',config.scenario,monitorHz,stamp,at.get(stamp)?.join(' | ')??'',s.mode,
    owner(s.systemSteering),owner(s.systemPedals),s.warningTrigger,s.warningPhase,!!s.emergency,
    !!s.emergency&&!s.speed,num(s.speed),num(s.travel),num(s.steer*180/Math.PI),
    num(s.throttle*100),num(s.brake*100),num(p.throttle*100),num(p.brake*100),gripId(s),
    s.feet.right.state,s.zone,s.eyeState,num(s.yaw*180/Math.PI),num(s.pitch*180/Math.PI),hands.first,s.driveWeather??'',
    warnings,timing?.profile??(timing?'custom':'default'),hands.escalation,num(hands.direct),hands.intervention,
    gaze.first,gaze.escalation,gaze.direct,gaze.intervention,
    !handOff(s,'left'),!handOff(s,'right'),num(s.leftRelease*100),num(s.rightRelease*100),
    ...(s.lane.modeled?[num(s.lane.offset),num(s.lane.heading*180/Math.PI),num(s.lane.clearance),s.lane.crossed]:['','','','']),s.lane.assisted,
    num(s.lane.baseSteer*180/Math.PI),num(s.lane.trim*180/Math.PI),s.lane.signal].map(quote).join(','));
  }
  return rows.join('\r\n')+'\r\n';
 }
 // Temporarily leave the run for a lens edit without treating the
 // calibration pose or its clock as a driver action.
 function suspend(){
  const saved={config,commands,events,reader,current,end,plan};
  return ()=>{
   ({config,commands,events,reader,current,end,plan}=saved);
   serial++;
  };
 }
 return {reset,read,command,csv,suspend,get events(){return events},get end(){return end},get plan(){return plan},get serial(){return serial},get current(){return current},get vehicle(){return config.vehicle}};
}
