import assert from 'node:assert/strict';
import {createDrivePose} from '../continuous-pose.js';
import {pedalsAt,sample,states} from '../motion.js';

const long=createDrivePose(1800);
const vehicle=Object.freeze({...pedalsAt(0),response:0,acceleration:0});
const steady=Object.freeze({...vehicle,response:1});
const required=Object.keys(sample(0));
const deg=180/Math.PI,hz=30;
let previous,blinks=0,maxYawStep=0,maxWheelStep=0,road=0,focused=0;
for(let i=0;i<=1800*hz;i++){
 const t=i/hz,frame=long(t,vehicle),adjusted=long(t,steady);
 assert.equal(frame.t,t);
 assert.equal(frame.leftRelease+frame.rightRelease,0);
 assert.ok(required.every(field=>frame[field]!==undefined));
 assert.ok([frame.yaw,frame.pitch,frame.steer,frame.blink,...frame.target].every(Number.isFinite));
 assert.ok(frame.blink>=0&&frame.blink<=1&&frame.closure===0&&frame.closedTravel===null);
 assert.ok(frame.eyeState==='Open'||frame.eyeState==='Blinking');
 assert.ok(frame.chapter>=0&&frame.chapter<5);
 assert.ok(Math.abs(frame.steer)*deg<6);
 assert.ok(Math.abs(adjusted.steer)<=Math.abs(frame.steer));
 if(frame.zone==='Road ahead')road++;
 if(adjusted.zone==='Road ahead')focused++;
 if(previous){
  maxYawStep=Math.max(maxYawStep,Math.abs(frame.yaw-previous.yaw)*deg);
  maxWheelStep=Math.max(maxWheelStep,Math.abs(frame.steer-previous.steer)*deg);
  if(previous.eyeState==='Open'&&frame.eyeState==='Blinking')blinks++;
 }
 previous=frame;
}
assert.ok(maxYawStep<4&&maxWheelStep<.6);
assert.ok(blinks>180&&blinks<800);
assert.ok(focused>road);
assert.deepEqual(new Set(long.glances.map(g=>g.chapter)),new Set([1,2,3,4]));
for(const [index,{time,zone,chapter}] of long.glances.entries()){
 if(index)assert.ok(time>long.glances[index-1].time+5);
 for(const input of [vehicle,steady]){
  const peak=long(time,input);
  assert.equal(peak.zone,zone);
  assert.equal(peak.chapter,chapter);
  assert.equal(peak.eyeState,'Open');
  assert.ok(peak.target.equals(states.find(s=>s[4]===zone)[1]));
 }
}
// Repeated seeks reconstruct each pose without carrying over an earlier
// head direction or a manual hand override applied to the returned sample.
for(const duration of [60,300,600,1200,1800]){
 const short=createDrivePose(duration);
 assert.deepEqual(short.glances,long.glances.filter(g=>g.time<=duration));
 for(const t of [duration,38,0,5.2,21.67,duration/2,duration,0]){
  const frame=short(t,vehicle);
  frame.leftRelease=1;frame.target.x=9;
  assert.deepEqual(short(t,vehicle),long(t,vehicle));
 }
}
// Check both sides of every former wrap and test for a repeated signature.
for(let t=38;t<=1800;t+=38){
 const a=long(t-1e-5,steady),b=long(t+1e-5,steady);
 assert.ok(a.target.distanceTo(b.target)<.0001);
 for(const k of ['yaw','pitch','steer','blink'])assert.ok(Math.abs(a[k]-b[k])<.001);
 assert.notEqual(long(t,vehicle).steer,long(t-38,vehicle).steer);
}
console.log({seconds:1800,hz,glances:long.glances.length,blinks,maxYawStep,maxWheelStep,
 extraRoadSeconds:(focused-road)/hz});
