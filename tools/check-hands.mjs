import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt,radius} from '../rig.js';
import {sample} from '../motion.js';
import {authority} from '../interaction-study.js';
import {interactionMotion} from '../interaction-pose.js';
import {createContinuousRun} from '../continuous-run.js';
import {gripControl} from '../grip.js';
import {orbitSupport} from '../orbit-support.js';
import {createWheel} from '../wheel.js';
import fs from 'node:fs';
const b=fs.readFileSync('assets/driver.glb');let j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));const bin=28+b.readUInt32LE(12);
j.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(bin).toString('base64');
delete j.textures;delete j.images;delete j.extensionsUsed;delete j.extensionsRequired;j.materials=j.materials.map(x=>({name:x.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(j),'');
import assert from 'node:assert/strict';
import {MeshBVH} from 'three-mesh-bvh';
const {pose,bones}=dress(scene),skin=scene.getObjectByName('Skin_tee'),pants=scene.getObjectByName('Trousers');
const sides=['Left','Right'],axis=new T.Vector3(1,0,0),v=new T.Vector3();
const handVertices=sides.map(side=>{
 const ids=[],a=skin.geometry.attributes.skinIndex;
 for(let i=0;i<a.count;i++)if(skin.skeleton.bones[a.getX(i)].name.includes(side+'Hand'))ids.push(i);
 assert.ok(ids.length);return ids;
});
const wheelAxis=new T.Vector3(0,0,1).applyAxisAngle(axis,tilt);
const wrist=(i,steer=0)=>bones[sides[i]+'Hand'].getWorldPosition(new T.Vector3())
 .sub(wheelOrigin).applyAxisAngle(wheelAxis,-steer).add(wheelOrigin);
pose(sample(0));
const rest=sides.map((_,i)=>wrist(i)),legs=pants.geometry.clone();

// Verify the rendered skeleton independently of the command flags. A hand
// steering the car is stationary in rotor space. A supported hand is
// stationary in the vehicle as the same wheel turns through the grip.
const wheel=createWheel(),rotor=wheel.getObjectByName('Wheel rotor');
wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
const grip=gripControl(),viewer=orbitSupport(grip);
const rain=createContinuousRun({target:'Rain',start:300,duration:600});
const tracks=sides.map(side=>Object.entries(bones).filter(([key])=>key.startsWith(side+'Hand')).map(([,bone])=>bone));
const points=(frame,i)=>[
 ...frame[sides[i].toLowerCase()].slice(2), // wrist, rim contact and palm centre
 ...tracks[i].map(b=>new T.Vector3().setFromMatrixPosition(b.matrixWorld))
];
const neutral=pose(sample(0));
const anchors=sides.map((_,i)=>points(neutral,i));
for(const track of tracks)assert.ok(track.length>=16,'Missing finger bones');
for(const mode of ['Manual','Pedal Support','Steering Support','Combined Support']){
 const steady=mode==='Steering Support'||mode==='Combined Support';
 for(const long of [false,true]){
  viewer.select(mode,0,true);
  let low=Infinity,high=-Infinity,scan=0,error=0;
  const steps=long?600:380;
  for(let n=0;n<=steps;n++){
   const t=long?n:n/10;
   const s=long?rain.sample(t,false,mode).state:sample(t);
   const frame=pose(viewer.at(t,t*1000,long?s:null).physical);
   wheel.setSteer(frame.steer);
   assert.equal(rotor.rotation.z,s.steer,mode+' changed wheel motion');
   low=Math.min(low,rotor.rotation.z);high=Math.max(high,rotor.rotation.z);
   scan=Math.max(scan,Math.abs(frame.faceDir.x));
   for(const i of [0,1]){
    const release=i?frame.rightRelease:frame.leftRelease;
    if(steady)assert.equal(release,0);
    if(release)continue;
    for(const [j,p] of points(frame,i).entries()){
     if(!steady)p.sub(wheelOrigin).applyAxisAngle(wheelAxis,-rotor.rotation.z).add(wheelOrigin);
     error=Math.max(error,p.distanceTo(anchors[i][j]));
    }
   }
  }
  assert.ok(low<-.04&&high>.04&&scan>.15,mode+' must turn the wheel both ways and still look around');
  assert.ok(error<1e-5,mode+' grip drift '+error*1000+' mm');
  console.log(mode,long?'rain':'script',steps+1,'poses, peak grip error (mm)',error*1000);
 }
}
// Verify the remaining hand is stationary in the cabin while a machine
// rotates the wheel. The released wrist must actually reach the lap.
for(const mode of ['Steering Support','Combined Support']){
 viewer.select(mode,0,true);
 for(const [id,index] of [['left',0],['right',1]]){
  grip.select(id,sample(0),0,0);
  for(const time of [1.62,6.37,21.75]){
   const frame=pose(viewer.at(time,time*1000).physical);
   wheel.setSteer(frame.steer);
   assert.equal(rotor.rotation.z,sample(time).steer);
   assert.ok(wrist(index).y<rest[index].y-.095);
   assert.ok(wrist(1-index).distanceTo(rest[1-index])<1e-5);
  }
 }
}
grip.select('timeline',sample(0),0,0);
// Switching authority mid-turn must not teleport a wrist to the resting
// angle. Check the first, midpoint and settled frames at a steering peak.
for(const mode of ['Steering Support','Combined Support']){
 viewer.select('Manual',1.22,true);
 pose(viewer.at(1.22,1220).physical);
 const initial=sides.map((_,i)=>wrist(i));
 viewer.select(mode,1.22,false);
 for(const [t,fraction] of [[1.22,1],[1.62,.5],[2.02,0]]){
  const frame=pose(viewer.at(t,t*1000).physical);
  for(const i of [0,1]){
   if(t===1.22)assert.ok(wrist(i).distanceTo(initial[i])<1e-5,'Jump on engagement');
   assert.ok(wrist(i,frame.steer*fraction).distanceTo(rest[i])<1e-5,'Unexpected handover angle');
  }
 }
}
let count=0,minLap=Infinity,minWheel=Infinity,minApart=Infinity,drift=0;
for(const time of [0,1.62,6.37,8.49,9.5,10.52,11.24,15.92,20.38,21.75,22.57,29.89,31.25,31.35,31.5,31.65,31.75,32,33.7]){
 const state=sample(time);
 pose(state);pants.skeleton.update();
 const p=legs.attributes.position;
 for(let i=0;i<p.count;i++){
  pants.getVertexPosition(i,v).applyMatrix4(pants.matrixWorld);p.setXYZ(i,v.x,v.y,v.z);
 }
 // Check the deformed garment surface as the right knee lifts.
 const trousers=new MeshBVH(legs);
 for(const [leftRelease,rightRelease] of [[0,0],[0,1],[1,0],[1,1],[.25,0],[0,.25],[.5,.5],[.75,.25],[.25,.75]]){
  const frame=pose({...state,leftRelease,rightRelease});skin.skeleton.update();count++;
  const key=[time,leftRelease,rightRelease].join('/');
  for(const point of [...frame.left,...frame.right])assert.ok(point.toArray().every(Number.isFinite),key);
  let apart=0;
  for(const [i,amount] of [leftRelease,rightRelease].entries()){
   if(!amount)drift=Math.max(drift,wrist(i,state.steer).distanceTo(rest[i]));
   if(amount===1)assert.ok(wrist(i).y<rest[i].y-.095,key+' '+sides[i]+' wrist did not lower');
   let inner=Infinity,rim=Infinity;
   for(const id of handVertices[i]){
    skin.getVertexPosition(id,v).applyMatrix4(skin.matrixWorld);
    inner=Math.min(inner,i?-v.x:v.x);
    if(v.y<.7){
     const hit=trousers.closestPointToPoint(v,{},0,minLap);
     if(hit)minLap=Math.min(minLap,hit.distance);
    }
    // Use a circular approximation here. check-arms.mjs measures the varying rim section.
    v.sub(wheelOrigin).applyAxisAngle(axis,-tilt);
    rim=Math.min(rim,Math.hypot(Math.hypot(v.x,v.y)-radius,v.z)-.018);
   }
   apart+=inner;
   if(amount===1)minWheel=Math.min(minWheel,rim);
   if(!amount)assert.ok(Math.abs(rim)<.005,key+' missing grip');
  }
  minApart=Math.min(minApart,apart);
 }
}
console.log({count,minLap,minWheel,minApart,drift});
assert.ok(drift<1e-5&&minApart>.03&&minWheel>.04,'Unexpected grip movement or clearance');
assert.ok(minLap>.0005&&Number.isFinite(minLap),'Check hand-to-trouser clearance');

// Check the short part of the release where the fingertips pass the rim.
let worst=Infinity;
for(let i=0;i<=45;i++){
 const amount=i/150;
 pose({...sample(0),leftRelease:amount,rightRelease:amount});skin.skeleton.update();
 for(const ids of handVertices)for(const id of ids){
  skin.getVertexPosition(id,v).applyMatrix4(skin.matrixWorld).sub(wheelOrigin).applyAxisAngle(axis,-tilt);
  const r=Math.hypot(v.x,v.y),flare=.0024*Math.exp(-(((v.y/r-.36)/.14)**2));
  const gap=(Math.hypot((r-radius)/(.0177+flare),v.z/(.0184+flare*.56))-1)*.018;
  worst=Math.min(worst,gap);
 }
}
console.log('Maximum compression during opening (mm)',Math.max(0,-worst*1000).toFixed(2));
assert.ok(worst>-.0025,'Finger went through the rim while opening');

// Even at the hand-off cue, supported hands should stay fixed in the cabin
// while the right foot retracts or reaches forward during a mode change.
let handGap=Infinity;
for(const t of [1.62,8.5,9.5,10.55,21.75,31,31.25,31.5,31.75,33.2]){
 for(const blend of [0,.15,.25,.35,.45,.55,.65,.75,.85,1]){
  const motion=interactionMotion(),at=t-blend*.8;
  motion.set(authority('Steering Support',at),true);
  motion.set(authority('Combined Support',at),false);
  const s=motion.pose(authority('Combined Support',t));
  pose(s);skin.skeleton.update();pants.skeleton.update();
  for(const [i,side] of sides.entries()){
   assert.ok(wrist(i).distanceTo(rest[i])<1e-5,side+' wrist moved under steering support at '+t);
  }
  const p=legs.attributes.position;
  for(let i=0;i<p.count;i++){
   pants.getVertexPosition(i,v).applyMatrix4(pants.matrixWorld);p.setXYZ(i,v.x,v.y,v.z);
  }
  const mesh=new MeshBVH(legs);
  let gap=Infinity;
  for(const id of handVertices[1]){
   skin.getVertexPosition(id,v).applyMatrix4(skin.matrixWorld);
   const hit=mesh.closestPointToPoint(v,{},0,gap);
   if(hit)gap=Math.min(gap,hit.distance);
  }
  if(gap<.0005)console.log('Close contact',t,blend,gap);
  handGap=Math.min(handGap,gap);
 }
}
console.log('Right hand clearance during pedal handovers (mm)',handGap*1000);
assert.ok(handGap>.0005&&Number.isFinite(handGap),'Right hand intersects trousers during a pedal handover');
