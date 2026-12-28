import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {styleAvatar} from '../appearance.js';
import {createLegPose,createPedals} from '../pedals.js';

// Use the fitted driver's actual skin weights and outsole, without textures.
const bytes=readFileSync('assets/driver.glb'),end=20+bytes.readUInt32LE(12);
const model=JSON.parse(bytes.toString('utf8',20,end));
model.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete model[key];
model.materials=model.materials.map(({name})=>({name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(model),'');
styleAvatar(scene);
scene.position.set(0,-.579,-.014);
scene.updateMatrixWorld(true);
const bones={};
scene.traverse(o=>{if(o.isBone)bones[o.name.replace('mixamorig','')]=o});
const solve=createLegPose(bones),{group,setPose,pads}=createPedals();
const shoes=scene.getObjectByName('Shoes'),geom=shoes.geometry;
const point=name=>bones[name].getWorldPosition(new T.Vector3());
const right=Array.from({length:geom.attributes.position.count},(_,i)=>i)
 .filter(i=>geom.attributes.position.getX(i)<0);
const faces=[];
for(let i=0;i<(geom.index?.count??geom.attributes.position.count);i+=3){
 const ids=[i,i+1,i+2].map(n=>geom.index?geom.index.getX(n):n);
 if(geom.attributes.position.getX(ids[0])<0)faces.push(ids);
}
assert.ok(right.length&&faces.length);
const upper=point('RightUpLeg').distanceTo(point('RightLeg'));
const lower=point('RightLeg').distanceTo(point('RightFoot'));
const vertices=[],local=[],triangle=new T.Triangle();
let fixedLeft,parked,minGap=Infinity,maxFloorSink=0,steps=0;
const near=(a,b)=>assert.ok(a.distanceTo(b)<1e-7);
function check(s){
 solve(s);setPose(s);
 scene.updateMatrixWorld(true);group.updateMatrixWorld(true);shoes.skeleton.update();
 const ankle=point('RightFoot'),knee=point('RightLeg'),left=point('LeftFoot');
 assert.ok(Math.abs(ankle.distanceTo(knee)-lower)<1e-6);
 assert.ok(Math.abs(point('RightUpLeg').distanceTo(knee)-upper)<1e-6);
 fixedLeft??=left;near(left,fixedLeft);
 let heel=Infinity,forefoot=Infinity;
 for(const i of right){
  const p=shoes.getVertexPosition(i,vertices[i]??=new T.Vector3()).applyMatrix4(shoes.matrixWorld);
  // Carpet, heel mat and its raised transverse ribs, in vehicle metres.
  const floor=p.z<.545?.0225:p.z>=.5655&&p.z<=.7725?.02565:.025;
  const gap=p.y-floor;
  maxFloorSink=Math.max(maxFloorSink,-gap);
  if(p.z<.51)heel=Math.min(heel,gap);
  if(p.z>.565)forefoot=Math.min(forefoot,gap);
 }
 if(s.footRest===1){
  parked??={ankle,knee,toe:point('RightToeBase')};
  near(ankle,parked.ankle);near(knee,parked.knee);near(point('RightToeBase'),parked.toe);
  assert.ok(heel>=0&&heel<.001&&forefoot>=0&&forefoot<.001,'Resting sole must meet the floor');
 }
 for(const {pad,w,h} of Object.values(pads)){
  const inverse=pad.matrixWorld.clone().invert();
  // Allow the same submillimetre tread compression as the manual shoe test.
  const box=new T.Box3(new T.Vector3(-w/2,-h/2,.001),new T.Vector3(w/2,h/2,.026));
  let front=-Infinity;
  for(const i of right){
   const p=(local[i]??=new T.Vector3()).copy(vertices[i]).applyMatrix4(inverse);
   front=Math.max(front,p.z);
   if(s.footRest===1)minGap=Math.min(minGap,box.distanceToPoint(p));
  }
  if(front<box.min.z)continue;
  for(const [a,b,c] of faces){
   triangle.set(local[a],local[b],local[c]);
   assert.ok(!box.intersectsTriangle(triangle),pad.name+' intersects shoe at '+JSON.stringify(s));
  }
 }
 steps++;
 return ankle;
}

for(let i=0;i<=30;i++){
 const transfer=T.MathUtils.clamp((i-10)/10,0,1);
 const script={transfer,lift:Math.sin(Math.PI*transfer),throttle:Math.max(0,1-i/10),brake:Math.max(0,i/10-2)};
 const before=check(script);
 let prev=before;
 for(let j=0;j<=50;j++){
  const footRest=j/50;
  const ankle=check({...script,footRest,throttle:script.throttle*(1-footRest),brake:script.brake*(1-footRest)});
  if(!j)near(ankle,before);
  assert.ok(ankle.distanceTo(prev)<.01,'Discontinuous ankle motion');
  prev=ankle;
 }
 // Even full machine command values must not move a parked shoe.
 check({...script,footRest:1});
 near(check(script),before);
}
assert.ok(minGap>.08&&maxFloorSink<.001);
console.log('Resting foot and transitions passed',{steps,minGap,maxFloorSink});
