// The paired outcomes and participant cue trials use different clocks.
// Only an actual button activation can yield a participant response.
const rounded=x=>Math.round(x*1e3)/1e3;
const setup=trial=>({mode:trial.mode,profile:trial.profile,trigger:trial.trigger,first_reminder_s:trial.first});

export function compareWarnings(trial){
 const origin=trial.sample(trial.first).distance;
 return [0,5,10,null].map((delay,index)=>{
  const t=delay===null?null:trial.first+delay;
  const steering=t!==null&&t>=trial.direct;
  const answers=t===null?{}:steering?{takeAt:t}:{returnAt:t};
  const frame=trial.sample(trial.stop,answers);
  const resolved=frame.resolved;
  const record={
   source:'simulated',scenario:'warning-comparison-v1',...setup(trial),entry_kmh:36,
   response_delay_s:delay,action:t===null?'none':steering?'take_steering':trial.trigger==='hands'?'return_hands':'look_ahead',
   confirmation_after_reminder_s:resolved===null?null:rounded(resolved-trial.first),
   distance_to_confirmation_m:resolved===null?null:rounded(trial.sample(resolved,answers).distance-origin),
   braking_after_reminder_s:frame.hazards?trial.intervention-trial.first:null,
   braking_distance_m:frame.hazards?rounded(frame.distance-trial.sample(trial.intervention,answers).distance):null,
   matched_time_after_reminder_s:trial.stop-trial.first,
   distance_from_reminder_m:rounded(frame.distance-origin),speed_at_matched_time_kmh:frame.speed,outcome:frame.phase
  };
  return {answers,record,label:['Immediate','After 5 s','After 10 s','No response'][index]};
 });
}

// Closed fields only. An absent observation remains blank in CSV.
export function warningCSV(records){
 if(!records.length)return '';
 const keys=Object.keys(records[0]);
 return [keys.join(','),...records.map(r=>keys.map(k=>r[k]??'').join(','))].join('\r\n')+'\r\n';
}

// Use the monotonic browser clock, never the demo's scrubber or animation rate.
// Onset is the command to present a cue. Hardware latency is not measured.
export const responseWindow=3000;
export function participantTrial(trial,{visual,audio,haptic},id,start){
 if(![visual,audio,haptic].every(v=>typeof v==='boolean')||!(visual||audio||haptic))throw new RangeError('Select a cue');
 const due=start+trial.first*1000;
 let onset=null,result=null;
 function finish(status,now){
  if(result)return result;
  result={
   source:'participant_input',scenario:'warning-cue-v1',trial:id,...setup(trial),
   visual,audio,haptic_visual_proxy:haptic,clock:'browser_monotonic_ms',
   response_window_ms:responseWindow,cue_command_ms:onset===null?null:rounded(onset-start),
   command_delay_ms:onset===null?null:rounded(onset-due),status,
   tap_ms:['early','responded'].includes(status)?rounded(now-start):null,
   response_from_command_ms:status==='responded'?rounded(now-onset):null
  };
  return result;
 }
 return {
  tick(now,present){
   if(result)return result;
   if(onset===null&&now>=due){
    if(!present())return finish('unavailable',now);
    onset=now;
   }
   if(onset!==null&&now-onset>=responseWindow)return finish('missed',now);
   return null;
  },
  press(now){return finish(onset===null?'early':now-onset>=responseWindow?'missed':'responded',now)},
  interrupt(now){return finish('interrupted',now)}
 };
}
