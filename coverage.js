import * as T from 'three';
import {assessVisibility} from './visibility.js';
import {icon} from './icons.js';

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
const statusNames={visible:'Visible',blocked:'Blocked',outside:'Outside'};
const inks={visible:'#008477',blocked:'#d67319',outside:'#647180'};
export const sensorFrame={x:925,y:90,width:302,height:302*9/16};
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
function createVolume(){
 const node=new T.Group();node.name='Camera field of view';
 const vertices=[0,0,0,-1,-1,-1,1,-1,-1,1,1,-1,-1,1,-1];
 const shape=indices=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);return g;
 };
 const sides=new T.Mesh(shape([0,1,2,0,2,3,0,3,4,0,4,1]),
  new T.MeshBasicMaterial({color:0x11bcae,transparent:true,side:T.DoubleSide,forceSinglePass:true,opacity:.068,depthWrite:false,toneMapped:false}));
 const edges=new T.LineSegments(shape([0,1,0,2,0,3,0,4,1,2,2,3,3,4,4,1]),
  new T.LineBasicMaterial({color:0x008a80,opacity:.61,transparent:true,depthWrite:false,toneMapped:false}));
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
export function createCoverage(stage,dirty,stopOrbit){
 const camera=new T.PerspectiveCamera(55,16/9,.015,8);
 const volume=createVolume();stage.scene.add(volume);
 const pin=el('cameraPin'),viewer=el('viewer'),setup=el('sensorSetup'),panel=el('coverage');
 const sliders={x:el('sensorX'),y:el('sensorY'),z:el('sensorZ'),fov:el('sensorFov')};
 const inputs=Object.entries(sliders),results=new Map();
 const cfg={};
 let mount,selected='',cone=true,marks=true,lastPose,records=[],drag=null,changed=true;
 const mounts=panel.querySelectorAll('[data-mount]'),aimButtons=panel.querySelectorAll('[data-aim]');
 const source=new T.Vector3();
 function update(){
  camera.position.set(cfg.x/100,cfg.y/100,cfg.z/100);
  source.set(...aims[cfg.aim]);
  camera.lookAt(source);camera.fov=cfg.fov;
  camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  volume.position.copy(camera.position);volume.quaternion.copy(camera.quaternion);
  const length=Math.max(.1,camera.position.distanceTo(source)*1.07);
  const half=Math.tan(T.MathUtils.degToRad(cfg.fov)*.5)*length;
  volume.scale.set(half*camera.aspect,half,length);
  for(const [key,input] of inputs){
   const v=cfg[key];
   const label=key==='fov'?v+'°':key==='x'&&v?Math.abs(v)+' cm '+(v>0?'L':'R'):v+' cm';
   input.value=String(v);input.setAttribute('aria-valuetext',label);
   input.style.setProperty('--fill',(100*(v-input.min)/(input.max-input.min))+'%');
   set(input.nextElementSibling,label);
  }
  for(const b of mounts)b.setAttribute('aria-pressed',String(b.dataset.mount===mount));
  for(const b of aimButtons)b.setAttribute('aria-pressed',String(b.dataset.aim===cfg.aim));
  set(el('lensTag'),cfg.fov+'°');
  el('resetSensor').title='Restore '+presets[mount].name.toLowerCase()+' settings';
  changed=true;dirty();
 }
 function preset(id){
  mount=Object.hasOwn(presets,id)?id:'dashboard';
  Object.assign(cfg,presets[mount]);update();
 }
 for(const b of mounts)b.onclick=()=>preset(b.dataset.mount);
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
 function move(p){
  for(const k of ['x','y','z']){
   const input=sliders[k];cfg[k]=T.MathUtils.clamp(Math.round(p[k]*100),+input.min,+input.max);
  }
  update();
 }
 function onPlane(event){
  const rect=viewer.getBoundingClientRect(),ndc=new T.Vector2(
   2*(event.clientX-rect.left)/rect.width-1,1-2*(event.clientY-rect.top)/rect.height);
  const ray=new T.Raycaster();ray.setFromCamera(ndc,stage.camera);
  return ray.ray.intersectPlane(drag.plane,new T.Vector3());
 }
 pin.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();stopOrbit();pin.setPointerCapture(e.pointerId);
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(stage.camera.getWorldDirection(new T.Vector3()),camera.position);
  drag={plane,id:e.pointerId};
  drag.offset=camera.position.clone().sub(onPlane(e));pin.classList.add('moving');
 };
 pin.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return;
  const p=onPlane(e);if(p)move(p.add(drag.offset));
 };
 pin.onlostpointercapture=()=>{drag=null;pin.classList.remove('moving');dirty()};
 pin.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();stopOrbit();
  const v=new T.Vector3(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'),Number(e.key==='ArrowUp')-Number(e.key==='ArrowDown'),0);
  move(v.applyQuaternion(stage.camera.quaternion).multiplyScalar(e.shiftKey?.05:.01).add(camera.position));
 };
 function annotate(sceneCam,pose,state,scale,output){
  const main=output?.graphics||el('graphics'),feed=output?.irises||el('sensorMarks');
  const w=output?.width||main.clientWidth,h=output?.height||main.clientHeight;
  const fw=output?sensorFrame.width:feed.clientWidth,fh=output?sensorFrame.height:feed.clientHeight;
  if(!w||!h||!fw||!fh)return;
  if(pose!==lastPose||changed){
   records=assessVisibility(camera,pose,state,stage);
   lastPose=pose;changed=false;
  }
  const ctx=clear(main,w,h,scale),mini=clear(feed,fw,fh,scale);
  const mountPixel=projection(camera.position,sceneCam,w,h);
  if(!output){
   pin.hidden=!drag&&(!mountPixel||mountPixel[0]<0||mountPixel[0]>w||mountPixel[1]<0||mountPixel[1]>h);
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
   ctx.fillStyle='#044e51';ctx.strokeStyle='white';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(0,0,15,0,Math.PI*2);ctx.fill();ctx.stroke();
   ctx.translate(-9,-9);ctx.scale(.75,.75);ctx.lineJoin='round';
   ctx.stroke(new Path2D(pin.querySelector('path').getAttribute('d')));
   ctx.restore();
  }
  const r=Math.min(6,Math.max(3.3,Math.min(w/136,h/80)));
  for(const item of records){
   const {key,status,point}=item,isSelected=selected===key;
   const p=projection(point,sceneCam,w,h),q=projection(point,camera,fw,fh);
   const eye=key.endsWith('Eye');
   if(marks&&p)marker(ctx,p,status,r,isSelected,eye);
   if(marks&&q&&(status==='visible'||isSelected))marker(mini,q,status,fw<200?3.1:4.7,isSelected,eye);
   const {b,name}=results.get(key);
   if(!output){
    const label=name+' · '+reason(item);
    if(label!==b.title){b.title=label;b.setAttribute('aria-label',label);b.dataset.status=status;set(b,statusNames[status])}
    b.setAttribute('aria-pressed',String(isSelected));
   }
  }
  if(!output){
   const count=records.filter(r=>r.status==='visible').length;
   set(el('visibleCount'),count+'/6 visible');
   set(el('sensorNote'),highlight?results.get(selected).name+' · '+reason(highlight):'Select a point to trace its sightline.');
  }
 }
 function savePanel({c,label,box,source,scale,irises}){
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
 return {camera,volume,preset,annotate,savePanel,trace,toggleOverlays,get showVolume(){return cone},invalidate(){changed=true}};
}
