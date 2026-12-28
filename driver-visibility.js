import {BufferAttribute,BufferGeometry,Matrix4,MathUtils,Ray,Vector3} from 'three';
import {solidPart} from './visibility.js';
import {sample} from './motion.js';

const rad=MathUtils.degToRad;
const vec=(...a)=>new Vector3(...a);
const names=['Left','Right'];
export const eyeTest=()=>({light:'Day',gaze:'Road',grip:'Held',height:0,turn:0});

// Freeze the contact locations while varying rotor angle. This is a geometric
// obstruction exercise, separate from the animated steering command.
export function visibilityState(state,test){
 const {target,yaw,pitch}=sample({Road:0,Mirror:5.45,Dash:17.55}[test.gaze]);
 const release=test.grip==='Resting'?1:0;
 return {...state,target,yaw,pitch,steer:rad(test.turn),steeringRest:1,
  leftRelease:release,rightRelease:release};
}

// Intersect the actual leather once in local space, sampling both rows of
// each guide. Arc distances and diffuser wrap correspond to wheel.js.
// This avoids putting samples slightly under the triangulated rim.
const guides=new WeakMap();
function guidePoints(rotor){
 const cached=guides.get(rotor);
 if(cached)return cached;
 const leather=rotor.getObjectByName('Wheel · Nappa');
 if(!leather)return [];
 const surface=solidPart(leather,'rim',new Matrix4());
 const points=[];
 for(const sign of [1,-1])for(const arc of [20,60,100])for(const wrap of [-.67,-.13]){
  const a=sign*arc/180,unit=vec(Math.sin(a),Math.cos(a),0);
  const inward=unit.clone().multiplyScalar(-Math.cos(wrap)).setZ(-Math.sin(wrap));
  const ray=new Ray(unit.multiplyScalar(.18).addScaledVector(inward,-.025),inward);
  const d=surface.distance(ray,.014);
  if(d<.014)points.push({guide:sign>0?'Left':'Right',arc,wrap,local:ray.at(d,vec())});
 }
 if(points.length===12)guides.set(rotor,points);
 return points;
}

// Skin the same forearm and hand mesh the viewer draws, once per pose.
// One set of world-space triangles serves both eyes and all sample rays.
const skinned=new WeakMap();
function skin(mesh){
 let part=skinned.get(mesh);
 if(!part){
  const g=new BufferGeometry();
  g.setIndex(mesh.geometry.index);
  g.setAttribute('position',new BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count*3),3));
  part={geometry:g,matrixWorld:mesh.matrixWorld};
  skinned.set(mesh,part);
 }
 const p=part.geometry.attributes.position,v=vec();
 for(let i=0;i<p.count;i++){
  mesh.getVertexPosition(i,v);
  p.setXYZ(i,v.x,v.y,v.z);
 }
 p.needsUpdate=true;
 return solidPart(part,'Hand / arm');
}

export function sightlines(stage,pose,test){
 const rotor=stage.wheel.getObjectByName('Wheel rotor');
 const mesh=stage.driver.model.getObjectByName('Skin_tee');
 if(!rotor||!mesh||!pose.eyes?.every(p=>Number.isFinite(p?.lengthSq()))||pose.eyes.length!==2)return null;
 const points=guidePoints(rotor);
 if(points.length!==12)return null;
 stage.wheel.updateWorldMatrix(true,true);
 const rim=rotor.children.filter(c=>c.isMesh).map(c=>solidPart(c,'Wheel'));
 const hand=skin(mesh);
 const rows=[];
 for(const [i,p] of pose.eyes.entries()){
  const origin=p.clone();origin.y+=test.height*.001;
  const gaze=pose.target.clone().sub(origin).normalize();
  for(const {guide,arc,wrap,local} of points){
   const point=local.clone().applyMatrix4(rotor.matrixWorld);
   const ray=new Ray(origin,point.clone().sub(origin).normalize());
   // Exclude the target's own face by 0.1 mm. Geometry behind the light
   // cannot block the segment. Never use the observer camera's near plane.
   let distance=origin.distanceTo(point)-.0001,blocker='';
   for(const part of [hand,...rim]){
    const d=part.distance(ray,distance);
    if(d<distance){blocker=part.name;distance=d}
   }
   rows.push({eye:names[i],origin,point,guide,arc,wrap,blocker,
    offset:MathUtils.radToDeg(gaze.angleTo(ray.direction))});
  }
 }
 return rows;
}

export function eyeCSV({state,setup,rows,test}){
 const head=['source','scope','setup','time_s','slide_mm','backrest_deg','forward_lean_deg','eye_height_offset_mm',
  'lighting','gaze_target','eye_state','hand_pose','wheel_angle_deg','eye','eye_x_m','eye_y_m','eye_z_m',
  'guide_at_neutral','arc_mm','wrap_rad','target_x_m','target_y_m','target_z_m','angle_from_gaze_deg','geometric_path','blocker',
  'head_restraint_height_mm','head_restraint_forward_mm','lean_head_back','support','gaze_target_x_m','gaze_target_y_m','gaze_target_z_m'];
 const xyz=v=>v.toArray().map(n=>n.toFixed(6));
 const lines=rows.map(r=>['simulation','wheel and arm geometry only',setup,state.t.toFixed(4),
  state.posture.slide,state.posture.back,state.posture.lean.toFixed(3),test.height,test.light,test.gaze,state.eyeState,
  test.grip,test.turn,r.eye,...xyz(r.origin),r.guide,r.arc,r.wrap,...xyz(r.point),r.offset.toFixed(2),
  r.blocker?'blocked':'clear',r.blocker,state.posture.headHeight,state.posture.headForward,state.posture.headRest,
  state.posture.supportType,...xyz(state.target)]);
 return [head,...lines].map(row=>row.join(',')).join('\r\n')+'\r\n';
}
