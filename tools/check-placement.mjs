import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BoxGeometry,Mesh,PerspectiveCamera,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createCabin} from '../cabin.js';
import {aims,presets,pairPresets} from '../coverage.js';
import {sample,duration} from '../motion.js';
import {createPedals} from '../pedals.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {prepSeat,seatbelt} from '../seat.js';
import {assessSet,assessVisibility,placementWarning} from '../visibility.js';
import {createWheel} from '../wheel.js';

// Same texture-free glTF preparation as check-visibility, without a renderer.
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
const stage={driver,wheel,pedals,cabin:createCabin(),
  seat:prepSeat(await load('seat')),belt:seatbelt(driver.model)};

function frame(time){
  const state=sample(time),pose=driver.pose(state);
  wheel.setSteer(pose.steer);
  pedals.setPose(state);
  return pose;
}
function mount({x,y,z,fov,aim,target}){
  const camera=new PerspectiveCamera(fov,16/9,.015,8);
  camera.position.set(x/100,y/100,z/100);
  camera.lookAt(...(target||aims[aim]));
  return camera;
}
const start=frame(0);
const mounts=[...Object.values(presets),...pairPresets].map(mount);
const dash=mount(presets.dashboard);
for(const c of mounts)assert.equal(placementWarning(c,stage),'',c.position.toArray().join(','));
const at=(...xyz)=>{
  const camera=dash.clone();
  camera.position.set(...xyz);
  return placementWarning(camera,stage);
};
assert.match(at(...wheelOrigin),/steering wheel/);
assert.match(at(.18,.74,.441),/steering wheel/);
assert.equal(at(0,.84,.461),'','Open space within the wheel rim');
assert.match(at(0,.7,-.22),/seat/);
assert.match(at(0,.19,.20),/seat/);
assert.match(at(-.023,.201,.787),/pedals/,'Brake pad surface');
assert.match(at(-.023,.196,.8),/pedals/);
assert.match(at(.185,.184,.824),/pedals/);
assert.match(at(0,.72,.86),/dashboard/);
assert.match(at(0,.79,.63),/instrument panel/);
assert.match(at(-.37,.27,.34),/console/);
assert.equal(at(0,.50,.65),'','Open footwell below dashboard');
for(const change of [c=>c.position.x=NaN,c=>c.quaternion.set(0,0,0,0),
    c=>c.fov=180,c=>c.aspect=0,c=>c.near=c.far]){
  const invalid=dash.clone();
  change(invalid);
  assert.ok(placementWarning(invalid,stage));
  const [bad,good]=assessSet([invalid,dash],start,stage);
  assert.equal(bad.length,6);
  assert.ok(bad.every(record=>record.status==='invalid'));
  assert.equal(good[0].status,'visible');
}
const missing={...start,eyes:[new Vector3(NaN,0,0),start.eyes[1]],
  left:start.left.slice(0,4),legs:{...start.legs,right:start.legs.right.slice(0,3)}};
const [left,right,hand,,,foot]=assessSet([dash],missing,stage)[0];
assert.equal(left.status,'unknown');
assert.equal(hand.status,'unknown');
assert.equal(foot.status,'unknown');
assert.equal(right.status,'visible');

// A finite segment starts on the near plane and stops at the landmark.
// A scaled test block beyond it must never win by comparing local and
// world distances. A hidden display layer still exists in the study.
const block=new Mesh(new BoxGeometry(.002,.002,.002));
stage.seat.add(block);
stage.seat.visible=false;
const eye=()=>assessSet([dash],start,stage)[0][0];
const direction=assessVisibility(dash,start,sample(0),stage)[0].point.sub(dash.position);
function obstruction(fraction,scale){
  block.position.copy(dash.position).addScaledVector(direction,fraction);
  block.scale.setScalar(scale);
  return eye();
}
assert.equal(obstruction(1.1,2).status,'visible','Beyond target');
assert.equal(obstruction(.005,1).status,'visible','Before near plane');
assert.equal(obstruction(.8,.3).reason,'Seat','Between near plane and target');
assert.equal(assessVisibility(dash,start,sample(0),stage)[0].status,'visible');
stage.seat.remove(block);
stage.seat.visible=true;

const keys=['leftEye','rightEye','leftHand','rightHand','leftFoot','rightFoot'];
const [upper,lower]=pairPresets.map(mount);
const cameras=[upper,upper.clone(),lower];
const hz=10;
let lost=0;
for(let i=0;i<duration*hz;i++){
  const pose=frame(i/hz);
  const [a,b,c]=assessSet(cameras,pose,stage);
  assert.deepEqual(a,b,'Repeated setup drift at '+i/hz);
  assert.deepEqual(a.map(o=>o.key),keys);
  assert.deepEqual(c.map(o=>o.key),keys);
  assert.ok(c.slice(4).every(o=>o.status==='visible'));
  if(a[3].status==='blocked'){
    assert.equal(a[3].reason,'Steering wheel');
    lost++;
  }
  if(i%hz===0){
    assert.deepEqual(a,assessVisibility(upper,pose,sample(i/hz),stage));
    assert.deepEqual(c,assessVisibility(lower,pose,sample(i/hz),stage));
  }
}
assert.ok(lost>0,'No grip transition observed');
console.log('Placement, invalid inputs, finite segments and '+duration*hz+' synchronized study bins passed');
