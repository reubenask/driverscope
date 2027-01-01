import {MathUtils,PerspectiveCamera,Vector3} from 'three';
import {observer} from './environment-views.js';
import {drawRoad} from './environment-road.js';
import {preset} from './environment-study.js';
import {conditionLabel,conditions} from './environment-weather.js';
import {icon} from './icons.js';
import {cameraDivider} from './camera-divider.js';

// Each observer owns its own camera and OrbitControls. The simulator still
// advances once per frame, even when both lower panels are moving.
const cameras=[
 {key:'upper',id:'Upper',surfaceId:'phoneUpper',title:'Upper body',view:'torso',dir:[-.89,.17,.75],
  center:[0,.838,.15],span:1,fit:1.05,fov:28},
 {key:'feet',id:'Feet',surfaceId:'phoneFeet',title:'Feet and pedals',view:'pedals',dir:[-.93,.77,-.32],
  center:[-.055,.057,.686],span:.70,fit:1.14,fov:27},
 {key:'whole',id:'Whole',surfaceId:'phoneWhole',title:'Whole driver',view:'orbit',dir:[-.955,.13,.55],
  center:[0,.55,.586],span:1.69,fit:1.28,fov:25},
 {key:'hands',id:'Hands',surfaceId:'phoneHands',title:'Steering',view:'hands',dir:[0,1,-.292],
  center:[0,.71,.345],span:.705,fit:1.36,fov:28}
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
   // A portrait focus should still include both grips, not just the hub.
   camera.fov=host.dataset.count==='3'?56:
    Math.min(100,2*MathUtils.radToDeg(Math.atan(Math.tan(MathUtils.degToRad(28))*Math.max(1,.9/camera.aspect))));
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
  // Use the same CPU-backed raster as the landscape layers. Otherwise
  // a browser switching backends during playback can draw different
  // cloud and road-edge pixels after an identical reverse seek.
  if(lastFrame===undefined)road.getContext('2d',{willReadFrequently:true});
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

// Keep each lens alive while folded. The two rotate buttons follow the
// visible observer slots, independently of the simulated driver and road.
function makePane(preset,host,invalidate,menuOpen,toggleControls){
 const c=observer(preset,host,invalidate);
 const {controls,surface}=c;
 controls.autoRotateSpeed=-2.5;
 if(preset.view==='pedals'){
  controls.maxPolarAngle=Math.PI*.475;
  controls.rotateSpeed=.4;
 }
 function spin(on){
  controls.autoRotate=on;
  c.spinButton?.setAttribute('aria-pressed',String(on));
  invalidate();
 }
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
 return Object.assign(c,{spin,stop(){start=last=null;spin(false)}});
}

export function phoneSplit(host,{invalidate,menuOpen,toggleControls,closeMenus}){
 const road=roadAhead(host,invalidate,closeMenus),roadPane=host.querySelector('#phoneRoadStrip');
 const divider=splitDivider(host,invalidate,closeMenus),bar=host.querySelector('#splitDivider');
 const cameraSplit=cameraDivider(host,'hp-divider',invalidate);
 const standard=['road','upper','feet'],stacked=matchMedia('(max-aspect-ratio:4/5)');
 const spins=['upperSpin','feetSpin'].map(id=>document.getElementById(id));
 const titles={road:'Road',whole:'Whole driver',upper:'Upper body',hands:'Steering',feet:'Feet and pedals'};
 const panes=new Map([['road',{pane:roadPane}]]),actions=new Map();
 let selected=[],previous=0,lastPair,active=[];
 const chooser=document.createElement('div');
 chooser.className='hp-chooser';
 chooser.innerHTML='<button aria-label="Choose split views" aria-expanded="false" aria-controls="hp-views">'+icon('split')+'Views</button>'+
  '<button data-pane-restore title="Restore original views" aria-label="Restore original views">'+icon('reset')+'</button>';
 const picker=document.createElement('div');
 picker.id='hp-views';
 picker.hidden=true;
 picker.setAttribute('role','group');
 picker.setAttribute('aria-label','Visible cameras');
 picker.innerHTML='<button id="hp-pair">'+icon('split')+'Whole driver + steering</button>'+
  '<p>Choose up to two driver cameras and the road.</p>'+Object.entries(titles).map(([id,name])=>
  '<button data-pane-toggle="'+id+'">'+name+'</button>').join('')+'<button data-pane-done>Done</button>';
 host.append(chooser,picker);
 const show=chooser.firstElementChild,restore=chooser.lastElementChild;
 const paneButton=(name,what,key)=>{
  const button=document.createElement('button');
  button.setAttribute('data-pane-'+what,key);
  button.title=name;button.setAttribute('aria-label',name);
  return button;
 };
 function open(on){
  picker.hidden=!on;
  show.setAttribute('aria-expanded',String(on));
  if(on){
   closeMenus();
   picker.querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }
 }
 show.onclick=()=>open(picker.hidden);
 const finish=()=>{open(false);show.focus({preventScroll:true})};
 picker.querySelector('[data-pane-done]').onclick=finish;
 picker.querySelector('#hp-pair').onclick=()=>{layout(['whole','hands']);finish()};
 picker.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish()}
 };
 document.addEventListener('pointerdown',e=>{
  if(!picker.hidden&&!chooser.contains(e.target)&&!picker.contains(e.target))open(false);
 });
 picker.onfocusout=e=>{if(e.relatedTarget&&!picker.contains(e.relatedTarget)&&e.relatedTarget!==show)open(false)};
 function mount(key){
  if(!panes.has(key)){
   const lens=cameras.find(c=>c.key===key);
   panes.set(key,makePane(lens,host,invalidate,menuOpen,toggleControls));
  }
  if(!actions.has(key)){
   const row=document.createElement('div'),name=titles[key];
   row.className='hp-actions';
   const focus=paneButton('Focus on '+name,'focus',key),hide=paneButton('Hide '+name,'hide',key);
   hide.innerHTML=icon('minus');
   hide.onclick=()=>{
    const next=selected.filter(id=>id!==key);
    if(next.length)layout(next);
    show.focus({preventScroll:true});
   };
   focus.onclick=()=>{
    if(selected.length===1)layout(lastPair??standard);
    else layout([key],selected);
    (selected.includes(key)?focus:show).focus({preventScroll:true});
   };
   row.append(focus,hide);
   panes.get(key).pane.append(row);
   actions.set(key,{focus,hide});
  }
  return panes.get(key);
 }
 function layout(keys,returnTo){
  closeMenus();
  lastPair=returnTo??(keys.length===1&&selected.length>1?selected:undefined);
  selected=keys;
  const count=keys.length;
  host.dataset.count=count;
  host.setAttribute('aria-label','Synchronized views · '+keys.map(k=>titles[k]).join(', '));
  const visible=keys.map(mount);
  for(const [key,c] of panes){
   c.pane.hidden=!keys.includes(key);
   c.spinButton=null;
   if(c.pane.hidden)continue;
   c.pane.dataset.slot=keys.indexOf(key);
   const {focus,hide}=actions.get(key);
   hide.hidden=count===1;
   focus.title=count===1?'Restore previous views':'Focus on '+titles[key];
   focus.setAttribute('aria-label',focus.title);
   focus.innerHTML=icon(count===1?'shrink':'expand');
  }
  active=visible.filter(c=>c.surface);
  if(count===2&&active.length===2){
   cameraSplit.show(titles[keys[0]],titles[keys[1]],active.map(c=>c.surface.id).join(' '));
  }else cameraSplit.show();
  spins.forEach((button,i)=>{
   const c=active[i];
   button.hidden=!c;
   if(!c)return;
   c.spinButton=button;
   const name=titles[keys[visible.indexOf(c)]];
   button.title='Rotate '+name;
   button.setAttribute('aria-label',button.title+' automatically');
   button.setAttribute('aria-pressed',String(c.controls.autoRotate));
   button.onclick=()=>{closeMenus();c.spin(!c.controls.autoRotate)};
  });
  for(const b of picker.querySelectorAll('[data-pane-toggle]')){
   const id=b.dataset.paneToggle,on=keys.includes(id);
   b.setAttribute('aria-pressed',String(on));
   b.setAttribute('aria-disabled',String(on?count===1:id!=='road'&&active.length===2));
  }
  picker.querySelector('p').textContent=active.length===2?'Hide one driver camera to select another.':'Choose up to two driver cameras and the road.';
  restore.hidden=keys.join()===standard.join();
  bar.setAttribute('aria-controls',keys[0]==='road'?'phoneRoadStrip':visible[0].surface.id);
  invalidate();
 }
 picker.onclick=e=>{
  const button=e.target.closest('[data-pane-toggle]');
  if(!button||button.getAttribute('aria-disabled')==='true')return;
  const id=button.dataset.paneToggle;
  const wanted=selected.includes(id)?selected.filter(k=>k!==id):[...selected,id];
  layout(Object.keys(titles).filter(k=>wanted.includes(k)));
 };
 restore.onclick=()=>{layout(standard);finish()};
 // A focused cockpit has no orbit surface for toggling the controls.
 roadPane.onclick=e=>{
  if(!e.target.closest('button')&&!menuOpen())toggleControls(roadPane);
 };
 roadPane.tabIndex=-1;
 layout(standard);
 return {
  stop(){open(false);divider.stop();for(const c of panes.values())c.stop?.();previous=0;delete host.parentElement.dataset.sky},
  update(now){
   const dt=previous?Math.min(.12,(now-previous)/1000):0;
   previous=now;
   let moved=false;
   for(const {controls} of active)if(controls.autoRotate)moved=controls.update(dt)||moved;
   return moved;
  },
  draw(stage,pose,state,frame,layers,tracking){
   bar.hidden=selected.length===1||selected.length===2&&!stacked.matches;
   if(!bar.hidden)divider.fit();
   const {settings,distance}=frame;
   const eye=roadPane.hidden?null:road(pose,state,frame);
   const sky=!settings?'Studio':settings.altitude< -8?'Night':settings.altitude>15?'Day':settings.period==='Dusk'?'Dusk':'Dawn';
   if(host.parentElement.dataset.sky!==sky)host.parentElement.dataset.sky=sky;
   for(const c of active){
    if(c.camera.view?.enabled)c.camera.clearViewOffset();
    c.fitView();
    // Leave the top controls clear when the upper camera replaces the road.
    if(stacked.matches&&selected.length===2&&c.pane.dataset.slot==='0'){
     const h=c.surface.clientHeight,w=c.surface.clientWidth;
     c.camera.zoom*=Math.max(.6,1-96/h);
     c.camera.setViewOffset(w,h,0,-44,w,h);
    }else if(!stacked.matches&&selected.length===2&&c===panes.get('hands')&&c.surface.clientHeight<440){
     const h=c.surface.clientHeight,w=c.surface.clientWidth;
     c.camera.zoom*=.77;
     c.camera.setViewOffset(w,h,0,-16,w,h);
    }
   }
   // Fit shallow footwell views above the transport controls.
   const feet=panes.get('feet');
   if(feet&&!feet.pane.hidden){
    const {camera,surface}=feet,w=surface.clientWidth,h=surface.clientHeight;
    const inset=MathUtils.clamp((224-h)/76,0,1);
    if(w&&h&&inset){
     camera.zoom*=1-.18*inset;
     camera.setViewOffset(w,h,0,h*.095*inset,w,h);
    }else if(camera.view?.enabled)camera.clearViewOffset();
   }
   stage.renderObservers(pose,eye?[...active,eye]:active,settings,distance,true,state.hazardsOn);
   for(const pane of active)pane.track(pose,state,tracking,true,layers);
  }
 };
}
