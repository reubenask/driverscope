import assert from 'node:assert/strict';
import {driveJournal} from '../orbit-run.js';
import {engagementMonitor} from '../orbit-monitor.js';
import {defaultTiming,checkedTiming} from '../warning-profiles.js';
import {modes} from '../interaction-study.js';
import {createContinuousRun} from '../continuous-run.js';

const [manual,steering,pedal,combined]=modes;
const custom={profile:'custom',hands:[2,4,8,11],gaze:[3,6,9,16]};
const schedules={
 un:{hands:[5,15,null,25],gaze:[5,8,13,18]},
 gb:{hands:[5,15,null,25],gaze:[5,8,13,23]},
 custom
};
function run(timing,mode=combined){
 const r=driveJournal();
 // Legacy optional reminder extension must not change the named examples.
 r.reset({mode,timing,delay:10});
 return r;
}
function row(csv,t){
 const [keys,...rows]=csv.trim().split('\r\n').map(s=>s.split(','));
 const values=rows.find(v=>+v[3]===t);
 assert.ok(values,'Missing CSV time '+t);
 return Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y);
const defaults=defaultTiming();
assert.deepEqual(defaults,{profile:'custom',hands:[3,5,10],gaze:[3,5,10]});
assert.ok([defaults,defaults.hands,defaults.gaze].every(Object.isFrozen));
for(const bad of [{},{...custom,profile:'other'},{...custom,hands:null},{...custom,gaze:[1,3,3]},
 {...custom,hands:[1,3,9,9]},{...custom,gaze:[1,3,9,9.5]},{...custom,gaze:[1,3,9,61]},
 {...custom,gaze:[1,3,31,60]},{...custom,gaze:[1,3,9,60,61]},[1,3,9,60]]){
 assert.throws(()=>checkedTiming(bad),RangeError);
}
assert.equal(checkedTiming({...custom,gaze:[1,3,30,60]}).gaze[3],60);

for(const profile of ['un','gb','custom'])for(const mode of [steering,combined])for(const trigger of ['hands','gaze']){
 // Intentionally keep non-default Custom numbers stored behind each preset.
 const r=run({...custom,profile},mode);
 const [first,urgent,direct,brake]=schedules[profile][trigger];
 const start=.222,at=t=>r.read(start+t);
 r.command(start,trigger,true,true);
 const stages=[[first,'request'],[urgent,'escalated'],[direct,'direct'],[brake,'braking'],[brake+5,'stopped']];
 let prev='monitor';
 for(const [t,name] of stages){
  if(t===null)continue;
  assert.equal(at(t-.001).signals.warningPhase,prev);
  assert.equal(at(t).signals.warningPhase,name);
  prev=name;
 }
 assert.equal(r.events.some(e=>e.type==='direct'),direct!==null);
 near(r.plan.start,start+brake);near(r.plan.end,start+brake+5);
 assert.equal(r.current.signals.speed,0);
 const csv=r.csv(),entry=row(csv,start+first);
 assert.equal(entry.warning_timing,profile);
 for(const key of ['hands','gaze']){
  const expected=schedules[profile][key].map(t=>t==null?'':String(t));
  assert.deepEqual(['reminder','urgent','takeover','braking'].map(k=>entry[key+'_'+k+'_s']),expected);
 }
 assert.equal(row(csv,start+brake).warning_trigger,trigger);
 assert.equal(at(urgent).signals.warningPhase,'escalated');
 r.command(start+urgent,'timing',defaultTiming());
 assert.equal(r.current.timing.profile,profile);
 assert.equal(r.csv(),csv,'Locked edits must preserve future history');
 r.command(start+urgent+.1,'respond',false,true);
 assert.equal(at(brake).warning,null);
 assert.ok(!r.plan);
 assert.ok(!r.csv().includes('Hazards active'));
}

// Independent hand and gaze clocks. The direct gaze alert can be more
// urgent on screen while the unresolved hands clock owns the earlier stop.
for(const profile of ['un','gb']){
 const r=run(defaultTiming(profile));
 r.command(0,'hands',true,true);
 r.command(9,'gaze',true,true);
 assert.equal(r.read(24).warning.trigger,'gaze');
 assert.equal(r.read(24).warning.brakeAt,25);
 assert.equal(r.read(25).signals.warningTrigger,'hands');
 r.command(24,'grip','left',true);
 assert.equal(r.read(25).warning.brakeAt,9+schedules[profile].gaze[3]);
 assert.ok(!r.read(25).stop);
 r.command(25,'respond',true,true);
 assert.equal(r.read(31).signals.mode,pedal);
 assert.ok(!r.plan);
}
// A single hand does not count towards the two-hand timer. A full
// release while silent can only start a new interval on reactivation.
const edited=run(defaultTiming('gb'));
edited.command(0,'grip','right',true);
assert.equal(edited.read(8).warning,null);
const next={...custom,hands:[1,4,7],gaze:[2,6,8,13]};
edited.command(8,'timing',next);
next.hands[0]=2;next.gaze[3]=16;
edited.command(9,'warnings',false);
edited.command(10,'hands',true,true);
edited.command(12,'warnings',true);
assert.equal(edited.read(13).warning.phase,'request');
assert.equal(edited.read(13).warning.brakeAt,24);
assert.equal(row(edited.csv(),8).gaze_braking_s,'13');
assert.equal(edited.read(7).timing.profile,'gb');
assert.equal(edited.read(8).timing.profile,'custom');
edited.command(14,'mode',manual,true);
assert.equal(edited.read(24).warning,null);
assert.ok(!edited.plan);

const m=engagementMonitor(),hands={systemSteering:true,leftRelease:1,rightRelease:1,zone:'Road ahead'};
const read=(t,speed)=>m.read({...hands,t,speed},5,defaultTiming('un'));
assert.equal(read(0,10),null);
assert.equal(read(1,11).elapsed,0);
assert.equal(read(6,9).phase,'request');
assert.equal(read(7,0),null);

// A late Custom intervention can fall beyond the short scripted journey.
// The same timing on a longer drive must reach that exact deadline.
const late={...custom,gaze:[10,20,30,60]};
const short=run(late);
short.command(1,'gaze',true,true);
assert.equal(short.read(38).signals.speed,0);
assert.ok(!short.plan);
const drive=createContinuousRun({duration:120,target:'Rain',start:40});
const long=driveJournal();
long.reset({mode:combined,vehicle:drive.vehicle,drive:t=>drive.pose(t,drive.vehicle(t)),limit:120,timing:late});
long.command(1,'gaze',true,true);
assert.equal(long.read(60.99).signals.warningPhase,'direct');
assert.equal(long.read(61).signals.warningPhase,'braking');
assert.equal(long.read(66).signals.warningPhase,'stopped');
console.log('UN, GB and Custom passed for both channels and modes, simultaneous lapses, exact deadlines, lock, replay, recovery and CSV.');
