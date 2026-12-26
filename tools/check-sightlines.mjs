import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Raycaster} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {duration,sample} from '../motion.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {createWheel} from '../wheel.js';

// Load the production skeleton without requesting browser-only textures.
const file=readFileSync(new URL('../assets/driver.glb',import.meta.url));
const end=20+file.readUInt32LE(12);
const json=JSON.parse(file.toString('utf8',20,end));
json.buffers[0].uri='data:application/octet-stream;base64,'+file.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete json[key];
json.materials=json.materials.map(({name})=>({name}));
globalThis.ProgressEvent=class{};
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(json),'');
const {pose}=dress(scene);
const wheel=createWheel();
wheel.position.copy(wheelOrigin);
wheel.rotation.x=tilt;

// Test the finite segment from each eye to the displayed target, including
// transitions for as long as the viewer still labels them as Instruments.
const hz=60;
let frames=0;
for(let frame=0;frame<=duration*hz;frame++){
  const state=sample(frame/hz);
  if(state.zone!=='Instruments')continue;
  const {eyes,target,steer}=pose(state);
  wheel.setSteer(steer);
  wheel.updateMatrixWorld(true);
  assert.equal(eyes.length,2);
  for(const [index,eye] of eyes.entries()){
    const direction=target.clone().sub(eye);
    const distance=direction.length();
    assert.ok(Number.isFinite(distance)&&distance>0,'Invalid instrument sightline');
    const ray=new Raycaster(eye,direction.normalize(),0,distance);
    const [hit]=ray.intersectObject(wheel,true);
    if(hit)assert.fail(`${state.t.toFixed(3)} s: ${index?'right':'left'} eye blocked by ${hit.object.name} at ${hit.distance.toFixed(3)} m, target ${distance.toFixed(3)} m`);
  }
  frames++;
}
assert.ok(frames>0,'No instrument glance sampled');
console.log(`Instrument sightlines clear of wheel: ${frames} frames at ${hz} Hz, both eyes`);
