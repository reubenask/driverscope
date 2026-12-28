import {supervisedSample} from './motion.js';

// Each axis moves independently. Use the script clock so pausing also
// freezes a handover, and a reversal starts at the current limb position.
function limb(){
 let from=0,to=0,start=0;
 function progress(time){
  const u=Math.min(1,Math.max(0,(time-start)/.8));
  return u>=1-1e-10?1:u*u*(3-2*u);
 }
 function at(time){
  if(from===to)return to;
  return from+(to-from)*progress(time);
 }
 function set(active,time,immediate){
  const next=Number(active);
  if(!immediate&&next===to)return false;
  from=immediate?next:at(time);
  to=next;start=time;
  return true;
 }
 return {set,at,progress};
}

export function interactionMotion(){
 const hands=limb(),foot=limb();
 let assisted=false,fromGrip,lastPose;
 function set({state,machine},immediate){
  assisted=machine.steeringActive;
  if(hands.set(assisted,state.t,immediate)){
   // Start at the grip on screen. In particular, a hand-off cue starting
   // during the transition must never pull a hand away from the wheel.
   fromGrip=immediate?null:lastPose?.t===state.t?lastPose:state;
  }
  foot.set(machine.pedalsActive,state.t,immediate);
 }
 function pose({state},s=supervisedSample(state.t),explicitGrip=false){
  const t=state.t,footRest=foot.at(t);
  // The rig uses steeringRest to settle the hands and torso independently
  // of the wheel angle. A released hand still needs to return to the rim.
  const blend=fromGrip?hands.progress(t):1;
  const release=key=>explicitGrip?s[key]:blend*(assisted?0:s[key])+(1-blend)*(fromGrip?.[key]??0);
  // The wheel follows the applied command. The physical pedals in this
  // mock-up are passive inputs and return to neutral under system control.
  const right=footRest===1?'Resting':footRest>0?'In transit':s.feet.right.state;
  lastPose={...s,footRest,feet:{...s.feet,right:{...s.feet.right,state:right}},
   leftRelease:release('leftRelease'),rightRelease:release('rightRelease'),
   throttle:state.throttle*(1-footRest),brake:state.brake*(1-footRest),
   steeringRest:hands.at(t),vehicleBrake:state.brake
  };
  return lastPose;
 }
 return {set,pose};
}
