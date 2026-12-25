import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {createWheel} from '../wheel.js';
import {duration,sample} from '../motion.js';
import fs from 'node:fs';
const b=fs.readFileSync('assets/driver.glb');let j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));const bin=28+b.readUInt32LE(12);
j.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(bin).toString('base64');
delete j.textures;delete j.images;delete j.extensionsUsed;delete j.extensionsRequired;j.materials=j.materials.map(x=>({name:x.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(j),'');
const {pose,bones}=dress(scene);
for(let t of [0,9.5,13.6,0,21.75,0]){
 const p=pose(sample(t)); console.log('time',t);
 for(const name of ['Neck','RightShoulder','RightArm','RightForeArm','RightHand','RightHandMiddle1','RightHandMiddle2','RightHandMiddle3']){
  const b=bones[name];console.log(name,b.parent.name,...b.getWorldPosition(new T.Vector3()).toArray().map(x=>+x.toFixed(4)),...b.getWorldQuaternion(new T.Quaternion()).toArray().map(x=>+x.toFixed(4)))
 }
}
import assert from 'node:assert/strict';
const world=key=>bones[key].getWorldPosition(new T.Vector3());
pose(sample(0));
const wheel=createWheel(),rotor=wheel.getObjectByName('Wheel rotor');
wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
// Compare the grip to the turning rim, and measure elbow travel in the cabin.
const landmarks=['Hand','HandIndex2','HandMiddle1','HandThumb2','HandRing2','HandPinky2','ForeArm'];
const landmark=(side,name)=>name==='ForeArm'?world(side+name):rotor.worldToLocal(world(side+name));
const rest=['Left','Right'].map(side=>landmarks.map(name=>landmark(side,name)));
let maxDisplacement=0,elbowTravel=0,previous=0,maxAngle=0,minAngle=0;
for(let frame=0;frame<=duration*30;frame++){
 const s=sample(frame/30), p=pose(s);
 wheel.setSteer(p.steer);
 assert.ok(Math.abs(p.steer-previous)<.008,'Abrupt steering at '+s.t);
 maxAngle=Math.max(maxAngle,p.steer);minAngle=Math.min(minAngle,p.steer);
 previous=p.steer;
 for(const [k,side] of ['Left','Right'].entries()){
  if(s[side.toLowerCase()+'Release']>0)continue;
  landmarks.forEach((name,i)=>{
    const motion=landmark(side,name).distanceTo(rest[k][i]);
    if(name==='ForeArm')elbowTravel=Math.max(elbowTravel,motion);
    else maxDisplacement=Math.max(maxDisplacement,motion);
  });
 }
 for(const v of [...p.eyes,p.faceDir,p.direction,...p.left,...p.right])
   assert.ok(v.toArray().every(Number.isFinite));
 assert.ok(Math.abs(p.direction.length()-1)<1e-6);
 assert.ok(s.blink>=0&&s.blink<=1);
}
assert.ok(minAngle<-.1&&maxAngle>.1&&previous===0);
console.log('Grip drift relative to the wheel (m)',maxDisplacement);
assert.ok(maxDisplacement<1e-5);
console.log('Elbow travel under grip (mm)',(elbowTravel*1000).toFixed(2));
assert.ok(elbowTravel>.006&&elbowTravel<.04);
console.log('Checked',duration*30+1,'poses.');
