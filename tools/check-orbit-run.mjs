import assert from 'node:assert/strict';
import {driveJournal} from '../orbit-run.js';
import {authorityCSV,modes} from '../interaction-study.js';
import {createContinuousRun} from '../continuous-run.js';
import {preset} from '../environment-study.js';
const [manual,steering,pedal,combined]=modes;
function run(mode=combined){
 const r=driveJournal();r.reset({mode});return r;
}
const demo=run();
demo.command(0,'hands',true,true);
const held=demo.read(30);
assert.equal(held.signals.speed,0);
assert.deepEqual(demo.events.map(e=>e.t),[0,0,0,5,15,25,30]);
const csv=demo.csv();
for(const t of [29,0,4.2,29.085,20.55,29]){
 const f=demo.read(t);
 assert.ok(f.hands&&f.signals.systemSteering&&f.signals.systemPedals);
 if(t===29)assert.ok(Math.abs(f.signals.speed-3.5800784149025384)<1e-8);
 assert.equal(!!f.stop,t>=25);
}
assert.deepEqual(demo.read(30).signals,held.signals);
assert.equal(demo.csv(),csv);
assert.equal(csv.trim().split('\r\n').length,302);
const hz=[2,4,24,30,60,90,144];
for(const trigger of ['gaze','hands']){
 let ref;
 for(const rate of hz){
  const r=run();r.command(0,trigger,true,false);
  for(let i=0;i<32*rate;i++)r.read(i/rate);
  const c=r.csv();
  ref??=c;
  assert.equal(c,ref,'sampling drift '+trigger+' '+rate);
  assert.equal(r.events.at(-1).type,'stopped');
  assert.equal(r.end,r.plan.end);
 }
}
demo.read(7);demo.command(7,'respond',false,false);
assert.ok(!demo.plan);
assert.equal(demo.read(8).warning,null);
assert.equal(demo.events.at(-1).type,'recovered');
assert.ok(demo.events.at(-1).t>7);
assert.equal(demo.read(30).signals.emergency,undefined);
assert.ok(!demo.csv().includes('Hazards active'));
const r=run(manual);
r.command(1.0555,'mode',steering,false);
r.command(2.012,'mode',combined,false);
r.command(2.555,'gaze',true,true);
r.command(16,'respond',true,false);
r.read(18);
assert.equal(r.current.signals.mode,pedal);
assert.equal(r.current.signals.systemSteering,false);
assert.equal(r.read(.99).signals.mode,manual);
assert.equal(r.read(1.056).signals.mode,steering);
assert.equal(r.read(14).signals.mode,combined);
assert.equal(r.read(17).signals.mode,pedal);
assert.match(r.csv(),/1.0555,Steering Support,Steering Support,system,driver/);
assert.match(r.csv(),/16.8,Steering returned to driver,Pedal Support,driver,system/);
const e=run();
e.command(0,'gaze',true,true);e.read(19);
e.command(19,'mode',manual,true);
assert.equal(e.read(23).signals.systemPedals,true);
assert.match(e.csv(),/23,Standstill · Brake hold,Manual,driver,system,gaze,stopped,true,true/);
assert.equal(e.read(18.9).signals.systemSteering,true);
assert.equal(e.read(19.1).signals.systemSteering,false);
for(const [trigger,deadline] of [['hands',25],['gaze',18]]){
 for(const [command,value] of [['respond',true],['mode',manual]]){
  const onEdge=run();
  onEdge.command(0,trigger,true,true);
  assert.ok(onEdge.read(deadline).stop);
  onEdge.command(deadline,command,value,true);
  const a=onEdge.read(deadline+4).signals;
  assert.ok(a.emergency&&a.systemPedals&&!a.systemSteering&&a.speed<5);
  const csv=onEdge.csv().trim().split('\r\n');
  const metrics=csv.at(-1).split(',');
  assert.equal(metrics[6],'driver');assert.equal(metrics[7],'system');
  assert.equal(metrics[10],'true');assert.equal(+metrics[12],Number(a.speed.toFixed(5)));
  onEdge.read(deadline-1);
  assert.deepEqual(onEdge.read(deadline+4).signals,a);
 }
}
const overlap=run();
overlap.command(0,'hands',true,true);overlap.command(9,'gaze',true,true);
assert.equal(overlap.read(24).signals.warningTrigger,'gaze');
assert.equal(overlap.read(25).signals.warningTrigger,'hands');
assert.equal(overlap.read(30).signals.warningTrigger,'hands');
assert.match(overlap.csv(),/hands,braking,true/);
const late=run();
late.command(10,'hands',true,true);late.read(38);
assert.equal(late.events.filter(e=>e.t===35.6).length,1);
const w=createContinuousRun({target:'Rain',start:120,seed:4,duration:600,response:'modeled',settings:preset('Day')});
const c=driveJournal();c.reset({mode:combined,vehicle:w.modeled,drive:t=>w.pose(t,w.modeled(t)),limit:600});
c.command(300,'hands',true,true);
const stopped=c.read(520).signals;
assert.equal(stopped.t,330);assert.equal(stopped.speed,0);
assert.ok(c.read(329).signals.emergency);
assert.ok(!c.read(40).signals.emergency);
assert.deepEqual(stopped,c.read(330).signals);
const rows=authorityCSV(pedal,{changes:[{t:0,mode:manual},{t:1.55,mode:pedal}],end:3}).trim().split('\r\n');
assert.equal(rows.length,33);
assert.ok(rows[16].includes('Manual')&&rows[17].startsWith('1.55,Pedal Support,simulation'));
// Accumulated playback time can differ from a grid sample by a few ULPs.
for(const end of [.1+.2,.6]){
 const grid=run(manual);
 grid.command(.1+.2,'mode',pedal,true);grid.read(end);
 const mainRows=grid.csv().trim().split('\r\n').slice(1).map(l=>l.split(','));
 const labRows=authorityCSV(pedal,{changes:[{t:0,mode:manual},{t:.1+.2,mode:pedal}],end})
  .trim().split('\r\n').slice(1).map(l=>l.split(','));
 const expected=Array.from({length:Math.round(end*10)+1},(_,i)=>String(i/10));
 assert.deepEqual(mainRows.map(row=>row[3]),expected);
 assert.deepEqual(labRows.map(row=>row[0]),expected);
 assert.deepEqual(mainRows[3].slice(4,6),[pedal,pedal]);
 assert.deepEqual([labRows[3].at(-1),labRows[3][1]],[pedal,pedal]);
}
console.log('Run history passed · 30 → 29 → 30 s, 2–144 Hz identical CSV, replay, branch, takeover, authority, 10-minute rain and off-grid mode changes.');
