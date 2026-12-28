import assert from 'node:assert/strict';
import {modes} from '../interaction-study.js';
import {orbitSupport} from '../orbit-support.js';
import {sample,duration} from '../motion.js';
import {createContinuousRun} from '../continuous-run.js';
import {gripControl,gripId} from '../grip.js';

const [manual,steering,pedal,combined]=modes;
const grip=gripControl(),viewer=orbitSupport(grip);
const drive=createContinuousRun({target:'Rain',start:120,duration:600});
let frames=0;
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8);
function check(mode,t,long){
 const steers=mode===combined||mode===steering,pedals=mode===combined||mode===pedal;
 const source=long?drive.sample(t).state:sample(t);
 const {physical,signals}=viewer.at(t,t*1000,long?drive.sample(t).state:null);
 assert.equal(signals.mode,mode);
 for(const key of ['speed','steer','throttle','brake','t']){
  assert.equal(signals[key],source[key],mode+' changed '+key);
 }
 assert.equal(physical.steer,source.steer);
 assert.equal(physical.vehicleBrake,source.brake);
 assert.equal(physical.throttle,pedals?0:source.throttle);
 assert.equal(physical.brake,pedals?0:source.brake);
 assert.equal(physical.footRest,Number(pedals));
 assert.equal(physical.leftRelease,Number(steers));
 assert.equal(physical.rightRelease,steers?1:source.rightRelease);
 assert.equal(signals.feet.right.state,pedals?'Resting':source.feet.right.state);
 assert.equal(signals.feet.right.contacts,pedals?null:source.feet.right.contacts);
 if(long||mode===manual||t<=24.8){
  for(const key of ['target','zone','eyeState','blink','yaw','pitch'])assert.deepEqual(signals[key],source[key]);
 }
 if(mode!==manual)assert.notEqual(signals.eyeState,'Closed');
 frames++;
}
for(const mode of modes){
 viewer.select(mode,0,true);
 for(let i=0;i<=duration*30;i++)check(mode,i/30,false);
 for(let i=0;i<=600;i++)check(mode,i,true);
}
// A manual contact exercise can neither centre the machine's wheel nor
// override resting hands. Restore that exercise when the driver steers.
viewer.select(manual,0,true);
for(const [id,expected] of [['both','both'],['left','left'],['right','right'],['on','on']]){
 grip.select(id,sample(1.62),0,0);
 viewer.select(steering,1.62,true);
 const {physical}=viewer.at(1.62,1000);
 assert.equal(gripId(physical),'both');
 assert.equal(physical.steer,sample(1.62).steer);
 viewer.select(pedal,1.62,true);
 assert.equal(gripId(viewer.at(1.62,1000).physical),expected);
}
// An interrupted pedal transition must leave the steering trajectory alone.
viewer.select(manual,0,true);viewer.select(combined,1,false);
const mid=viewer.at(1.4,1400);
near(mid.physical.footRest,.5);near(mid.physical.leftRelease,.5);
near(mid.physical.throttle,mid.signals.throttle/2);
viewer.select(steering,1.4,false);
near(viewer.at(1.4,1500).physical.footRest,.5);
near(viewer.at(1.8,1800).physical.footRest,.25);
assert.equal(viewer.at(1.8,1800).physical.leftRelease,1);
viewer.select(steering,0,true);
assert.equal(viewer.at(0,2000).physical.footRest,0);
console.log('Verified',frames,'orbit poses across all four modes, including a 10-minute rain drive, grip overrides and interrupted handovers.');
