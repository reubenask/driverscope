import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {sample,duration} from '../motion.js';
import fs from 'node:fs';
const b=fs.readFileSync('assets/driver.glb');let j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));const bin=28+b.readUInt32LE(12);
j.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(bin).toString('base64');
delete j.textures;delete j.images;delete j.extensionsUsed;delete j.extensionsRequired;j.materials=j.materials.map(x=>({name:x.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(j),'');
const {pose,bones}=dress(scene);

import assert from 'node:assert/strict';
import {prepSeat} from '../seat.js';
import {createWheel} from '../wheel.js';
import {MeshBVH} from 'three-mesh-bvh';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const V=(...x)=>new T.Vector3(...x);
const world=key=>bones[key].getWorldPosition(V());
const mm=p=>p.toArray().map(x=>Math.round(x*1000));
const angle=(a,b,c)=>+(world(a).sub(world(b)).angleTo(world(c).sub(world(b)))*180/Math.PI).toFixed(1);
const seat=await new GLTFLoader().parseAsync(Uint8Array.from(fs.readFileSync('assets/seat.glb')).buffer,'');
const installed=prepSeat(seat.scene);
const bb=new T.Box3().setFromObject(installed,true);
console.log('Seat extent (mm)',mm(bb.min),mm(bb.max));
const wheel=createWheel();wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
// Compare in each rigid assembly's local frame so the accelerating and
// braking poses can be checked at the actual wheel angle without rebuilding.
const assemblies=[wheel,wheel.getObjectByName('Wheel rotor')].map(root=>{
 const parts=root.children.filter(m=>m.isMesh).map(m=>{
  m.updateMatrix();
  const g=m.geometry.clone().applyMatrix4(m.matrix);
  for(const a of Object.keys(g.attributes))if(a!=='position')g.deleteAttribute(a);
  return g.index?g.toNonIndexed():g;
 });
 return {root,inverse:new T.Matrix4(),tree:new MeshBVH(mergeGeometries(parts))};
});
const legs=scene.getObjectByName('Trousers'),v=V(),local=V();
let nearest=1,closestTime,nearestPoint;
for(let i=0;i<=duration*12;i++){
 const t=i/12;
 const state=sample(t);
 pose(state);
 wheel.setSteer(state.steer);
 wheel.updateMatrixWorld(true);
 for(const {root,inverse} of assemblies)inverse.copy(root.matrixWorld).invert();
 scene.updateMatrixWorld(true);legs.skeleton.update();
 if(t===30||t===31.5||t===33.75){
  console.log('Time',t,'s',Object.fromEntries(['Hips','RightLeg','RightFoot','RightHand','RightForeArm','RightArm','Head','RightEye'].map(key=>[key,mm(world(key))])));
  console.log('Knee and elbow angles (degrees)',angle('RightUpLeg','RightLeg','RightFoot'),angle('RightArm','RightForeArm','RightHand'));
 }
 const hipHeight=world('Hips').y-.025;
 assert.ok(Math.abs(hipHeight-.291)<.001,'Unexpected hip elevation');
 for(let j=0;j<legs.geometry.attributes.position.count;j++){
  legs.getVertexPosition(j,v).applyMatrix4(legs.matrixWorld);
  if(v.y<.31||v.z<.16)continue;
  for(const {tree,inverse} of assemblies){
   const hit=tree.closestPointToPoint(local.copy(v).applyMatrix4(inverse),{},0,nearest);
   if(hit&&hit.distance<nearest){nearest=hit.distance;closestTime=t;nearestPoint=v.clone()}
  }
 }
}
console.log('Minimum sampled trouser vertex clearance to steering assembly (mm)',(nearest*1e3).toFixed(1),'at',closestTime,'s, vertex',mm(nearestPoint));
assert.ok(nearest>.001,'Check knee clearance');
