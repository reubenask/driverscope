import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {createWheel} from '../wheel.js';
import {createPedals} from '../pedals.js';
import {parseTwinCSV,exampleTwinCSV} from '../twin-data.js';
import {createTwinReplay} from '../twin-replay.js';

// Load the production skeleton and skinned shoes without browser textures.
globalThis.ProgressEvent=class{};
const bytes=readFileSync(new URL('../assets/driver.glb',import.meta.url));
const end=20+bytes.readUInt32LE(12);
const model=JSON.parse(bytes.toString('utf8',20,end));
model.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete model[key];
model.materials=model.materials.map(({name})=>({name}));
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(model),'');
const driver=dress(scene),pedals=createPedals(),wheel=createWheel();
wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
const rotor=wheel.getObjectByName('Wheel rotor');
const {Accelerator,Brake}=pedals.pads;
const shoes=scene.getObjectByName('Shoes');
const vertices=shoes.geometry.attributes.position;
const rightSole=Array.from({length:vertices.count},(_,i)=>i).filter(i=>vertices.getX(i)<0);
const world=node=>node.getWorldPosition(new Vector3());
const near=(a,b,label)=>assert.ok(Math.abs(a-b)<1e-6,label+' · '+a+' vs '+b);
function contactError({pad,w,h}){
 shoes.skeleton.update();
 const local=pad.matrixWorld.clone().invert().multiply(shoes.matrixWorld);
 const p=new Vector3();
 let nearest=-Infinity;
 for(const i of rightSole){
  shoes.getVertexPosition(i,p).applyMatrix4(local);
  if(Math.abs(p.x)<w/2&&Math.abs(p.y)<h/2)nearest=Math.max(nearest,p.z);
 }
 return Math.abs(nearest);
}

const csv=readFileSync(new URL('../examples/synthetic-drive.csv',import.meta.url),'utf8');
assert.equal(csv,exampleTwinCSV());
const replay=createTwinReplay(parseTwinCSV(csv));
function render(t,source=replay){
 const frame=source.sample(t),pose=driver.pose(frame);
 wheel.setSteer(pose.steer);
 pedals.setPose(frame);pedals.group.updateMatrixWorld(true);
 return {
  left:world(driver.bones.LeftHand),right:world(driver.bones.RightHand),
  leftToe:pose.legs.left[3],rightToe:pose.legs.right[3],
  gas:world(Accelerator.pad),brake:world(Brake.pad),
  angle:rotor.rotation.z
 };
}

// Compare the independent numeric columns to physical transforms at every
// source timestamp. The contact remains fixed relative to the rotating rim.
const [header,...lines]=csv.trim().split(/\r?\n/);
assert.equal(lines.length,481);
const initial=render(0);
const grip=Object.fromEntries(['left','right'].map(k=>[k,rotor.worldToLocal(initial[k].clone())]));
const gasX=initial.gas.x,brakeX=initial.brake.x;
let worstContact=0;
for(const line of lines){
 const [t,degrees,left,right,gas,brake,foot]=line.split(',').map(Number);
 const p=render(t);
 near(p.angle,degrees*Math.PI/180,'Wheel at '+t);
 near(Accelerator.pad.parent.rotation.x,-.125*gas/100,'Accelerator lever at '+t);
 near(Brake.pad.parent.rotation.x,-.22*brake/100,'Brake lever at '+t);
 near(p.leftToe.distanceTo(initial.leftToe),0,'Footrest at '+t);
 near(p.rightToe.x,gasX+(brakeX-gasX)*foot/100,'Right foot at '+t);
 for(const [side,released] of [['left',left],['right',right]]){
  const gap=rotor.worldToLocal(p[side].clone()).distanceTo(grip[side]);
  if(released===0)near(gap,0,side+' grip at '+t);
  if(released===100)assert.ok(gap>.2,side+' hand did not leave the rim at '+t);
 }
 if(foot===0||foot===100)worstContact=Math.max(worstContact,contactError(foot?Brake:Accelerator));
}
assert.ok(worstContact<.001,'Shoe missed the active pedal by '+worstContact+' m');

const a=render(2),b=render(5);
const wrists=['left','right'].map(hand=>a[hand].distanceTo(b[hand]));
for(const travel of wrists)assert.ok(travel>.06);
assert.ok(render(9).rightToe.y>initial.rightToe.y+.025,'Right shoe did not lift during transfer');
const stop=render(21),brakeTravel=stop.brake.distanceTo(initial.brake);
assert.ok(brakeTravel>.03,'Brake did not move');
near(stop.rightToe.x-initial.rightToe.x,.162,'Right toe travel across pedals');
const between=render(9.017);
render(24);render(7);
assert.deepEqual(render(9.017),between,'Reverse seek changed the interpolated pose');

// A different CSV with the exact same clock must produce a different turn.
const mirrored=lines.map(line=>{
 const cols=line.split(',');cols[1]=String(-Number(cols[1]));return cols.join(',');
});
const other=createTwinReplay(parseTwinCSV([header,...mirrored].join('\n')));
const mirror=render(2,other);
near(mirror.angle,-a.angle,'Edited wheel input');
for(const hand of ['left','right'])assert.ok(a[hand].distanceTo(mirror[hand])>.06);
near(mirror.rightToe.distanceTo(a.rightToe),0,'Edited steering altered the foot');
const assisted=createTwinReplay(parseTwinCSV(exampleTwinCSV('one-hand')));
for(const t of [0,2,5,7,10,12,14,17,18,23,5]){
 const p=render(t,assisted);
 near(p.left.distanceTo(initial.left),0,'System steering moved the left wrist at '+t);
 near(p.angle,replay.sample(t).steer,'System wheel at '+t);
 if(assisted.sample(t).rightRelease===1)assert.ok(p.right.distanceTo(initial.right)>.2,'Right wrist still on rim at '+t);
 else near(p.right.distanceTo(initial.right),0,'System steering moved the right grip at '+t);
}
const mm=n=>(n*1000).toFixed(3);
console.log('Twin rig passed ·',lines.length,'samples, wheel, both hands, footrest, transfer, pedals, seek and changed CSV.');
console.log('Wrist displacements (mm)',wrists.map(mm),'Brake pad displacement (mm)',mm(brakeTravel),'Max shoe contact error (mm)',mm(worstContact));
