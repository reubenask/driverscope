import assert from 'node:assert/strict';
import {driveJournal} from '../orbit-run.js';
import {modes} from '../interaction-study.js';

const [manual,steering,pedal,combined]=modes;
const timing=[3,5,10];
function run(options={}){
 const r=driveJournal();
 r.reset({mode:combined,timing,...options});
 return r;
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y);
function csvRow(csv,t){
 const [header,...rows]=csv.trim().split('\r\n').map(line=>line.split(','));
 const row=rows.find(values=>+values[3]===t);
 assert.ok(row,'No CSV row for '+t);
 return Object.fromEntries(header.map((name,i)=>[name,row[i]]));
}

for(const bad of [false,'3,5,10',[],[3,5],[0,2,3],[3,3,5],[10,5,3],[1,2,31],[3,5.5,10],[3,,10],[3,5,10,12]]){
 assert.throws(()=>run({timing:bad}),RangeError);
 const r=run();r.read(5);
 assert.throws(()=>r.command(2,'timing',bad),RangeError);
 assert.equal(r.end,5,'Rejected input branched the run');
}
assert.throws(()=>run({warnings:'off'}),TypeError);
assert.throws(()=>run().command(0,'warnings',1),TypeError);
for(const mode of [manual,pedal]){
 const r=run({mode});
 r.command(0,'hands',true,true);
 r.command(0,'gaze',true,true);
 assert.ok(!r.read(30).warning&&!r.plan,'Inactive steering support raised a warning');
}

for(const mode of [steering,combined])for(const trigger of ['hands','gaze']){
 const r=run({mode,delay:10});
 // Deliberately between 60 Hz ticks. Deadlines are absolute elapsed
 // seconds after confirmation, including the final five-second grace.
 const start=.222;
 r.command(start,trigger,true,true);
 for(const [at,stage] of [[0,'monitor'],[2.999,'monitor'],[3,'request'],[4.999,'request'],
  [5,'escalated'],[9.999,'escalated'],[10,'direct'],[14.999,'direct'],[15,'braking'],[20,'stopped']]){
  assert.equal(r.read(start+at).signals.warningPhase,stage,trigger+' at '+at);
 }
 near(r.plan.start,start+15);
 near(r.plan.end,start+20);
 const csv=r.csv(),entry=csvRow(csv,start+3);
 assert.equal(entry.warning_stage,'request');
 assert.equal(entry.warnings_enabled,'true');
 assert.equal(entry.warning_timing,'custom');
 for(const channel of ['hands','gaze']){
  assert.deepEqual(['reminder','urgent','takeover','braking'].map(name=>+entry[channel+'_'+name+'_s']),[3,5,10,15]);
 }
 assert.equal(r.read(start+4).warning.phase,'request');
 assert.equal(r.read(start+20).signals.speed,0);
 assert.equal(r.csv(),csv);
 r.command(start+15,'warnings',false);
 assert.equal(r.read(start+20).signals.warningPhase,'stopped','Disabled braking after its deadline');
 r.command(start+11,trigger,false,true);
 assert.equal(r.read(start+12).warning.phase,'direct','Return alone cancelled takeover');
 r.command(start+12,'respond',true,true);
 assert.equal(r.read(start+20).signals.mode,mode===steering?manual:pedal);
 assert.ok(!r.plan&&!r.current.warning);

 const toggle=run({mode,warnings:false});
 toggle.command(0,trigger,true,true);
 const silent=toggle.read(6);
 assert.equal(silent[trigger],true);
 assert.ok(!silent.warning&&!silent.signals.warningPhase);
 toggle.command(6,'warnings',true);
 assert.equal(toggle.read(9).warning.phase,'request');
 toggle.command(10,'warnings',false);
 const off=toggle.read(23);
 assert.ok(!off.warning&&!off.warnings&&!off.stop&&off[trigger]);
 toggle.command(23,'warnings',true);
 assert.equal(toggle.read(23).warning.elapsed,0);
 assert.equal(toggle.read(26).warning.phase,'request');
 assert.equal(toggle.read(10).warnings,false);
 assert.equal(toggle.read(9).warnings,true);
 assert.equal(toggle.read(5).warnings,false);
 assert.equal(csvRow(toggle.csv(),10).warnings_enabled,'false');
}

const edit=run({timing:null});
const times=[1,4,8];
edit.command(.5,'timing',times);
times[0]=3;
edit.command(1,'hands',true,true);
assert.equal(edit.read(2).warning.phase,'request');
edit.command(3,'timing',[6,8,12]);
assert.deepEqual(edit.read(5).timing,[1,4,8],'Moved deadlines during a lapse');
edit.command(6,'respond',false,true);
edit.command(7,'timing',null);
edit.command(8,'hands',true,true);
assert.equal(edit.read(12).warning.phase,'monitor');
assert.equal(edit.read(13).warning.phase,'request');
assert.equal(edit.read(13).timing,null);
assert.deepEqual(edit.read(4).timing,[1,4,8]);
assert.equal(edit.read(0).timing,null);
const original=csvRow(edit.csv(),7);
assert.equal(original.warning_timing,'default');
assert.equal(original.hands_takeover_s,'');
assert.equal(original.gaze_takeover_s,'13');
assert.equal(original.hands_braking_s,'25');
console.log('Warning settings passed · both steering modes and triggers, off/on, exact 3/5/10 s, takeover, stop, replay, defaults, input checks and CSV.');
