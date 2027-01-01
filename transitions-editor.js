import {design} from './transitions-designer.js'
import {icon} from './icons.js'
import {modes,roadLabels} from './transitions-engine.js'
import {styles} from './ar-styles.js'
import {scenes,weathers,thumbnail} from './transitions-road.js'
import {preset,presets,checkpoint,routeFor} from './transitions-session.js'
import {mountGallery} from './ar-gallery.js'

export const byId=Object.fromEntries(scenes.map(s=>[s.id,s]))
export const roads=roadLabels
const {suburb,tunnel,...standardRoads}=roads
const sharedRoads={...standardRoads,commute:'Suburb to highway'}
const weather=Object.fromEntries(weathers.map(s=>[s.id,s.name]))
const light={day:'Day',dusk:'Dusk',night:'Night'}
export const options=(dict,key)=>Object.entries(dict).map(([id,name])=>`<option value="${id}" ${key===id?'selected':''}>${name}</option>`).join('')
const select=(label,key,values,value)=>`<label>${label}<select data-key="${key}">${options(values,value)}</select></label>`
const number=(label,key,value,min,max)=>`<label>${label}<input type="number" min="${min}" max="${max}" data-key="${key}" value="${value??''}" ${key==='visibility'?'placeholder="Auto"':'required'}></label>`
const check=(name,key,value,extra='')=>`<label class="ct-check"><input type="checkbox" data-key="${key}" ${value?'checked':''} ${extra}>${name}</label>`
const group=(name,key,dict,values)=>`<fieldset><legend>${name}</legend>${Object.entries(dict).map(([k,v])=>check(v,key,values.includes(k),'value="'+k+'"')).join('')}</fieldset>`
const changeName=(c,multi)=>c.label??(c.mode?modes[c.mode]:
 c.emergency?'Emergency':c.sensor==='fault'?'Sensor fault':c.sensor==='unknown'?'Sensor unknown':
 !c.mapped?'Map ends':c.markings==='no'?'Markings lost':c.workZone==='yes'?'Roadworks':
 !multi&&c.weather?weather[c.weather]:'Keep mode')
const lastSecond=d=>Math.ceil(d)-1
export function timeline(cues,duration,edit=false,multi=false){
 return `<div class="ct-track" aria-label="Scheduled changes">${cues.map((c,i)=>{
  const end=cues[i+1]?.t??duration
  const shown=Math.round(c.t*100)/100
  return `<button type="button" data-jump="${i}" style="width:${100*(end-c.t)/duration}%" title="${shown} s · ${changeName(c,multi)}" aria-label="${shown} s · ${changeName(c,multi)}"><span>${shown}s · ${changeName(c,multi)}</span></button>`
 }).join('')}${edit?cues.slice(1).map((c,i)=>`<span class="ct-grab" role="slider" tabindex="0" data-move="${i+1}" aria-label="Start of change ${i+1}, seconds" aria-valuenow="${c.t}" aria-valuemin="${cues[i].t+1}" aria-valuemax="${(cues[i+2]?.t??Math.ceil(duration))-1}" style="left:${c.t/duration*100}%"></span>`).join(''):'<i></i>'}</div>`
}
export function editPlan(host,original,apply){
 let p=structuredClone(original),index=0,duration,selection
 let active=Object.keys(presets).find(key=>JSON.stringify(preset(key))===JSON.stringify(original))||'custom'
 const q=s=>host.querySelector(s)
 function showGallery(i){
  selection=i
  q('.ct-gallery h2').textContent='Choose scene '+(i+1)
  q('.ct-editor').hidden=true
  const box=q('.ct-gallery')
  box.hidden=false
  const el=box.querySelector('.ct-library')
  mountGallery(el,id=>{
   const scene=byId[id]
   if(!scene)return
   if(p.clips.some(c=>c.id===id)&&p.clips[selection]?.id!==id){
    q('.ct-gallery output').textContent='Choose a different scene for this part of the drive.'
    return
   }
   if(selection===p.clips.length)p.gaps.push(100)
   p.clips[selection]={id,weather:scene.weather}
   if(p.clips.length===1)p.light=scene.light
   active='custom';render()
   q('[data-scene="'+selection+'"]').focus()
  })
  box.querySelector('#arGallerySearch').focus()
  host.closest('dialog').scrollTop=0
 }
 function choose(key){active=key;p=preset(key);index=0;render()}
 function render(){
  if(p.road==='journey')return design(host,p,active,choose,apply)
  const road=routeFor(p)
  duration=road.duration
  const multi=p.clips.length>1
  const legs=road.legs,commute=road.highwayAt!=null
  road.dispose()
  index=Math.min(index,p.cues.length-1)
  const c=p.cues[index],cfg=p.config
  const over=p.cues.at(-1).t>=duration
  host.innerHTML=`<div class="ct-editor">
   <div class="ct-line ct-intro"><label>Starting point<select id="ct-preset">${options({...presets,custom:'Custom sequence'},active)}</select></label>
   <span>${duration.toFixed(1)} s · ${p.clips.length===1?'Single scene':sharedRoads[p.road]+' · continuous drive'}</span>
   <button type="button" id="ct-design">Journey designer</button>
   <button type="button" id="ct-apply" class="ct-primary">Load drive ${icon('right')}</button></div>
   <output role="alert" id="ct-problem">${over?'Some changes are past the end. Adjust their times or remove them.':''}</output>
   <div class="ct-columns"><div class="ct-stack">
   <section class="ct-card"><div class="ct-line"><h2>Road & weather</h2><button type="button" id="ct-add-scene" ${multi&&p.clips.length===3?'disabled':''}>${icon('plus')} Add scene</button></div>
   <div class="ct-clips">${p.clips.map(({id,weather:w},i)=>`<div data-clip="${i}" class="ct-clip">
    <button type="button" data-scene="${i}" title="Choose from the gallery"><img alt="" src="${thumbnail(id)}"><span>${byId[id].name}<small>Change scene · ${multi?legs[i].trigger+' s':roads[byId[id].road]}</small></span></button>
    ${i?number('Gap (m)','gap',p.gaps[i-1],30,500):''}
    ${select('Weather','weather',weather,w)}
    ${multi?`<button type="button" data-remove="${i}" aria-label="Remove scene ${i+1}">${icon('close')}</button>`:''}
   </div>`).join('')}</div>
   <div class="ct-fields" data-scope="plan">${multi?select('Road','road',sharedRoads,p.road):''}${select('Lighting','light',light,p.light)}
    ${commute?select('On highway entry','highwayMode',modes,p.highwayMode??'conditional'):''}</div>
   <small>${commute?'Manual only in the suburb. At '+road.highwayAt+' s ('+Math.round(road.highwayStart)+' m), the simulation requests your highway mode if allowed. A timed mode request at entry takes priority.':multi?'The same road carries each conflict. The original junction layouts and turns stay in single scenes. Weather blends between events.':'Choose any of the '+scenes.length+' gallery scenes. Add a second or third to place their events on one road.'}</small>
   <div class="ct-fields ct-glass" data-scope="config">${select('Windscreen AR at start','arStyle',styles,cfg.arStyle)}
    <small>AR highlights simulated events. Change it during the drive without changing who controls the car.</small>
   </div></section>
   <section class="ct-card"><div class="ct-line"><h2>Mode changes</h2><button type="button" id="ct-add-step" ${p.cues.length>=12?'disabled':''}>${icon('plus')} Add change</button></div>
   <small>Select a block to edit. Drag its edge to adjust the start.</small>
   <div id="ct-edit-track">${timeline(p.cues,Math.max(duration,p.cues.at(-1).t+1),true,multi)}</div>
   <label class="ct-edit-label">Edit block<select id="ct-block">${options(Object.fromEntries(p.cues.map((x,i)=>[i,x.t+' s · '+changeName(x,multi)])),String(index))}</select></label>
   <div class="ct-fields" data-scope="cue">
   ${select('Mode request','mode',{'':'Keep current mode',...modes},c.mode??'')}
   ${index?number('Start (s)','t',c.t,p.cues[index-1].t+1,Math.min(lastSecond(duration),(p.cues[index+1]?.t??Infinity)-1)):'<span>At start · 0 s</span>'}
   ${!multi?select('Weather','weather',{'':'Scene weather',...weather},c.weather):''}
   ${index?`<button type="button" id="ct-drop">Remove</button>`:''}</div>
   <div data-scope="cue" class="ct-schedule">${index?check('Known in advance','planned',c.planned):''}
   <details><summary>Operating conditions for this block</summary>
    <div class="ct-fields">${select('Sensors','sensor',{ok:'Working',fault:'Fault',unknown:'Unknown'},c.sensor)}
     ${select('Lane markings','markings',{'':'From scene',yes:'Clear',no:'Missing'},c.markings)}
     ${select('Work zone','workZone',{'':'From scene',yes:'Present',no:'Absent'},c.workZone)}
     ${number('Visibility (m)','visibility',c.visibility,0,5000)}</div>
    ${check('Within mapped area','mapped',c.mapped)}${check('Immediate emergency','emergency',c.emergency)}
    <small>Overrides affect the control model. The road artwork stays as authored. Auto visibility uses the weather preset.</small>
   </details></div></section></div>
   <aside class="ct-card" data-scope="config"><h2>Operating limits</h2>
    <p>Choose where the system can drive. Full automation is a future concept that ignores ordinary road and weather limits. Faults and manual-only zones still apply.</p>
    ${group('Allowed roads','roads',standardRoads,cfg.roads)}
    ${group('Allowed weather','weather',weather,cfg.weather)}
    <div class="ct-fields">${number('Min. visibility (m)','minVisibility',cfg.minVisibility,0,2000)}${number('Max. speed (km/h)','maxSpeed',cfg.maxSpeed,1,250)}</div>
    <fieldset><legend>Other limits</legend>${check('Require lane markings','markings',cfg.markings)}${check('Require map coverage','mapped',cfg.mapped)}${check('Allow roadworks','workZones',cfg.workZones)}${check('Allow night driving','night',cfg.night)}</fieldset>
    <h2>Takeover timing</h2><div class="ct-fields">${number('Advance notice (s)','lead',cfg.lead,0,30)}${number('Response time (s)','timeout',cfg.timeout,1,30)}</div>
    <small>For planned limits, the earlier of the deadline and the boundary starts the stop. Sudden faults start the timer on detection. Emergencies skip it. These are simulation settings.</small>
    <details class="ct-note"><summary>What counts as a limit?</summary>
     <p>The operating design domain (ODD) defines where support is available. The driver can request a mode at any time. A request outside its limits leaves the current mode active.</p>
     <p>Illustrative visibility in metres is clear 800, cloudy 600, windy 500, rain 220, snow 120 and fog 55. Both the weather and visibility checks must pass. For a shared road, the weather category changes halfway through the blend.</p>
     <p>Conditional driving requires a response. Automated driving manages a stop itself. An immediate emergency bypasses the response timer. The automatic stop uses 3 m/s².</p>
    </details>
   </aside></div>
   <p>Use Drive to return without applying edits. A new drive replaces the current timeline. Save any results first.</p>
  </div><div class="ct-gallery" hidden><div class="ct-line"><h2>Choose scene ${selection+1||1}</h2><button id="ct-back">Back to setup</button></div><output role="alert"></output><div class="ct-library"></div></div>`
  q('[data-jump="'+index+'"]').setAttribute('aria-pressed','true')
  q('#ct-block').onchange=e=>{index=+e.target.value;render();q('#ct-block').focus({preventScroll:true})}
  q('#ct-preset').onchange=e=>{active=e.target.value;if(active!=='custom'){p=preset(active);index=0;render()}}
  q('#ct-design').onclick=()=>choose('journey')
  q('#ct-apply').onclick=()=>{
   const invalid=q('.ct-editor :invalid')
   if(invalid){invalid.reportValidity();return}
   try{apply(p)}catch(err){q('#ct-problem').textContent=err.message}
  }
  q('#ct-add-scene').onclick=()=>showGallery(p.clips.length)
  q('#ct-back').onclick=()=>{render();q('#ct-add-scene').focus()}
  q('#ct-add-step').onclick=()=>{
   const slots=p.cues.map((v,i)=>({i,start:v.t,end:p.cues[i+1]?.t??Math.ceil(duration)})).filter(r=>r.end-r.start>=2)
   const slot=slots.find(r=>r.i===index)??slots.at(-1)
   if(!slot){q('#ct-problem').textContent='Allow at least one second per block.';return}
   index=slot.i+1
   p.cues.splice(index,0,{...p.cues[index-1],t:Math.floor((slot.start+slot.end)/2),mode:null,planned:false})
   active='custom';render()
  }
  if(index)q('#ct-drop').onclick=()=>{p.cues.splice(index--,1);active='custom';render()}
  for(const b of host.querySelectorAll('[data-scene]'))b.onclick=()=>showGallery(+b.dataset.scene)
  for(const b of host.querySelectorAll('[data-remove]'))b.onclick=()=>{
   const i=+b.dataset.remove;p.clips.splice(i,1);p.gaps.splice(Math.max(0,i-1),1)
   if(p.clips.length===1&&p.road==='commute'){p.road='highway';delete p.highwayMode}
   active='custom';render()
  }
  for(const b of host.querySelectorAll('[data-jump]'))b.onclick=()=>{index=+b.dataset.jump;render();q('[data-key="mode"]').focus({preventScroll:true})}
  for(const h of host.querySelectorAll('.ct-grab')){
   const i=+h.dataset.move,min=+h.getAttribute('aria-valuemin'),max=+h.getAttribute('aria-valuemax')
   const move=t=>{p.cues[i].t=Math.max(min,Math.min(max,t));index=i;active='custom'}
   h.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault();move(p.cues[i].t+(e.key==='ArrowLeft'?-1:1));render();q('[data-move="'+i+'"]').focus()
   }
   h.onpointerdown=e=>{h.setPointerCapture(e.pointerId)}
   h.onpointermove=e=>{
    if(!h.hasPointerCapture(e.pointerId))return
    const rect=h.parentElement.getBoundingClientRect()
    move(Math.round((e.clientX-rect.x)/rect.width*duration))
    h.style.left=100*p.cues[i].t/duration+'%';h.dataset.value=p.cues[i].t+'s'
   }
   h.onlostpointercapture=()=>{index=i;render()}
  }
  for(const field of host.querySelectorAll('[data-key]'))field.onchange=()=>{
   if(!field.checkValidity()){field.reportValidity();return}
   const key=field.dataset.key
   const value=field.type==='checkbox'?field.checked:field.type==='number'?(field.value===''?null:+field.value):field.value
   active='custom';q('#ct-preset').value='custom'
   const clip=field.closest('[data-clip]')
   if(clip){
    const i=+clip.dataset.clip
    if(key==='gap')p.gaps[i-1]=value
    else p.clips[i][key]=value
    render();return
   }
   const target={plan:p,cue:c,config:cfg}[field.closest('[data-scope]').dataset.scope]
   if(Array.isArray(target[key]))target[key]=[...host.querySelectorAll('aside [data-key="'+key+'"]:checked')].map(n=>n.value)
   else target[key]=key==='mode'&&!value?null:value
   if(key==='road'){
    if(value==='commute')p.highwayMode='conditional'
    else delete p.highwayMode
    render();q('[data-key=road]').focus({preventScroll:true})
   }else if(key==='t'||key==='mode')render()
  }
 }
 render()
}
