import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt,radius} from '../rig.js';
import {authority} from '../interaction-study.js';
import {interactionMotion} from '../interaction-pose.js';
import fs from 'node:fs';
const b=fs.readFileSync('assets/driver.glb');let j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));const bin=28+b.readUInt32LE(12);
j.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(bin).toString('base64');
delete j.textures;delete j.images;delete j.extensionsUsed;delete j.extensionsRequired;j.materials=j.materials.map(x=>({name:x.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(j),'');
// Sample each hand against the actual varying leather section in wheel.js.
// Results reflect the animated example alone. They are not sensor outputs.
import assert from 'node:assert/strict';
const {pose,bones}=dress(scene);
const mesh=scene.getObjectByName('Skin_tee');
const skin=mesh.geometry.attributes,axis=new T.Vector3(1,0,0);
const forward=new T.Vector3(0,0,1);
function gap(p,steer){
 const v=p.clone().sub(wheelOrigin).applyAxisAngle(axis,-tilt).applyAxisAngle(forward,-steer);
 const r=Math.hypot(v.x,v.y),swell=.0024*Math.exp(-(((v.y/r-.36)/.14)**2));
 const radial=.0177+swell,axial=.0184+swell*.56;
 return (Math.hypot((r-radius)/radial,v.z/axial)-1)*Math.min(radial,axial);
}
const motion=interactionMotion();
const probes=[0,1.62,6.37,11.24,15.92,21.75,29.89].map(time=>[time,'Manual']);
for(const mode of ['Steering Support','Combined Support']){
 for(const t of [1.62,6.37,21.75])probes.push([t,mode]);
}
for(const [time,mode] of probes)for(const side of ['Left','Right']){
 const frame=authority(mode,time);
 motion.set(frame,true);
 const state=mode==='Manual'?frame.state:motion.pose(frame);
 if(mode==='Manual'&&side==='Left'&&time===21.75)state.leftRelease=1;
 pose(state);mesh.skeleton.update();
 const point=suffix=>bones[side+suffix].getWorldPosition(new T.Vector3());
 const upper=point('Arm').distanceTo(point('ForeArm'));
 const lower=point('ForeArm').distanceTo(point('Hand'));
 assert.ok(Math.abs(upper-.312)<.002&&Math.abs(lower-.271)<.002);
 const thumb=[],index=[];
 const keys=mesh.skeleton.bones.map(o=>o.name.split('mixamorig'+side+'Hand')[1]);
 let contact=0,min=Infinity;
 for(let i=0;i<skin.position.count;i++){
   const key=keys[skin.skinIndex.getX(i)];if(key===undefined)continue;
   const world=mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld);
   const d=gap(world,state.steer);
   if(d<.001)contact++;
   min=Math.min(d,min);
   if(/^Thumb[23]$/.test(key))thumb.push(world);
   if(/^Index[23]$/.test(key))index.push(world);
 }
 let digits=Infinity;
 for(const a of thumb)for(const b of index)digits=Math.min(digits,a.distanceTo(b));
 if(mode==='Manual'&&state[side.toLowerCase()+'Release']>.9){
   assert.ok(contact===0&&min>.04);
 }else{
   assert.ok(contact>100&&min>-.0025);
 }
 assert.ok(digits>.001&&Number.isFinite(digits));
 console.log(mode,side,time+' s',contact,'vertices in contact zone, minimum rim gap',Math.round(min*1e4)/10,'mm, distal thumb/index vertex gap',Math.round(digits*1e4)/10,'mm');
}
