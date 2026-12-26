import * as T from 'three';

// The wheel, pedal links and seat are rigid assemblies. Index their triangles
// once in mesh space and move each sightline into that space. Adjacent faces
// in these models form patches, so we can split runs without sorting them or
// rewriting the renderer's geometry.
const trees=new WeakMap();
const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
function meshTree(geometry){
  if(trees.has(geometry))return trees.get(geometry);
  const {index,attributes:{position}}=geometry;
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
  trees.set(geometry,intersect);
  return intersect;
}

function blockers(stage,pose){
  const solids=[];
  function add(mesh,name,world=mesh.matrixWorld){
    solids.push({name,inverse:world.clone().invert(),intersect:meshTree(mesh.geometry)});
  }
  for(const [root,name] of [[stage.wheel,'Steering wheel'],[stage.pedals.group,'Pedals'],
      [stage.seat,'Seat'],[stage.belt,'Seat belt']]){
    root.updateWorldMatrix(true,true);
    root.traverseVisible(o=>{if(o.isMesh)add(o,name)});
  }
  // Keep the face in its neutral expression relative to the skull so a
  // blinking lid doesn't count as a physical obstruction. The nose, brow
  // and back of the head can still hide an eye from an oblique camera.
  const {model,bones}=stage.driver;
  const face=model.getObjectByName('Body'),sk=face.skeleton;
  const head=bones.Head.matrixWorld.clone().multiply(sk.boneInverses[sk.bones.indexOf(bones.Head)]);
  add(face,'Head',head.multiply(face.bindMatrix));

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
  const local=new T.Ray(),closest=new T.Vector3();
  return function firstBlocker(ray,distance,key){
    const headLimit=key.endsWith('Eye')?distance-.006:distance;
    let blocker='';
    for(const [name,start,end,radius,owner] of limbs){
      if(key===owner)continue;
      const d2=ray.distanceSqToSegment(start,end,closest);
      if(d2>radius*radius)continue;
      const entry=closest.distanceTo(ray.origin)-Math.sqrt(radius*radius-d2);
      if(entry<distance){blocker=name;distance=entry}
    }
    // All stage solids use metre units with scale baked into the mesh.
    for(const solid of solids){
      local.copy(ray).applyMatrix4(solid.inverse);
      const limit=solid.name==='Head'?Math.min(distance,headLimit):distance;
      const d=solid.intersect(local,limit);
      if(d<limit){blocker=solid.name;distance=d}
    }
    return blocker;
  };
}

// One sample per landmark, irrespective of gaze/contact state. The translucent
// cabin is a cutaway overlay. Only opaque equipment and the driver cast shadows
// on this coverage estimate.
export function assessVisibility(camera,pose,state,stage){
  return measureView(camera,pose,stage,blockers(stage,pose),'all');
}

// Build the moving obstruction geometry just once per pose. A and B still
// need separate near planes, projections and camera-facing sample points.
export function assessPair(upper,lower,pose,stage){
  const intersect=blockers(stage,pose);
  return [measureView(upper,pose,stage,intersect,'upper'),
          measureView(lower,pose,stage,intersect,'lower')];
}
function measureView(camera,pose,stage,firstBlocker,region){
  camera.updateWorldMatrix(true,false);
  const origin=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
  function measure(key,point){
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
    const palm=pose[side][4],point=surface(palm,.023);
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
    points.push(...sides.map((s,i)=>measure(s+'Eye',pose.eyes[i].clone().addScaledVector(pose.faceDir,.023))),
      ...sides.map(hand));
  }
  if(region!=='upper')for(const s of sides){
    const [,,ankle,toe]=pose.legs[s];
    points.push(measure(s+'Foot',surface(ankle.clone().lerp(toe,.70),.041)));
  }
  return points;
}
