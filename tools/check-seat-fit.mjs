import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress} from '../rig.js';
import {prepSeat,seatbelt} from '../seat.js';
import {createSeatFit} from '../seat-fit.js';
import {sample} from '../motion.js';

// Exercise the actual animation rig without browser-only materials.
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
const driver=dress(await load('driver')),seat=prepSeat(await load('seat'));
const belt=seatbelt(driver.model), update=createSeatFit(seat,belt);
const parts=[...seat.children,...belt.children];
const original=parts.map(m=>m.geometry.attributes.position.array.slice());
const testState=sample(31.5),initial=driver.pose(testState);
const close=(v,w)=>assert.ok(v.distanceTo(w)<1e-6,'Contact drifted');
for(const slide of [-20,35])for(const back of [10,23])for(const lean of [0,12]){
 const posture={slide,back,angle:back-lean,headForward:lean?60:0,
    headHeight:lean?60:-30,headRest:!lean,supportType:lean?'none':'full'};
 for(const time of [30,31.5,31.98,32.8,38,31.5]){
   const base=sample(time),ref=driver.pose(base),p=driver.pose({...base,posture});
   update(p.fit);
   for(const side of ['left','right']){
     close(ref[side][2],p[side][2]);
     close(ref.legs[side][3],p.legs[side][3]);
   }
   close(ref.faceDir,p.faceDir);
   assert.ok(p.center.distanceTo(ref.center)>.001);
   assert.equal(seat.position.z,slide*.001);
   assert.equal(belt.position.z,slide*.001);
 }
}
assert.notDeepEqual(parts[0].geometry.attributes.position.array,original[0]);
const restored=driver.pose(testState);
update(restored.fit);
close(initial.center,restored.center);
assert.equal(seat.position.z,0);
assert.equal(belt.position.z,0);
parts.forEach((m,i)=>assert.deepEqual(m.geometry.attributes.position.array,original[i]));
console.log('Posture extremes, wheel and pedal contacts, forward gaze and reset passed.');
