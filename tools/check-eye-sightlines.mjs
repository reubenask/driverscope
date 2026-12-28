import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Raycaster} from 'three';
import {sample} from '../motion.js';
import {dress,wheelOrigin,tilt} from '../rig.js';
import {createWheel} from '../wheel.js';
import {configurations,postureAt} from '../posture-study.js';
import {eyeTest,visibilityState,sightlines,eyeCSV} from '../driver-visibility.js';

// Use the same articulated mesh and wheel as the renderer, sans textures.
globalThis.ProgressEvent=class{};
const file=readFileSync(new URL('../assets/driver.glb',import.meta.url));
const end=20+file.readUInt32LE(12);
const json=JSON.parse(file.toString('utf8',20,end));
json.buffers[0].uri='data:application/octet-stream;base64,'+file.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete json[key];
json.materials=json.materials.map(({name})=>({name}));
const driver=dress((await new GLTFLoader().parseAsync(JSON.stringify(json),'')).scene);
const wheel=createWheel(),stage={driver,wheel};
wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
function trial(parameters={},t=31.6,posture={}){
 const test={...eyeTest(),...parameters};
 const state=visibilityState({...sample(t),posture:postureAt({...configurations()[1],...posture},t)},test);
 const pose=driver.pose(state);
 wheel.setSteer(state.steer);
 const rows=sightlines(stage,pose,test);
 assert.equal(rows.length,24);
 assert.deepEqual(rows.slice(0,12).map(r=>r.eye),Array(12).fill('Left'));
 assert.deepEqual(rows.slice(12).map(r=>r.eye),Array(12).fill('Right'));
 assert.equal(new Set(rows.map(r=>r.point.toArray().join(','))).size,12);
 const hits=rows.map(r=>r.blocker);
 return {rows,pose,hits,csv:eyeCSV({state,setup:'B',rows,test})};
}
const straight=trial(),low=trial({height:-90}),angled=trial({turn:55});
assert.ok(straight.hits.every(hit=>!hit));
assert.ok(low.hits.includes('Wheel'));
assert.ok(angled.hits.includes('Hand / arm'));
const rayTo=r=>new Raycaster(r.origin,r.point.clone().sub(r.origin).normalize(),0,r.point.distanceTo(r.origin)-.0001);
const hand=driver.model.getObjectByName('Skin_tee');
hand.computeBoundingSphere();
for(const r of angled.rows.filter(r=>r.blocker==='Hand / arm')){
 assert.ok(rayTo(r).intersectObject(hand,false).length>0,'Expected a hand in front of this wheel sample');
}
assert.ok(!trial({turn:55,grip:'Resting'}).hits.includes('Hand / arm'));
assert.deepEqual(low.hits,trial({height:-90,light:'Night'}).hits);
assert.notEqual(straight.rows[0].offset,trial({gaze:'Mirror'}).rows[0].offset);
assert.notDeepEqual(straight.rows[0].origin,trial({},31.6,{back:22,slide:22}).rows[0].origin);
assert.equal(straight.csv,trial().csv,'Replaying the same time and setup must reproduce every ray');
assert.equal(sightlines(stage,{...straight.pose,eyes:[]},eyeTest()),null);
console.log('Driver visibility passed · two eye origins × 12 samples, height, hand obstruction, gaze, lighting invariance, seat fit, unknown and repeatability.');
