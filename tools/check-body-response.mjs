import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Matrix4,Quaternion,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshBVH} from 'three-mesh-bvh';
import {sample} from '../motion.js';
import {dress} from '../rig.js';
import {seatbelt} from '../seat.js';
import {createSeatFit} from '../seat-fit.js';
import {driveJournal} from '../orbit-run.js';

// Evaluate the actual skin, bone and webbing transforms without browser textures.
globalThis.ProgressEvent=class{};
const bytes=readFileSync(new URL('../assets/driver.glb',import.meta.url));
const end=20+bytes.readUInt32LE(12);
const model=JSON.parse(bytes.toString('utf8',20,end));
model.buffers[0].uri='data:application/octet-stream;base64,'+bytes.subarray(end+8).toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete model[key];
model.materials=model.materials.map(({name})=>({name}));
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(model),'');
const {pose,bones}=dress(scene);
const belt=seatbelt(scene),update=createSeatFit(new Group(),belt);
const [strap,lap]=['Shoulder','Lap'].map(name=>belt.getObjectByName(name+' webbing').geometry);
const positions=g=>g.attributes.position.array.slice();
const neutral=positions(strap),originalLap=positions(lap);
// Exercise the live journal -> rig path, independently of camera rotation.
// Check each wrist and actual rim contact, not just the command readout.
for(const mode of ['Manual','Pedal Support','Steering Support','Combined Support']){
 const drive=driveJournal();
 drive.reset({mode:'Combined Support'});
 drive.command(.5,'mode',mode);
 const a=pose(drive.read(1.62).physical),b=pose(drive.read(6.37).physical);
 assert.ok(a.steer>.11&&b.steer<-.09,'Wheel failed to reverse');
 const active=mode==='Manual'||mode==='Pedal Support';
 for(const side of ['left','right']){
  const wrist=a[side][2].distanceTo(b[side][2]),contact=a[side][3].distanceTo(b[side][3]);
  assert.ok(active?wrist>.04&&contact>.035:wrist<1e-5&&contact<1e-5,mode+' '+side);
  console.log(mode,side,'wrist mm',(wrist*1000).toFixed(2),'rim travel mm',(contact*1000).toFixed(2));
 }
}
const face=scene.getObjectByName('Body');
const lid=()=>face.morphTargetInfluences[face.morphTargetDictionary.eyeBlinkLeft];
const point=name=>bones[name].getWorldPosition(new Vector3());
const turn=name=>bones[name].getWorldQuaternion(new Quaternion());
const base={...sample(0),steeringRest:1,footRest:1,vehicleBrake:0};
const normal=pose(base),forearm=turn('LeftForeArm');
const passive=pose({...base,steer:.1});
assert.ok(forearm.angleTo(turn('LeftForeArm'))>.01,'Passive forearm should yield');
for(const arm of ['left','right']){
 for(const i of [2,3,4])assert.ok(passive[arm][i].distanceTo(normal[arm][i])<1e-6,'Moving grip');
}
const loaded=pose({...base,vehicleBrake:.75});
update(loaded.fit);
const displacement=loaded.center.z-normal.center.z;
assert.ok(displacement>.005&&displacement<.016,'Implausible head movement');
assert.ok(loaded.faceDir.distanceTo(normal.faceDir)<1e-7,'Scripted gaze changed');
assert.ok(loaded.fit.restraint>.002&&loaded.fit.restraint<.005);
assert.notDeepEqual(positions(strap),neutral);
assert.deepEqual(positions(lap),originalLap);
const shirt=scene.getObjectByName('Top_tee'),shape=shirt.geometry.clone();
const vertex=new Vector3(),p=shape.attributes.position;
shirt.skeleton.update();
for(let i=0;i<p.count;i++){
 shirt.getVertexPosition(i,vertex).applyMatrix4(shirt.matrixWorld);
 p.setXYZ(i,vertex.x,vertex.y,vertex.z);
}
assert.ok(!new MeshBVH(shape).intersectsGeometry(strap,new Matrix4()),'Loaded belt intersects shirt');
const held=pose({...base,vehicleBrake:.75,speed:0});
update(held.fit);
assert.deepEqual(positions(strap),neutral);
assert.ok(held.center.distanceTo(normal.center)<1e-7,'Static brake hold should unload belt');
const shoulder=point('RightArm'),open=lid(),spine=turn('Spine1');
pose({...base,t:1});
assert.ok(shoulder.distanceTo(point('RightArm'))>.0005,'Missing breathing');
pose({...base,t:120});
assert.ok(spine.angleTo(turn('Spine1'))>.001,'Missing long-drive posture change');
pose(sample(17.5));
assert.ok(lid()>open+.025,'Upper lid should follow downward glance');
pose(sample(26.84));
assert.equal(lid(),1);

// The observer may rewind during a takeover. Verify the torso and both
// hands stay continuous when the system has already begun braking.
for(const mode of ['Steering Support','Combined Support']){
 const drive=driveJournal();
 drive.reset({mode});
 drive.command(0,'hands',true,true);
 drive.read(26);
 drive.command(26,'respond',true,false);
 const read=t=>pose(drive.read(t).physical);
 let prior=read(25),peak=0;
 for(let i=1;i<=180;i++){
  const frame=read(25+i/60);
  for(const side of ['left','right']){
   peak=Math.max(peak,prior[side][2].distanceTo(frame[side][2]));
   assert.ok(prior.legs[side][3].distanceTo(frame.legs[side][3])<.025,'Foot jump');
  }
  assert.ok(prior.center.distanceTo(frame.center)<.006,'Head jump');
  prior=frame;
 }
 assert.ok(peak>.005&&peak<.05,'Wrist jump');
 assert.equal(prior.leftRelease+prior.rightRelease,0);
 const rewind=read(26.4);
 read(30);
 const again=read(26.4);
 for(const side of ['left','right'])assert.ok(again[side][2].distanceTo(rewind[side][2])<1e-6,'Seek drift');
 console.log(mode,'peak returning wrist step in mm at 60 Hz',(1000*peak).toFixed(2));
}
console.log('Restraint, hands, breathing, lids, posture and intervention recovery passed. Forward head travel (mm)',(1000*displacement).toFixed(2));
