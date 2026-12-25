import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createLegPose,createPedals} from '../pedals.js';
import {styleAvatar} from '../appearance.js';
import {pedalsAt,duration} from '../motion.js';

// Strip image dependencies for the Node-only geometric assertions.
const data=readFileSync('assets/driver.glb');
const end=20+data.readUInt32LE(12);
const json=JSON.parse(data.toString('utf8',20,end));
json.buffers[0].uri='data:application/octet-stream;base64,'+data.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete json[key];
json.materials=json.materials.map(m=>({name:m.name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(json),'');
styleAvatar(scene);
scene.position.set(0,-.579,-.014);
scene.updateMatrixWorld(true);

const V=(...p)=>new T.Vector3(...p),bones={};
scene.traverse(o=>{if(o.isBone)bones[o.name.replace('mixamorig','')]=o});
const solve=createLegPose(bones),{group,setPose}=createPedals();
const shoes=scene.getObjectByName('Shoes');
const world=o=>o.getWorldPosition(V());
const dist=(a,b)=>world(bones[a]).distanceTo(world(bones[b]));
const upper=dist('RightUpLeg','RightLeg'),lower=dist('RightLeg','RightFoot');
const right=[];
for(let i=0;i<shoes.geometry.attributes.position.count;i++){
  if(shoes.geometry.attributes.position.getX(i)<0)right.push(i);
}
const pads=[
  {node:group.getObjectByName('BrakePad'),w:.146,h:.082},
  {node:group.getObjectByName('AcceleratorPad'),w:.065,h:.134},
];
let heelError=0,contactError=0,maxSink=0,ankle;
function pose(s){
  solve(s);setPose(s);
  scene.updateMatrixWorld(true);group.updateMatrixWorld(true);
  shoes.skeleton.update();
  const vertices=right.map(i=>shoes.getVertexPosition(i,V()).applyMatrix4(shoes.matrixWorld));
  const height=Math.min(...vertices.map(p=>p.y));
  heelError=Math.max(heelError,Math.abs(height-.025-.032*s.lift));
  for(const {node,w,h} of pads){
    const inverse=node.matrixWorld.clone().invert();
    const points=vertices.map(v=>v.clone().applyMatrix4(inverse))
      .filter(p=>Math.abs(p.x)<w/2&&Math.abs(p.y)<h/2);
    const closest=Math.max(...points.map(p=>p.z));
    maxSink=Math.max(maxSink,closest);
    if((s.transfer===0&&node===pads[1].node)||(s.transfer===1&&node===pads[0].node)){
      contactError=Math.max(contactError,Math.abs(closest));
    }
  }
  assert.ok(Math.abs(dist('RightUpLeg','RightLeg')-upper)<1e-6);
  assert.ok(Math.abs(dist('RightLeg','RightFoot')-lower)<1e-6);
  assert.ok(world(bones.RightLeg).y<.58);
  if(!ankle)ankle=world(bones.LeftFoot);
  assert.ok(ankle.distanceTo(world(bones.LeftFoot))<1e-6);
  return world(bones.RightFoot);
}
const cruise={transfer:0,lift:0,throttle:.23,brake:0};
const initial=pose(cruise);
for(let i=0;i<=100;i++){
  const t=i/100;
  pose({transfer:0,lift:0,throttle:t,brake:0});
  pose({transfer:t,lift:Math.sin(Math.PI*t),throttle:0,brake:0});
  pose({transfer:1,lift:0,throttle:0,brake:t});
}
let speed=Infinity;
for(let i=0;i<=duration*60;i++){
  const s=pedalsAt(i/60);
  assert.equal(s.brake*s.throttle,0);
  if(i>=30*60)assert.ok(s.speed>=0&&s.speed<=speed+1e-6);
  assert.ok(s.brake===0||s.transfer===1);
  assert.ok(s.throttle===0||s.transfer===0);
  speed=s.speed;
  pose(s);
}
assert.equal(speed,0);
assert.ok(initial.distanceTo(pose(cruise))<1e-7);
console.log({heelError,contactError,maxSink});
assert.ok(heelError<.0002,'Heel away from mat');
assert.ok(contactError<.001,'Sole away from pedal');
assert.ok(maxSink<.001,'Sole intersects pedal');
