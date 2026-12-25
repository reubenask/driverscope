import {Raycaster,Vector2,Vector3} from 'three';

const caster=new Raycaster();
const V=(...a)=>new Vector3(...a);

// Closely fitted hit volumes move with the skeleton. This avoids raycasting
// the dense skinned garments and hair on every hover. The transparent cabin,
// HUD, belt and seat do not intercept an inspection from an oblique angle.
export function pickPart(stage,u,v){
 const {bones}=stage.driver;
 const pos=name=>bones[name].getWorldPosition(V());
 caster.setFromCamera(new Vector2(2*u-1,1-2*v),stage.camera);
 const ray=caster.ray;
 let nearest=Infinity,part=null;
 function hit(distance,id){
  if(distance>=0&&distance<nearest){nearest=distance;part=id}
 }
 function capsule(id,a,b,r){
  const onRay=V(),d2=ray.distanceSqToSegment(a,b,onRay,V());
  if(d2<r*r)hit(onRay.distanceTo(ray.origin)-Math.sqrt(r*r-d2),id);
 }
 function ellipsoid(id,origin,radii){
  const offset=ray.origin.clone().sub(origin).divide(radii),dir=ray.direction.clone().divide(radii);
  const b=offset.dot(dir),a=dir.lengthSq(),det=b*b-a*(offset.lengthSq()-1);
  if(det>=0)hit((-b-Math.sqrt(det))/a,id);
 }
 const leftEye=pos('LeftEye'),rightEye=pos('RightEye');
 const center=leftEye.clone().lerp(rightEye,.5);
 const forward=center.clone().sub(pos('Head'));forward.y=0;forward.normalize();
 const skull=center.clone().addScaledVector(forward,-.086);
 ellipsoid('face',skull,V(.107,.155,.122));
 capsule('torso',pos('Spine'),pos('Neck'),.108);
 capsule('torso',pos('Hips'),pos('Spine2'),.155);
 ellipsoid('torso',V(0,.702,-.066),V(.214,.269,.153));
 for(const side of ['Left','Right']){
  const at=name=>pos(side+name);
  capsule('arms',at('Arm'),at('ForeArm'),.067);
  capsule('arms',at('ForeArm'),at('Hand'),.053);
  capsule('hands',at('Hand'),at('HandMiddle2'),.057);
  capsule('legs',at('UpLeg'),at('Leg'),.104);
  capsule('legs',at('Leg'),at('Foot'),.082);
  capsule('pedals',at('Foot'),at('ToeBase'),.087);
 }
 if(part==='face'&&ray.direction.dot(forward)<.25){
  for(const p of [leftEye,rightEye]){
   p.addScaledVector(forward,.017);
   if(ray.distanceToPoint(p)<.019&&ray.origin.distanceTo(p)<nearest+.055)return 'eyes';
  }
 }
 // Catch the exposed pedal treads and steering rim between the fingers.
 if(!part){
  if(caster.intersectObject(stage.pedals.group,true).length)return 'pedals';
  if(caster.intersectObject(stage.wheel,true).length)return 'hands';
 }
 return part;
}
