import {icon} from './icons.js';

// Keep the original controls, including their command handlers, state and
// keyboard shortcuts. The Labs launcher is inserted before Experimental later.
export function installHomeTools({closeMenus}){
 const get=id=>document.getElementById(id);
 const box=document.createElement('div');
 box.id='toolsBox';
 box.innerHTML=`
  <button id="toolsButton" aria-controls="toolsMenu" aria-expanded="false">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
   </svg>Tools ${icon('down')}
  </button>
  <section id="toolsMenu" aria-labelledby="toolsButton" hidden>
   <section id="toolsResearch" aria-label="Simulation tools"></section>
   <section id="toolsPresentation"><h2>Presentation</h2></section>
   <section id="toolsInfo"><h2>Information</h2></section>
  </section>`;
 get('full').before(box);
 const button=get('toolsButton'),menu=get('toolsMenu');
 const review=document.createElement('button');
 review.id='toolsReview';
 review.setAttribute('aria-haspopup','dialog');
 review.innerHTML=icon('compareData')+'Review run &amp; export';
 review.onclick=()=>get('runHistory').click();
 const coverage=get('coverageToggle'),present=get('present'),vehicle=get('vehicle');
 coverage.querySelector('span').textContent='Camera coverage';
 present.replaceChildren(present.querySelector('svg'),'4K presentation');
 const detail=document.createElement('small');
 detail.textContent='E-Class sedan';
 vehicle.append(detail);
 get('help').append('Help & shortcuts');
 get('toolsResearch').append(get('experimental'),coverage,review);
 get('toolsPresentation').append(present);
 get('toolsInfo').append(vehicle,get('help'));
 for(const [id,key] of [['experimental','E'],['coverageToggle','C'],['present','P']]){
  const shortcut=document.createElement('kbd');
  shortcut.textContent=key;
  shortcut.setAttribute('aria-hidden','true');
  get(id).append(shortcut);
 }

 // Applying a lens is a temporary step in the camera lab. Keep the actual
 // return button visible while editing, then put it back in its original slot.
 new MutationObserver(records=>{
  for(const {target} of records){
   if(target.id!=='openLabs')continue;
   if(target.classList.contains('applying'))box.before(target);
   else get('experimental').before(target);
  }
 }).observe(box.parentElement,{subtree:true,attributes:true,attributeFilter:['class']});

 // Even with Tools open the current warning and its response must be reachable.
 const warning=get('orbitWarning');
 function position(){
  if(menu.hidden)return;
  const anchor=button.getBoundingClientRect();
  const zoom=document.body.getBoundingClientRect().width/document.body.clientWidth;
  let top=anchor.bottom+9*zoom;
  const right=innerWidth<450?10:innerWidth-anchor.right;
  if(!warning.hidden){
   const alert=warning.getBoundingClientRect();
   if(alert.right>innerWidth-right-menu.offsetWidth*zoom)top=Math.max(top,alert.bottom+8*zoom);
  }
  menu.style.setProperty('--tools-height',innerHeight/zoom+'px');
  menu.style.setProperty('--tools-top',top/zoom+'px');
  menu.style.right=right/zoom+'px';
 }
 new ResizeObserver(position).observe(warning);
 window.addEventListener('resize',position);
 box.addEventListener('click',e=>{
  if(button.contains(e.target)&&!menu.hidden){menu.scrollTop=0;position()}
 });

 // Close before a dialog opens so its native focus restoration points at
 // the visible Tools button instead of an item in the collapsed dropdown.
 menu.addEventListener('click',e=>{
  if(!e.target.closest('button'))return;
  closeMenus();
  button.focus({preventScroll:true});
 },true);
 box.addEventListener('focusout',e=>{
  if(!menu.hidden&&e.relatedTarget&&!box.contains(e.relatedTarget))closeMenus();
 });
 box.addEventListener('keydown',e=>{
  const down=e.key==='ArrowDown',up=e.key==='ArrowUp';
  if(!down&&!up&&(!['Home','End'].includes(e.key)||menu.hidden))return;
  e.preventDefault();
  if(menu.hidden)button.click();
  const rows=[...menu.querySelectorAll('button:enabled')].filter(el=>el.offsetWidth);
  const index=rows.indexOf(document.activeElement);
  const next=e.key==='Home'?0:e.key==='End'?rows.length-1:
   index<0?(down?0:rows.length-1):(index+(down?1:-1)+rows.length)%rows.length;
  rows[next]?.focus();
 });
}
