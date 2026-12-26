import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Raycaster} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {createWheel} from '../wheel.js';
import {createPedals} from '../pedals.js';
import {prepSeat,seatbelt} from '../seat.js';
import {sample,duration} from '../motion.js';
import {assessVisibility,assessPair} from '../visibility.js';
import {presets,aims,pairPresets} from '../coverage.js';

// Use the same glTF skeleton and equipment as the viewer without browser
// textures or WebGL. No rendered pixels or canned landmark data.
globalThis.ProgressEvent=class{};
async function load(name){
  const file=readFileSync(new URL('../assets/'+name+'.glb',import.meta.url));
  const end=20+file.readUInt32LE(12);
  const json=JSON.parse(file.toString('utf8',20,end));
  json.buffers[0].uri='data:application/octet-stream;base64,'+file.subarray(end+8).toString('base64');
  for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete json[key];
  json.materials=json.materials.map(({name})=>({name}));
  return (await new GLTFLoader().parseAsync(JSON.stringify(json),'')).scene;
}
const driver=dress(await load('driver')),wheel=createWheel(),pedals=createPedals();
wheel.position.copy(wheelOrigin);
wheel.rotation.x=tilt;
const stage={driver,wheel,pedals,seat:prepSeat(await load('seat')),belt:seatbelt(driver.model)};
function camera(position,target,fov){
  const c=new PerspectiveCamera(fov,16/9,.015,8);
  c.position.set(...position);
  c.lookAt(...target);
  return c;
}
function mount({x,y,z,fov,aim,target}){
  return camera([x/100,y/100,z/100],target||aims[aim],fov);
}
const [upper,lower]=pairPresets.map(mount);
const dash=mount(presets.dashboard);
const overhead=camera([0,1.16,.72],[0,.85,.22],69);
const pillar=mount(presets.pillar),mirror=mount(presets.mirror),low=mount(presets.footwell);
const keys=['leftEye','rightEye','leftHand','rightHand','leftFoot','rightFoot'];
function frame(time){
  const state=sample(time),pose=driver.pose(state);
  wheel.setSteer(pose.steer);
  pedals.setPose(state);
  return cam=>cam==='pair'?assessPair(upper,lower,pose,stage):assessVisibility(cam,pose,state,stage);
}
const visible=results=>results.filter(o=>o.status==='visible').map(o=>o.key);
const start=frame(0),front=start(dash);
assert.deepEqual(front.map(o=>o.key),keys);
assert.deepEqual(front.map(o=>o.status),['visible','visible','outside','outside','outside','outside']);
assert.deepEqual(visible(start(overhead)),keys.slice(0,4));
assert.deepEqual(visible(start(camera([0,.98,.68],[0,.88,.22],80))),keys.slice(0,4));
assert.deepEqual(visible(start(low)),keys.slice(4));
assert.deepEqual(visible(start(mirror)),['leftEye','rightEye','rightHand']);
const rightHand=start(pillar)[3];
assert.equal(rightHand.status,'blocked');
assert.equal(rightHand.reason,'Steering wheel');
// Cross-check an occluded sample independently against the actual wheel.
const delta=rightHand.point.clone().sub(pillar.position);
const ray=new Raycaster(pillar.position,delta.clone().normalize(),pillar.near,delta.length());
assert.ok(ray.intersectObject(wheel,true).length>0);
wheel.visible=false;
assert.equal(start(pillar)[3].status,'visible');
wheel.visible=true;
const rear=camera([0,1.11,-.60],[0,.65,.2],100);
assert.equal(start(rear)[0].reason,'Seat');
stage.seat.visible=false;
assert.equal(start(rear)[0].reason,'Head');
stage.seat.visible=true;
assert.ok(start(camera([0,.98,.68],[0,.98,1.2],55)).every(o=>o.status==='outside'));
const clipped=dash.clone();
clipped.far=.3;
clipped.updateProjectionMatrix();
assert.ok(start(clipped).every(o=>o.status==='outside'));
const glance=frame(13.6)(pillar);
assert.equal(glance[0].status,'visible');
assert.equal(glance[1].reason,'Head');
assert.equal(frame(21.75)(pillar)[3].status,'visible');
assert.equal(sample(26.84).eyeState,'Closed');
assert.deepEqual(visible(frame(26.84)(dash)),keys.slice(0,2));
const initialFoot=frame(0)(low)[5].point;
const brakingFoot=frame(33.4)(low)[5].point;
assert.ok(initialFoot.distanceTo(brakingFoot)>.14);
// Sample every film frame. Checking only the chapter poses misses brief
// visibility changes at the edge of the frame during the grip transfer.
const changes=[],behindRim=[];
for(let i=0;i<=duration*30;i++){
  const time=i/30,check=frame(time);
  const [a,b]=check('pair');
  assert.deepEqual(visible(b),keys.slice(4),'Camera B lost a shoe at '+time);
  assert.deepEqual(visible(a.slice(0,3)),keys.slice(0,3),'Camera A lost eye or left palm at '+time);
  if(a[3].status!=='visible'){
   assert.equal(a[3].reason,'Steering wheel');
   behindRim.push(i);
  }
  if(i%60===0){
   assert.deepEqual(a,check(upper).slice(0,4));
   assert.deepEqual(b,check(lower).slice(4));
  }
  assert.deepEqual(visible(check(low)),keys.slice(4),'Footwell coverage at '+time);
  assert.deepEqual(visible(check(dash)),keys.slice(0,2),'Dashboard coverage at '+time);
  assert.deepEqual(visible(check(mirror)),['leftEye','rightEye','rightHand'],'Mirror coverage at '+time);
  const points=visible(check(pillar)).join(' ');
  if(changes.at(-1)!==points)changes.push(points);
}
// The palm crosses the rim twice as the hand leaves and returns.
assert.deepEqual(behindRim,[623,624,625,709,710,711]);
const normal='leftEye rightEye leftHand';
assert.deepEqual(changes,[normal,'leftEye leftHand',normal,normal+' rightHand',normal]);
assert.deepEqual(frame(0)(dash),front,'Seeking backward changed camera visibility');
console.log('Camera projection, wheel and face occlusion, closed eyes and foot transfer passed');
