import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress} from '../rig.js';
import {sample} from '../motion.js';
import fs from 'node:fs';
const b=fs.readFileSync('assets/driver.glb');let j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));const bin=28+b.readUInt32LE(12);
j.buffers[0].uri='data:application/octet-stream;base64,'+b.subarray(bin).toString('base64');
delete j.textures;delete j.images;delete j.extensionsUsed;delete j.extensionsRequired;j.materials=j.materials.map(x=>({name:x.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(j),'');
import assert from 'node:assert/strict';
import {MeshBVH} from 'three-mesh-bvh';
import {seatbelt} from '../seat.js';
const V=(...a)=>new T.Vector3(...a);
const {pose}=dress(scene);
pose(sample(0));
const belt=seatbelt(scene);
function field(name){
 const mesh=scene.getObjectByName(name),g=mesh.geometry.clone(),p=g.attributes.position,v=V();
 let tree;
 return ()=>{
  mesh.skeleton.update();
  for(let i=0;i<p.count;i++){
   mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);p.setXYZ(i,v.x,v.y,v.z);
  }
  if(tree)tree.refit();else tree=new MeshBVH(g);
  return tree;
 };
}
const surfaces=['Top_tee','Trousers','Skin_tee','Body'].map(name=>({name,update:field(name)}));
const straps=['Shoulder webbing','Lap webbing'].map(name=>belt.getObjectByName(name).geometry);
const identity=new T.Matrix4();
for(const g of straps)g.boundsTree=new MeshBVH(g);
const separation=straps[0].boundsTree.closestPointToGeometry(straps[1],identity).distance;
assert.ok(separation>.0005,'Lap and shoulder webbing cross at buckle');
let count=0,worst=Infinity;
for(const t of [0,2,4.4,9.5,13.6,18.2,26.84,31.25,31.4,31.5,31.6,31.75,32,32.8,34.1,38]){
 for(const [leftRelease,rightRelease] of [[0,0],[1,0],[0,1],[1,1],[.5,.5]]){
  pose({...sample(t),leftRelease,rightRelease});
  count++;
  for(const {name,update} of surfaces){
   const tree=update();
   for(const g of straps){
    const context=name+' at '+[t,leftRelease,rightRelease].join('/');
    assert.ok(!tree.intersectsGeometry(g,identity),'Webbing cuts through '+context);
    // Measure the remaining margin at rest, maximum knee lift and hard braking.
    if(leftRelease===1&&rightRelease===1&&[0,31.5,32.8].includes(t)){
     const hit=tree.closestPointToGeometry(g,identity,{},null,.0001,.012);
     if(hit)worst=Math.min(worst,hit.distance);
    }
   }
  }
 }
}
assert.ok(worst>.001&&Number.isFinite(worst),'Insufficient garment clearance');
console.log('Clear belt poses',count,'stress-pose margin (mm)',(worst*1000).toFixed(2),
 'strap separation (mm)',(separation*1000).toFixed(2));
