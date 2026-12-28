import assert from 'node:assert/strict';
import {warningTrial} from '../warning-study.js';
import {compareWarnings,participantTrial,warningCSV} from '../warning-research.js';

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
const run=(conditions=sound)=>participantTrial(trial,conditions,1,1000);
assert.throws(()=>run({...sound,audio:false}));
for(let i=1;i<=7;i++){
 const cueset={visual:!!(i&1),audio:!!(i&2),haptic:!!(i&4)};
 const tap=run(cueset);
 assert.equal(tap.tick(5999,present),null);assert.equal(cues,i-1);
 tap.tick(6034.125,present);tap.tick(6040,present);assert.equal(cues,i);
 const row=tap.press(6190.875);
 assert.equal(row.status,'responded');
 assert.equal(row.command_delay_ms,34.125);assert.equal(row.response_from_command_ms,156.75);
 assert.equal(row.source,'participant_input');
 assert.equal(row.audio,cueset.audio);assert.equal(row.visual,cueset.visual);assert.equal(row.haptic_visual_proxy,cueset.haptic);
 assert.deepEqual(tap.press(6210),row);
}
const early=run().press(5100),interrupted=run().interrupt(5300),unavailable=run().tick(6000,()=>false);
const timedOut=run(),late=run();
timedOut.tick(6010,present);late.tick(6010,present);
assert.equal(timedOut.tick(9009,present),null);
const failures=[early,interrupted,unavailable,timedOut.tick(9010,present),late.press(9010)];
assert.deepEqual(failures.map(r=>r.status),['early','interrupted','unavailable','missed','missed']);
assert.equal(early.tap_ms,4100);
for(const row of failures)assert.equal(row.response_from_command_ms,null);
assert.equal(warningCSV(failures).trim().split('\r\n').length,6);
console.log('12 matched scenarios × 4 responses passed, including post-alert takeover, matched distance and replay. All 7 cue combinations, timestamps, early taps, misses, audio failure, interruption and export passed.');
