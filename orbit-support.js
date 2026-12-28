import {modes,systemControls} from './interaction-study.js';
import {interactionMotion} from './interaction-pose.js';
import {sample,supervisedSample} from './motion.js';

// Keep the viewer's own clock and camera. Only the selected authority is
// shared with the research labs. A long drive supplies its own scan and pose.
export function orbitSupport(grip){
 const limbs=interactionMotion();
 let mode=modes[0],machine=systemControls(mode);
 function select(next,t,immediate){
  machine=systemControls(next);
  mode=next;
  limbs.set({machine,state:{t}},immediate);
 }
 function at(t,now,drive,adjustPose){
  const state=drive??(mode===modes[0]?sample(t):supervisedSample(t));
  // An explicit grip choice is suspended during steering support. It must
  // never pull a system-controlled wheel back to centre.
  const steer=state.steer;
  grip.apply(state,now);
  if(machine.steeringActive)state.steer=steer;
  const physical=limbs.pose({state},state);
  // Apply a live lapse once, before the rig and all readouts receive it.
  adjustPose?.(physical);
  // The scene uses physical pedal travel. Charts and paired camera readouts
  // show the applied vehicle command, including braking with the shoe at rest.
  const signals={...physical,throttle:state.throttle,brake:state.brake,mode,
    systemPedals:machine.pedalsActive,systemSteering:machine.steeringActive};
  if(machine.pedalsActive||physical.footRest>0){
   signals.feet={...physical.feet,right:{...physical.feet.right,contacts:null},
    acceleratorCount:null,brakeCount:null};
   if(!drive&&machine.pedalsActive){
    signals.action=!state.speed?'Stopped':state.brake>0?'System braking':
     state.throttle>0?'Speed control':'Coasting';
   }
  }
  return {physical,signals};
 }
 return {select,at,get mode(){return mode},get machine(){return machine}};
}
