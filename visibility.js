import * as T from 'three';

// The wheel, pedal links and seat are rigid assemblies. Index their triangles
// once in mesh space and move each sightline into that space. Adjacent faces
// in these models form patches, so we can split runs without sorting them or
// rewriting the renderer's geometry.
const trees=new WeakMap();
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
function meshTree(geometry){
  const {index,attributes:{position}}=geometry;
  const cached=trees.get(geometry);
  // The seat and belt may have been reshaped in the posture experiment.
  if(cached?.position===position&&cached.version===position.version)return cached.intersect;
  const vertex=(p,i)=>p.fromBufferAttribute(position,index?index.getX(i):i);
  function build(from,to){
    const box=new T.Box3();
    if(to-from<=3*24){
      for(let i=from;i<to;i++)box.expandByPoint(vertex(a,i));
      return {box,from,to};
    }
    const mid=from+3*Math.floor((to-from)/6);
    const left=build(from,mid),right=build(mid,to);
    return {box:box.copy(left.box).union(right.box),left,right};
  }
  const root=build(0,(index||position).count);
  function intersect(ray,limit,node=root){
    if(!ray.intersectBox(node.box,hit))return limit;
    if(!node.box.containsPoint(ray.origin)&&hit.distanceToSquared(ray.origin)>=limit*limit)return limit;
    if(node.left)return intersect(ray,intersect(ray,limit,node.left),node.right);
    for(let i=node.from;i<node.to;i+=3){
      if(ray.intersectTriangle(vertex(a,i),vertex(b,i+1),vertex(c,i+2),false,hit)){
        limit=Math.min(limit,hit.distanceTo(ray.origin));
      }
    }
    return limit;
  }
  trees.set(geometry,{position,version:position.version,intersect});
  return intersect;
}

export function solidPart(mesh,name,world=mesh.matrixWorld){
  const inverse=world.clone().invert();
  const linear=new T.Matrix3().setFromMatrix4(inverse);
  const intersect=meshTree(mesh.geometry),local=new T.Ray();
  return {name,distance(ray,limit){
    local.origin.copy(ray.origin).applyMatrix4(inverse);
    local.direction.copy(ray.direction).applyMatrix3(linear);
    // Preserve a finite *world* segment even under a scaled parent. Return
    // the original bound on a miss to avoid inventing a hit by rounding.
    const scale=local.direction.length();
    if(!(scale>0))return limit;
    local.direction.multiplyScalar(1/scale);
    const d=intersect(local,limit*scale);
    return d<limit*scale?d/scale:limit;
  }};
}

function equipment(stage,includeHidden){
  const solids=[];
  for(const [root,name] of [[stage.wheel,'Steering wheel'],[stage.seat,'Seat'],
      [stage.pedals?.group,'Pedals'],[stage.belt,'Seat belt']]){
    if(!root)continue;
    root.updateWorldMatrix(true,true);
    const add=o=>{if(o.isMesh)solids.push(solidPart(o,name))};
    if(includeHidden)root.traverse(add);
    else root.traverseVisible(add);
  }
  return solids;
}

function blockers(stage,pose,includeHidden=false){
  const solids=equipment(stage,includeHidden);
  // Keep the face in its neutral expression relative to the skull so a
  // blinking lid doesn't count as a physical obstruction. The nose, brow
  // and back of the head can still hide an eye from an oblique camera.
  const {model,bones}=stage.driver;
  const face=model.getObjectByName('Body'),sk=face.skeleton;
  const head=bones.Head.matrixWorld.clone().multiply(sk.boneInverses[sk.bones.indexOf(bones.Head)]);
  solids.push(solidPart(face,'Head',head.multiply(face.bindMatrix)));

  // Rounded volumes follow the moving joint chains, in metres. Exclude only
  // a landmark's own hand or shoe. Its forearm or shin can still hide it.
  const limbs=[];
  const joint=name=>new T.Vector3().setFromMatrixPosition(bones[name].matrixWorld);
  const shoulder=joint('Spine2'),hip=joint('Hips');
  limbs.push(['Torso',hip,shoulder,.142],['Torso',pose.left[0],pose.right[0],.084]);
  for(const side of ['left','right']){
    const title=side==='left'?'Left':'Right';
    const [upper,elbow,wrist,,palm]=pose[side];
    const [,knee,ankle,toe]=pose.legs[side];
    limbs.push(
      [title+' arm',upper,elbow,.051],
      [title+' arm',elbow,wrist,.034],
      [title+' hand',palm,joint(title+'HandMiddle2'),.035,side+'Hand'],
      [title+' leg',joint(title+'UpLeg'),knee,.078],
      [title+' leg',knee,ankle,.052],
      [title+' foot',ankle,toe,.054,side+'Foot']
    );
  }
  const closest=new T.Vector3();
  return function firstBlocker(ray,distance,key){
    const headLimit=key.endsWith('Eye')?distance-.006:distance;
    let blocker='';
    for(const [name,start,end,radius,owner] of limbs){
      if(key===owner||!start||!end)continue;
      const d2=ray.distanceSqToSegment(start,end,closest);
      if(d2>radius*radius)continue;
      const entry=closest.distanceTo(ray.origin)-Math.sqrt(radius*radius-d2);
      if(entry<distance){blocker=name;distance=entry}
    }
    for(const solid of solids){
      const limit=solid.name==='Head'?Math.min(distance,headLimit):distance;
      const d=solid.distance(ray,limit);
      if(d<limit){blocker=solid.name;distance=d}
    }
    return blocker;
  };
}

function cameraError(camera){
  if(!camera?.isPerspectiveCamera)return 'Expected a perspective camera';
  camera.updateWorldMatrix(true,false);
  const {fov,aspect,zoom,near,far,projectionMatrix,matrixWorld}=camera;
  if(![fov,aspect,zoom,near,far].every(Number.isFinite)||
      fov<=0||fov>=180||aspect<=0||zoom<=0||near<=0||far<=near||
      !projectionMatrix.elements.every(Number.isFinite)||!projectionMatrix.determinant()){
    return 'Invalid lens or clipping planes';
  }
  if(!matrixWorld.elements.every(Number.isFinite)||!matrixWorld.determinant()||
      Math.abs(camera.quaternion.lengthSq()-1)>1e-5)return 'Invalid camera pose';
  return '';
}

// Test the optical centre at the chosen reference pose. The upholstery and
// wheel shells are split across materials and are not watertight. Probe for
// enclosure across each assembly, including diagonals to reject air gaps.
// This is a placement warning, not a housing-clearance or swept-volume test.
const directions=[];
for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){
  if([1,3].includes(x*x+y*y+z*z))directions.push(new T.Vector3(x,y,z).normalize());
}
export function placementWarning(camera,stage){
  const error=cameraError(camera);
  if(error)return error;
  const centre=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const ray=new T.Ray(centre);
  const groups=new Map();
  for(const part of equipment(stage,true)){
    if(!groups.has(part.name))groups.set(part.name,[]);
    groups.get(part.name).push(part);
  }
  function enclosed(parts){
    // Allow 10 micrometres for Float32 panel seams at exact surface contact.
    let closed=true;
    for(const dir of directions){
      ray.direction.copy(dir);
      let closest=Infinity;
      for(const part of parts)closest=part.distance(ray,closest);
      if(closest<=1e-5)return true;
      if(closest===Infinity)closed=false;
    }
    return closed;
  }
  for(const [name,parts] of groups){
    if(enclosed(parts))return 'Camera inside '+name.toLowerCase();
  }

  // The translucent cutaway is open on its centreline. Approximate only
  // the dashboard under its top and ahead of its fascia, and the tunnel
  // under its cover and inboard of its side wall. Do not infer solids from
  // the tinted windows, roof or other thin styling surfaces.
  const shell=stage.cabin?.group;
  if(shell){
    shell.updateWorldMatrix(true,true);
    const dash=shell.getObjectByName('Cowl and dashboard');
    const stack=shell.getObjectByName('Touch display, instruments and air outlets');
    const {x,y,z}=shell.worldToLocal(centre.clone());
    function hits(part,dx,dy,dz,limit){
      ray.direction.set(dx,dy,dz).transformDirection(shell.matrixWorld);
      return part.distance(ray,limit)<limit;
    }
    if(dash&&y>=.4&&z<=1.04){
      const part=solidPart(dash);
      if(hits(part,0,1,0,.45)&&hits(part,0,0,-1,.5))return 'Camera inside dashboard';
    }
    if(stack){
      const part=solidPart(stack);
      if(enclosed([part]))return 'Camera inside instrument panel';
      if(x<-.28&&y<.57&&hits(part,0,1,0,.15)&&hits(part,1,0,0,.15)){
        return 'Camera inside centre console';
      }
    }
  }
  return '';
}

// One sample per landmark, irrespective of gaze/contact state. The translucent
// cabin is a cutaway overlay. Only opaque equipment and the driver cast shadows
// on this coverage estimate.
export function assessVisibility(camera,pose,state,stage){
  return measureView(camera,pose,stage,blockers(stage,pose),'all');
}

// Compare the same six landmarks at a single pose across all cameras.
// Layer switches affect the viewer but never change a study's geometry.
// The caller applies placement warnings once per setup, at the nominal pose.
export function assessSet(cameras,pose,stage){
  const intersect=blockers(stage,pose,true);
  return cameras.map(camera=>measureView(camera,pose,stage,intersect,'all'));
}

// Build the moving obstruction geometry just once per pose. A and B still
// need separate near planes, projections and camera-facing sample points.
export function assessPair(upper,lower,pose,stage){
  const intersect=blockers(stage,pose);
  return [measureView(upper,pose,stage,intersect,'upper'),
          measureView(lower,pose,stage,intersect,'lower')];
}
function measureView(camera,pose,stage,firstBlocker,region){
  const error=cameraError(camera);
  const origin=error?new T.Vector3():new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
  function measure(key,point){
    if(error)return {key,point:null,status:'invalid',reason:error};
    if(!Number.isFinite(point?.lengthSq()))return {key,point:null,status:'unknown',reason:'Missing landmark'};
    const projected=point.clone().applyMatrix4(camera.matrixWorldInverse);
    if(projected.z>=0)return {key,point,status:'outside',reason:'Behind camera'};
    const depth=-projected.z;
    projected.applyMatrix4(camera.projectionMatrix);
    if(Math.max(Math.abs(projected.x),Math.abs(projected.y),Math.abs(projected.z))>1){
      return {key,point,status:'outside',reason:'Outside frame'};
    }
    // Clip the finite sightline to the sensor's near plane, just like the
    // renderer. A close mount can place intervening surfaces inside this gap.
    const near=origin.clone().lerp(point,camera.near/depth);
    const ray=new T.Ray(near,point.clone().sub(near).normalize());
    const reason=firstBlocker(ray,near.distanceTo(point),key);
    return reason?{key,point,status:'blocked',reason}:{key,point,status:'visible',reason:'Clear view'};
  }
  // Move the palm and instep samples from inside the skin to the near side
  // of the corresponding volume without changing their projected centres.
  const surface=(centre,r)=>centre.clone().addScaledVector(origin.clone().sub(centre).normalize(),
    Math.min(r,centre.distanceTo(origin)*.5));
  function hand(side){
    const palm=pose[side][4];
    if(!palm)return measure(side+'Hand',null);
    const point=surface(palm,.023);
    // When gripping, fingers wrap around the far side of the leather. From
    // the dash their knuckles can be nearer than both the rim and the palm.
    const ray=new T.Ray(origin,palm.clone().sub(origin).normalize());
    const knuckle=new T.Sphere(new T.Vector3(),.013);
    const prefix=side==='left'?'LeftHand':'RightHand';
    for(const finger of ['Index','Middle','Ring','Pinky']){
      for(const n of [1,2,3]){
        knuckle.center.setFromMatrixPosition(stage.driver.bones[prefix+finger+n].matrixWorld);
        if(ray.intersectSphere(knuckle,hit)&&hit.distanceToSquared(origin)<point.distanceToSquared(origin)){
          point.copy(hit);
        }
      }
    }
    return measure(side+'Hand',point);
  }
  const sides=['left','right'];
  const points=[];
  if(region!=='lower'){
    points.push(...sides.map((s,i)=>measure(s+'Eye',pose.eyes[i]?.clone().addScaledVector(pose.faceDir,.023))),
      ...sides.map(hand));
  }
  if(region!=='upper')for(const s of sides){
    const [,,ankle,toe]=pose.legs[s];
    points.push(measure(s+'Foot',ankle&&toe?surface(ankle.clone().lerp(toe,.70),.041):null));
  }
  return points;
}
