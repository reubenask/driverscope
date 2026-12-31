import {fresh,items} from './ar-drive.js'
import {labDefaults,labLabels,labLimits,readLabs} from './ar-policies.js'
import {newScene} from './ar-scene-config.js'
import {relayCase} from './ar-traffic.js'
import {makeRecipe} from './ar-recipe.js'

const options=items=>Object.entries(items).map(([v,label])=>`<option value="${v}">${label}</option>`).join('')
const select=(key,title)=>`<label>${title}<select data-policy="${key}">${options(labLabels[key])}</select></label>`
const numeric=(key,title)=>`<label>${title}<input data-policy="${key}" type="number" required min="${labLimits[key][0]}" max="${labLimits[key][1]}" step="1"></label>`
export const policyControls=`<details id="arExperiments">
 <summary>Cue experiments <span id="arPolicyTag"></span></summary>
 <div class="arPolicyFields">
  ${select('policy','When to show cues')}
  <div id="arZoneFields" class="arPolicyFields">
   <div class="arPair">${select('zone','Simulated gaze')}${numeric('quality','Quality (%)')}</div>
   <small>Below 80% or unknown keeps all allowed cues. The alternating example looks forward for 8 s and away for 4 s, with a 0.75 s hold. Gaze alone cannot establish attention.</small>
  </div>
  <small id="arPolicyHint"></small>
  <details id="arConnected">
   <summary>Connected perception</summary>
   <button id="arRelayExample" type="button">Load cyclist behind van</button>
   <small>Loads a 30 s single drive. Compare the same crossing with and without a simulated roadside message.</small>
   ${select('relay','Roadside message')}
   <div id="arRelayFields" class="arPolicyFields">
    ${select('relayCue','Additional cues')}
    <div class="arPair">${numeric('lagMs','Arrival delay (ms)')}${numeric('ttlMs','Expires after (ms)')}</div>
    ${numeric('relayConfidence','Message confidence (%)')}
    <small>Sent at 5 Hz for the scoring target. Under 80% is uncertain. Conflicting or expired messages cannot add a cue. Outages start at 14 s every 30 s.</small>
   </div>
  </details>
  <details id="arOptics">
   <summary>Digital cockpit &amp; optics</summary>
   ${select('cockpit','Cue location')}
   <small>Compare identical symbols on the cluster, HUD, low band or road. The matched layouts replace captions with icons and line cues with bars. R indicates a relay and ? an uncertain relay.</small>
   <div id="arProjection" class="arPolicyFields">
    <div class="arPair">${numeric('eyeX','Eye right (mm)')}${numeric('eyeY','Eye up (mm)')}</div>
    <div class="arPair">${numeric('seat','Seat forward (mm)')}${numeric('depth','Virtual depth (m)')}</div>
    ${numeric('yaw','Alignment right (°)')}
    <button type="button" id="arUseSeat">Copy seat and eye offsets</button>
    <small id="arSeatNote"></small>
    <div class="arPolicyLinks"><a href="?experiment=fit" target="_blank" rel="noopener">Seat fit ↗</a><a href="?experiment=visibility" target="_blank" rel="noopener">Sightlines ↗</a><a href="?coverage=dual" target="_blank" rel="noopener">Cameras ↗</a></div>
   </div>
   <div class="arPair">${numeric('opacity','Opacity (%)')}${select('background','Background')}</div>
   <small>Projection error on a fixed road view. Set marker field under Display &amp; detection. The cluster bypasses glass alignment and field. Physical optics, focus and luminance are unmeasured.</small>
  </details>
  <small id="arPolicyError" role="alert"></small>
  <button id="arResetPolicy" type="button">Reset cue experiments</button>
 </div>
</details>`

export function relayExample(){
 const setup=fresh()
 setup.items.van={road:true,car:true,driver:false}
 setup.scene={...newScene(),route:'alpine',caseId:relayCase,seconds:30}
 setup.opt={target:'cyclist',labs:{relay:'confirmed'}}
 return makeRecipe(setup,[15,17])
}
const comparisonOptions={policy:'Cue policy',relay:'Roadside message',cockpit:'Cue location'}
export function mountPolicies(host,state,change,paint,load){
 const $=id=>host.querySelector('#ar'+id)
 const inputs=[...$('Experiments').querySelectorAll('[data-policy]')]
 const input=key=>inputs.find(el=>el.dataset.policy===key)
 const read=()=>state.setup.opt.labs??labDefaults
 const error=$('PolicyError')
 function edit(fields){
  try{
   const labs=readLabs({...read(),...fields})
   state.setup.opt={...state.setup.opt,labs};error.textContent=''
  }catch(e){error.textContent=e.message+' Previous value restored.'}
  change()
 }
 for(const el of inputs)el.onchange=()=>edit({[el.dataset.policy]:el.type==='number'?el.valueAsNumber:el.value})
 $('ResetPolicy').onclick=()=>{
  delete state.setup.opt.labs;error.textContent='';change()
 }
 $('RelayExample').onclick=()=>{
  load(relayExample());$('Experiments').open=$('Connected').open=true
  $('Time').focus({preventScroll:true})
 }
 // Take a snapshot of offsets from this tab only. Seat fit and sightlines
 // remain separate illustrations, with no inferred calibration.
 const seat=document.getElementById('exslide'),eye=document.getElementById('exEyeHeight')
 $('UseSeat').onclick=()=>{
  const patch={}
  if(seat?.hasAttribute('aria-valuetext'))patch.seat=seat.valueAsNumber
  if(eye?.hasAttribute('aria-valuetext'))patch.eyeY=eye.valueAsNumber
  if(Object.keys(patch).length)edit(patch)
 }
 const compareBox=document.createElement('div')
 compareBox.id='arPolicyCompare'
 compareBox.innerHTML='<label>Compare by<select id="arCompareBy">'+options({style:'Display style',...comparisonOptions})+'</select></label><strong id="arPolicyA"></strong><label id="arPolicyB">B · Preview<select id="arCompareChoice"></select></label>'
 $('CompareFoot').before(compareBox)
 const live=document.createElement('div')
 live.id='arPolicyReadout';live.hidden=true
 $('Now').before(live)
 const by=$('CompareBy'),choice=$('CompareChoice'),alternate=$('Alt')
 function syncCompare(){
  const key=by.value,matched=key!=='style',style=state.setup.style
  for(const opt of alternate.options)opt.disabled=!matched&&opt.value===style
  alternate.disabled=matched
  if(matched){
   alternate.value=style
   const labels=labLabels[key],current=read()[key]
   $('PolicyA').textContent='A · '+labels[current]
   choice.innerHTML=options(Object.fromEntries(Object.entries(labels).filter(([v])=>v!==current)))
  }else if(alternate.value===style)alternate.value=style==='none'?'quiet':'none'
  $('PolicyA').hidden=$('PolicyB').hidden=!matched
 }
 by.onchange=()=>{syncCompare();paint()}
 choice.onchange=()=>paint()
 function compare(other){
  return by.value==='style'?other:{...other,style:state.setup.style,opt:{...other.opt,labs:{...read(),[by.value]:choice.value}}}
 }
 function sync(){
  const labs=read(),active=!!state.setup.opt.labs,adaptive=labs.policy==='adaptive'
  for(const el of inputs)el.value=labs[el.dataset.policy]
  $('PolicyTag').textContent=active?'On':''
  $('ResetPolicy').hidden=!active
  $('RelayExample').disabled=!!(state.assignment||state.pending||state.pilot)
  $('ZoneFields').hidden=!adaptive
  input('quality').disabled=labs.zone==='unknown'
  $('Projection').hidden=labs.cockpit==='cluster'
  $('RelayFields').hidden=['missing','off'].includes(labs.relay)
  const copied=[]
  if(seat?.hasAttribute('aria-valuetext'))copied.push('seat '+seat.value+' mm')
  if(eye?.hasAttribute('aria-valuetext'))copied.push('eye height '+eye.value+' mm')
  $('UseSeat').disabled=!copied.length
  $('SeatNote').textContent=copied.length?'Available in this tab · '+copied.join(' · '):'First adjust Seat fit or Sightlines in this tab. Links below open separate examples.'
  $('PolicyHint').textContent=state.setup.style==='none'?'No AR hides all cues. Choose a display to view changes.':
   adaptive?'Away keeps priority hazards. Forward hides routine cues during hazards.':
   labs.policy==='priority'?'Keep the main warning and urgent cues. Hide the rest.':'Show every cue allowed by the display and detection settings.'
 }
 let last=''
 function update(frame){
  const q=frame.policy
  live.hidden=!q||$('Lab').classList.contains('comparing')
  if(live.hidden)return
  const row=frame.list.find(o=>o.id===state.setup.opt.target),d=row?.decision
  const summary=[labLabels.policy[q.policy],labLabels.cockpit[q.cockpit]]
  if(q.policy==='adaptive')summary.push(q.fallback?'Fallback · all allowed':q.heldZone==='away'?'Away · priority':'Forward · context')
  if(read().relay!=='off'){
   summary.push(items[state.setup.opt.target].name)
   summary.push(d?.objectId?'Relay '+d.objectId+' · '+d.fusion+' · '+d.messageAgeMs+' ms':'Relay · '+(d?.fusion??'no target'))
   if(d?.staleAtDisplay&&d.fusion!=='stale')summary.push('Expired during display delay')
  }
  if(q.cockpit!=='cluster'&&d?.offsetX!=null)summary.push('Shift '+(100*d.offsetX/(1600/9)).toFixed(1)+'% across · '+d.offsetY.toFixed(1)+'% down')
  if(q.opacity!==1)summary.push(Math.round(q.opacity*100)+'% opacity')
  const key=summary.join(' · ')
  if(key===last)return
  last=key
  live.replaceChildren(...summary.map(s=>{const el=document.createElement('span');el.textContent=s;return el}))
 }
 return {sync,syncCompare,compare,paint:update}
}
