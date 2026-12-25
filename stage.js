import {handContacts} from './hand-finish.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {prepSeat,seatbelt} from './seat.js';
export {prepSeat,seatbelt};
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {shadeContacts,faceFinish,groundShadow} from './finish.js';
import {addGroom} from './hair.js';
import {createCabin} from './cabin.js';
import {dress, wheelOrigin, tilt, radius} from './rig.js';
import {createWheel} from './wheel.js';
import {createPedals} from './pedals.js';
import {sample} from './motion.js';
const V=(...a)=>new T.Vector3(...a);
const mat=(color,roughness=.55,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
const add=(parent,g,m,p)=>{const o=new T.Mesh(g,m);parent.add(o);o.position.copy(p);return o};
function lens(){
 const a=new T.Group();a.position.set(0,.98,.68); a.rotation.x=.10;
 add(a,new RoundedBoxGeometry(.076,.039,.036,4,.013),mat('#283646'),V());
 add(a,new RoundedBoxGeometry(.061,.028,.004,4,.0019),mat('#121e2b',.25),V(0,0,-.017));
 for(const [r,z,c] of [[.013,-.02,0x647583],[.0115,-.021,0x071019],[.008,-.022,0x214560],[.005,-.023,0x040812]]){
  add(a,new T.CylinderGeometry(r,r,.002,36),mat(c,.17,.53),V(0,0,z)).rotation.x=Math.PI/2
 }
 add(a,new T.SphereGeometry(.002),new T.MeshBasicMaterial({color:0x2cfff2}),V(.022,0,-.02));
 add(a,new RoundedBoxGeometry(.044,.024,.034,3,.006),mat('#344b5b'),V(0,-.023,.005));
 add(a,new RoundedBoxGeometry(.018,.088,.019,3,.006),mat('#3b4e5e'),V(0,-.064,.006));
 add(a,new RoundedBoxGeometry(.064,.016,.052,3,.006),mat('#3b4e5e'),V(0,-.107,.009));
 return a;
}
export async function buildStage(canvas,viewer){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,4));
 renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=.99;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 renderer.autoClear=false;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.009,25),eyeCam=new T.PerspectiveCamera(18,3.2,.015,2);
 const env=new RoomEnvironment();const generator=new T.PMREMGenerator(renderer);
 scene.environment=generator.fromScene(env,.04).texture;scene.environmentIntensity=.32;env.dispose();generator.dispose();
 const hemi=new T.HemisphereLight(0xf9fcff,0xf1e7e3,.62);scene.add(hemi);
 function sun(p,c,intensity){let l=new T.DirectionalLight(c,intensity);l.position.set(...p);l.target.position.set(0,.78,0);scene.add(l,l.target);return l}
 const key=sun([-2.38,3.28,2.45],0xfff9f5,2.05);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.radius=7;key.shadow.normalBias=.0015;key.shadow.bias=-.00021;
 Object.assign(key.shadow.camera,{left:-1,right:1,bottom:-1.24,top:1.06,near:1.5,far:6});key.shadow.camera.updateProjectionMatrix();
 sun([1.9,1.7,2.5],0xe2efff,.61);sun([1.35,2.5,-1.35],0xe6efff,2.95);
 // Soft frontal fill keeps both eyes visible when the face turns.
 const fill=new T.PointLight(0xf5f8ff,.45,1.95,2);
 fill.position.set(.02,1.32,1.12);scene.add(fill);
 // Footwell bounce, kept local so the driver's face stays lit by the soft key.
 const bounce=new T.PointLight(0xfff2df,.42,1.12,2);
 bounce.position.set(-.564,.545,.696);scene.add(bounce);
 const loader=new GLTFLoader();
 function get(name){
  if(window.BIN.models)return loader.loadAsync(window.BIN.models[name]).then(gltf=>gltf.scene);
  const data=atob(window.BIN[name]);const bytes=new Uint8Array(data.length);
  for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
  return loader.parseAsync(bytes.buffer,'').then(o=>o.scene)
 }
 const ao=window.BIN.occlusion;
 const [model,seatModel]=await Promise.all([get('driver'),get('seat')]);delete window.BIN;
 const driver=dress(model);
 driver.pose(sample(0));
 const seat=prepSeat(seatModel),belt=seatbelt(model);
 const wheel=createWheel();wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
 const cabin=createCabin(),camModel=lens(),pedals=createPedals();
 pedals.setPose(sample(0));
 const exterior=new T.Group();exterior.add(cabin.group,camModel,seat,belt,wheel,pedals.group);
 scene.add(model,exterior);
 // Only the viewer uses these material refinements. The Blender scene uses
 // native Cycles lights, hair curves and contact shadows instead.
 let updateGroom;
 if(ao){
  faceFinish(driver);shadeContacts(model,ao);shadeContacts(seat,ao);
  updateGroom=addGroom(driver,scene);groundShadow(scene);
 }
 const updateHandShadows=handContacts(driver,wheel);
 const controls=new OrbitControls(camera,viewer);
 controls.minDistance=.17;controls.maxDistance=13.8;controls.minPolarAngle=.007;controls.maxPolarAngle=Math.PI-.02;
 controls.enableDamping=true;controls.dampingFactor=.13;controls.zoomSpeed=.9;controls.rotateSpeed=.7;
 controls.autoRotateSpeed=-2.5;
 const full=V(0,.57,.745);
 const views={
   orbit:[[-.955,.187,.55],full,2.05],
   front:[[0,.013,1],V(0,.843,.03),1.114],
   side:[[-1,.005,0],V(0,.589,.779),1.90],
   top:[[0,1,.008],V(0,.77,.43),1.53],
   face:[[-.34,.04,1],V(0,1.091,-.075),.442],
   sensor:[[0,.98,.68],V(0,.986,0),.82],
   torso:[[-.92,.144,.6],V(0,.842,.194),1.136],
   eyes:[[0,.005,1],V(0,1.112,-.085),.173],
   arms:[[-1,.29,.44],V(-.049,.755,.188),.749],
   hands:[[0,1,-.292],V(0,.71,.345),.705],
   legs:[[-1,.405,.174],V(0,.29,.431),.916],
   pedals:[[-.85,.83,-.36],V(-.083,.219,.745),.615],
 };
 let width,height,transition,view='orbit',previous=0;
 // Fit the selected body region in a portrait viewport without altering
 // the orbit angle or losing a user's zoom when the signals panel folds.
 const aspect={side:1.73,orbit:1.51,torso:1.42,pedals:1.32,face:.93,eyes:1.29,arms:1.53,hands:1.36,legs:1.55};
 const fit=(id,w,h)=>Math.min(1,w/h/(aspect[id]||1.02));
 function setup(id,instant=false){
  transition=null;view=id;const [dir,t,h]=views[id];
  const ratio=fit(id,width,height);
  const previousFov=camera.fov;
  camera.fov=id==='sensor'?55:id==='front'?22:id==='orbit'?23:id==='legs'?10:28;
  camera.updateProjectionMatrix();
  const d=h/(2*Math.tan(camera.fov*Math.PI/360)*ratio);
  const p=id==='sensor'?V(...dir):V(...dir).setLength(d).add(t);
  if(instant||id==='sensor'){controls.target.copy(t);camera.position.copy(p);controls.update()}
  else{
   // Preserve framing when changing lenses before easing into the new view.
   const factor=Math.tan(previousFov*Math.PI/360)/Math.tan(camera.fov*Math.PI/360);
   const from=camera.position.clone().sub(controls.target).multiplyScalar(factor).add(controls.target);
   transition={start:performance.now(),from,to:p,a:controls.target.clone(),b:t.clone()};
  }
 }
 let surfaceHeight,top=0;
 function resize(frame){
  const oldFit=width?fit(view,width,height):0;
  width=Math.max(1,frame?.width||viewer.clientWidth);height=Math.max(1,frame?.height||viewer.clientHeight);
  surfaceHeight=frame?.h||canvas.clientHeight;top=frame?.top||0;
  const ratio=frame?.scale||Math.min(devicePixelRatio,4);
  renderer.setDrawingBufferSize(frame?.w||canvas.clientWidth,surfaceHeight,ratio);
  camera.aspect=width/height;camera.updateProjectionMatrix();
  if(!oldFit)setup(view,true);
  else if(!frame?.capture&&view!=='sensor'){
   const factor=oldFit/fit(view,width,height);
   if(Math.abs(factor-1)>.0001){
    const adjust=(eye,origin)=>eye.sub(origin).multiplyScalar(factor).add(origin);
    adjust(camera.position,controls.target);
    if(transition){
     adjust(transition.from,transition.a);adjust(transition.to,transition.b);
    }
   }
  }
 }
 resize();
 controls.addEventListener('start',()=>transition=null);
 function zoom(factor){transition=null;camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update()}
 function update(now){
  if(transition){
   const{start,from,to,a,b}=transition,u=T.MathUtils.smootherstep((now-start)/570,0,1);
   controls.target.lerpVectors(a,b,u);
   const f=from.clone().sub(a),e=to.clone().sub(b);
   const d=T.MathUtils.lerp(f.length(),e.length(),u);camera.position.copy(f.normalize()).lerp(e.normalize(),u).setLength(d).add(controls.target);
   if(u>=1)transition=null;
  }
  const moved=controls.update(Math.min(.12,(now-previous)/1000));previous=now;
  return moved||!!transition;
 }
 let shadowKey;
 function render(pose,eyeBox){
  wheel.setSteer(pose.steer);
  updateGroom?.();updateHandShadows();
  renderer.setScissorTest(false);renderer.setViewport(0,surfaceHeight-top-height,width,height);renderer.clear();
  renderer.setScissor(0,surfaceHeight-top-height,width,height);renderer.setScissorTest(true);
  const back=T.MathUtils.smoothstep(-camera.position.z/Math.max(.01,camera.position.distanceTo(controls.target)),.03,.60);
  for(const obj of seat.children){
   obj.material.transparent=back>0;
   obj.material.opacity=1-.91*back;
   obj.material.depthWrite=true;
  }
  const nextKey=[Math.round(pose.faceDir.x*18),Math.round(pose.faceDir.y*20),Math.round(pose.center.z*500),pose.leftRelease,pose.rightRelease,Math.round(pose.steer*180),pose.transfer,pose.brake,Math.round(pose.throttle*120),pose.lift,seat.visible,belt.visible].join('/');
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=shadowKey!==nextKey;shadowKey=nextKey;
  renderer.render(scene,camera);
  if(!eyeBox||!eyeBox.width){renderer.setScissorTest(false);return}
  const left=eyeBox.x,bot=surfaceHeight-eyeBox.y-eyeBox.height;
  renderer.setScissor(left,bot,eyeBox.width,eyeBox.height);renderer.setViewport(left,bot,eyeBox.width,eyeBox.height);
  renderer.setScissorTest(true);renderer.clear();
  eyeCam.aspect=eyeBox.width/eyeBox.height;
  eyeCam.fov=2*Math.atan(.137/(2*.246*eyeCam.aspect))*180/Math.PI;eyeCam.updateProjectionMatrix();
  eyeCam.position.copy(pose.center).addScaledVector(pose.faceDir,.265);eyeCam.quaternion.copy(pose.q);
  exterior.visible=false;renderer.render(scene,eyeCam);exterior.visible=true;
  renderer.setScissorTest(false);
 }
 return {scene,camera,eyeCam,exterior,cabin,seat,camModel,belt,wheel,pedals,driver,controls,render,update,resize,setup,zoom,views};
}
