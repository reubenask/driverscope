import {MathUtils} from 'three';
import {gripId} from './grip.js';
import {lookAway,warningThresholds} from './warning-study.js';

// The pose controls supply test inputs. The detector below reads the resulting
// driver signals, independently of whether a control was pressed.
function motion(duration){
 let from=0,to=0,start=0;
 function weight(t){
  return MathUtils.lerp(from,to,MathUtils.smoothstep(t-start,0,duration));
 }
 return {weight,get held(){return !!to},set(on,t,instant){
  if(to===Number(on)&&!instant)return;
  from=instant?Number(on):weight(t);
  to=Number(on);start=t;
 }};
}

export function lapseMotion(){
 const hands=motion(.78),gaze=motion(.5);
 function apply(pose){
  const release=hands.weight(pose.t),turn=gaze.weight(pose.t);
  if(release){
   pose.leftRelease=MathUtils.lerp(pose.leftRelease,1,release);
   pose.rightRelease=MathUtils.lerp(pose.rightRelease,1,release);
  }
  if(turn)lookAway(pose,turn,pose.t);
 }
 function clear(t,instant=false){
  hands.set(false,t,instant);gaze.set(false,t,instant);
 }
 return {hands,gaze,apply,clear};
}

// Custom stages are elapsed seconds from confirmed loss, not delays
// between stages. The extra five seconds are a simulation choice.
export function inDriveThresholds(trigger,delay=5,timing=null){
 if(!timing)return warningThresholds(trigger,delay);
 const [first,escalation,direct]=timing;
 return {first,escalation,direct,intervention:direct+5};
}

// Use simulated seconds, with a separate uninterrupted interval per signal.
// A brief blink never starts a gaze lapse. A driving-related mirror/cluster
// check is intentionally distinct from the passenger-side distraction.
export function engagementMonitor(){
 let handsAt,gazeAt,returnAt,directGaze,directHands,delay,shortenedAt;
 function reset(){
  handsAt=gazeAt=returnAt=directGaze=directHands=delay=shortenedAt=undefined;
 }
 function read(s,firstHands=5,timing=null){
  const t=s.t;
  if(!s.systemSteering||!(s.speed>0)){reset();return null}
  const away=s.zone==='Away from road'||s.eyeState==='Closed';
  if(away){
   gazeAt??=t;
   returnAt=undefined;
  }else if(gazeAt!==undefined){
   if(s.zone==='Scanning')returnAt=undefined;
   else returnAt??=t;
   if(t-returnAt>=.2-1e-9)gazeAt=returnAt=undefined;
  }
  // The extended hands interval requires continued visual engagement.
  if(gripId(s)==='both'){
   handsAt??=t;delay??=firstHands;
   if(!timing&&gazeAt!==undefined&&delay>5){
    // Removing an extension can make braking due now, never several
    // seconds ago. Keep the original deadline if this frame passed it.
    shortenedAt=Math.min(t,handsAt+warningThresholds('hands',delay).intervention);
    delay=5;
   }
  }else handsAt=delay=shortenedAt=undefined;
  function channel(trigger,start){
   if(start===undefined)return null;
   const {first,escalation,direct:take,intervention}=inDriveThresholds(trigger,delay,timing);
   const elapsed=Math.round((t-start)*1e9)/1e9;
   const [rank,phase,at]=elapsed>=take?[3,'direct',take]:
    elapsed>=escalation?[2,'escalated',escalation]:elapsed>=first?[1,'request',first]:[0,'monitor',0];
   const brakeAt=trigger==='hands'?Math.max(start+intervention,shortenedAt??0):start+intervention;
   // A paused lapse or reactivation can occur between monitor samples.
   // Check its custom deadlines exactly, even when seeking across them.
   const nextAt=timing&&elapsed<intervention?start+(timing[rank]??intervention):Infinity;
   return {trigger,rank,phase,elapsed,age:elapsed-at,first,brakeAt,nextAt};
  }
  const hands=channel('hands',directHands??handsAt),gaze=channel('gaze',directGaze??gazeAt);
  // Looking back or touching the wheel alone cannot transfer steering.
  if(gaze?.phase==='direct')directGaze??=gazeAt;
  if(hands?.phase==='direct')directHands??=handsAt;
  if(!hands||!gaze)return hands||gaze;
  // The most urgent prompt need not own the earliest braking deadline.
  const cue=gaze.rank>hands.rank||gaze.rank===hands.rank&&gaze.age>=hands.age?gaze:hands;
  const earliest=hands.brakeAt<gaze.brakeAt?hands:gaze;
  return {...cue,brakeAt:earliest.brakeAt,brakeTrigger:earliest.trigger,nextAt:Math.min(hands.nextAt,gaze.nextAt)};
 }
 return {read,reset};
}
