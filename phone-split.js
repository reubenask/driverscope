import {observer} from './environment-views.js';

// Each observer owns its own camera and OrbitControls. The simulator still
// advances once per frame, even when both panels are moving.
const cameras=[
 {id:'Upper',surfaceId:'phoneUpper',title:'Upper body',view:'torso',dir:[-.89,.17,.75],
  center:[0,.915,.15],span:1.08,fit:1.05,fov:28,spin:'upperSpin'},
 {id:'Feet',surfaceId:'phoneFeet',title:'Feet and pedals',view:'pedals',dir:[-.93,.77,-.32],
  center:[-.055,.115,.686],span:.70,fit:1.14,fov:27,spin:'feetSpin'}
];

export function phoneSplit(host,{invalidate,menuOpen,toggleControls,closeMenus}){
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
  draw(stage,pose,state,settings,layers,tracking){
   const sky=!settings?'Studio':settings.altitude< -8?'Night':settings.altitude>15?'Day':settings.period==='Dusk'?'Dusk':'Dawn';
   if(host.parentElement.dataset.sky!==sky)host.parentElement.dataset.sky=sky;
   for(const pane of panes)pane.fitView();
   stage.renderObservers(pose,panes,settings,0,true);
   for(const pane of panes)pane.track(pose,state,tracking,true,layers);
  }
 };
}
