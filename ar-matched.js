import {fresh,driveOf} from './ar-drive.js'
import {newScene} from './ar-scene-config.js'
import {makeRecipe,recipeID} from './ar-recipe.js'
import {settings} from './ar-schedule.js'

// Each six-row block has all orders, each 18-row block rotates all three
// clips against each order. Controls are a separate stratum after the comparison.
const sequences=[[0,1,2],[1,2,0],[2,0,1],[2,1,0],[0,2,1],[1,0,2]]
const clips=[['14',14.2,'Passing a cyclist'],['14a',14,'Opposing traffic'],['cycleout',15.8,'Parked car']]
const conditions=['No AR','One marker + line','Prioritized cues']
export function matchedPlan(seed,slot){
 if(!Number.isInteger(seed)||seed<1||seed>2147483647||!Number.isInteger(slot)||slot<1||slot>99999)throw Error('Check pilot seed and roster slot.')
 let x=seed
 const shuffle=v=>{
  const a=[...v]
  for(let i=a.length-1;i>0;i--){
   x=(Math.imul(1664525,x)+1013904223)>>>0
   const j=Math.floor((i+1)*x/4294967296);[a[i],a[j]]=[a[j],a[i]]
  }
  return a
 }
 const order=shuffle(sequences)[(slot-1)%6],roads=shuffle(clips)
 const rows=order.map((arm,i)=>[...roads[(i+Math.floor((slot-1)/6))%3],arm,'comparison'])
 const controls=[['hiddenqueue',6.7,'Queue behind van',1,'occluded'],['19',15,'Phantom cyclist',1,'false-alert']]
 if(slot%2)controls.reverse()
 return rows.concat(controls).map(([caseId,t,name,arm,stratum],i)=>{
  const scene={...newScene(),caseId,route:'alpine',seconds:30}
  const target=stratum==='occluded'?'queue':'cyclist'
  const setup={...fresh(),scene,style:['none','quiet','all'][arm],opt:settings({target,...(arm===2?{labs:{policy:'priority'}}:{})})}
  for(const key in driveOf(setup).items)setup.items[key]={road:stratum!=='false-alert',car:true,driver:true}
  const recipe=makeRecipe(setup,[t])
  return {period:i+1,caseId,name,stratum,condition:conditions[arm],code:['NO_AR','ONE_MARK','PRIORITY'][arm]+(stratum==='comparison'?'':'_'+(stratum==='occluded'?'HIDDEN':'FALSE')),recipe,id:recipeID(recipe)}
 })
}
export const matchedHTML=`<details id="arPilot">
 <summary>Matched pilot · two road users</summary>
 <small>Does a cyclist marker change recall of a second road user? Compare three drives, then run two separate checks. Use the same seed across the roster.</small>
 <div class="arPair"><label>Pilot seed<input type="number" id="arPilotSeed" min="1" max="2147483647" required></label><label>Roster slot<input type="number" min="1" max="99999" id="arPilotSlot" required></label></div>
 <div id="arPilotList" aria-label="Choose a pilot clip"></div>
 <small>Choose a row to load its scene, display and question. Run one period at a time. Rows 4 and 5 check occlusion and false alerts separately.</small>
 <button id="arPilotExport">Save pilot plan</button>
 <small>Primary measure · correct type and location of the second object among eligible exposures. Keep event reporting and effort settings constant. Pilot before estimating sample size.</small>
</details>
<div id="arAssigned" hidden><span></span><button id="arDetach">Use as single drive</button></div>`
export function attachPilot($,state,load,download,refresh){
 const seed=$('PilotSeed'),slot=$('PilotSlot'),list=$('PilotList')
 seed.value=state.pilotSeed??171;slot.value=state.pilotSlot??1
 const getPlan=()=>matchedPlan(+seed.value,+slot.value)
 function select(n){
  const q=getPlan()[n-1]
  load(q.recipe)
  state.pilot={protocol:'two-road-users/1',seed:+seed.value,slot:+slot.value,period:n,condition:q.condition,stratum:q.stratum,expected:q.id}
  state.condition=q.code
  $('Editor').open=false
  refresh()
 }
 function update(){
  const active=state.pilot
  $('Assigned').hidden=!active
  if(active)$('Assigned').firstChild.textContent='Pilot · slot '+active.slot+' · '+active.period+' / 5 · '+active.condition
  for(const [i,b] of [...list.children].entries())b.setAttribute('aria-pressed',String(active?.period===i+1))
 }
 function draw(){
  list.replaceChildren()
  $('PilotExport').disabled=!seed.validity.valid||!slot.validity.valid
  if($('PilotExport').disabled){list.textContent='Enter a whole seed and roster slot in range.';return}
  state.pilotSeed=+seed.value;state.pilotSlot=+slot.value
  for(const q of getPlan()){
   const b=document.createElement('button')
   b.innerHTML='<b>'+q.period+'</b><span>'+q.name+'</span><small>'+(q.stratum==='comparison'?q.condition:q.stratum==='occluded'?'Occluded':'False alert')+'</small>'
   b.onclick=()=>select(q.period)
   list.append(b)
  }
  update()
 }
 $('Detach').onclick=()=>{state.pilot=null;state.condition='';refresh()}
 slot.oninput=seed.oninput=()=>{
  if(+slot.value!==state.pilotSlot)state.person=$('Person').value=''
  draw();refresh()
 }
 $('PilotExport').onclick=()=>download('ar-matched-'+slot.value+'.json',JSON.stringify({
  schema:'driverscope.ar.matched/1',pilot:true,seed:+seed.value,slot:+slot.value,periods:getPlan(),
  activeReporting:$('Active').checked,effort:$('Effort').checked,
  primary:'Both type and zone correct for the eligible second object, comparison periods only. One outcome per participant and scenario. Exclude incomplete probes and audit interruptions.',
  design:'Six orders. Independent clip rotation over 18 slots. Analyze repeated participants and clips. Separate occluded and false-alert checks.',
  sampleSize:'Not established. Specify a meaningful effect, baseline, dependence and attrition before planning a full study.'
 },null,2))
 draw()
 return {select,update,issue:id=>{
  const p=state.pilot
  if(!p)return ''
  if(seed.valueAsNumber!==p.seed||slot.valueAsNumber!==p.slot||p.expected!==id)
   return 'Pilot settings changed. Select a pilot row again or use as a single drive.'
  return ''
 }}
}
