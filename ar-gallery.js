import {catalogue} from './ar-catalogue.js'
import {icon} from './icons.js'
const embeddedThumbnails=globalThis.BIN?.arThumbs

const searchIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6"/></svg>'
const combineIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.6 1.6M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.6-1.6"/></svg>'
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const clock=duration=>{
 const seconds=Math.round(duration)
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}

function card(scene){
 const {id,number,name,category,detail,composable,duration}=scene
 const button=document.createElement('button')
 button.type='button'
 button.dataset.sceneId=id
 button.title=detail
 button.innerHTML=`<span class="agFrame">
   <img alt="" width="480" height="270" loading="lazy" decoding="async">
   <span class="agDuration">${clock(duration)}</span>
  </span>
  <span class="agCaption">
   <span class="agMeta"><span class="agIndex"></span><span class="agCategory"></span>
    ${composable?`<span class="agTag" title="Compatible with Build by event">${combineIcon}Event builder</span>`:''}
   </span>
   <span class="agTitle"><strong></strong>${icon('right')}</span>
  </span>`
 button.querySelector('.agIndex').textContent=number
 button.querySelector('.agCategory').textContent=category
 button.querySelector('strong').textContent=name
 const image=button.querySelector('img')
 image.onerror=()=>{
  const text=document.createElement('span')
  text.className='agMissing'
  text.textContent='Preview unavailable'
  image.replaceWith(text)
 }
 image.src=embeddedThumbnails?.[id]||'./assets/ar-scenes/'+id+'.webp?v=cockpit1'
 return {button,scene,search:normalize([id,number,name,category,detail,scene.source||''].join(' '))}
}

export function mountGallery(box,choose){
 const root=box.id&&box.id!=='arGallery'?box.appendChild(document.createElement('section')):box
 root.id='arGallery'
 root.innerHTML=`<div class="agHeading">
   <h2 id="arGalleryCount" aria-live="polite" aria-atomic="true"></h2>
   <button id="arGallerySketches" type="button" aria-controls="arSketches">Concept sketches ${icon('down')}</button>
   <small id="arGalleryHint">Set up individual events on the lakeside road</small>
   <button id="arGalleryBuild" type="button" title="Set up individual events on the lakeside road" aria-describedby="arGalleryHint">Build by event</button>
  </div>
  <div class="agFilters" role="search" aria-label="Driving scenes">
   <label>${searchIcon}<input id="arGallerySearch" type="search" autocomplete="off" placeholder="Search scenes" aria-label="Search scenes"></label>
   <select id="arGalleryCategory" aria-label="Scene category"><option value="">All categories</option><option value="concepts">All 28 concept studies</option></select>
   <button type="button" id="arGalleryCompatible" aria-pressed="false" title="Show only scenes compatible with Build by event">${combineIcon}Event builder</button>
  </div>
  <div id="arGalleryGrid" role="group" aria-labelledby="arGalleryCount"></div>
  <div id="arGalleryEmpty" hidden><p>Try another search or category.</p><button type="button">Clear filters</button></div>`
 const get=id=>root.querySelector('#arGallery'+id)
 const search=get('Search'),category=get('Category'),compatible=get('Compatible'),grid=get('Grid')
 for(const value of new Set(catalogue.map(scene=>scene.category)))category.add(new Option(value,value))
 const entries=catalogue.map(card)
 grid.append(...entries.map(entry=>entry.button))
 function refresh(){
  const terms=normalize(search.value).split(' ')
  const filter=category.value,onlyCompatible=compatible.getAttribute('aria-pressed')==='true'
  let n=0
  for(const entry of entries){
   const {scene,button}=entry
   const outside=filter==='concepts'?!scene.id.startsWith('concept-'):filter&&filter!==scene.category
   button.hidden=!!(outside||onlyCompatible&&!scene.composable||!terms.every(term=>entry.search.includes(term)))
   if(!button.hidden)n++
  }
  get('Count').textContent=n+(n===1?' scene':' scenes')
  get('Empty').hidden=n!==0
  grid.hidden=n===0
 }
 get('Build').onclick=()=>choose('sequence')
 grid.onclick=e=>{
  const button=e.target.closest('button[data-scene-id]')
  if(button)choose(button.dataset.sceneId)
 }
 search.oninput=category.onchange=refresh
 compatible.onclick=()=>{
  compatible.setAttribute('aria-pressed',String(compatible.getAttribute('aria-pressed')!=='true'))
  refresh()
 }
 get('Empty').querySelector('button').onclick=()=>{
  search.value=category.value=''
  compatible.setAttribute('aria-pressed','false')
  refresh()
  search.focus()
 }
 refresh()
 return refresh
}
