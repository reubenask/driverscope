import {MathUtils,PerspectiveCamera,Vector3} from 'three';
import {observer} from './environment-views.js';
import {drawRoad} from './environment-road.js';
import {preset} from './environment-study.js';
import {conditionLabel,conditions} from './environment-weather.js';
import {icon} from './icons.js';

// Each observer owns its own camera and OrbitControls. The simulator still
// advances once per frame, even when both lower panels are moving.
const cameras=[
 {id:'Upper',surfaceId:'phoneUpper',title:'Upper body',view:'torso',dir:[-.89,.17,.75],
  center:[0,.838,.15],span:1,fit:1.05,fov:28,spin:'upperSpin'},
 {id:'Feet',surfaceId:'phoneFeet',title:'Feet and pedals',view:'pedals',dir:[-.93,.77,-.32],
  center:[-.055,.057,.686],span:.70,fit:1.14,fov:27,spin:'feetSpin'}
];

function roadAhead(host,invalidate,closeMenus){
 const road=host.querySelector('#phoneRoad'),weather=host.querySelector('#phoneWeather');
 const surface=host.querySelector('#phoneCockpit'),toggle=host.querySelector('#phonePerspective');
 const camera=new PerspectiveCamera(56,1,.122,25),target=new Vector3();
 const eye={camera,controls:{target},surface,pane:surface.parentElement,direct:true};
 let driverView=true;
 toggle.onclick=()=>{
  closeMenus();
  driverView=!driverView;
  toggle.setAttribute('aria-pressed',String(driverView));
  toggle.title=driverView?'Switch to road only':'Switch to driver’s eye';
  toggle.querySelector('span').textContent=driverView?'Driver’s eye':'Road only';
  toggle.querySelector('i').innerHTML=icon(driverView?'eye':'road');
  invalidate();
 };
 // Studio has no outdoor recording. Supply a daylight illustration only
 // for the strip, keeping the existing studio light rig on the driver.
 const daylight={...preset('Day'),cloud:0};
 let lastFrame;
 return (pose,state,{settings,distance,drift,outdoors})=>{
  const sky=settings??daylight;
  const name=state.driveWeather??conditionLabel(sky);
  const label=sky.period+' · '+name;
  if(weather.textContent!==label){
   weather.textContent=label;
   const symbol=name!=='Clear'&&conditions.includes(name)?'wx'+name:'sky'+sky.period;
   weather.previousElementSibling.innerHTML=icon(symbol);
  }
  // Swap the visible surface on the render frame so a tap cannot expose
  // a blank or stale panorama before the new camera has drawn.
  if(road.hidden!==driverView){surface.hidden=!driverView;road.hidden=driverView}
  if(driverView){
   // Follow the same eye midpoint and head orientation as the single
   // cockpit view. A shallower tilt keeps the horizon and rim in frame.
   const dir=pose.faceDir,yaw=Math.atan2(dir.x,dir.z);
   const pitch=Math.asin(MathUtils.clamp(dir.y,-1,1))-MathUtils.degToRad(15);
   camera.position.copy(pose.center);
   target.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).add(pose.center);
   camera.aspect=surface.clientWidth/Math.max(1,surface.clientHeight);
   camera.updateProjectionMatrix();camera.lookAt(target);camera.updateMatrixWorld();
   eye.world=outdoors(camera,sky);
   return eye;
  }
  const w=road.clientWidth,h=road.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(devicePixelRatio,3,2880/w);
  const width=Math.round(w*scale),height=Math.round(h*scale);
  // An orbit or pinch on a paused pose does not advance the panorama.
  const key=[state.t,distance,drift,state.lane?.offset,state.lane?.heading,sky.period,sky.azimuth,sky.altitude,sky.rain,sky.snow,sky.wind,sky.fog,sky.cloud,sky.lamps,sky.glare].join('/');
  if(lastFrame===key&&road.width===width&&road.height===height)return;
  if(road.width!==width)road.width=width;
  if(road.height!==height)road.height=height;
  drawRoad(road,sky,state.t,distance,drift,state.lane);
  lastFrame=key;
 };
}

// One divider sets the top share. The grid splits the remaining area
// equally, without changing either OrbitControls target or zoom.
function splitDivider(host,invalidate,closeMenus){
 const bar=host.querySelector('#splitDivider'),main=host.parentElement;
 const portrait=matchMedia('(max-aspect-ratio:4/5)');
 const choices=new Map();
 let stacked,height,value,min,max,drag,lastTap;
 const initial=()=>stacked?38:45;
 function cancel(){
  const id=drag?.id;
  drag=lastTap=null;
  delete bar.dataset.dragging;
  if(id!=null&&bar.hasPointerCapture(id))bar.releasePointerCapture(id);
 }
 function change(next){
  const size=MathUtils.clamp(next,min,max);
  if(value===size)return;
  value=size;
  choices.set(stacked,size);
  invalidate();
 }
 function fit(){
  const h=host.clientHeight;
  if(!h)return;
  if(height!==h||stacked!==portrait.matches){
   cancel();
   height=h;stacked=portrait.matches;
   // Leave space for the mode picker, speed and road controls above,
   // and the alert, camera gestures and playback controls below.
   min=Math.min(initial(),Math.max(stacked?25:30,Math.ceil(100*(stacked?145:116)/h)));
   max=Math.max(initial(),Math.min(stacked?58:64,Math.floor(100*(1-(stacked?328:148)/h))));
   value=MathUtils.clamp(choices.get(stacked)??initial(),min,max);
   bar.setAttribute('aria-valuemin',min);
   bar.setAttribute('aria-valuemax',max);
  }
  // Apply the layout on the same animation frame as the WebGL viewports.
  const pixels=Math.round(h*value/100)+'px';
  if(main.style.getPropertyValue('--road-height')!==pixels){
   main.style.setProperty('--road-height',pixels);
   bar.setAttribute('aria-valuenow',Math.round(value));
   bar.setAttribute('aria-valuetext',Math.round(value)+'% of the screen');
  }
 }
 bar.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||drag||!height)return;
  closeMenus();
  bar.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:value,span:host.getBoundingClientRect().height};
  bar.dataset.dragging='';
 };
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(e.clientX-drag.x,dy)<4)return;
  drag.moved=true;
  lastTap=null;
  change(drag.start+100*dy/drag.span);
 }
 bar.onpointermove=move;
 bar.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  move(e);
  if(!drag.moved){
   if(lastTap&&e.timeStamp-lastTap.time<380&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<26){
    change(initial());lastTap=null;
   }else lastTap={x:e.clientX,y:e.clientY,time:e.timeStamp};
  }
  drag=null;
  delete bar.dataset.dragging;
 };
 bar.onlostpointercapture=bar.onpointercancel=e=>{if(drag?.id===e.pointerId)cancel()};
 bar.onkeydown=e=>{
  const step=e.shiftKey?5:1;
  if(e.key==='Home')change(initial());
  else if(e.key==='ArrowDown'||e.key==='ArrowUp')change(Math.round(value)+(e.key==='ArrowDown'?step:-step));
  else return;
  e.preventDefault();e.stopPropagation();
 };
 return {fit,stop(){cancel();height=0;main.style.removeProperty('--road-height')}};
}

export function phoneSplit(host,{invalidate,menuOpen,toggleControls,closeMenus}){
 const road=roadAhead(host,invalidate,closeMenus);
 const divider=splitDivider(host,invalidate,closeMenus);
 const panes=cameras.map(preset=>{
  const c=observer(preset,host,invalidate);
  const {controls,surface}=c;
  const button=document.getElementById(preset.spin);
  controls.autoRotateSpeed=-2.5;
  if(preset.view==='pedals'){
   // Keep the eye above the floor and allow finer adjustment in the
   // narrow space between the driver's knees and the pedals.
   controls.maxPolarAngle=Math.PI*.475;
   controls.rotateSpeed=.4;
  }
  function spin(on){
   controls.autoRotate=on;
   button.setAttribute('aria-pressed',String(on));
   invalidate();
  }
  button.onclick=()=>{closeMenus();spin(!controls.autoRotate)};
  // OrbitControls handles the gesture on the touched canvas. Only a
  // stationary single pointer can toggle the shared playback controls.
  let start,last;
  surface.addEventListener('pointerdown',e=>{
   start=e.isPrimary&&e.button===0&&!menuOpen()?{x:e.clientX,y:e.clientY,id:e.pointerId}:null;
   if(!e.isPrimary){last=null;spin(false)}
  },true);
  surface.addEventListener('pointermove',e=>{
   if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>5){
    start=last=null;
    spin(false);
   }
  },true);
  surface.addEventListener('pointercancel',()=>{start=last=null});
  surface.addEventListener('pointerup',e=>{
   const tap=start;start=null;
   if(!tap||tap.id!==e.pointerId||Math.hypot(tap.x-e.clientX,tap.y-e.clientY)>5)return;
   if(last&&e.timeStamp-last.t<330&&Math.hypot(tap.x-last.x,tap.y-last.y)<28){
    spin(false);c.reset();last=null;
   }else last={...tap,t:e.timeStamp};
   toggleControls(surface);
  });
  surface.ondblclick=null;
  surface.addEventListener('wheel',()=>spin(false),{passive:true});
  surface.addEventListener('keydown',e=>{if(e.key==='Home'||e.key.startsWith('Arrow'))spin(false)},true);
  return {...c,stop(){start=last=null;spin(false)}};
 });
 let previous=0;
 return {
  stop(){divider.stop();for(const pane of panes)pane.stop();previous=0;delete host.parentElement.dataset.sky},
  update(now){
   const dt=previous?Math.min(.12,(now-previous)/1000):0;
   previous=now;
   let moved=false;
   for(const {controls} of panes)if(controls.autoRotate)moved=controls.update(dt)||moved;
   return moved;
  },
  draw(stage,pose,state,frame,layers,tracking){
   divider.fit();
   const {settings,distance}=frame;
   const eye=road(pose,state,frame);
   const sky=!settings?'Studio':settings.altitude< -8?'Night':settings.altitude>15?'Day':settings.period==='Dusk'?'Dusk':'Dawn';
   if(host.parentElement.dataset.sky!==sky)host.parentElement.dataset.sky=sky;
   for(const pane of panes)pane.fitView();
   // Reserve space above the bottom controls in shallow footwell panes.
   // Keep the user's orbit and pinch distance intact as the divider moves.
   const {camera,surface}=panes[1],w=surface.clientWidth,h=surface.clientHeight;
   const inset=MathUtils.clamp((224-h)/76,0,1);
   if(w&&h&&inset){
    camera.zoom*=1-.18*inset;
    camera.setViewOffset(w,h,0,h*.095*inset,w,h);
   }else if(camera.view?.enabled)camera.clearViewOffset();
   stage.renderObservers(pose,eye?[...panes,eye]:panes,settings,distance,true,state.hazardsOn);
   for(const pane of panes)pane.track(pose,state,tracking,true,layers);
  }
 };
}
