// The saved hands and gaze schedules are the last Custom settings, even
// while a named profile is selected. Never mutate a previous run event.
function schedule(value,allowBrake){
 if(!Array.isArray(value)||(value.length!==3&&!(allowBrake&&value.length===4))||
    ![...value].every(Number.isInteger)||value[0]<1||value[2]>30||
    value[0]>=value[1]||value[1]>=value[2]){
  throw new RangeError('Choose three increasing whole seconds between 1 and 30');
 }
 if(value.length===4&&(value[3]<=value[2]||value[3]>60)){
  throw new RangeError('Choose braking after takeover and within 60 seconds');
 }
 return Object.freeze([...value]);
}

export function checkedTiming(value){
 // Older replays store an original schedule (null) or one shared triple.
 if(value===null)return null;
 if(Array.isArray(value))return schedule(value,false);
 if(!['un','gb','custom'].includes(value?.profile))throw new RangeError('Unknown warning profile');
 return Object.freeze({profile:value.profile,hands:schedule(value.hands,true),gaze:schedule(value.gaze,true)});
}

export function defaultTiming(profile='custom'){
 return checkedTiming({profile,hands:[3,5,10],gaze:[3,5,10]});
}
