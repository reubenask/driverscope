import assert from 'node:assert/strict';
import {authority,modes} from '../interaction-study.js';
import {interactionMotion} from '../interaction-pose.js';
import {sample,duration} from '../motion.js';
import {gripId} from '../grip.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,`${x} differs from ${y}`);
const expectedZones=[[1.62,'Road ahead'],[5.45,'Rearview mirror'],[9.5,'Left mirror'],
 [13.6,'Right mirror'],[17.55,'Instruments'],[26.84,'Rearview mirror']];
const [manual,steering,pedals,combined]=modes;
const monitoring=({target,yaw,pitch,blink,zone})=>({target,yaw,pitch,blink,zone});
const motion=interactionMotion();
const at=(mode,t)=>motion.pose(authority(mode,t));
const set=(mode,t,immediate=false)=>motion.set(authority(mode,t),immediate);
const scan=[];
for(const mode of modes){
 set(mode,0,true);
 const hands=mode===combined||mode===steering,foot=mode===combined||mode===pedals;
 let blinks=0;
 for(let i=0;i<=duration*30;i++){
  const t=i/30,drive=authority(mode,t),s=motion.pose(drive);
  assert.equal(s.footRest,Number(foot));
  assert.equal(s.steeringRest,Number(hands));
  assert.equal(s.leftRelease,0);
  assert.equal(s.rightRelease,hands?0:drive.state.rightRelease);
  if(hands){
   assert.equal(drive.human.steeringActive,false);
   assert.equal(drive.human.steer,0);
   assert.equal(drive.machine.steer,drive.output.steer);
  }
  assert.equal(s.vehicleBrake,drive.state.brake);
  near(s.throttle,drive.human.throttle/100);
  near(s.brake,drive.human.brake/100);
  near(s.steer*180/Math.PI,drive.output.steer);
  assert.equal(s.speed,drive.output.speed);
  assert.equal(s.closure,0);
  if(s.eyeState==='Blinking')blinks++;
  if(mode===manual)scan.push(monitoring(s));
  else assert.deepEqual(monitoring(s),scan[i]);
 }
 assert.ok(blinks>0);
 for(const [t,zone] of expectedZones)assert.equal(at(mode,t).zone,zone);
 assert.equal(gripId(at(mode,21.75)),hands?'on':'right');
}
assert.equal(sample(26.84).eyeState,'Closed','The original script keeps its drowsiness exercise');
assert.equal(at(combined,33.2).brake,0);
near(authority(combined,33.2).machine.brake,68);

// Handover in two steps, then reverse only the pedals at half travel.
set(manual,0,true);
set(steering,1);
near(at(steering,1.4).steeringRest,.5);
set(combined,1.4);
const mid=at(combined,1.8);
assert.equal(mid.steeringRest,1);
near(mid.footRest,.5);
assert.deepEqual(at(combined,1.8),mid,'Paused pose changed');
set(steering,1.8);
assert.deepEqual(at(steering,1.8),mid,'Sudden foot movement on reversal');
near(at(steering,2.2).footRest,.25);
assert.equal(at(steering,2.6).footRest,0);
set(manual,2.6);
near(at(manual,3).steeringRest,.5);
const reaching=at(manual,3);
set(combined,3);
assert.deepEqual(at(combined,3),reaching,'Sudden hand movement on reversal');
assert.equal(gripId(at(combined,3.8)),'on');
// Support never starts a fresh hand release, even at the hand-off cue.
for(const mode of [steering,combined]){
 set(manual,20,true);
 set(mode,20);
 for(let i=0;i<=30;i++)assert.equal(at(mode,20+i/30).rightRelease,0);
 set(manual,21.5,true);
 const off=at(manual,21.5);
 set(mode,21.5);
 assert.deepEqual(at(mode,21.5),off);
 const returning=at(mode,21.9);
 near(returning.rightRelease,.5);
 assert.deepEqual(at(mode,21.9),returning);
 set(manual,21.9);
 assert.deepEqual(at(manual,21.9),returning);
 near(at(manual,22.3).rightRelease,.75);
 set(mode,22.3);
 assert.equal(at(mode,23.1).rightRelease,0);
}
// Pause selection, direct seek and replay must discard unfinished transitions.
set(manual,3.2,true);
assert.equal(gripId(at(manual,3.2)),'on');
set(combined,37.9);
set(combined,38,true);
assert.equal(at(combined,38).footRest,1);
set(combined,0,true);
assert.equal(at(combined,0).steeringRest,1);
assert.equal(at(combined,0).footRest,1);
console.log('Verified 4 × 1,141 driver poses, matched gaze & response, independent handovers and reversals.');
