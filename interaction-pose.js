import {supervisedSample} from './motion.js';

// Each axis moves independently. Use the script clock so pausing also
// freezes a handover, and a reversal starts at the current limb position.
function limb(){
 let from=0,to=0,start=0;
 function at(time){
  if(from===to)return to;
  const u=Math.min(1,Math.max(0,(time-start)/.8));
  if(u>=1-1e-10)return to;
  return from+(to-from)*u*u*(3-2*u);
 }
 function set(active,time,immediate){
  const next=Number(active);
  if(!immediate&&next===to)return;
  from=immediate?next:at(time);
  to=next;start=time;
 }
 return {set,at};
}

export function interactionMotion(){
 const hands=limb(),foot=limb();
 function set({state,machine},immediate){
  hands.set(machine.steeringActive,state.t,immediate);
  foot.set(machine.pedalsActive,state.t,immediate);
 }
 function pose({state},s=supervisedSample(state.t)){
  const t=state.t,release=hands.at(t),footRest=foot.at(t);
  // The wheel follows the applied command. The physical pedals in this
  // mock-up are passive inputs and return to neutral under system control.
  const right=footRest===1?'Resting':footRest>0?'In transit':s.feet.right.state;
  return {...s,footRest,feet:{...s.feet,right:{...s.feet.right,state:right}},
   leftRelease:release+(1-release)*s.leftRelease,rightRelease:release+(1-release)*s.rightRelease,
   throttle:state.throttle*(1-footRest),brake:state.brake*(1-footRest),
   steeringRest:release,vehicleBrake:state.brake
  };
 }
 return {set,pose};
}
