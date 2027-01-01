import {PerspectiveCamera,Spherical} from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {draw} from './overlay.js';
import {icon} from './icons.js';
import {mountPanes} from './view-panes.js';

// The observer cameras are presentation tools. Their controls never move an
// analysis lens or affect exported visibility, motion or weather.
const presets=[
 {id:'Whole',title:'Full body',view:'orbit',dir:[-.955,.13,.55],center:[0,.55,.586],span:1.69,fit:1.28,fov:25},
 {id:'Upper',title:'Upper body',view:'torso',dir:[-.78,.22,.93],center:[0,.86,.134],span:.98,fit:1.12,fov:28},
 {id:'Lower',title:'Legs & pedals',view:'legs',dir:[-1,.71,-.26],center:[0,.254,.501],span:.91,fit:1.28,fov:25}
];
const layouts={full:['whole'],split:['upper','lower'],upper:['upper'],lower:['lower'],
 'full-upper':['whole','upper'],'full-lower':['whole','lower']};
const modes=[...Object.keys(layouts),'camera'];
const keySteps={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};

export function fullBodyObserver(container,invalidate){
 return observer(presets[0],container,invalidate);
}
export function observer(preset,container,invalidate){
 const {id,title,view,dir,center,span,fit,fov}=preset;
 const whole=id==='Whole';
 const pane=document.createElement('div');
 pane.className='enPane';
 // Direct views draw into the main WebGL surface. Only a touch target
 // and its tracking overlay need to sit over each viewport.
 const direct=!!preset.surfaceId;
 const surface=document.createElement(direct?'div':'canvas');
 surface.id=preset.surfaceId??'env'+id;
 surface.tabIndex=0;
 if(direct)surface.setAttribute('role','region');
 surface.setAttribute('aria-label',title+' · drag or use arrow keys to rotate, scroll or pinch to zoom');
 pane.innerHTML=`<canvas class="enOverlay" aria-hidden="true"></canvas>${whole||direct?'':`<span>${title}</span>`}`;
 pane.prepend(surface);
 container.append(pane);
 const graphics=pane.querySelector('.enOverlay');
 const camera=new PerspectiveCamera(fov,1,.009,25);
 const controls=new OrbitControls(camera,surface);
 controls.enablePan=false;controls.rotateSpeed=.58;controls.zoomSpeed=.8;
 controls.minPolarAngle=.045;controls.maxPolarAngle=Math.PI*.62;
 const distance=span/(2*Math.tan(fov*Math.PI/360));
 controls.minDistance=distance*.39;controls.maxDistance=distance*1.65;
 controls.addEventListener('change',invalidate);
 function reset(){
  controls.target.set(...center);
  camera.position.set(...dir).setLength(distance).add(controls.target);
  controls.update();invalidate();
 }
 reset();
 surface.ondblclick=reset;
 surface.onkeydown=e=>{
  const delta=Object.hasOwn(keySteps,e.key)&&keySteps[e.key];
  if(e.key==='Home')reset();
  else if(delta){
   const spherical=new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
   spherical.theta+=delta[0];spherical.phi+=delta[1];
   camera.position.setFromSpherical(spherical).add(controls.target);controls.update();
  }else return;
  e.preventDefault();e.stopPropagation();
 };
 function fitView(){
  const aspect=surface.clientWidth/Math.max(1,surface.clientHeight);
  if(!aspect)return;
  camera.aspect=aspect;
  camera.zoom=Math.min(1,aspect/fit);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 function track(pose,state,enabled,expanded,selection){
  graphics.hidden=!enabled;
  if(!enabled)return;
  const width=surface.clientWidth,height=surface.clientHeight;
  const layers=selection?{...selection,labels:false,pedalLabels:false}:
   {gaze:true,head:true,arms:true,legs:true,hands:true,labels:false};
  draw({camera,controls},pose,state,layers,view,{observer:true,expanded,graphics,width,height,scale:Math.min(devicePixelRatio,3)});
 }
 return {camera,controls,pane,surface,whole,direct,fitView,track,reset};
}

// Keep the same canvases, controls and playhead while changing the layout.
// The lab is inside a modal dialog, which cannot itself enter fullscreen.
function expansion(lab,button,invalidate){
 const dialog=lab.closest('dialog'),host=lab.parentElement;
 let expanded=false,scroll=0;
 function set(on,native=false){
  if(on===expanded)return;
  if(on)scroll=host.scrollTop;
  expanded=on;
  lab.classList.toggle('enExpanded',on);
  button.setAttribute('aria-expanded',on);
  button.title=on?'Exit expanded view (Esc)':'Expand driver view to full screen';
  button.setAttribute('aria-label',on?'Collapse driver view':'Expand driver view');
  button.innerHTML=icon(on?'shrink':'full')+'<b>'+(on?'Collapse':'Expand')+'</b>';
  host.scrollTop=on?0:scroll;
  button.focus({preventScroll:true});
  invalidate();
  // Embedded browsers can deny fullscreen. The viewport layout still works.
  if(on&&native&&document.fullscreenEnabled&&!document.fullscreenElement){
   lab.requestFullscreen().then(()=>{
    if(!expanded&&document.fullscreenElement===lab)leave();
   }).catch(()=>{});
  }else if(!on)leave();
 }
 function leave(){
  if(document.fullscreenElement===lab)document.exitFullscreen().catch(()=>{});
 }
 function exit(e){
  if(!expanded||e.type==='keydown'&&e.key!=='Escape')return;
  e.preventDefault();e.stopPropagation();set(false);
 }
 function fullscreen(e){
  if(e.target===lab&&document.fullscreenElement!==lab)set(false);
 }
 button.onclick=()=>set(!expanded,true);
 dialog.addEventListener('keydown',exit);
 dialog.addEventListener('cancel',exit);
 lab.addEventListener('fullscreenchange',fullscreen);
 return {
  get active(){return expanded},
  enter:()=>set(true),
  dispose(){
   dialog.removeEventListener('keydown',exit);
   dialog.removeEventListener('cancel',exit);
   lab.removeEventListener('fullscreenchange',fullscreen);
   expanded=false;leave();
  }
 };
}

export function bodyViews({lab,stage,memory,params,cards,choices,rigs,invalidate}){
 const prefs=memory.observer??={view:'full',tracking:true};
 if(modes.includes(params.get('view')))prefs.view=params.get('view');
 const wrap=document.createElement('div');
 wrap.innerHTML=`<select id="envView" aria-label="Driver view">
  <option value="full">Full body</option><option value="upper">Upper body</option><option value="lower">Legs &amp; pedals</option>
  <option value="split">Upper + lower</option><option value="full-upper">Full + upper</option><option value="full-lower">Full + pedals</option>
  <option value="camera">Camera view</option></select>
  <div id="envObserver" class="enCab enObserver"></div>
  <strong class="enViewSpeed" aria-label="Simulated speed"></strong>
  <div class="enViewTools">
   <span>${icon('spin')} Drag to rotate</span>
   <button id="envSplit"></button>
   <button id="envStack" title="Stack the two views vertically" aria-controls="envObserver">${icon('split')} Stack</button>
   <button id="envTracking" title="Show or hide simulated gaze and motion lines">${icon('layers')} Tracking</button>
   <button id="envRecenter" title="Reset viewing angles and zoom" aria-label="Reset viewing angles and zoom">${icon('reset')}</button>
   <button id="envExpand" title="Expand driver view to full screen" aria-label="Expand driver view" aria-expanded="false" aria-controls="envObserver">${icon('full')}<b>Expand</b></button>
  </div>`;
 const find=s=>wrap.querySelector(s),select=find('select'),pane=find('.enObserver'),tools=find('.enViewTools');
 const track=find('#envTracking'),split=find('#envSplit'),reset=find('#envRecenter');
 const stack=find('#envStack');
 stack.onclick=()=>{
  const stacked=pane.classList.toggle('isStacked');
  stack.innerHTML=icon('split')+(stacked?' Side by side':' Stack');
  stack.title=stacked?'Return to side-by-side views':'Stack the two views vertically';
  invalidate();
 };
 const speed=find('.enViewSpeed'),screen=expansion(lab,find('#envExpand'),invalidate);
 const cameras=presets.map(preset=>observer(preset,pane,invalidate));
 const resize=new ResizeObserver(invalidate);
 for(const {surface} of cameras)resize.observe(surface);
 let data,visible=[];
 // The existing view picker already exposes every combination. Keep the
 // shared focus and fold controls without a second set of picker buttons.
 function show(ids){
  visible=cameras.filter((c,i)=>ids.includes(presets[i].id.toLowerCase()));
  const dual=visible.length>1;
  pane.classList.toggle('isSplit',dual);
  split.innerHTML=dual?icon('body')+' Full body':icon('split')+' Upper + lower';
  split.title=dual?'Show the whole driver':'See the upper body and legs together';
  invalidate();
 }
 const panes=mountPanes({container:pane,bar:document.createDocumentFragment(),max:2,
  panes:cameras.map((c,i)=>({id:presets[i].id.toLowerCase(),element:c.pane,label:presets[i].title})),
  initial:layouts[prefs.view]??layouts.full,
  onChange(ids){
   show(ids);
   if(!data)return;
   prefs.view=Object.keys(layouts).find(key=>layouts[key].length===ids.length&&ids.every(id=>layouts[key].includes(id)));
   select.value=prefs.view;
  }});
 // A and B can share an exact transform. Collapse only identical lenses
 // in single view, keeping the selected ID intact for analysis exports.
 const identities=rigs.map(r=>JSON.stringify(r.meta));
 function lensLabels(index){
  const choice=choices[index];
  if(choice.value!==data.lenses[index])choice.value=data.lenses[index];
  for(const [j,option] of [...choice.options].entries()){
   const same=rigs.filter((_,k)=>identities[k]===identities[j]);
   const group=!data.comparing&&same.length>1;
   const selected=same.find(r=>r.id===choice.value)??same[0];
   option.hidden=group&&option.value!==selected.id;
   option.textContent=group?same.map(r=>r.id).join(' / ')+rigs[j].name.slice(rigs[j].id.length):rigs[j].name;
  }
 }
 function update(state){
  data=state;
  const {active,comparing}=data;
  const mode=comparing?'camera':prefs.view;
  const card=cards[active];
  select.value=prefs.view;select.hidden=comparing;
  const head=card.querySelector('.enHead');
  if(select.parentElement!==head)head.append(select);
  if(pane.parentElement!==card){
   card.querySelector('.enRoad').after(pane);
   card.querySelector('.enCaption').append(speed,tools);
  }
  pane.hidden=tools.hidden=mode==='camera';
  for(const [i,c] of cards.entries()){
   const sensor=comparing||i!==active||mode==='camera';
   const caption=c.querySelector('.enCaption');
   const lens=choices[i],header=c.querySelector('.enHead');
   c.querySelector('.enCab:not(.enObserver)').hidden=!sensor;
   c.querySelector('.enFov').hidden=c.querySelector('.enPoints').hidden=!sensor;
   lens.hidden=!sensor;
   if(comparing||i!==active){
    if(lens.parentElement!==header)header.append(lens);
   }else if(lens.parentElement!==caption)caption.prepend(lens);
   lensLabels(i);
  }
  if(mode==='camera')visible=[];
  else if(layouts[mode].join()!==panes.ids.join())panes.set(layouts[mode]);
  else show(panes.ids);
  track.setAttribute('aria-pressed',prefs.tracking);
  invalidate();
 }
 select.onchange=()=>{prefs.view=select.value;update(data)};
 split.onclick=()=>{prefs.view=visible.length>1?'full':'split';update(data)};
 track.onclick=()=>{prefs.tracking=!prefs.tracking;track.setAttribute('aria-pressed',prefs.tracking);invalidate()};
 reset.onclick=()=>visible.forEach(c=>c.reset());
 return {
  update,
  get active(){return !!visible.length},
  expand(){if(visible.length)screen.enter()},
  draw(pose,state,sky,distance,kmh){
   if(screen.active)speed.textContent=kmh.toFixed(1)+' km/h';
   for(const c of visible)c.fitView();
   stage.renderObservers(pose,visible,sky,distance,screen.active);
   for(const c of visible)c.track(pose,state,prefs.tracking,screen.active);
  },
  dispose(){screen.dispose();panes.dispose();resize.disconnect();for(const c of cameras)c.controls.dispose()}
 };
}
