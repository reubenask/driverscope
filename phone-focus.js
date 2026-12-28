// Use the original controls and player. Only the presentation changes, so
// a mode transition, orbit or long drive can continue through entry and exit.
export function phoneFocus({eligible,closeMenus,resize,showTracking}){
 const get=id=>document.getElementById(id);
 const full=get('full'),viewer=get('viewer'),controls=get('focusControls');
 const label=viewer.getAttribute('aria-label');
 const landscape=matchMedia('(orientation:landscape)');
 const root=document.documentElement;
 const native=()=>document.fullscreenElement||document.webkitFullscreenElement;
 let active=false,enteredNative=false;
 // Start clean and remember this view's switch independently. The mask
 // for individual lines continues to come from the normal Layers menu.
 const tracking=get('focusTracking'),graphics=get('graphics');
 let previousTracking;
 function setTracking(on){
  tracking.setAttribute('aria-checked',String(on));
  graphics.hidden=!on;
  showTracking(on);
 }
 tracking.onclick=()=>setTracking(tracking.getAttribute('aria-checked')!=='true');
 const moved=[];
 function layout(on){
  if(active===on)return;
  active=on;
  closeMenus();
  document.body.classList.toggle('phone-focus',on);
  controls.hidden=!on;
  if(on){
   previousTracking=get('tracking').checked;
   setTracking(tracking.getAttribute('aria-checked')==='true');
   for(const id of ['play','spin','supportBox']){
    const node=get(id),slot=document.createComment(id);
    node.before(slot);
    moved.push({node,slot});
    controls.append(node);
   }
   viewer.removeAttribute('title');
   delete viewer.dataset.hit;
   viewer.setAttribute('aria-label','Full-screen driver. Drag to rotate, pinch to zoom, tap to hide or show controls.');
  }else{
   graphics.hidden=false;
   showTracking(previousTracking);
   for(const {node,slot} of moved)slot.replaceWith(node);
   moved.length=0;
   viewer.setAttribute('aria-label',label);
  }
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
  const focus=landscape.matches&&eligible();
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
 landscape.addEventListener('change',()=>{if(!landscape.matches)exit()});
 return {
  get active(){return active},
  exit,
  toggleControls(){
   if(!active)return;
   controls.hidden=!controls.hidden;
   viewer.focus({preventScroll:true});
  },
  reveal(){if(active)controls.hidden=false}
 };
}
