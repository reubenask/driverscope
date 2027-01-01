import {icon} from './icons.js'
import {cardById} from './ar-catalogue.js'
import {styles} from './ar-styles.js'
import {lightLevels} from './ar-scene-config.js'
import {mountGallery} from './ar-gallery.js'
import {arFaults,modes} from './transitions-engine.js'
import {thumbnail,weathers} from './transitions-road.js'
import {routeFor,presets} from './transitions-session.js'
import {roads,entries,demands,traffic,behaviours,policies,newLeg,loadJourney,checkJourney} from './transitions-itinerary.js'

const options=(dict,value)=>Object.entries(dict).map(([id,name])=>`<option value="${id}" ${id===value?'selected':''}>${name}</option>`).join('')
const controls=Object.fromEntries(Object.entries(modes).filter(([k])=>k!=='manual'))
const weather=Object.fromEntries(weathers.map(s=>[s.id,s.name]))
const lights={day:'Day',dusk:'Dusk',night:'Night'}
const field=(title,key,choices,value)=>`<label>${title}<select data-field="${key}">${options(choices,value)}</select></label>`
const numeric=(title,key,value,min,max)=>`<label>${title}<input data-field="${key}" type="number" min="${min}" max="${max}" value="${value}" required></label>`
const clock=t=>Math.floor(t/60)+'m '+Math.floor(t%60)+'s'
const arLabels={keep:'Continue',...styles}
export function design(host,initial,active,choose,apply){
 let p=initial,index=0,advanced=false,limits=false
 const q=s=>host.querySelector(s)
 function error(message){q('#ct-problem').textContent=message}
 function gallery(add){
  const panel=q('.ct-gallery')
  q('.jd-editor').hidden=true;panel.hidden=false
  mountGallery(q('.ct-library'),id=>{
   if(add){
    p.clips.push({...newLeg(),id});p.gaps.push(300);index=p.clips.length-1
   }else p.clips[index].id=id
   update('jd-scene')
  })
  q('#jd-back').onclick=()=>{panel.hidden=true;q('.jd-editor').hidden=false;q('#jd-scene').focus()}
  q('#arGallerySearch').focus();host.closest('dialog').scrollTop=0
 }
 function update(id){
  active='custom';render()
  if(id)q('#'+id)?.focus({preventScroll:true})
 }
 function move(i,j){
  if(i===j||j<0||j>=p.clips.length)return
  p.clips.splice(j,0,...p.clips.splice(i,1))
  index=j;update('jd-row-'+j)
 }
 function render(){
  const road=routeFor(p),{duration,legs}=road
  road.dispose()
  const c=p.clips[index],cfg=p.config,l=legs[index]
  const invalidTiming=c.offset+l.trigger>=l.end||c.offset+c.seconds+l.trigger<=l.start
  const toggle=(key,label)=>`<label class="ct-check"><input type="checkbox" data-flag="${key}" ${cfg[key]?'checked':''}>${label}</label>`
  const group=(key,label,dict)=>`<fieldset><legend>${label}</legend>${Object.entries(dict).map(([id,v])=>`<label class="ct-check"><input type="checkbox" data-group="${key}" value="${id}" ${cfg[key].includes(id)?'checked':''}>${v}</label>`).join('')}</fieldset>`
  const select=(name,k,list)=>field(name,k,list,c[k])
  const badge=row=>row.entry==='manual'?'Manual only':row.entry==='hold'?'Keep mode':(row.entry==='offer'?'Offer · ':'')+modes[row.mode]
  host.innerHTML=`<div class="jd-editor">
   <div class="ct-line ct-intro"><label>Starting point<select id="ct-preset">${options({...presets,custom:'Custom sequence'},active)}</select></label>
    <button id="jd-open">Open route</button><input hidden type="file" accept=".json" id="jd-file">
    <button id="jd-save">Save route</button><button id="ct-apply" class="ct-primary">Load drive ${icon('right')}</button>
   </div><output role="alert" id="ct-problem"></output>
   <div class="jd-layout">
    <section class="ct-card jd-itinerary"><div class="ct-line"><div><h2>Journey designer</h2><small>${legs.length} sections · ${((legs.at(-1).station+54)/1000).toFixed(2)} km · ${clock(duration)}</small></div>
     <button id="ct-add-scene" ${legs.length===10?'disabled':''}>${icon('plus')} Add</button></div>
     <div class="jd-stops">${legs.map((leg,i)=>{
      const row=p.clips[i]
      return `<div class="jd-stop" data-pos="${i}">
       <button class="jd-handle" data-grip="${i}" aria-label="Reorder section ${i+1} with arrow keys" title="Drag or use arrow keys">⠿</button>
       <button class="jd-row" data-pos-select="${i}" id="jd-row-${i}" aria-pressed="${index===i}">
        <img src="${thumbnail(row.id)}" alt=""><span><small>${i+1} · ${roads[row.road]} · ${weather[row.weather]}</small>
        <b>${cardById[row.id].name}</b><small>${badge(row)}</small></span><strong>${leg.station} m</strong>
       </button></div>`
     }).join('')}</div>
     <small>Drag a handle to reorder events. Distances stay in place. The car stops 54 m after the last event if it completes the route.</small>
    </section>
    <section class="ct-card jd-detail">
     <div class="ct-line"><h2>Section ${index+1} of ${legs.length}</h2>
      <div class="jd-steps"><button id="jd-up" aria-label="Move section earlier" ${!index?'disabled':''}>↑</button>
      <button id="jd-down" aria-label="Move section later" ${index===legs.length-1?'disabled':''}>↓</button>
      <button id="jd-remove" ${legs.length===2?'disabled':''}>Remove</button></div></div>
     <button id="jd-scene"><img alt="" src="${thumbnail(c.id)}"><span><b>${cardById[c.id].name}</b>
       <small>Change scene · event at ${l.trigger} s</small></span>${icon('right')}</button>
     <div class="ct-fields jd-grid">
      ${select('Road','road',roads)}
      ${index?numeric('Event gap (m)','gap',p.gaps[index-1],100,1200):'<label>First event<input disabled value="60 m"></label>'}
      ${select('Weather','weather',weather)}
      ${numeric('Target km/h','speed',c.speed,20,120)}
      ${select('Traffic pace','traffic',traffic)}
      ${select('On entry','entry',c.road==='suburb'?{manual:entries.manual}:entries)}
      ${['offer','auto'].includes(c.entry)?select('Driving mode','mode',controls):''}
      ${select('AR display','arStyle',arLabels)}
      ${select('AR operation','arFault',arFaults)}
     </div>
     <small>Section starts at ${l.start} s. The gap is measured between events. Traffic changes the pace. The car slows for hazards. ${c.road==='suburb'?'Suburban streets require manual control.':''}</small>
     <details class="ct-note" id="jd-more" ${advanced?'open':''}><summary>Driver behaviour & competing cues</summary>
      <div class="ct-fields jd-grid">${select('Simulated behaviour','behaviour',behaviours)}${select('Extra AR cue','demand',demands)}
      ${numeric('Start vs event (s)','offset',c.offset,-15,10)}${numeric('Duration (s)','seconds',c.seconds,1,15)}
      ${select('Automation sensors','sensor',{ok:'Working',fault:'Fault',unknown:'Unknown'})}</div>
      <small>Negative times start before the event. Behaviour and extra cues are limited to this section. The driver pose is scripted and cannot establish readiness.</small>
      ${invalidTiming?'<p role="alert">This timing falls outside the section. The extra cue and behaviour will be skipped.</p>':''}
     </details>
    </section>
   </div>
   <section class="ct-card jd-options"><h2>Whole journey</h2><div class="ct-fields">
    ${field('Display comparison','policy',policies,p.policy)}${field('Starting AR','arStyle',styles,cfg.arStyle)}
    ${field('Lighting','light',lights,p.light)}
    ${numeric('Advance notice (s)','lead',cfg.lead,0,30)}${numeric('Response time (s)','timeout',cfg.timeout,1,30)}
   </div>
   <small>Use the same route to compare designs. No AR hides the windscreen cues. Prioritize takeover keeps the hazard line and suppresses marker labels and extra cues during a request. The takeover alert always remains available.</small>
   <details class="ct-note" id="jd-limits" ${limits?'open':''}><summary>Operating limits</summary>
    ${group('roads','Where support is available',Object.fromEntries(Object.entries(roads).filter(([k])=>k!=='suburb')))}
    ${group('weather','Weather',weather)}
    <div class="ct-fields">${numeric('Minimum visibility (m)','minVisibility',cfg.minVisibility,0,2000)}
     ${numeric('Maximum km/h','maxSpeed',cfg.maxSpeed,1,250)}</div>
    <fieldset>${toggle('workZones','Allow roadworks')}${toggle('night','Allow night driving')}</fieldset>
    <small>The future concept ignores ordinary environmental limits. Manual-only sections and system faults still apply. Times are simulation assumptions.</small>
   </details></section>
  </div><div class="ct-gallery" hidden><div class="ct-line"><h2>Choose an event</h2><button id="jd-back">Back to route</button></div><div class="ct-library"></div></div>`
  q('#ct-preset').onchange=e=>{if(e.target.value!=='custom')choose(e.target.value)}
  q('#jd-more').ontoggle=e=>{advanced=e.target.open}
  q('#jd-limits').ontoggle=e=>{limits=e.target.open}
  q('#ct-apply').onclick=()=>{
   if(invalid())return
   try{apply(checkJourney(p))}catch(err){error(err.message)}
  }
  q('#jd-open').onclick=()=>q('#jd-file').click()
  q('#jd-file').onchange=async e=>{
   const file=e.target.files[0]
   if(!file)return
   try{
    if(file.size>64000)throw Error('Choose a route file smaller than 64 kB.')
    p=loadJourney(await file.text());index=0;update()
   }catch{error('Could not open this route. Choose a saved DriverScope journey.')}
  }
  q('#jd-save').onclick=()=>{
   if(invalid())return
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(checkJourney(p),null,2)],{type:'application/json'}))
   a.download='DriverScope-journey.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
  }
  q('#jd-up').onclick=()=>move(index,index-1)
  q('#jd-down').onclick=()=>move(index,index+1)
  q('#jd-remove').onclick=()=>{
   p.clips.splice(index,1);p.gaps.splice(Math.max(0,index-1),1)
   index=Math.min(index,p.clips.length-1);update()
  }
  q('#ct-add-scene').onclick=()=>gallery(true)
  q('#jd-scene').onclick=()=>gallery(false)
  function invalid(){
   const item=q('.jd-editor :invalid')
   if(item)item.reportValidity()
   return !!item
  }
  for(const b of host.querySelectorAll('[data-pos-select]'))b.onclick=()=>{
   index=+b.dataset.posSelect;render()
   if(matchMedia('(max-width:800px)').matches)q('.jd-detail').scrollIntoView({block:'start'})
  }
  for(const b of host.querySelectorAll('[data-grip]')){
   const i=+b.dataset.grip
   b.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault();move(i,i+(e.key==='ArrowUp'?-1:1))
   }
   let to=i
   b.onpointerdown=e=>b.setPointerCapture(e.pointerId)
   b.onpointermove=e=>{
    if(!b.hasPointerCapture(e.pointerId))return
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-pos]')
    if(target){
     to=+target.dataset.pos
     for(const row of host.querySelectorAll('[data-pos]'))row.classList.toggle('jd-over',row===target)
    }
   }
   b.onpointerup=()=>{q('.jd-over')?.classList.remove('jd-over');move(i,to)}
   b.onpointercancel=()=>{to=i;q('.jd-over')?.classList.remove('jd-over')}
  }
  for(const el of host.querySelectorAll('[data-field]'))el.onchange=()=>{
   if(!el.reportValidity())return
   const key=el.dataset.field,value=el.type==='number'?+el.value:el.value
   if(key==='gap')p.gaps[index-1]=value
   else if(key==='policy'||key==='light')p[key]=value
   else if(el.closest('.jd-options'))cfg[key]=value
   else c[key]=value
   if(key==='road'){
    if(value==='suburb')c.entry='manual'
    c.speed={city:50,country:70,highway:100,suburb:40,tunnel:80}[value]
   }
   const area=el.closest('.jd-detail')?'.jd-detail':'.jd-options'
   update();q(area+' [data-field="'+key+'"]')?.focus({preventScroll:true})
  }
  for(const el of host.querySelectorAll('[data-group],[data-flag]'))el.onchange=()=>{
   const g=el.dataset.group
   if(g)cfg[g]=[...host.querySelectorAll('[data-group="'+g+'"]:checked')].map(e=>e.value)
   else cfg[el.dataset.flag]=el.checked
   active='custom';q('#ct-preset').value=active
  }
 }
 render()
}
