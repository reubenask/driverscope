import {icon} from './icons.js';
import {toolGroups} from './tool-groups.js';

export function installHomeTools({closeMenus,openTool}){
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
   <div id="toolsResearch" role="group" aria-label="Simulation tools"></div>
   <div id="toolsUtilities" role="group" aria-label="Utilities"></div>
   <div id="toolLaunchers" hidden></div>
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
 get('toolLaunchers').append(get('experimental'));
 get('toolsUtilities').append(review,present,vehicle,get('help'));
 const groups=[];
 function expand(next){
  for(const {toggle,panel} of groups){
   panel.hidden=toggle!==next;
   toggle.setAttribute('aria-expanded',String(!panel.hidden));
  }
  if(!next)return;
  const section=next.parentElement.offsetWidth?next.parentElement:next.nextElementSibling;
  const box=section.getBoundingClientRect(),scroll=menu.getBoundingClientRect();
  if(box.top<scroll.top||box.bottom>scroll.bottom)
   section.scrollIntoView({block:box.height>scroll.height?'start':'nearest'});
 }
 for(const {id,name,icon:symbol,items} of toolGroups){
  const section=document.createElement('section');
  const toggle=document.createElement('button'),panel=document.createElement('div');
  toggle.id='group-'+id;toggle.className='toolGroup';
  toggle.innerHTML=icon(symbol)+'<span></span>'+icon('down');
  toggle.querySelector('span').textContent=name;
  toggle.setAttribute('aria-expanded','false');
  panel.id='items-'+id;panel.hidden=true;
  panel.setAttribute('role','group');panel.setAttribute('aria-labelledby',toggle.id);
  toggle.setAttribute('aria-controls',panel.id);
  toggle.onclick=()=>expand(panel.hidden?toggle:null);
  groups.push({toggle,panel});
  for(const [key,label,query] of items){
   if(key==='coverageToggle'){panel.append(coverage);continue}
   if(key==='openTwin')continue; // installTwinPlayer adds its existing button.
   const action=document.createElement('button');
   action.id='tool-'+key;action.textContent=label;
   action.dataset.tool=query;
   if(key!=='ar')action.setAttribute('aria-haspopup','dialog');
   action.onclick=()=>openTool(new URLSearchParams(query));
   panel.append(action);
  }
  section.append(toggle,panel);
  get('toolsResearch').append(section);
 }
 for(const [id,key] of [['tool-posture','E'],['coverageToggle','C'],['present','P']]){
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
  if(button.contains(e.target)&&!menu.hidden){expand(null);menu.scrollTop=0;position()}
 });

 // Close before a dialog opens so its native focus restoration points at
 // the visible Tools button instead of an item in the collapsed dropdown.
 menu.addEventListener('click',e=>{
  const action=e.target.closest('button');
  if(!action||action.classList.contains('toolGroup'))return;
  closeMenus();
  button.focus({preventScroll:true});
 },true);
 box.addEventListener('focusout',e=>{
  if(!menu.hidden&&e.relatedTarget&&!box.contains(e.relatedTarget))closeMenus();
 });
 const available=parent=>[...parent.querySelectorAll('button:enabled')].filter(el=>el.offsetWidth);
 box.addEventListener('keydown',e=>{
  if(!menu.hidden&&['ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();
  const group=groups.find(({toggle,panel})=>toggle===e.target||panel.contains(e.target));
  if(group&&e.key==='ArrowRight'&&group.toggle===e.target){
   e.preventDefault();expand(group.toggle);
   available(group.panel)[0]?.focus();return;
  }
  if(group&&e.key==='ArrowLeft'&&!group.panel.hidden){
   e.preventDefault();group.toggle.focus();expand(null);return;
  }
  const down=e.key==='ArrowDown',up=e.key==='ArrowUp';
  if(!down&&!up&&(!['Home','End'].includes(e.key)||menu.hidden))return;
  e.preventDefault();
  if(menu.hidden)button.click();
  const rows=available(menu);
  const index=rows.indexOf(document.activeElement);
  const next=e.key==='Home'?0:e.key==='End'?rows.length-1:
   index<0?(down?0:rows.length-1):(index+(down?1:-1)+rows.length)%rows.length;
  rows[next]?.focus();
 });
}
