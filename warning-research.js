import {validCode} from './research-codes.js';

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

// Each assigned block gets one reproducible schedule. Draw the catch slots
// independently of the waits, so their distribution does not reveal the cue.
export const responseWindow=3000;
export function cueSchedule(seed,count){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||![4,8,12,16,24].includes(count))throw new RangeError('Invalid cue schedule');
 let state=seed;
 function draw(n){
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return Math.floor(state*n/4294967296);
 }
 function shuffle(items){
  for(let i=items.length-1;i>0;i--){
   const j=draw(i+1);
   [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
 }
 // Equal numbers of waits in each one-second stratum across the block.
 const lead=shuffle(Array.from({length:count},(_,i)=>(i%4)*1000+draw(1000)));
 const catchSlots=shuffle(Array.from({length:count},(_,i)=>i<count/4));
 return lead.map((lead_in_ms,i)=>({trial:i+1,lead_in_ms,trial_kind:catchSlots[i]?'catch':'cue'}));
}

export function cueBlock(trial,{visual,audio,haptic,cockpit=false,windshield=false,dashboard=false,speech=false,judgment=false},{participant,session,condition,count,matchedSeed=null},attempt,blockId){
 if(![participant,session,condition,blockId].every(v=>validCode(v))||!Number.isSafeInteger(attempt)||attempt<1)
  throw new RangeError('Check the participant, session, condition and attempt codes');
 if(![visual,audio,haptic,cockpit,windshield,dashboard,speech,judgment].every(v=>typeof v==='boolean')||
    !(visual||audio||haptic||windshield||dashboard||speech)||(!cockpit&&(windshield||dashboard||speech||judgment)))
  throw new RangeError('Select a cue for the current display');
 // A fresh start in another tab can intentionally reproduce an assignment.
 // Block IDs distinguish those observations even when their schedules match.
 let seed=2166136261;
 for(const ch of [participant,session,condition,attempt].join('|'))seed=Math.imul(seed^ch.charCodeAt(0),16777619)>>>0;
 if(matchedSeed!==null)seed=matchedSeed;
 const plan=cueSchedule(seed,count);
 const frame=trial.sample(trial.first);
 const metadata={
  source:'participant_input',scenario:cockpit?'warning-cockpit-v1':'warning-cue-v2',participant_code:participant,session_code:session,
  condition_code:condition,attempt,block_id:blockId,planned_trials:count,seed,
  ...setup(trial),visual,audio,haptic_visual_proxy:haptic,windshield,dashboard,speech,judgment,
  schedule:matchedSeed===null?'assigned':'matched_seed',
  planned_reminder:trial.trigger==='hands'?'Hold the wheel':'Look at the road',
  scripted_steering:frame.systemSteering?'system':'driver',scripted_pedals:frame.systemPedals?'system':'driver'
 };
 return Object.freeze(plan.map(step=>Object.freeze({...metadata,...step,
  trial_id:blockId+'-'+step.trial,planned_wait_ms:trial.first*1000+step.lead_in_ms})));
}

// The profile fixes the model state. The acknowledgment and each belief are
// distinct browser observations. Silence or uncertainty never becomes "driver".
export function cueEvidence(result,delivery={},answers=null){
 const record={...result};
 for(const channel of ['visual','audio','haptic_visual_proxy','windshield','dashboard','speech']){
  record[channel+'_command']=!result[channel]?'off':delivery[channel]??'not_issued';
 }
 record.speech_start_callback_ms=delivery.start??null;
 record.speech_error_callback_ms=delivery.error??null;
 record.speech_complete_callback_ms=delivery.end??null;
 record.physical_delivery='unknown';
 record.authority_report=result.judgment?'not_collected':'off';
 record.authority_form_ms=null;
 for(const axis of ['steering','pedals']){
  record['believed_'+axis]=record[axis+'_match']=null;
 }
 if(answers){
  if(!result.judgment||!['responded','missed','early','false_alarm','correct_rejection'].includes(result.status)||
    !Number.isFinite(answers.ms)||answers.ms<0)throw Error('Invalid authority report');
  record.authority_report='submitted';record.authority_form_ms=rounded(answers.ms);
  for(const axis of ['steering','pedals']){
   const value=answers[axis];
   if(!['driver','system','unsure'].includes(value))throw Error('Select both answers');
   record['believed_'+axis]=value;
   record[axis+'_match']=value==='unsure'?null:value===result['scripted_'+axis];
  }
 }
 return Object.freeze(record);
}

// Only a local English voice is eligible. No text goes to a network voice.
export function localVoice(engine){
 try{return engine?.getVoices().find(v=>v.localService===true&&/^en(?:[-_]|$)/i.test(v.lang))}
 catch{return undefined}
}

export function cueOutput(step,delivery,{light,chime,dashboard,windshield,haptic,speak}){
 let ok=true;
 for(const [key,send] of Object.entries({visual:light,audio:chime,haptic_visual_proxy:haptic,windshield,dashboard,speech:speak})){
  if(!step[key])continue;
  try{
   if(!send(step.planned_reminder))throw Error('No command');
   delivery[key]??=key==='speech'?'local_request':key==='audio'?'scheduled':key==='haptic_visual_proxy'?'visual_only':'display_request';
  }catch{ok=false;delivery[key]='unavailable'}
 }
 return ok;
}

// The waiting interval precedes a fixed reminder deadline. The visible
// simulation and warning profiles are unchanged. During catch trials the same
// interval and response window elapse with no presentation command.
export function participantTrial(step,start){
 const due=start+step.planned_wait_ms;
 const catchTrial=step.trial_kind==='catch';
 let onset=null,result=null;
 function finish(status,now,reason=null){
  if(result)return result;
  result=Object.freeze({
   ...step,clock:'browser_monotonic_ms',trial_start_ms:rounded(start),response_window_ms:responseWindow,
   cue_command_ms:onset===null?null:rounded(onset-start),
   command_delay_ms:onset===null?null:rounded(onset-due),status,interruption:reason,
   tap_ms:['early','responded','false_alarm'].includes(status)?rounded(now-start):null,
   response_from_command_ms:status==='responded'?rounded(now-onset):null,elapsed_ms:rounded(now-start)
  });
  return result;
 }
 return {
  tick(now,present){
   if(result)return result;
   if(catchTrial)return now>=due+responseWindow?finish('correct_rejection',now):null;
   if(onset===null&&now>=due){
    if(!present())return finish('unavailable',now);
    onset=now;
   }
   if(onset!==null&&now-onset>=responseWindow)return finish('missed',now);
   return null;
  },
  press(now){
   if(catchTrial)return finish(now>=due+responseWindow?'correct_rejection':'false_alarm',now);
   return finish(onset===null?'early':now-onset>=responseWindow?'missed':'responded',now);
  },
  interrupt(now,reason='interrupted'){return finish('interrupted',now,reason)}
 };
}
