import {caseInfo} from './ar-traffic.js'
import {conceptKey,crossingConcepts} from './ar-concepts.js'
import {encounters} from './ar-encounters.js'
import {sequenceEditor} from './ar-sequence-editor.js'
import {newScene,newWorks,atDistance,routes,lightLevels,siteConflicts} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'
import {driveOf} from './ar-drive.js'

const options=values=>Object.entries(values).map(([v,n])=>`<option value="${v}">${n}</option>`).join('')
const choose=(id,label,values)=>`<label>${label}<select id="ar${id}">${options(values)}</select></label>`
export const sceneEditor=`<details id="arEditor">
 <summary>Build your scene</summary>
 <div id="arLayout">
  ${choose('Route','Road',{...routes,classic:'Original illustration'})}
  <label id="arDurationField">Study duration<select id="arDuration"><option value="15">15 seconds</option><option value="30">30 seconds</option><option value="60">60 seconds</option></select></label>
  <div id="arClimate"  class="arPair">
   ${choose('Light','Light',Object.fromEntries(Object.keys(lightLevels).map(k=>[k,k[0].toUpperCase()+k.slice(1)])))}
   ${choose('ClimateChoice','Weather',Object.fromEntries(conditions.map(k=>[k,k])))}
  </div>
  ${sequenceEditor}
  <section id="arEncounter" hidden>
   <div id="arEventSides" class="arPair">
    ${choose('Bend','Road bends',{left:'Left',right:'Right'})}
    <label><span id="arSideLabel"></span><select id="arSide"><option value="left">Left</option><option value="right">Right</option></select></label>
   </div>
   <label id="arTriangle">Triangle behind car
    <select id="arGap">${options(Object.fromEntries(Array.from({length:25},(_,i)=>[i+6,(i+6)+' m'])))}</select>
   </label>
   <button id="arReplayEvent">Replay approach</button>
   <small id="arEventHelp"></small>
  </section>
  <label class="arRemember" id="arConstruction"><input type="checkbox" id="arWorks"> Add a construction zone</label>
  <div id="arSite" hidden>
   <div role="group" class="arMode" aria-label="Lane closed">
    <button id="arCloseLeft">Close left lane</button><button id="arCloseRight">Close right lane</button>
   </div>
   <label><span>First cone <output id="arSiteDistance"></output></span>
    <input id="arSiteStart" type="range" min="40" max="420" step="1" aria-label="First cone in metres from the start">
   </label>
   <label><span>Work area <output id="arSiteExtent"></output></span>
    <input id="arSiteLength" type="range" min="25" max="90" step="1" aria-label="Work area length in metres">
   </label>
   <div class="arPair">
    ${choose('Equipment','Equipment',{excavator:'Excavator',truck:'Dump truck',none:'None'})}
    ${choose('Barrier','Boundary',{concrete:'Concrete',cones:'Cones'})}
   </div>
   <div id="arConflict" hidden><span role="alert"></span><button id="arRelocate">Find a clear stretch</button></div>
   <button id="arApproach">Replay approach</button>
   <small>Distances start at the beginning of the drive. Cones narrow the lane over 15 m before the work area. Construction is scenery and is excluded from recall scoring.</small>
  </div>
  <button id="arAddSequence" hidden>Use event in a sequence</button>
  <small id="arSceneHelp">Use Scene events below to change which road users appear. Save setup keeps the road, display and question times together.</small>
 </div>
</details>`

export function mountEditor($,state,change,pause,paint){
 const drive=()=>driveOf(state.setup)
 const siteTime=(offset=0)=>atDistance(drive(),state.setup.scene.works.start+offset)
 function setSite(patch,move=false){
  const scene=state.setup.scene,old=drive()
  scene.works={...(scene.works||newWorks()),...patch}
  if(move){
   pause();state.t=siteTime()
   if(scene.seconds)state.stops=state.stops.map(t=>t===old.preview?state.t:t)
  }
  change()
 }
 for(const [id,key] of [['Side','side'],['Bend','turn'],['Gap','distance']]){
  $(id).onchange=e=>{state.setup.scene.event[key]=key==='distance'?+e.target.value:e.target.value;change()}
 }
 $('ReplayEvent').onclick=()=>{
  const scene=state.setup.scene
  pause();state.t=Math.max(0,(drive().preview??(scene.caseId?caseInfo(scene.caseId):encounters[scene.event.kind]).preview)-6);paint();$('Play').click()
 }
 $('SeqBend').onchange=e=>{
  pause()
  if(e.target.value)state.setup.scene.approach=e.target.value
  else delete state.setup.scene.approach
  change()
 }
 $('Duration').onchange=e=>{
  pause()
  const before=drive(),scene=state.setup.scene
  scene.seconds=+e.target.value
  const after=drive()
  const adjust=t=>Math.round((t+before.offset-after.offset)*10)/10
  state.t=Math.max(0,Math.min(after.duration,adjust(state.t)))
  state.stops=state.stops.map(adjust).filter(t=>t>=1&&t<=after.duration-1)
  change()
 }
 $('Route').onchange=e=>{
  const route=e.target.value
  if(route==='classic')delete state.setup.scene
  else state.setup.scene={...(state.setup.scene||newScene()),route}
  change()
 }
 $('ClimateChoice').onchange=e=>{state.setup.scene.weather=e.target.value;change()}
 $('Light').onchange=e=>{state.setup.scene.light=e.target.value;change()}
 $('Works').onchange=e=>{
  if(e.target.checked)setSite({},true)
  else {state.setup.scene.works=null;change()}
 }
 $('CloseLeft').onclick=()=>setSite({side:'left'})
 $('CloseRight').onclick=()=>setSite({side:'right'})
 $('Equipment').onchange=e=>setSite({equipment:e.target.value})
 $('Barrier').onchange=e=>setSite({barrier:e.target.value})
 $('SiteStart').oninput=e=>setSite({start:e.target.valueAsNumber},true)
 $('SiteLength').onchange=e=>setSite({length:e.target.valueAsNumber})
 $('SiteLength').oninput=e=>{$('SiteExtent').value=e.target.value+' m'}
 $('Approach').onclick=()=>{
  pause();state.t=siteTime(-38);paint();$('Play').click()
 }
 $('Relocate').onclick=()=>{
  const {setup}=state,site=setup.scene.works
  const proposed={...setup,scene:{...setup.scene,works:{...site}}}
  for(let offset=1;offset<=380;offset++)for(const start of [site.start+offset,site.start-offset]){
   if(start<40||start>420)continue
   proposed.scene.works.start=start
   if(!siteConflicts(proposed).length)return setSite({start},true)
  }
  $('Conflict').querySelector('span').textContent='Try a shorter work area or change the closed lane.'
 }
 return ()=>{
  const {scene}=state.setup,site=scene?.works
  $('Editor').hidden=!!(state.assignment||state.pending)
  $('Route').value=scene?.route??'classic'
  $('Climate').hidden=$('Construction').hidden=!scene
  const e=scene?.event,traffic=scene?.caseId,special=!!(e||traffic||scene?.sequence)
  $('DurationField').hidden=!scene?.seconds
  $('Duration').value=scene?.seconds||60
  $('AddSequence').textContent=scene?.caseId==='doors'?'Use the door alone in a sequence':'Use event in a sequence'
  const variant=crossingConcepts.includes(traffic)
  if(variant)$('AddSequence').textContent='Use crossing on a continuous road'
  $('AddSequence').hidden=!(scene?.seconds&&(site||['pedestrian','dog','deer','bicycle','stack','breakdown'].includes(e?.kind)||['13','doors'].includes(traffic)||variant))
  $('Route').parentElement.hidden=special&&e?.kind!=='breakdown'
  $('Route').querySelector('[value=classic]').disabled=special||!!scene?.seconds
  $('Construction').hidden=!scene||special||!!scene?.seconds
  $('Encounter').hidden=!e&&!traffic
  if(traffic){
   $('EventSides').hidden=$('Triangle').hidden=true
   $('EventHelp').textContent=/^\d/.test(traffic)?'CARLA '+traffic+' · Scripted illustration. Vehicle motion is fixed across display conditions.':'Scripted demonstration. Weather changes the image only.'
   if(conceptKey(traffic))$('EventHelp').textContent=caseInfo(traffic).detail.replace(/(\d+) seconds/,(_,t)=>(+t+15-drive().offset)+' seconds')
  }
  if(e){
   $('Bend').parentElement.hidden=!e.turn
   $('Bend').value=e.turn||'left'
   $('Side').parentElement.hidden=!e.side
   $('EventSides').hidden=!e.side
   $('EventSides').classList.toggle('arPair',!!e.turn)
   $('Side').value=e.side||'right'
   $('SideLabel').textContent=e.kind==='breakdown'?'Stopped in lane':'Crosses from'
   $('Triangle').hidden=!e.distance
   $('Gap').value=String(e.distance||12)
   $('EventHelp').textContent=e.distance?'The triangle and flashing car count as one event. Spacing is illustrative.':'Simulated speed and motion stay the same when you change the display or weather.'
  }
  $('Works').checked=!!site;$('Site').hidden=!site
  $('SceneHelp').hidden=!!site||special
  if(!scene)return ''
  $('Light').value=scene.light;$('ClimateChoice').value=scene.weather
  if(!site)return ''
  $('Site').querySelector('small').textContent=scene.seconds?'The construction zone is scored as one barricade. Distances are measured along the route.':'Construction is scenery in this traffic exercise and is excluded from scoring.'
  $('Equipment').value=site.equipment;$('Barrier').value=site.barrier
  $('CloseLeft').setAttribute('aria-pressed',String(site.side==='left'))
  $('CloseRight').setAttribute('aria-pressed',String(site.side==='right'))
  $('SiteStart').value=site.start;$('SiteLength').value=site.length
  $('SiteDistance').value=site.start+' m · '+siteTime().toFixed(1)+' s'
  $('SiteExtent').value=site.length+' m'
  const conflicts=siteConflicts(state.setup)
  const issue=conflicts.length?'Construction overlaps with '+conflicts.join(', ')+'. Move the zone before starting a run.':''
  $('Conflict').hidden=!issue
  $('Conflict').querySelector('span').textContent=issue
  return issue
 }
}
