import assert from 'node:assert/strict';
import {warningTrial} from '../warning-study.js';
import {compareWarnings,cueBlock,cueSchedule,participantTrial,warningCSV,responseWindow} from '../warning-research.js';

for(const mode of ['Combined Support','Steering Support'])for(const profile of ['un','gb']){
 for(const [trigger,delay] of [['gaze',5],['hands',5],['hands',10]]){
  const trial=warningTrial({mode,profile,trigger,delay});
  const rows=compareWarnings(trial);
  const records=rows.map(r=>r.record);
  const duration=trigger==='hands'?25:profile==='un'?18:23;
  assert.deepEqual(records.map(r=>r.response_delay_s),[0,5,10,null]);
  assert.deepEqual(records.map(r=>r.distance_from_reminder_m),[duration*10,duration*10,duration*10,duration*10-25]);
  assert.deepEqual(records.map(r=>r.braking_distance_m),[null,null,null,25]);
  assert.deepEqual(records.map(r=>r.speed_at_matched_time_kmh),[36,36,36,0]);
  assert.deepEqual(records.map(r=>r.confirmation_after_reminder_s),trigger==='gaze'?[.6,5.6,10.8,null]:[.65,5.65,10.65,null]);
  assert.deepEqual(records.map(r=>r.distance_to_confirmation_m),trigger==='gaze'?[6,56,108,null]:[6.5,56.5,106.5,null]);
  assert.deepEqual(records.map(r=>r.outcome),['recovered','recovered',trigger==='gaze'?'takeover':'recovered','stopped']);
  for(const {answers,record:r} of rows){
   assert.deepEqual(trial.sample(trial.first-.001,answers),trial.sample(trial.first-.001));
   assert.equal(trial.sample(trial.stop,answers).phase,r.outcome);
   assert.equal(r.source,'simulated');
  }
  assert.equal(warningCSV(records),warningCSV(compareWarnings(trial).map(r=>r.record)));
  assert.equal(warningCSV(records).trim().split('\r\n').length,5);
 }
}

const trial=warningTrial({mode:'Combined Support',profile:'un',trigger:'hands'});
let cues=0;
const present=()=>{cues++;return true};
const sound={audio:true,visual:false,haptic:false};
const spec={participant:'P01',session:'S01',condition:'C01',count:4};
const create=(codes=spec,attempt=1,channels=sound)=>cueBlock(trial,channels,codes,attempt,'TEST01');
const plan=create();
assert.deepEqual(create(),plan);
assert.deepEqual(plan.map(r=>r.trial_kind),['cue','cue','cue','catch']);
assert.deepEqual(plan.map(r=>r.planned_wait_ms),[5191,8319,7026,6152]);
assert.deepEqual(cueSchedule(plan[0].seed,4).map(r=>r.lead_in_ms),[191,3319,2026,1152]);
assert.ok(Object.isFrozen(plan)&&Object.isFrozen(plan[0]));
assert.equal(plan[0].first_reminder_s,5);
assert.equal(plan[0].participant_code,'P01');
assert.equal(plan[0].session_code,'S01');
assert.equal(plan[0].condition_code,'C01');
assert.equal(plan[0].trial_id,'TEST01-1');
assert.equal(plan[0].attempt,1);
assert.equal(responseWindow,3000);
for(const field of ['participant','session','condition']){
 for(const code of ['','=test','A,B','\n',' A','@2029','Z'.repeat(33)])assert.throws(()=>create({...spec,[field]:code}));
 assert.notEqual(create({...spec,[field]:'OTHER'})[0].seed,plan[0].seed);
}
assert.notEqual(create(spec,2)[0].seed,plan[0].seed);
assert.throws(()=>create(spec,0));
assert.throws(()=>create(spec,1,{...sound,audio:false}));
assert.throws(()=>cueSchedule(2,7));
for(const count of [4,8,12,16,24]){
 for(let seed=1;seed<100;seed++){
  const steps=cueSchedule(seed,count);
  assert.equal(steps.filter(s=>s.trial_kind==='catch').length,count/4);
  for(let i=0;i<4;i++)assert.equal(steps.filter(s=>Math.floor(s.lead_in_ms/1000)===i).length,count/4);
 }
}
const ten=warningTrial({mode:'Steering Support',profile:'gb',trigger:'hands',delay:10});
assert.equal(cueBlock(ten,sound,spec,1,'X')[0].planned_wait_ms,10191);
assert.equal(ten.first,10);
const run=(step=plan[0])=>participantTrial(step,1000);
const due=1000+plan[0].planned_wait_ms;
for(let i=1;i<=7;i++){
 const cueset={visual:!!(i&1),audio:!!(i&2),haptic:!!(i&4)};
 const tap=run(create(spec,1,cueset)[0]);
 assert.equal(tap.tick(due-1,present),null);assert.equal(cues,i-1);
 tap.tick(due+34.125,present);tap.tick(due+40,present);assert.equal(cues,i);
 const row=tap.press(due+190.875);
 assert.equal(row.status,'responded');
 assert.equal(row.command_delay_ms,34.125);assert.equal(row.response_from_command_ms,156.75);
 assert.equal(row.source,'participant_input');
 assert.equal(row.audio,cueset.audio);assert.equal(row.visual,cueset.visual);assert.equal(row.haptic_visual_proxy,cueset.haptic);
 assert.deepEqual(tap.press(due+210),row);
}
const early=run().press(5100),interrupted=run().interrupt(5300,'hidden'),unavailable=run().tick(due,()=>false);
const timedOut=run(),late=run();
timedOut.tick(due+10,present);late.tick(due+10,present);
assert.equal(timedOut.tick(due+3009,present),null);
const failures=[early,interrupted,unavailable,timedOut.tick(due+3010,present),late.press(due+3010)];
assert.deepEqual(failures.map(r=>r.status),['early','interrupted','unavailable','missed','missed']);
assert.equal(early.tap_ms,4100);
assert.equal(interrupted.interruption,'hidden');
for(const row of failures)assert.equal(row.response_from_command_ms,null);
assert.equal(warningCSV(failures).trim().split('\r\n').length,6);
const catchRun=()=>run(plan[3]),noCue=catchRun();
const end=1000+plan[3].planned_wait_ms+responseWindow;
const failCue=()=>{throw Error('Catch trials must never issue a cue')};
assert.equal(noCue.tick(end-1,failCue),null);
const rejected=noCue.tick(end,failCue);
assert.equal(rejected.status,'correct_rejection');
assert.equal(rejected.tap_ms,null);
assert.equal(catchRun().press(end).status,'correct_rejection');
assert.equal(catchRun().interrupt(end-50,'closed').status,'interrupted');
for(const when of [1010,end-1]){
 const falseAlarm=catchRun().press(when);
 assert.equal(falseAlarm.status,'false_alarm');assert.equal(falseAlarm.tap_ms,when-1000);
 for(const row of [rejected,falseAlarm]){
  assert.equal(row.cue_command_ms,null);
  assert.equal(row.command_delay_ms,null);
  assert.equal(row.response_from_command_ms,null);
 }
}
console.log('PASS 12 matched warning scenarios × 4 responses and unchanged deadlines, all 7 cue channels, 495 balanced schedules, pseudonymous codes, independent attempts, catch and cue boundaries, command delays, early, missed, unavailable, interrupted and CSV.');
