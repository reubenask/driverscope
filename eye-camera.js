import {MathUtils} from 'three';

const {clamp,degToRad}=MathUtils;
const homePitch=degToRad(-24);

// OrbitControls already owns mouse, touch and keyboard gestures. In this
// view keep the camera at the midpoint between the eyes, and let its target
// move instead. Radius controls focal length without moving through the head.
export function eyeCamera(camera,controls){
 const original={};
 for(const k of ['minDistance','maxDistance','enablePan','rotateSpeed'])original[k]=controls[k];
 const near=camera.near;
 function enter(ar=false){
  const pitch=ar?degToRad(-10):homePitch;
  Object.assign(controls,{minDistance:.52,maxDistance:1.55,enablePan:false,rotateSpeed:-.46});
  camera.position.set(0,1.115,-.02);
  controls.target.set(0,Math.sin(pitch),Math.cos(pitch)).add(camera.position);
  camera.userData.lastLook=[0,0];
  camera.lookAt(controls.target);
 }
 function leave(){
  Object.assign(controls,original);
  camera.near=near;
  delete camera.userData.lastLook;
 }
 function align(pose,height=0,ar=false){
  const look=controls.target.clone().sub(camera.position);
  const distance=look.length();
  const [yaw,pitch]=camera.userData.lastLook;
  const dx=Math.atan2(look.x,look.z)-yaw;
  const dy=Math.asin(clamp(look.y/distance,-1,1))-pitch;
  const headYaw=Math.atan2(pose.faceDir.x,pose.faceDir.z),headPitch=Math.asin(clamp(pose.faceDir.y,-1,1));
  const a=headYaw+clamp(Math.atan2(Math.sin(dx),Math.cos(dx)),-1.25,1.25);
  const b=clamp(headPitch+clamp(dy,-1.32,.68),-1.49,1.49);
  camera.userData.lastLook=[headYaw,headPitch];
  camera.position.copy(pose.center);camera.position.y+=height;
  controls.target.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b))
    .multiplyScalar(distance).add(camera.position);
  // Clip the wearer's own nose, eyebrows and hair. This is a framing choice.
  // Sightline tests use both real eye positions and no clip plane.
  camera.near=.122;
  const lens=ar?Math.max(.63,.48/camera.aspect):Math.max(.75,.49/camera.aspect);
  camera.fov=2*Math.atan(lens*distance)*180/Math.PI;
  camera.updateProjectionMatrix();camera.lookAt(controls.target);camera.updateMatrixWorld();
 }
 return {enter,leave,align};
}
