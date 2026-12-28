import * as T from 'three';
import {assessVisibility,assessPair} from './visibility.js';
import {icon} from './icons.js';
import {gripName} from './grip.js';

const el=id=>document.getElementById(id);
const set=(node,value)=>{if(node.textContent!==value)node.textContent=value};
export const presets={
 dashboard:{name:'Dashboard',x:0,y:98,z:68,fov:55,aim:'face'},
 mirror:{name:'Rearview mirror',x:-32,y:120,z:50,fov:90,aim:'wheel'},
 pillar:{name:'Side pillar',x:36,y:116,z:64,fov:76,aim:'wheel'},
 footwell:{name:'Footwell',x:0,y:51,z:60,fov:62,aim:'feet'}
};
// Fixed points in vehicle space. They never follow a moving body part.
export const aims={face:[0,.986,0],wheel:[0,.88,.22],feet:[0,.166,.737]};
const groups=[['Eyes','eye','leftEye','rightEye'],['Hands','hand','leftHand','rightHand'],['Feet','pedal','leftFoot','rightFoot']];
const statusNames={visible:'Visible',blocked:'Blocked',outside:'Outside',invalid:'Invalid',unknown:'Unknown'};
const inks={visible:'#008477',blocked:'#d67319',outside:'#647180',invalid:'#b64461',unknown:'#766ca4'};
export const pairPresets=[
 {x:-1.5,y:110,z:71.5,fov:78,target:aims.wheel},
 {x:0,y:53,z:55,fov:63,target:aims.feet}
];
const sensorFrame={x:925,y:90,width:302,height:302*9/16};
const pairFrames=[sensorFrame,{...sensorFrame,y:400}];
const lensColors=['#045d5e','#375e91'];
function reason(r){
 return r.status==='blocked'?'Blocked by '+r.reason.toLowerCase():r.reason;
}
function projection(p,c,w,h){
 const n=p.clone().project(c);
 return n.z<-1||n.z>1?null:[(n.x+1)*w/2,(1-n.y)*h/2];
}
function clear(c,w,h,s){
 if(c.width!==Math.round(w*s)||c.height!==Math.round(h*s)){
  c.width=Math.round(w*s);c.height=Math.round(h*s);
 }
 const g=c.getContext('2d');g.setTransform(s,0,0,s,0,0);g.clearRect(0,0,w,h);
 return g;
}
// The volume uses the camera's true vertical FOV and aspect. Its cap is a
// reference plane at the aim depth, never a limit on the visibility test.
function createVolume(lower){
 const node=new T.Group();node.name='Camera field of view';
 const vertices=[0,0,0,-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1];
 const shape=indices=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);return g;
 };
 const sides=new T.Mesh(shape([0,1,2,0,2,3,0,3,4,0,4,1]),
  new T.MeshBasicMaterial({color:lower?0x5295dd:0x11bcae,transparent:true,side:T.DoubleSide,forceSinglePass:true,opacity:.068,depthWrite:false,toneMapped:false}));
 const edges=new T.LineSegments(shape([0,1,0,2,0,3,0,4,1,2,2,3,3,4,4,1]),
  new T.LineBasicMaterial({color:lower?0x3467a6:0x008a80,opacity:.61,transparent:true,depthWrite:false,toneMapped:false}));
 sides.renderOrder=15;edges.renderOrder=16;node.add(sides,edges);node.visible=false;
 return node;
}
function marker(ctx,p,status,r,selected,eye=false){
 ctx.save();ctx.translate(...p);
 if(eye)r=Math.max(1.8,r*.64);
 const color=inks[status];ctx.lineWidth=1.45;
 if(selected){
  ctx.strokeStyle='#ffffff';ctx.beginPath();ctx.arc(0,0,r+3,0,Math.PI*2);ctx.stroke();
  ctx.lineWidth=1.8;ctx.strokeStyle=color;ctx.beginPath();ctx.arc(0,0,r+4.5,0,Math.PI*2);ctx.stroke();
 }
 ctx.beginPath();ctx.lineJoin='round';
 if(status==='blocked'){
  ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0);ctx.closePath();
 }else ctx.arc(0,0,r,0,Math.PI*2);
 if(eye||status==='outside'){
  ctx.strokeStyle='#ffffffed';ctx.lineWidth=eye?2.6:3.3;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=eye?1.35:1.7;ctx.stroke();
 }else{
  ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#fff';ctx.stroke();
 }
 ctx.restore();
}
// Keep the centre of the eye clear, including at phone sizes.
function eyeTick(ctx,p,side,width){
 const angle=side<0?Math.PI:0;
 ctx.save();ctx.beginPath();
 ctx.arc(...p,Math.max(2.6,width*.011),angle-.89,angle+.89);
 ctx.lineCap='round';ctx.lineWidth=2.6;ctx.strokeStyle='#ffffffe0';ctx.stroke();
 ctx.lineWidth=1.3;ctx.strokeStyle=inks.visible;ctx.stroke();ctx.restore();
}
// Project the moving tread corners, including the part hidden by the shoe.
function pedalCorners(ctx,camera,fw,fh,pads,foot){
 const contact=pads[foot];
 if(!contact)return;
 const {pad,w,h}=contact;
 const project=(x,y)=>projection(new T.Vector3(x*w,y*h,0).applyMatrix4(pad.matrixWorld),camera,fw,fh);
 ctx.save();ctx.beginPath();ctx.lineJoin='round';ctx.lineCap='round';
 for(const i of [-1,1])for(const j of [-1,1]){
  const a=project(.29*i,.5*j),b=project(.5*i,.5*j),c=project(.5*i,.29*j);
  if(a&&b&&c){ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c)}
 }
 ctx.strokeStyle='#ffffffdb';ctx.lineWidth=fw<200?2.4:3.5;ctx.stroke();
 ctx.strokeStyle=foot==='Brake'?'#de6820':'#008679';ctx.lineWidth=fw<200?1.25:2;ctx.stroke();
 ctx.restore();
}
export function aimLens({camera,volume,cfg}){
 const target=new T.Vector3(...(cfg.target||aims[cfg.aim]));
 camera.position.set(cfg.x/100,cfg.y/100,cfg.z/100);
 camera.lookAt(target);camera.fov=cfg.fov;
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 if(!volume)return;
 volume.position.copy(camera.position);volume.quaternion.copy(camera.quaternion);
 const length=Math.max(.1,camera.position.distanceTo(target)*1.07);
 const half=Math.tan(T.MathUtils.degToRad(cfg.fov)*.5)*length;
 volume.scale.set(half*camera.aspect,half,length);
}
export function createCoverage(stage,dirty,stopOrbit,layout){
 const viewer=el('viewer'),setup=el('sensorSetup'),panel=el('coverage');
 const sliders={x:el('sensorX'),y:el('sensorY'),z:el('sensorZ'),fov:el('sensorFov')};
 const inputs=Object.entries(sliders),results=new Map();
 for(const key of ['x','y','z'])sliders[key].step='0.5';
 const pair=['cameraPin','lowerPin'].map((id,index)=>{
  const camera=new T.PerspectiveCamera(55,16/9,.015,8);
  const volume=createVolume(index===1);stage.scene.add(volume);
  return {camera,volume,pin:el(id),cfg:{},points:[]};
 });
 const single=[pair[0]],soloFeed=[el('sensorMarks')],pairFeeds=[el('upperMarks'),el('lowerMarks')];
 const cfg=pair[0].cfg,pin=pair[0].pin;
 let mount,selected='',cone=true,marks=true,lastPose,drag=null,changed=true,dual=false;
 const mounts=panel.querySelectorAll('[data-mount]'),aimButtons=panel.querySelectorAll('[data-aim]');
 function update(){
  (dual?pair:single).forEach(aimLens);
  changed=true;dirty();
  if(dual)return;
  for(const [key,input] of inputs){
   const v=cfg[key];
   const label=key==='fov'?v+'°':key==='x'&&v?Math.abs(v)+' cm '+(v>0?'L':'R'):v+' cm';
   input.value=String(v);input.setAttribute('aria-valuetext',label);
   input.style.setProperty('--fill',(100*(v-input.min)/(input.max-input.min))+'%');
   set(input.nextElementSibling,label);
  }
  for(const b of aimButtons)b.setAttribute('aria-pressed',String(b.dataset.aim===cfg.aim));
  set(el('lensTag'),cfg.fov+'°');
  el('resetSensor').title='Restore '+presets[mount].name.toLowerCase()+' settings';
 }
 function preset(id){
  if(dual||id==='dual')selected='';
  dual=id==='dual';
  if(!dual)expand(false);
  mount=(dual||Object.hasOwn(presets,id))?id:'dashboard';
  panel.classList.toggle('dual',dual);
  pin.classList.toggle('paired',dual);
  pin.title=dual?'Drag to move camera A':'Drag to move the camera';
  pin.setAttribute('aria-label',dual?'Move camera A, eyes and hands. Drag or use arrow keys.':'Move camera. Drag or use arrow keys.');
  if(dual){
   pair.forEach((lens,i)=>Object.assign(lens.cfg,pairPresets[i]));
  }else{
   pair[1].pin.hidden=true;
   delete cfg.target;
   Object.assign(cfg,presets[mount]);
  }
  for(const b of mounts)b.setAttribute('aria-pressed',String(b.dataset.mount===mount));
  update();layout();
 }
 for(const b of mounts)b.onclick=()=>preset(b.dataset.mount);
 el('resetPair').onclick=()=>preset('dual');
 function expand(on){
  if(on===panel.classList.contains('enlarged'))return;
  panel.classList.toggle('enlarged',on);
  const button=el('expandPair');
  button.title=on?'Back to 3D':'Enlarge both cameras';
  button.setAttribute('aria-label',button.title);button.setAttribute('aria-expanded',String(on));
  button.querySelector('i').innerHTML=icon(on?'shrink':'full');
  layout();
 }
 el('expandPair').onclick=()=>expand(!panel.classList.contains('enlarged'));
 for(const b of aimButtons)b.onclick=()=>{cfg.aim=b.dataset.aim;update()};
 for(const [key,input] of inputs)input.oninput=()=>{cfg[key]=Number(input.value);update()};
 el('resetSensor').onclick=()=>{selected='';preset(mount)};
 el('tuneSensor').onclick=()=>{
  const on=panel.classList.toggle('tuning');
  el('tuneSensor').setAttribute('aria-expanded',String(on));
  if(on)setup.scrollTop=0;
  dirty();
 };
 el('coneToggle').onclick=()=>{cone=!cone;el('coneToggle').setAttribute('aria-pressed',String(cone));dirty()};
 el('pointsToggle').onclick=()=>{marks=!marks;el('pointsToggle').setAttribute('aria-pressed',String(marks));if(!marks)selected='';dirty()};
 for(const [label,key,...keys] of groups){
  const row=document.createElement('div');row.className='covRow';
  row.innerHTML='<span>'+icon(key)+label+'</span>';
  keys.forEach((k,index)=>{
   const b=document.createElement('button'),name=(index?'Right ':'Left ')+key;
   b.type='button';b.dataset.landmark=k;b.setAttribute('aria-pressed','false');
   b.onclick=()=>{
    selected=selected===k?'':k;
    if(!marks)el('pointsToggle').click();
    dirty();
   };
   row.append(b);results.set(k,{b,name:name.replace('pedal','instep').replace('hand','palm')});
  });
  el('landmarkRows').append(row);
 }
 function move(lens,p){
  for(const k of ['x','y','z']){
   const input=sliders[k],step=dual ? .5 : 1;
   lens.cfg[k]=T.MathUtils.clamp(Math.round(p[k]*100/step)*step,+input.min,+input.max);
  }
  update();
 }
 function onPlane(event){
  const rect=viewer.getBoundingClientRect(),ndc=new T.Vector2(
   2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
  const ray=new T.Raycaster();ray.setFromCamera(ndc,stage.camera);
  return ray.ray.intersectPlane(drag.plane,new T.Vector3());
 }
 for(const lens of pair){
  const {camera,pin}=lens;
  pin.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||drag)return;
   e.preventDefault();stopOrbit();pin.setPointerCapture(e.pointerId);
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(stage.camera.getWorldDirection(new T.Vector3()),camera.position);
   drag={plane,id:e.pointerId,lens};
   drag.offset=camera.position.clone().sub(onPlane(e));pin.classList.add('moving');
  };
  pin.onpointermove=e=>{
   if(e.pointerId!==drag?.id)return;
   const p=onPlane(e);if(p)move(lens,p.add(drag.offset));
  };
  pin.onlostpointercapture=()=>{drag=null;pin.classList.remove('moving');dirty()};
  pin.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();stopOrbit();
   const v=new T.Vector3(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown'),0);
   move(lens,v.applyQuaternion(stage.camera.quaternion).multiplyScalar(e.shiftKey?.05:.01).add(camera.position));
  };
 }
 let lastOccluder;
 function annotate(sceneCam,pose,state,scale,output,occluder=null){
  const main=output?.graphics||el('graphics');
  const w=output?.width||main.clientWidth,h=output?.height||main.clientHeight;
  if(!w||!h)return;
  const ctx=clear(main,w,h,scale);
  const feeds=output?[output.irises,output.lower]:dual?pairFeeds:soloFeed;
  if(pose!==lastPose||changed||lastOccluder!==occluder){
   if(dual)[pair[0].points,pair[1].points]=assessPair(pair[0].camera,pair[1].camera,pose,stage);
   else pair[0].points=assessVisibility(pair[0].camera,pose,state,stage);
   if(occluder)for(const lens of (dual?pair:single))lens.points=occluder.inspect(lens.points,lens,true);
   lastOccluder=occluder;
  }
  for(const [index,lens] of (dual?pair:single).entries()){
   const feed=feeds[index],fw=output?sensorFrame.width:feed.clientWidth,fh=output?sensorFrame.height:feed.clientHeight;
   if(fw&&fh){
    const mini=clear(feed,fw,fh,scale);
    if(index===1&&marks)pedalCorners(mini,lens.camera,fw,fh,stage.pedals.pads,state.feet.right.state);
    drawLens(lens,index,ctx,mini,sceneCam,w,h,fw,fh,output);
   }
  }
  lastPose=pose;changed=false;
  if(dual&&!output){
   for(const [id,value] of Object.entries(pairValues(state)))set(el(id),value);
  }
 }
 function drawLens(lens,index,ctx,mini,sceneCam,w,h,fw,fh,output){
  const {pin,points:records,camera}=lens;
  const mountPixel=projection(camera.position,sceneCam,w,h);
  if(!output){
   pin.hidden=drag?.lens!==lens&&(!mountPixel||mountPixel[0]<0||mountPixel[0]>w||mountPixel[1]<0||mountPixel[1]>h);
   if(!pin.hidden&&mountPixel){
    pin.style.left=viewer.offsetLeft+mountPixel[0]+'px';pin.style.top=viewer.offsetTop+mountPixel[1]+'px';
   }
  }
  const highlight=records.find(r=>r.key===selected);
  const active=highlight&&projection(highlight.point,sceneCam,w,h);
  if(active&&mountPixel){
   ctx.beginPath();ctx.moveTo(...mountPixel);ctx.lineTo(...active);
   ctx.strokeStyle='#ffffffd1';ctx.lineWidth=3.6;ctx.stroke();
   ctx.strokeStyle=inks[highlight.status];ctx.lineWidth=2;
   if(highlight.status!=='visible')ctx.setLineDash([5,4]);
   ctx.stroke();ctx.setLineDash([]);
  }
  if(output&&mountPixel){
   ctx.save();ctx.translate(...mountPixel);
   ctx.fillStyle=dual?lensColors[index]:'#044e51';ctx.strokeStyle='white';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(0,0,15,0,Math.PI*2);ctx.fill();ctx.stroke();
   if(dual){
    ctx.fillStyle='white';ctx.font='650 16px Roboto, sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(index?'B':'A',0,0);
   }else{
    ctx.translate(-9,-9);ctx.scale(.75,.75);ctx.lineJoin='round';
    ctx.stroke(new Path2D(pin.querySelector('path').getAttribute('d')));
   }
   ctx.restore();
  }
  const r=Math.min(6,Math.max(3.3,Math.min(w/136,h/80)));
  for(const item of records){
   const {key,status,point}=item,isSelected=selected===key;
   const p=projection(point,sceneCam,w,h),q=projection(point,camera,fw,fh);
   const eye=key.endsWith('Eye');
   if(marks&&p)marker(ctx,p,status,r,isSelected,eye);
   if(marks&&q&&(status==='visible'||isSelected||(dual&&status==='blocked'))){
    if(dual&&eye&&status==='visible'&&!isSelected)eyeTick(mini,q,key==='leftEye'?1:-1,fw);
    else marker(mini,q,status,fw<200?3.1:4.7,isSelected,eye);
   }
   const {b,name}=results.get(key);
   if(!output&&!dual){
    const label=name+' · '+reason(item);
    if(label!==b.title){b.title=label;b.setAttribute('aria-label',label);b.dataset.status=status;set(b,statusNames[status])}
    b.setAttribute('aria-pressed',String(isSelected));
   }
  }
  if(!output){
   const count=records.filter(r=>r.status==='visible').length;
   const counter=el(dual?(index?'lowerCount':'upperCount'):'visibleCount');
   set(counter,count+'/'+records.length+(dual?'':' visible'));
   if(dual){
    counter.classList.toggle('partial',count<records.length);
    const title=records.map(item=>results.get(item.key).name+' · '+reason(item)).join('\n');
    if(counter.title!==title)counter.title=title;
   }else set(el('sensorNote'),highlight?results.get(selected).name+' · '+reason(highlight):'Select a point to trace its sightline.');
  }
 }
 function pairValues(s){
  return {dualGaze:s.zone,dualEyes:s.eyeState,dualGrip:gripName(s),dualFoot:s.feet.right.state,
   dualGas:Math.round(s.throttle*100)+'%',dualBrake:s.emergency&&!s.speed?'Hold':Math.round(s.brake*100)+'%'};
 }
 function savePair({c,label,box,source,scale,irises,lower,state}){
  const values=pairValues(state);
  const readings=[
   [['Gaze',values.dualGaze],['Eyes',values.dualEyes],['Hands',values.dualGrip]],
   [['Right foot',values.dualFoot],['Accelerator',values.dualGas],['Brake',values.dualBrake]]
  ];
  for(const [i,{x,y,width,height}] of pairFrames.entries()){
   const ink=lensColors[i],points=pair[i].points;
   box(x,y-40,26,26,13,ink);
   label(i?'B':'A',x+13,y-27,16,'white',650,'center');
   label(i?'Feet & pedals':'Eyes & hands',x+36,y-27,21,'#122e40',660);
   label(points.filter(p=>p.status==='visible').length+'/'+points.length+' visible',x+width,y-27,15,ink,580,'right');
   c.save();box(x,y,width,height,10,'#e7ebee');c.clip();
   c.drawImage(source,x*scale,y*scale,width*scale,height*scale,x,y,width,height);
   c.drawImage(i?lower:irises,x,y,width,height);c.restore();
   for(const [k,[name,value]] of readings[i].entries()){
    const top=y+height+23+k*28;
    label(name,x,top,16,'#456173',470);
    label(value,x+width,top,17,'#142c3c',620,'right');
   }
  }
  box(925,352,302,1,0,'#d5e1e7');
  label('Dual camera coverage',41,684,18,'#122e40',650);
  label('Simulated visibility',255,684,17,'#456173',480);
 }
 function savePanel(options){
  if(dual)return savePair(options);
  const {c,label,box,source,scale,irises}=options,records=pair[0].points;
  const {x,y,width,height}=sensorFrame;
  const symbol=(x,y,status)=>{
   c.save();c.beginPath();c.strokeStyle=c.fillStyle=inks[status];c.lineWidth=1.8;
   if(status==='blocked'){c.translate(x,y);c.rotate(Math.PI/4);c.roundRect(-4.4,-4.4,8.8,8.8,1)}
   else c.arc(x,y,5,0,Math.PI*2);
   if(status==='outside')c.stroke();else c.fill();
   c.restore();
  };
  label('Camera coverage',x,59,25,'#122e40',670);
  c.save();box(x,y,width,height,10,'#e7ebee');c.clip();
  c.drawImage(source,x*scale,y*scale,width*scale,height*scale,x,y,width,height);
  c.drawImage(irises,x,y,width,height);c.restore();
  label(cfg.name,x,293,21,'#122e40',640);label(cfg.fov+'° vertical',x+width,293,17,'#456173',520,'right');
  for(const [i,item] of records.entries()){
   const yy=336+i*39;
   if(item.key===selected)box(x-7,yy-17,width+14,34,6,inks[item.status]+'13');
   symbol(x+6,yy,item.status);
   label(results.get(item.key).name,x+21,yy,17,'#233c4b');
   const value=item.status==='blocked'?'Blocked · '+item.reason.replace('Steering wheel','Wheel'):statusNames[item.status];
   label(value,x+width,yy,17,inks[item.status],600,'right');
  }
  box(x,561,width,1,0,'#dbe4e8');
  label('Height '+cfg.y+' cm   ·   Forward '+cfg.z+' cm',x,590,16,'#456173');
  label('Offset '+el('sensorX').nextElementSibling.textContent+'   ·   Aim '+cfg.aim,x,618,16,'#456173');
  label('Estimated visibility in the 3D model',x,659,15,'#456173');
  for(const [i,k] of ['visible','blocked','outside'].entries()){
   symbol(44+i*130,684,k);label(statusNames[k],59+i*130,684,17,'#122e40');
  }
 }
 function toggleOverlays(){
  const show=!(cone||marks);
  if(show!==cone)el('coneToggle').click();
  if(show!==marks)el('pointsToggle').click();
 }
 preset('dashboard');
 function trace(key){
  if(results.has(key)&&selected!==key)results.get(key).b.click();
 }
 return {preset,annotate,savePanel,trace,toggleOverlays,expand,
  loadLens(config){
   preset('dashboard');
   Object.assign(cfg,config);
   update();
  },
  get expanded(){return panel.classList.contains('enlarged')},
  get sensors(){return dual?pair:single},
  get feeds(){return dual?pairFeeds:soloFeed},
  get captureBoxes(){return dual?pairFrames:[sensorFrame]},
  get showVolume(){return cone},
  invalidate(){changed=true}
 };
}
