import {Group,PerspectiveCamera,Vector3,MathUtils} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {eyeCamera} from './eye-camera.js';
import {observer} from './environment-views.js';
import {preset,FPS} from './environment-study.js';
import {distanceAt} from './environment-clock.js';
import {createOrbitSky} from './orbit-sky.js';
import {createOrbitRoad} from './orbit-road.js';
import {states} from './motion.js';
import {icon} from './icons.js';

const $=id=>document.getElementById(id);
const {clamp,degToRad}=MathUtils;
const v=(...args)=>new Vector3(...args);
const teal='#297d79',gold='#ad8043';
// Schematic bounds around the authored targets, in metres in the cabin.
// The analysis uses the script's zones, never screen-space intersections.
const regions={
 'Road ahead':[.74,.23,0], 'Left mirror':[.197,.12,.36],
 'Right mirror':[.197,.12,-.36], 'Rearview mirror':[.247,.085,-.205],
 'Instruments':[.30,.12,0]
};
function drawOverlay(pane,pose,frame,study,t,options,isDriver,selected){
 const {surface,camera}=pane;
 const w=surface.clientWidth,h=surface.clientHeight;
 const canvas=pane.pane.querySelector('canvas'),s=Math.min(devicePixelRatio,3);
 if(canvas.width!==Math.round(w*s)||canvas.height!==Math.round(h*s)){
  canvas.width=Math.round(w*s);canvas.height=Math.round(h*s);
 }
 const ctx=canvas.getContext('2d');
 ctx.setTransform(s,0,0,s,0,0);
 ctx.clearRect(0,0,w,h);
 const tag=pane.fixTag;
 tag.hidden=true;
 if(!selected||!options.point||!options.strength)delete pane.recenter.dataset.offscreen;
 if(!frame.valid||!options.strength)return;
 // Half strength gives a 37% ray and a 7% amber fill.
 const opacity=options.strength/100*1.6;
 const scale=clamp(Math.min(h/360,w/480),.67,1.28);
 function project(p){
  const q=p.clone().project(camera);
  return {x:(1+q.x)*w/2,y:(1-q.y)*h/2,front:q.z>=-1&&q.z<=1};
 }
 const inView=(p,d=0)=>p.front&&p.x>=d&&p.y>=d&&p.x<=w-d&&p.y<=h-d;
 // A hairline of soft white under the colour keeps the mark legible on
 // both the dashboard and the light sky without using a luminous halo.
 function stroke(color,width,alpha){
  const strength=opacity*alpha;
  ctx.strokeStyle='#fff';ctx.lineWidth=width+1.25;
  ctx.globalAlpha=Math.min(1,strength*.78);ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=width;
  ctx.globalAlpha=Math.min(1,strength);ctx.stroke();
 }
 function ring(p,r,color,alpha,fill=0){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);
  if(fill){ctx.fillStyle=color;ctx.globalAlpha=Math.min(1,opacity*fill);ctx.fill()}
  stroke(color,1.15,alpha);
 }
 ctx.lineJoin=ctx.lineCap='round';
 if(options.mapped&&frame.area&&regions[frame.area]&&inView(project(pose.target))){
  const center=states.find(row=>row[4]===frame.area)[1];
  const [width,height,yaw]=regions[frame.area];
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>project(
   v(x*width/2,y*height/2,0).applyAxisAngle(v(0,1,0),yaw).add(center)));
  if(corners.every(p=>p.front)){
   ctx.beginPath();
   for(const p of corners)ctx.lineTo(p.x,p.y);
   ctx.closePath();ctx.setLineDash([5,4]);stroke(teal,1,.28);ctx.setLineDash([]);
  }
 }
 if(options.trail){
  // Replay from fixed capture times, including after a backward seek.
  // Never connect a path across a blink, closure or camera near plane.
  let previous=null;
  for(let i=0;i<32&&i*.02<=t;i++){
   const past=study.at(t-i*.02);
   if(!past.valid)break;
   const p=project(past.target);
   if(!p.front)break;
   if(previous){
    ctx.beginPath();ctx.moveTo(previous.x,previous.y);ctx.lineTo(p.x,p.y);
    stroke('#577a93',1.25,(1-i/32)*.37);
   }
   previous=p;
  }
 }
 const target=project(pose.target);
 if(!isDriver&&options.ray){
  // Choose the near eye continuously as the observer crosses the face.
  const sight=camera.position.clone().sub(pose.center).normalize();
  const axis=pose.eyes[1].clone().sub(pose.eyes[0]).normalize();
  const origin=pose.eyes[0].clone().lerp(pose.eyes[1],MathUtils.smoothstep(sight.dot(axis),-.16,.16));
  origin.addScaledVector(pose.target.clone().sub(origin).normalize(),.019);
  const a=project(origin);
  if(a.front){
   let end=target;
   if(inView(a,10)&&!inView(target,12)){
    let low=0,high=1;
    for(let i=0;i<13;i++){
     const mid=(low+high)*.5;
     if(inView(project(origin.clone().lerp(pose.target,mid)),12))low=mid;else high=mid;
    }
    end=project(origin.clone().lerp(pose.target,low));
   }
   if(end.front){
    const ang=Math.atan2(end.y-a.y,end.x-a.x);
    const dist=Math.hypot(end.x-a.x,end.y-a.y)-(inView(target,12)?10*scale:0);
    if(dist>15){
     ctx.save();ctx.translate(a.x,a.y);ctx.rotate(ang);ctx.beginPath();
     ctx.moveTo(4,0);ctx.lineTo(dist,0);ctx.moveTo(dist-5,-2.8);
     ctx.lineTo(dist,0);ctx.lineTo(dist-5,2.8);stroke(teal,1.2,.46);ctx.restore();
    }
   }
   if(sight.dot(pose.faceDir)>-.06)ring(a,4*scale,teal,.5);
  }
 }
 if(!inView(target,2)){
  if(selected&&options.point)pane.recenter.dataset.offscreen='Show #'+selected.id;
  return;
 }
 delete pane.recenter.dataset.offscreen;
 if(options.ring&&frame.fixation){
  const elapsed=t-frame.fixation.start;
  const r=(10+7*(1-Math.exp(-elapsed*1.65)))*scale;
  ring(target,r,gold,.46,.085);
  ctx.beginPath();ctx.arc(target.x,target.y,r+2,-Math.PI/2,Math.PI*2*clamp(elapsed/(frame.fixation.end-frame.fixation.start),0,1)-Math.PI/2);
  stroke(gold,1,.58);
 }
 if(options.point){
  ring(target,6.1*scale,teal,.67,.085);
  ring(target,1.55*scale,teal,.78,.8);
  if(selected){
   // Anchor a single number to the actual projected sample in this
   // camera. Keep the centre clear and the leader inside the viewport.
   const left=target.x>w*.58;
   const dx=(left?-1:1)*Math.max(26,32*scale),dy=(target.y<h*.47?1:-1)*Math.max(22,30*scale);
   const x=clamp(target.x+dx,18,w-18);
   let y=clamp(target.y+dy,13,h-13);
   if(!isDriver){
    const face=project(pose.center);
    if(Math.abs(x-face.x)<42&&Math.abs(y-face.y)<30)y=clamp(target.y-dy,13,h-13);
   }
   const length=Math.hypot(x-target.x,y-target.y);
   const a=10*scale/length;
   ctx.beginPath();
   ctx.moveTo(target.x+(x-target.x)*a,target.y+(y-target.y)*a);
   ctx.lineTo(x,y);stroke(teal,1.2,.88);
   ring(target,3.8*scale,teal,1,.4);
   tag.textContent='#'+selected.id;
   tag.style.left=x+'px';tag.style.top=y+'px';
   tag.style.opacity=Math.min(1,opacity*1.2);
   tag.hidden=false;
  }
 }
}

// A second OrbitControls instance looks around from the eye midpoint. The
// rotation stays relative to the head, independent of the observer's orbit.
function cockpit(host,redraw){
 const pane=document.createElement('div');
 pane.className='enPane';
 pane.innerHTML='<div id="gzDriver" tabindex="0" role="region" aria-label="Driver’s eye · drag or use arrow keys to look around"></div><canvas class="enOverlay" aria-hidden="true"></canvas>';
 host.append(pane);
 const surface=$('gzDriver'),camera=new PerspectiveCamera(65,1,.122,25);
 const controls=new OrbitControls(camera,surface);
 controls.enablePan=false;
 const eye=eyeCamera(camera,controls);
 eye.enter();
 function reset(){
  camera.position.set(0,1.115,-.02);
  camera.userData.lastLook=[0,0];
  const pitch=degToRad(-17);
  controls.target.copy(camera.position).add(v(0,Math.sin(pitch),Math.cos(pitch)));
  controls.update();redraw();
 }
 const steps={ArrowLeft:[.1,0],ArrowRight:[-.1,0],ArrowUp:[0,.09],ArrowDown:[0,-.09]};
 surface.onkeydown=e=>{
  if(e.key==='Home')reset();
  else if(Object.hasOwn(steps,e.key)){
   const [dx,dy]=steps[e.key],dir=controls.target.clone().sub(camera.position);
   const yaw=Math.atan2(dir.x,dir.z)+dx,tilt=Math.asin(dir.y/dir.length())+dy;
   controls.target.copy(camera.position).addScaledVector(v(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt)),dir.length());
   controls.update();redraw();
  }else return;
  e.stopPropagation();e.preventDefault();
 };
 surface.ondblclick=reset;
 controls.addEventListener('change',redraw);
 reset();
 return {pane,camera,surface,controls,direct:true,reset,fitView(pose){
  camera.aspect=surface.clientWidth/Math.max(1,surface.clientHeight);
  // Keep the rearview mirror in frame on a narrow phone. Zoom is applied
  // after the eye transform, preserving the user's relative pinch distance.
  camera.zoom=clamp(camera.aspect*1.35,.72,1);
  eye.align(pose);
 }};
}

export function createGazeScene(stage,study,redraw){
 const host=$('gzStage'),canvas=$('webgl');
 const driver=cockpit(host,redraw);
 const outside=observer({id:'Upper',title:'Observer',surfaceId:'gzObserver',
  dir:[-1,.105,.52],center:[0,.91,.31],span:.97,fit:1.83,fov:22},host,redraw);
 outside.whole=true;
 const views=[driver,outside];
 for(const p of views){
  const label=p===driver?'Driver’s eye':'Observer';
  const badge=document.createElement('div');
  badge.className='gzBadge';
  badge.innerHTML=icon(p===driver?'eye':'cube')+label;
  const reset=document.createElement('button');
  reset.innerHTML=icon('reset');reset.className='gzRecenter';
  reset.title=p===driver?'Recenter driver’s eye':'Reset observer view';
  reset.setAttribute('aria-label',reset.title);
  reset.onclick=p.reset;
  p.recenter=reset;
  p.fixTag=document.createElement('span');
  p.fixTag.className='gzFixTag';
  p.fixTag.hidden=true;
  p.fixTag.setAttribute('aria-hidden','true');
  p.pane.append(badge,reset,p.fixTag);
 }
 const sky=createOrbitSky(),road=createOrbitRoad(),world=new Group();
 const settings={...preset('Day'),cloud:14};
 world.add(sky.group,road.group);
 // Complete the illustrative passenger side beyond the normal cutaway
 // only in the study. Keep the existing mirror target at x = -1.254 m.
 const passenger=new Group();
 for(const part of stage.cabin.group.children){
  if(!/^(Roof,|Driver door|Left mirror|Cowl and dashboard)/.test(part.name))continue;
  const other=part.clone();
  const isMirror=part.name.startsWith('Left mirror');
  if(part.name.startsWith('Cowl and dashboard')){
   other.geometry=part.geometry.clone();
   other.geometry.setDrawRange(0,stage.cabin.dashPanel[part.isMesh?'surface':'outline']);
  }
  other.scale.x=isMirror?-1:-.75;
  other.position.x=isMirror?-.7:-.465*1.75;
  passenger.add(other);
 }
 driver.world=world;
 const monitor=new ResizeObserver(redraw);
 let saved;
 function enter(){
  saved={parent:canvas.parentNode,next:canvas.nextSibling,seat:stage.seat.visible,belt:stage.belt.visible,
   camera:stage.camModel.visible,opacity:+$('opacity').value/100};
  host.prepend(canvas);
  stage.seat.visible=stage.belt.visible=true;stage.camModel.visible=false;
  stage.cabin.group.add(passenger);
  stage.cabin.setOpacity(.42);
  monitor.observe(host);
  for(const view of views)monitor.observe(view.surface);
  redraw();
 }
 function exit(){
  if(!saved)return;
  monitor.disconnect();
  saved.parent.insertBefore(canvas,saved.next);
  stage.seat.visible=saved.seat;stage.belt.visible=saved.belt;stage.camModel.visible=saved.camera;
  stage.cabin.group.remove(passenger);
  stage.cabin.setOpacity(saved.opacity);
  stage.resize({capture:true});
  saved=null;
 }
 function draw(state,frame,options,selected){
  const w=host.clientWidth,h=host.clientHeight;
  if(!w||!h)return;
  // Share one GPU surface and one pose. Only the buffer changes size, so
  // the primary camera's framing survives a round-trip through the lab.
  stage.resize({w,h,capture:true,scale:Math.min(devicePixelRatio,3,3840/w)});
  const pose=stage.driver.pose(state);
  stage.pedals.setPose(state);
  // Never fit a camera to a folded zero-sized viewport. Its orbit and
  // inspection zoom must survive while the other view is in focus.
  const visible=views.filter(p=>p.surface.clientWidth&&p.surface.clientHeight);
  if(!visible.length)return;
  if(visible.includes(driver))driver.fitView(pose);
  if(visible.includes(outside))outside.fitView();
  const distance=distanceAt(state.t*FPS);
  sky.update(settings,state.t,0);
  road.update(settings,state.t,distance,driver.camera,state.speed,0);
  stage.renderObservers(pose,visible,settings,distance,true);
  for(const p of visible)drawOverlay(p,pose,frame,study,state.t,options,p===driver,selected);
  host.classList.toggle('gzClosed',!!frame.closure);
  if(frame.closure)host.style.setProperty('--lid',MathUtils.smoothstep(state.closure,.2,.9));
  host.dataset.time=String(state.t);
 }
 return {enter,exit,draw,reset(){for(const view of views)view.reset()}};
}
