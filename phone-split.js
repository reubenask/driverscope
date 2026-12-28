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
  const key=[state.t,distance,drift,sky.period,sky.azimuth,sky.altitude,sky.rain,sky.snow,sky.wind,sky.fog,sky.cloud,sky.lamps,sky.glare].join('/');
  if(lastFrame===key&&road.width===width&&road.height===height)return;
  if(road.width!==width)road.width=width;
  if(road.height!==height)road.height=height;
  drawRoad(road,sky,state.t,distance,drift);
  lastFrame=key;
 };
}

export function phoneSplit(host,{invalidate,menuOpen,toggleControls,closeMenus}){
 const road=roadAhead(host,invalidate,closeMenus);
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
  stop(){for(const pane of panes)pane.stop();previous=0;delete host.parentElement.dataset.sky},
  update(now){
   const dt=previous?Math.min(.12,(now-previous)/1000):0;
   previous=now;
   let moved=false;
   for(const {controls} of panes)if(controls.autoRotate)moved=controls.update(dt)||moved;
   return moved;
  },
  draw(stage,pose,state,frame,layers,tracking){
   const {settings,distance}=frame;
   const eye=road(pose,state,frame);
   const sky=!settings?'Studio':settings.altitude< -8?'Night':settings.altitude>15?'Day':settings.period==='Dusk'?'Dusk':'Dawn';
   if(host.parentElement.dataset.sky!==sky)host.parentElement.dataset.sky=sky;
   for(const pane of panes)pane.fitView();
   stage.renderObservers(pose,eye?[...panes,eye]:panes,settings,distance,true,state.hazardsOn);
   for(const pane of panes)pane.track(pose,state,tracking,true,layers);
  }
 };
}
