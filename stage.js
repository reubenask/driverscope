import {createStreet} from './ar-street.js';
import {handContacts} from './hand-finish.js';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {prepSeat,seatbelt} from './seat.js';
import {eyeCamera} from './eye-camera.js';
import {createSeatFit} from './seat-fit.js';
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
 a.setVisibility=value=>{
  a.visible=value>.002;
  for(const {material:m} of a.children){
   if(m.transparent!==(value<1)){m.transparent=value<1;m.needsUpdate=true}
   m.opacity=value;
  }
 };
 return a;
}
export async function buildStage(canvas,viewer,report=()=>{}){
 report('Preparing 3D graphics…');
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
 const soft=sun([1.9,1.7,2.5],0xe2efff,.61),rim=sun([1.35,2.5,-1.35],0xe6efff,2.95);
 // Soft frontal fill keeps both eyes visible when the face turns.
 const fill=new T.PointLight(0xf5f8ff,.45,1.95,2);
 fill.position.set(.02,1.32,1.12);scene.add(fill);
 // Footwell bounce, kept local so the driver's face stays lit by the soft key.
 const bounce=new T.PointLight(0xfff2df,.42,1.12,2);
 bounce.position.set(-.564,.545,.696);scene.add(bounce);
 const loader=new GLTFLoader();
 // Only report a percentage for the model downloads, and only when both
 // response lengths are known. Embedded models have no download phase.
 const transfers={driver:{},seat:{}};
 function progress(name,{loaded,total,lengthComputable}){
  transfers[name]={loaded,total:lengthComputable&&loaded<=total?total:0};
  const {driver,seat}=transfers;
  const bytes=(driver.loaded||0)+(seat.loaded||0);
  const amount=driver.total&&seat.total
    ?Math.floor(100*bytes/(driver.total+seat.total))+'%'
    :(bytes/1e6).toFixed(1)+' MB';
  report('Downloading 3D models…',' '+amount);
 }
 function get(name){
  if(window.BIN.models)return loader.loadAsync(window.BIN.models[name],event=>progress(name,event)).then(gltf=>gltf.scene);
  const data=atob(window.BIN[name]);const bytes=new Uint8Array(data.length);
  for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
  return loader.parseAsync(bytes.buffer,'').then(o=>o.scene)
 }
 const ao=window.BIN.occlusion;
 report(window.BIN.models?'Downloading 3D models…':'Reading embedded 3D models…');
 const [model,seatModel]=await Promise.all([get('driver'),get('seat')]);delete window.BIN;
 report('Preparing the first frame…');
 const driver=dress(model);
 driver.pose(sample(0));
 const seat=prepSeat(seatModel),belt=seatbelt(model);
 const updateSeat=createSeatFit(seat,belt);
 // Only the backrest should dissolve as the viewer reaches the rear.
 // The horizontal seat cushion and rail assembly support the driver at
 // every angle. Apply the opacity gradient in vehicle coordinates.
 const rearFade={value:0};
 for(const obj of seat.children){
  const m=obj.material,previous=m.onBeforeCompile;
  const program=m.customProgramCacheKey();
  m.onBeforeCompile=function(shader,renderer){
   previous.call(this,shader,renderer);
   shader.uniforms.rearFade=rearFade;
   shader.vertexShader='varying float upholsteryY;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n upholsteryY=position.y;');
   shader.fragmentShader='uniform float rearFade; varying float upholsteryY;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    diffuseColor.a*=1.-rearFade*smoothstep(.24,.50,upholsteryY);
    #include <opaque_fragment>
   `);
  };
  m.customProgramCacheKey=()=>program+'-rear-cut';
 }
 const wheel=createWheel();wheel.position.copy(wheelOrigin);wheel.rotation.x=tilt;
 const cabin=createCabin(),camModel=lens(),pedals=createPedals();
 pedals.setPose(sample(0));
 const exterior=new T.Group();exterior.add(cabin.group,camModel,seat,belt,wheel,pedals.group);
 scene.add(model,exterior);
 // Only the viewer uses these material refinements. The Blender scene uses
 // native Cycles lights, hair curves and contact shadows instead.
 let updateGroom;
 if(ao){
  faceFinish(driver);
  // The seat compresses the back of the shirt. Baked seat occlusion
  // becomes a hard ring if the transparent seat reveals the contact patch.
  // Keep the cloth colour through that patch, with broad contact shading.
  const shirt=model.getObjectByName('Top_tee').geometry;
  const before=shirt.attributes.color.clone();
  shadeContacts(model,ao);shadeContacts(seat,ao);
  const {position,normal,color}=shirt.attributes;
  for(let i=0;i<color.count;i++){
   const k=T.MathUtils.smoothstep(-position.getZ(i),.012,.089)*
    (1-T.MathUtils.smoothstep(Math.abs(position.getX(i)),.165,.258))*
    T.MathUtils.smoothstep(-normal.getZ(i),-.27,.36);
   for(let j=0;j<3;j++)color.setComponent(i,j,T.MathUtils.lerp(color.getComponent(i,j),before.getComponent(i,j)*.76,k));
  }
  updateGroom=addGroom(driver,scene);groundShadow(scene);
 }
 const updateHandShadows=handContacts(driver,wheel);
 // The modal lab suspends the home render loop. Borrow the posed meshes
 // for a single near pass and return them before the next view can draw.
 function withStudyRig(cockpit,state,draw){
  const shown=wheel.visible
  const pose=driver.pose(state)
  wheel.visible=true;wheel.setSteer(pose.steer)
  updateHandShadows()
  cockpit.add(model,wheel)
  try{draw(pose)}
  finally{
   scene.add(model);exterior.add(wheel);wheel.visible=shown
   shadowPose=null
  }
 }
 function orbitControls(eye,surface){
  const controls=new OrbitControls(eye,surface);
  controls.minDistance=.17;controls.maxDistance=13.8;controls.minPolarAngle=.007;controls.maxPolarAngle=Math.PI-.02;
  controls.enableDamping=true;controls.dampingFactor=.13;controls.zoomSpeed=.9;controls.rotateSpeed=.7;
  controls.autoRotateSpeed=-2.5;
  return controls;
 }
 const controls=orbitControls(camera,viewer);
 const eyeView=eyeCamera(camera,controls);
 const windscreen={scene:'city',display:'route'};
 const eyeMode=()=>view==='cockpit'||view==='ar';
 let street;
 const full=V(0,.57,.745);
 const views={
   orbit:[[-.955,.187,.55],full,2.05],
   // Wider pivot for the shared hazard preview only. A live intervention
   // never moves the user's camera, including on a phone.
   corner:[[-.68,.17,1],V(.074,.59,.902),1.99],
   cockpit:true,ar:true,
   front:[[0,.013,1],V(0,.843,.03),1.114],
   side:[[-1,.005,0],V(0,.589,.779),1.90],
   aerial:[[0,1,.008],V(0,.77,.38),1.85],
   top:[[0,1,.008],V(0,.77,.38),1.85],
   face:[[-.34,.04,1],V(0,1.091,-.075),.442],
   sensor:[[0,.98,.68],V(0,.986,0),.82],
   torso:[[-.92,.144,.6],V(0,.842,.194),1.136],
   eyes:[[0,.005,1],V(0,1.103,-.085),.156],
   arms:[[-1,.33,.52],V(-.05,.714,.224),.623],
   hands:[[0,1,-.292],V(0,.71,.345),.705],
   legs:[[-1,.405,.174],V(0,.29,.431),.916],
   pedals:[[-.85,.83,-.36],V(-.083,.219,.745),.615],
 };
 let width,height,transition,view='orbit',previous=0;
 // On a phone orbit the seated driver, not the midpoint of the whole car.
 // Keep the pivot between the head and pedals even when viewing from behind.
 const seated=V(0,.622,.302);
 let phone=false;
 // Fit the selected body region in a portrait viewport without altering
 // the orbit angle or losing a user's zoom when the signals panel folds.
 const aspect={side:1.73,orbit:1.51,corner:1.43,torso:1.42,pedals:1.32,face:.93,eyes:1.29,arms:1.53,hands:1.36,legs:1.55};
 function fit(id,w,h){
  if(phone&&id==='orbit')return views.orbit[2]/1.52*Math.min(1,w/h/.96);
  return Math.min(1,w/h/(aspect[id]||1.02));
 }
 function framing(id,w,height){
  const [dir,pivot,h]=views[id];
  const t=phone&&id==='orbit'?seated:pivot;
  const ratio=fit(id,w,height);
  const fov=id==='sensor'?55:id==='front'?22:id==='orbit'||id==='corner'?23:id==='legs'?10:28;
  const d=h/(2*Math.tan(fov*Math.PI/360)*ratio);
  const p=id==='sensor'?V(...dir):V(...dir).setLength(d).add(t);
  if(id==='orbit'&&document.body.classList.contains('outdoor')){
   p.set(dir[0],.065,dir[2]).setLength(d).add(t);
  }
  return {p,t,fov,ratio};
 }
 // A second camera uses the same presets without changing the live camera,
 // its orbit target or the driver. Only the viewport fit changes on resize.
 function rigObserver(surface){
  const eye=camera.clone(),orbit=orbitControls(eye,surface);
  let preset,ratio;
  function resize(id){
   if(id){preset=id;ratio=0}
   const w=surface.clientWidth,h=surface.clientHeight;
   if(!w||!h)return;
   eye.aspect=w/h;
   if(!ratio){
    const frame=framing(preset,w,h);
    ratio=frame.ratio;
    orbit.enableDamping=false;orbit.update();orbit.enableDamping=true;
    eye.fov=frame.fov;eye.zoom=preset==='orbit'?1.02:1;
    orbit.target.copy(frame.t);eye.position.copy(frame.p);
   }else{
    const next=fit(preset,w,h);
    eye.position.sub(orbit.target).multiplyScalar(ratio/next).add(orbit.target);
    ratio=next;
   }
   eye.updateProjectionMatrix();orbit.update();
  }
  return {camera:eye,controls:orbit,surface,resize};
 }
 function setup(id,instant=false){
  transition=null;
  if(eyeMode()){
   eyeView.leave();
   instant=true;
  }
  view=id;
  controls.enabled=id!=='aerial';
  if(id==='aerial')instant=true;
  if(eyeMode()){
   controls.enableDamping=false;controls.update();controls.enableDamping=true;
   eyeView.enter(id==='ar');
   return;
  }
  const {p,t,fov}=framing(id,width,height);
  // Clear residual orbit inertia before starting a preset move.
  const from=camera.position.clone(),a=controls.target.clone();
  controls.enableDamping=false;controls.update();controls.enableDamping=true;
  controls.target.copy(a);camera.position.copy(from);
  if(instant){
   camera.fov=fov;camera.updateProjectionMatrix();
   controls.target.copy(t);camera.position.copy(p);controls.update();
  }
  else{
   // Interpolate the lens as well as position. An instant lens swap would
   // move everything except the focal plane on the first frame.
   transition={start:performance.now(),from,to:p,a,b:t.clone(),
     f0:Math.tan(camera.fov*Math.PI/360),f1:Math.tan(fov*Math.PI/360)};
  }
 }
 let surfaceHeight,surfaceWidth,top=0,left=0;
 function resize(frame){
  const oldFit=width?fit(view,width,height):0;
  const wasPhone=phone;
  if(!frame?.capture)phone=frame?.phone??phone;
  width=Math.max(1,frame?.width||viewer.clientWidth);height=Math.max(1,frame?.height||viewer.clientHeight);
  surfaceHeight=frame?.h||canvas.clientHeight;top=frame?.top||0;left=frame?.left||0;
  const ratio=frame?.scale||Math.min(devicePixelRatio,4);
  surfaceWidth=frame?.w||canvas.clientWidth;
  if(canvas.width!==Math.floor(surfaceWidth*ratio)||canvas.height!==Math.floor(surfaceHeight*ratio)||renderer.getPixelRatio()!==ratio)
   renderer.setDrawingBufferSize(surfaceWidth,surfaceHeight,ratio);
  camera.aspect=width/height;camera.updateProjectionMatrix();
  if(!oldFit)setup(view,true);
  else if(!frame?.capture&&view!=='sensor'&&!eyeMode()){
   const factor=oldFit/fit(view,width,height);
   const repivot=phone!==wasPhone&&view==='orbit';
   if(repivot||Math.abs(factor-1)>.0001){
    // Move the eye and target together so a layout change retains the
    // user's orbit angle, relative pinch zoom, pan and any preset in motion.
    const delta=repivot?seated.clone().sub(full).multiplyScalar(phone?1:-1):null;
    const adjust=(eye,origin)=>{
     eye.sub(origin).multiplyScalar(factor);
     if(delta)origin.add(delta);
     eye.add(origin);
    };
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
   const{start,from,to,a,b,f0,f1}=transition,u=T.MathUtils.smootherstep((now-start)/570,0,1);
   controls.target.lerpVectors(a,b,u);
   const f=new T.Spherical().setFromVector3(from.clone().sub(a)),e=new T.Spherical().setFromVector3(to.clone().sub(b));
   const lens=T.MathUtils.lerp(f0,f1,u);
   camera.fov=2*Math.atan(lens)*180/Math.PI;camera.updateProjectionMatrix();
   const d=T.MathUtils.lerp(f.radius*f0,e.radius*f1,u)/lens;
   const delta=Math.atan2(Math.sin(e.theta-f.theta),Math.cos(e.theta-f.theta));
   camera.position.setFromSphericalCoords(d,T.MathUtils.lerp(f.phi,e.phi,u),f.theta+delta*u).add(controls.target);
   if(u>=1)transition=null;
  }
  const moved=controls.update(Math.min(.12,(now-previous)/1000));previous=now;
  return moved||!!transition;
 }
 let shadowPose,shadowKey,shadowWeather;
 function backrest(back){
  rearFade.value=.78*back;
  for(const obj of seat.children){
   if(obj.material.transparent!==(back>0)){obj.material.transparent=back>0;obj.material.needsUpdate=true}
   obj.material.depthWrite=true;
  }
 }
 // Observer views share a pose and shadow map. They use independent framing
 // without changing the main orbit camera or any mounted analysis lens.
 function renderObservers(pose,views,settings,distance,expanded,hazardsOn=false){
  updateSeat(pose.fit);wheel.setSteer(pose.steer,hazardsOn);
  updateGroom?.();updateHandShadows();
  const direct=views[0]?.direct;
  const visible=cabin.group.visible,ratio=renderer.getPixelRatio();
  shadowPose=null;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  renderer.setScissorTest(false);renderer.clear();
  renderer.setScissorTest(true);
  try{
   for(const {camera:eye,controls:{target},surface,pane,viewport,whole,world} of views){
    const d=eye.position.distanceTo(target);
    backrest(T.MathUtils.smoothstep((target.z-eye.position.z)/d,.40,.94));
    cabin.group.visible=visible&&(whole||!!world);
    if(cabin.group.visible){
     // Keep the dashboard repeaters, excluding the exterior lamps
     // that otherwise shine through the transparent cabin.
     cabin.focus(world?1.5:2*d*Math.tan(eye.fov*Math.PI/360)/eye.zoom,target.y);
     cabin.roadAppearance({settings,distance,hazardsOn},!!world);
    }
    // Fit into the shared drawing buffer at the display's pixel ratio.
    const w=surface.clientWidth,h=surface.clientHeight;
    if(!w||!h)continue;
    // Keep the split views on the GPU. Copying and immediately
    // clearing a shared WebGL buffer can leave a blank second frame in WebKit.
    if(direct){
     const x=viewport?.x??pane.offsetLeft,y=surfaceHeight-(viewport?.y??pane.offsetTop)-h;
     renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);
     if(world){
      scene.add(world);
      try{renderer.render(scene,eye)}
      finally{scene.remove(world)}
     }else renderer.render(scene,eye);
     continue;
    }
    const maxWidth=expanded?3840/views.length:1600;
    const scale=Math.min(1,surfaceWidth/w,surfaceHeight/h,maxWidth/(w*ratio));
    const rw=Math.max(1,Math.floor(w*scale)),rh=Math.max(1,Math.floor(h*scale));
    renderer.setViewport(0,0,rw,rh);renderer.setScissor(0,0,rw,rh);
    renderer.clear();renderer.render(scene,eye);
    const cw=Math.round(rw*ratio),ch=Math.round(rh*ratio);
    if(surface.width!==cw||surface.height!==ch){surface.width=cw;surface.height=ch}
    const ctx=surface.getContext('2d');
    ctx.clearRect(0,0,cw,ch);
    ctx.drawImage(canvas,0,canvas.height-ch,cw,ch,0,0,cw,ch);
   }
  }finally{
   cabin.group.visible=visible;
   renderer.setScissorTest(false);
   if(!direct)renderer.clear();
  }
 }
 function render(pose,eyeBox,coverage=null,weather=null){
  if(view==='aerial'&&!coverage&&!eyeBox?.width){
   renderer.setScissorTest(false);renderer.clear();return;
  }
  updateSeat(pose.fit);
  if(eyeMode())eyeView.align(pose,weather?.eyeHeight,view==='ar');
  const span=camera.position.distanceTo(controls.target)*Math.tan(camera.fov*Math.PI/360)*2/camera.zoom;
  cabin.focus(span,controls.target.y);
  cabin.roadAppearance(weather,view==='cockpit');
  wheel.setSteer(pose.steer,weather?.wheelTest||weather?.hazardsOn);
  updateGroom?.();updateHandShadows();
  renderer.setScissorTest(false);renderer.setViewport(left,surfaceHeight-top-height,width,height);renderer.clear();
  renderer.setScissor(left,surfaceHeight-top-height,width,height);renderer.setScissorTest(true);
  const back=T.MathUtils.smoothstep((controls.target.z-camera.position.z)/Math.max(.01,camera.position.distanceTo(controls.target)),.40,.94);
  backrest(back);
  // Always refresh a moving pose, but reuse its map while orbiting a still.
  const nextKey=Number(seat.visible)+2*Number(belt.visible);
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=shadowPose!==pose||shadowKey!==nextKey||shadowWeather!==weather?.settings;
  shadowPose=pose;shadowKey=nextKey;shadowWeather=weather?.settings;
  if(coverage)for(const sensor of coverage.sensors)sensor.volume.visible=coverage.showVolume;
  if(view==='aerial'&&!coverage){
   // The lane drawing sits behind this transparent surface. Keep only the
   // eye camera in the signal panel and in full-resolution captures.
   shadowPose=null;
  }else if(view==='ar'&&!coverage&&weather?.state){
   // First draw the simulated street. Reuse this exact camera and the
   // already posed driver, wheel and lamps for the near (cabin) pass.
   street??=createStreet(scene.environment);
   street.render(renderer,camera,weather.state,weather.distance,weather.settings,windscreen);
   const visible=cabin.group.visible,monitor=camModel.visible;
   cabin.group.visible=camModel.visible=false;
   scene.add(street.dashboard);
   try{renderer.render(scene,camera)}
   finally{
    scene.remove(street.dashboard);
    cabin.group.visible=visible;camModel.visible=monitor;
   }
  }else if(weather?.group){
   // Extend only the main frustum under the floating UI. Keep the original
   // subject scale, projection for picking, and the independent inset feeds.
   renderer.setScissor(0,0,surfaceWidth,surfaceHeight);
   renderer.setViewport(0,0,surfaceWidth,surfaceHeight);
   camera.setViewOffset(width,height,-left,-top,surfaceWidth,surfaceHeight);
   scene.add(weather.group);
   try{renderer.render(scene,camera)}
   finally{scene.remove(weather.group);camera.clearViewOffset()}
  }else renderer.render(scene,camera);
  if(coverage)for(const sensor of coverage.sensors)sensor.volume.visible=false;
  // Each inset gets its own viewport, depth clear and scissor rectangle.
  // All three views use this frame's one pose and shadow pass.
  function selectInset(box){
   const {x,y,width,height}=box,bot=surfaceHeight-y-height;
   renderer.setScissor(x,bot,width,height);renderer.setViewport(x,bot,width,height);
   if(coverage&&weather?.settings?.altitude<0){
    renderer.setClearColor(0x2f455d,1);
    renderer.clear();
    renderer.setClearColor(0x000000,0);
   }else renderer.clear();
  }
  if(coverage){
   // The instrument view shares the posed meshes and shadow map. It must
   // never inherit the cutaway or backrest fade from the observer's orbit.
   const showCabin=cabin.group.visible;
   try{
    cabin.group.visible=false;
    rearFade.value=0;
    coverage.sensors.forEach(({camera},i)=>{
     const rect=eyeBox[i];
     if(!rect?.width||!rect.height)return;
     selectInset(rect);
     if(coverage.lightInset){
      // Alternative sun positions need independent shadows. Never reuse a
      // comparison shadow for the next ordinary viewer render.
      shadowPose=null;
      renderer.shadowMap.needsUpdate=true;
      coverage.lightInset(i,()=>renderer.render(scene,camera));
     }else renderer.render(scene,camera);
     coverage.onFrame?.(i,canvas,renderer.getPixelRatio());
    });
   }finally{
    cabin.group.visible=showCabin;
    rearFade.value=.78*back;
    renderer.setScissorTest(false);
   }
   return;
  }
  if(!eyeBox?.width){renderer.setScissorTest(false);return}
  selectInset(eyeBox);
  eyeCam.aspect=eyeBox.width/eyeBox.height;
  eyeCam.fov=2*Math.atan(.137/(2*.246*eyeCam.aspect))*180/Math.PI;eyeCam.updateProjectionMatrix();
  eyeCam.position.copy(pose.center).addScaledVector(pose.faceDir,.265);eyeCam.quaternion.copy(pose.q);
  exterior.visible=false;renderer.render(scene,eyeCam);exterior.visible=true;
  renderer.setScissorTest(false);
 }
 return {withStudyRig,windscreen,get ar(){return view==='ar'},scene,lights:{hemi,key,soft,rim,fill,bounce},camera,eyeCam,exterior,cabin,seat,camModel,belt,wheel,pedals,driver,controls,render,renderObservers,rigObserver,updateSeat,update,resize,setup,zoom,views,get aerial(){return view==='aerial'}};
}
