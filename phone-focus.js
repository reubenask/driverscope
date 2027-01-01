import {phoneSplit} from './phone-split.js';

// Use the original controls and player. Only the presentation changes, so
// a mode transition, orbit or long drive can continue through entry and exit.
export function phoneFocus({eligible,closeMenus,menuOpen,resize,lineOptions,updateBody,invalidate}){
 const get=id=>document.getElementById(id);
 const full=get('full'),viewer=get('viewer'),controls=get('focusControls');
 const landscape=matchMedia('(orientation:landscape)');
 const root=document.documentElement;
 const native=()=>document.fullscreenElement||document.webkitFullscreenElement;
 let active=false,enteredNative=false;
 const host=get('phoneSplit'),toggle=get('splitToggle');
 let pair,split=false,openedSplit=false;
 function toggleControls(target=viewer){
  if(!active)return;
  controls.hidden=!controls.hidden;
  invalidate();
  target.focus({preventScroll:true});
 }
 function setSplit(on){
  if(split===on)return;
  closeMenus();
  split=on;
  if(on)pair??=phoneSplit(host,{invalidate,menuOpen,toggleControls,closeMenus});
  else pair.stop();
  document.body.classList.toggle('phone-pair',on);
  host.hidden=!on;
  toggle.setAttribute('aria-pressed',String(on));
  toggle.querySelector('span').textContent=on?'Single':'Split';
  toggle.title=on?'Return to previous single view':'Show the driver’s eye above the upper body and pedals';
  toggle.setAttribute('aria-label',on?'Return to single view':'Split view, driver’s eye, upper body and pedals');
  updateBody();
  refreshLines();
  invalidate();
 }
 toggle.onclick=()=>setSplit(!split);
 // Keep a separate full-screen selection. Until the first edit, the
 // switch recalls the ordinary Layers checks, even if its master is off.
 const tracking=get('focusTracking'),graphics=get('graphics');
 const choices=[...get('linesMenu').querySelectorAll('[data-line]')];
 const keys=choices.map(b=>b.dataset.line);
 let available,selection,layers;
 const enabled=()=>tracking.getAttribute('aria-checked')==='true';
 function setTracking(on){
  const saved=selection??keys.filter(key=>get('toggle-'+key).checked);
  const shown=on?saved.filter(key=>available.includes(key)):[];
  // A new detail view might not contain any of the previous view's lines.
  if(on&&!shown.length)shown.push(...available);
  layers=Object.fromEntries(keys.map(key=>[key,shown.includes(key)]));
  // Custom subsets show just the chosen marks. All brings back the
  // regular target captions if the viewer's label setting allows them.
  const labels=get('toggle-labels').checked&&(!selection||shown.length===available.length);
  layers.labels=labels&&layers.gaze;
  layers.pedalLabels=labels&&layers.legs;
  layers.profileEye=!!selection&&layers.face&&!layers.gaze;
  for(const button of choices){
   const key=button.dataset.line;
   button.hidden=!available.includes(key);
   button.setAttribute('aria-pressed',String(layers[key]));
  }
  get('linesClear').disabled=!on;
  get('linesAll').disabled=shown.length===available.length;
  tracking.setAttribute('aria-checked',String(on));
  graphics.hidden=!on;
  invalidate();
 }
 tracking.onclick=()=>setTracking(!enabled());
 function choose(next){
  selection=next;
  setTracking(next.length>0);
 }
 for(const button of choices)button.onclick=()=>{
  const key=button.dataset.line;
  choose(available.filter(k=>k===key?!layers[k]:layers[k]));
 };
 get('linesAll').onclick=()=>choose(available);
 get('linesClear').onclick=()=>choose([]);
 function refreshLines(){
  if(!active)return;
  const view=lineOptions(split);
  available=keys.filter(key=>key==='face'?view.gaze:key==='hands'?view.arms||view.hands:view[key]);
  setTracking(enabled());
 }
 const moved=[];
 function layout(on){
  if(active===on)return;
  active=on;
  closeMenus();
  document.body.classList.toggle('phone-focus',on);
  controls.hidden=!on;
  if(on){
   refreshLines();
   for(const id of ['play','spin','supportBox','gripBox','windscreenBar']){
    const node=get(id),slot=document.createComment(id);
    node.before(slot);
    moved.push({node,slot});
    controls.append(node);
   }
   // The live alert control travels with Driving mode. The warning itself
   // stays on the scene even if the viewer taps to hide the controls.
   get('supportBox').append(get('alertBox'),get('gripBox'));
   viewer.removeAttribute('title');
   delete viewer.dataset.hit;
  }else{
   openedSplit=false;
   setSplit(false);
   graphics.hidden=false;
   for(const {node,slot} of moved)slot.replaceWith(node);
   get('supportBox').after(get('alertBox'));
   moved.length=0;
  }
  updateBody();
  resize();
  (on?viewer:full).focus({preventScroll:true});
 }
 async function leaveNative(){
  if(native()!==root)return;
  try{await (document.exitFullscreen||document.webkitExitFullscreen)?.call(document)}
  catch{/* The browser may already have left full screen. */}
 }
 function exit(){
  if(!active)return;
  layout(false);
  enteredNative=false;
  leaveNative();
 }
 function changed(){
  const isFull=native()===root;
  full.title=isFull?'Exit full screen':'Full screen';
  if(!active)return;
  if(isFull)enteredNative=true;
  else if(enteredNative)exit();
 }
 full.onclick=async()=>{
  if(native()===root)return leaveNative();
  const focus=(landscape.matches||document.body.dataset.view==='ar')&&eligible();
  if(focus)layout(true);
  // Keep the edge-to-edge in-page layout if the host browser declines
  // native full screen. A request still needs this original tap.
  try{
   const request=root.requestFullscreen||root.webkitRequestFullscreen;
   if(!request)return;
   await request.call(root,{navigationUI:'hide'});
   if(focus&&!active)await leaveNative();
   else changed();
  }catch{/* In-page controls remain available. */}
 };
 get('focusExit').onclick=exit;
 document.addEventListener('fullscreenchange',changed);
 document.addEventListener('webkitfullscreenchange',changed);
 // A dedicated split workspace reflows between landscape and portrait.
 // Explicit phone full-screen sessions still exit on rotation as before.
 landscape.addEventListener('change',()=>{if(!landscape.matches&&!openedSplit)exit()});
 return {
  open(){layout(true)},
  openSplit(){openedSplit=true;layout(true);setSplit(true)},
  get active(){return active},
  get layers(){return layers},
  get split(){return split},
  single(){setSplit(false)},
  updatePair(now){return pair.update(now)},
  drawPair(stage,pose,state,frame){pair.draw(stage,pose,state,frame,layers,enabled())},
  refreshLines,
  exit,
  toggleControls,
  reveal(){if(active&&controls.hidden){controls.hidden=false;invalidate()}}
 };
}
