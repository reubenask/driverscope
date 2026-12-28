import {MathUtils} from 'three';
import {brakeTime,brakingMotion} from './warning-study.js';
import {distanceAt} from './environment-clock.js';
import {FPS} from './environment-study.js';

// Capture the original drive exactly at the deadline, even when a display
// frame skips past it. All cameras, road travel and commands share this plan.
export function emergencyStop(start,vehicle){
 const entry=vehicle(start);
 const origin=entry.distance??distanceAt(start*FPS);
 const end=start+brakeTime;
 function sample(t){
  if(t<start)return vehicle(t);
  const age=t>=end?brakeTime:t-start;
  const {speed,travel,progress,deceleration}=brakingMotion(entry.speed,age);
  const action=t>=end?'Stopped':'System braking';
  return {speed,distance:origin+travel,progress,travel,acceleration:-deceleration,
   throttle:0,brake:Math.min(1,deceleration/4),phase:action,action};
 }
 function apply({physical,signals}){
  const t=signals.t,command=sample(t);
  // The system can slow the car independently of the physical pedals.
  // Ease the driver's shoe off either pad, without manufacturing a press.
  const lift=MathUtils.smoothstep(t-start,0,.85);
  const footRest=MathUtils.lerp(physical.footRest,1,lift);
  const feet={...physical.feet,right:{state:footRest===1?'Resting':'In transit',contacts:null},
   acceleratorCount:null,brakeCount:null};
  const steer=physical.steer*(command.speed/entry.speed);
  const shared={emergency:true,vehicleBrake:command.brake,footRest,feet,steer,closedTravel:null,
   lift:entry.lift,transfer:entry.transfer,pedalTarget:entry.pedalTarget};
  Object.assign(signals,shared,command,{systemPedals:true});
  const pressure=(1-physical.footRest)*(1-MathUtils.smoothstep(t-start,0,.2));
  Object.assign(physical,shared,{speed:command.speed,throttle:entry.throttle*pressure,
   brake:entry.brake*pressure});
 }
 return {start,end,sample,apply};
}

// Never display zero before the car actually reaches the end of the curve.
export function speedLabel(s){
 if(s.emergency)return s.speed>0?Math.max(.1,s.speed).toFixed(1):'0';
 if(s.replay||s.driveDuration)return s.speed.toFixed(1);
 return s.speed>0?String(Math.max(1,Math.round(s.speed))):'0';
}
