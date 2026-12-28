import {MathUtils,Vector3} from 'three';
import {supervisedSample} from './motion.js';
import {systemControls} from './interaction-study.js';

// A single uninterrupted lapse in a combined-capable system at 36 km/h.
// t=0 is the first confirmed loss. The second before it animates the departure.
// UN R171 (01) §5.5.4.2.6.1–4, GB example §4.8.3–5. See README for scope.
// Deadlines are illustrative selections. Motion durations are animation choices.
const ease=MathUtils.smoothstep;
const away=new Vector3(-.5,.57,.45);
const road=new Vector3(0,1.114,1.064);
export const brakeTime=5;
const after=(t,seconds)=>Math.round((t+seconds)*1e9)/1e9;

// Both viewers count from loss of contact or sustained non-driving gaze.
export function warningThresholds(trigger,delay=5,profile='un'){
 const hands=trigger==='hands';
 const first=hands?delay:5;
 const escalation=first+(hands?10:3);
 const direct=hands?Infinity:escalation+5;
 return {first,escalation,direct,intervention:(hands||profile==='un'?escalation:direct)+10};
}

// Both viewers use the same normalized five-second stop. Entry speed is
// in km/h, elapsed time in seconds, travel in metres, deceleration in m/s².
// Integrate the cubic speed curve analytically, independent of frame rate.
export function brakingMotion(entrySpeed,elapsed){
 const x=MathUtils.clamp(elapsed/brakeTime,0,1);
 const v=entrySpeed/3.6;
 return {progress:x,speed:entrySpeed*(1-ease(x,0,1)),
  travel:v*brakeTime*(x-x**3+.5*x**4),deceleration:v*6*x*(1-x)/brakeTime};
}

// Blend into the same passenger-side glance from any current head pose.
export function lookAway(pose,turn,t){
 pose.target=pose.target.clone().lerp(away,turn);
 pose.yaw=MathUtils.lerp(pose.yaw,MathUtils.degToRad(-33+.35*Math.sin(2.4*t)),turn);
 pose.pitch=MathUtils.lerp(pose.pitch,MathUtils.degToRad(-23+.24*Math.cos(2*t)),turn);
 pose.settled=MathUtils.smoothstep(turn,.95,1);
 pose.zone=turn>=.95?'Away from road':'Scanning';
}

export function warningTrial({mode,profile,trigger,delay=5}){
 const system=systemControls(mode);
 if(!system.steeringActive||!['un','gb'].includes(profile)||!['hands','gaze'].includes(trigger)||![5,10].includes(delay))
  throw new RangeError('Choose a supported warning example');
 const hands=trigger==='hands';
 // Only the hands-only trial assumes uninterrupted driving-related gaze.
 const {first,escalation,direct,intervention}=warningThresholds(trigger,delay,profile);
 const stop=intervention+brakeTime;
 const end=stop+1;
 const events=[
  [0,'monitor',hands?'Hands off':'Gaze away'],[first,'request','Reminder'],
  [escalation,'escalated','Urgent'],...hands?[]:[[direct,'direct','Take control']],
  [intervention,'braking','Braking'],[stop,'stopped','Stopped']
 ];
 function sample(t,{returnAt=Infinity,takeAt=Infinity}={}){
  if(!Number.isFinite(t)||t< -1||t>end)throw new RangeError('Outside warning trial');
  // Once direct control has been requested, gaze alone is insufficient.
  // A response takes effect at confirmed return, never on a button press.
  const back=returnAt>=0&&returnAt<intervention?returnAt:Infinity;
  const clear=after(back,hands?.65:.6);
  const takeoverAllowed=clear>Math.min(direct,intervention);
  const take=takeoverAllowed&&takeAt>=Math.min(direct,intervention)&&takeAt<stop?takeAt:Infinity;
  const recover=Math.min(back,take);
  const control=after(take,.8);
  const resolved=takeoverAllowed?control:clear;
  const mitigating=t>=intervention&&resolved>intervention;
  const stopped=mitigating&&t>=stop;
  const systemSteering=t<control;
  const systemPedals=system.pedalsActive||mitigating;
  const normal=events.findLast(([at])=>at<=t)?.[1]??'ready';
  const phase=mitigating?stopped?'stopped':'braking':t>=resolved?systemSteering?'recovered':'takeover':normal;
  const handsOff=hands&&t>=0&&t<after(recover,.65);
  const eyesAway=!hands&&t>=0&&t<after(recover,.4);
  // Smoothstep speed, analytically integrated distance. At 10 m/s the
  // simulated stop covers 25 m with peak deceleration of 3 m/s².
  const {progress:x,speed,travel,deceleration}=brakingMotion(36,mitigating?t-intervention:0);
  const distance=mitigating?10*intervention+travel:10*t;
  const pose=supervisedSample(t+1);
  // Keep the normal scan during a hands-only lapse. A mirror check is
  // task related. Aim down into the passenger area in the gaze trial.
  const turn=hands?0:ease(t,-.5,0)*(1-ease(t-recover,0,.4));
  if(!hands){
   pose.target.copy(road);
   pose.yaw=MathUtils.degToRad(.35*Math.sin(2.4*t));
   pose.pitch=MathUtils.degToRad(.24*Math.cos(2*t));
   lookAway(pose,turn,t);
   pose.zone=eyesAway?'Away from road':'Road ahead';
   pose.settled=1;
  }
  // Release from the rim into the lap. Contact is lost at the same .12
  // fraction used by the normal wheel contact labels.
  const leave=.12*ease(t,-.22,0)+.88*ease(t,0,.65);
  const grip=1-ease(t-recover,0,.65);
  pose.leftRelease=pose.rightRelease=hands?leave*grip:0;
  pose.steeringRest=1-ease(t-take,.6,.95);
  pose.steer*=speed/36;
  pose.speed=speed;
  pose.vehicleBrake=deceleration/4;
  pose.footRest=system.pedalsActive?1:mitigating?ease(x,0,.17):0;
  pose.throttle=system.pedalsActive?0:.28*(1-ease(x,0,.045));
  pose.lift=pose.transfer=pose.brake=0;
  pose.pedalTarget='gas';
  pose.feet.right.state=pose.footRest===1?'Resting':pose.footRest?'In transit':'Accelerator';
  pose.action=stopped?'Stopped':mitigating?'System braking':'Cruising';
  return {phase,t,pose,handsOff,eyesAway,systemSteering,systemPedals,speed,distance:distance+10,
   deceleration,hazards:mitigating,resolved:resolved<=t?resolved:null,returning:t>=recover&&t<after(recover,hands?.65:.6),
   taking:t>=take&&systemSteering};
 }
 return {mode,trigger,profile,events,first,escalation,direct,intervention,stop,end,sample};
}
