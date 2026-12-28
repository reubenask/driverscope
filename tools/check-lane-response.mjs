import assert from 'node:assert/strict';
import {driveJournal} from '../orbit-run.js';
import {laneResponse} from '../lane-response.js';
import {createContinuousRun} from '../continuous-run.js';
import {preset} from '../environment-study.js';

const manual='Manual',pedal='Pedal Support';
const run=(mode,warnings=true)=>{
 const path=driveJournal();path.reset({mode,warnings});return path;
};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const base=laneResponse(manual),assist=laneResponse(pedal);
near(base.sample(0).clearance,.9);
near(base.sample(125).offset,1.1);
near(base.sample(125).clearance,-.2);
near(base.sample(275).offset,-1.1);
assert.ok(base.sample(275).crossed);
let minimum=Infinity,peak=0;
for(let d=0;d<1500;d+=.1){
 const s=assist.sample(d);
 const projected=Math.abs(Math.sin(s.heading))*1.45+Math.cos(s.heading)*.9;
 near(s.clearance,1.8-projected-Math.abs(s.offset));
 minimum=Math.min(minimum,s.clearance);
 peak=Math.max(peak,Math.abs(s.correction)*180/Math.PI);
}
assert.ok(minimum>.4&&minimum<.5&&peak>2&&peak<=6.001);
const a=run(manual),b=run(pedal),quiet=run(pedal,false);
const cues=[];
for(let i=0;i<=38*30;i++){
 const t=i/30;
 const m=a.read(t).signals,f=b.read(t),s=f.signals,l=s.lane;
 const silent=quiet.read(t).signals;
 assert.ok(!m.lane.signal&&!m.lane.assisted&&!m.warningPhase);
 assert.ok(!silent.lane.signal&&!s.warningPhase&&!s.emergency);
 near(m.speed,s.speed);near(m.steer,l.baseSteer);near(s.steer,f.physical.steer);
 near(f.physical.handSteer,m.steer);near(s.steer,l.baseSteer+l.trim);
 near(s.steer,silent.steer);near(l.offset,silent.lane.offset);
 assert.ok(!l.crossed&&s.systemPedals&&!s.systemSteering);
 if(l.signal&&cues.at(-1)!==l.side)cues.push(l.side);
}
assert.deepEqual(cues,['right','left']);
const before=b.csv();
for(const t of [11,25.5,33,12,0,38]){
 const m=a.read(t).signals.lane,s=b.read(t).signals.lane;
 if(t===11||t===25.5){
  assert.ok(m.crossed&&s.signal);
  console.log(t+' s · Manual '+m.clearance.toFixed(3)+' m, Pedal Support '+s.clearance.toFixed(3)+' m');
 }
}
assert.equal(before,b.csv());
const [header,...rows]=before.trim().split('\r\n').map(l=>l.split(','));
const at=rows.find(row=>row[3]==='11');
const values=Object.fromEntries(header.map((k,i)=>[k,at[i]]));
assert.equal(values.lane_alert,'true');assert.equal(values.line_crossed,'false');
assert.equal(values.lane_assist_enabled,'true');
assert.ok(Math.abs(+values.steering_deg-values.base_steering_deg-values.lane_trim_deg)<.00002);
const ordinary=run(pedal);
ordinary.read(38);assert.equal(ordinary.csv(),before,'Skipped-frame replay drift');
const swapped=run(manual);
const left=swapped.read(10.143).signals.lane;
const right=swapped.command(10.143,'mode',pedal).signals.lane;
near(left.offset,right.offset);near(left.heading,right.heading);
const earlier=swapped.read(9);assert.equal(earlier.signals.mode,manual);
assert.deepEqual(swapped.read(10.143).signals.lane,right);
const handover=swapped.read(12).signals.lane;
const restored=swapped.command(12,'mode',manual).signals.lane;
near(handover.offset,restored.offset);near(handover.heading,restored.heading);
for(const t of [12,12.25,12.5,13]){
 const s=swapped.read(t).signals;
 assert.ok(!s.lane.signal&&!s.lane.assisted);
 near(s.lane.correction,0);near(s.steer,s.lane.baseSteer);
}
for(const mode of ['Steering Support','Combined Support']){
 const other=run(mode);
 assert.equal(other.read(11).signals.lane.modeled,false);
 const row=other.csv().split('\r\n')[1].split(',');
 for(const field of ['lane_offset_m','lane_heading_deg','tyre_clearance_m','line_crossed'])
  assert.equal(row[header.indexOf(field)],'');
}
const drive=createContinuousRun({target:'Rain',start:120,seed:4,duration:600,response:'modeled',settings:preset('Day')});
const long=driveJournal();long.reset({mode:pedal,vehicle:drive.modeled,drive:t=>drive.pose(t,drive.modeled(t)),limit:600});
long.command(147.123,'mode',manual);
long.command(251.789,'mode',pedal);
const end=long.read(595.4).signals.lane;
long.read(120);assert.deepEqual(long.read(595.4).signals.lane,end);
console.log('Matched drift, positions, correction, independent alerts, handover, rewind, CSV and 10-minute rain passed.');
