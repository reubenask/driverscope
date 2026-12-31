import {sequenceDrive,canBend} from './ar-sequence.js'
import {crossingConcepts,conceptInfo,conceptKey} from './ar-concepts.js'
import {icon} from './icons.js'

const labels={
 works:'Construction',door:'Opening car door',breakdown:'Stopped car',pedestrian:'Pedestrian',dog:'Dog',deer:'Deer',
 bicycle:'Cyclist',stack:'Interchange',
 ...Object.fromEntries(crossingConcepts.map(id=>[id,conceptInfo(conceptKey(id)).name]))
}
const kinds=Object.entries(labels).map(([k,name])=>`<option value="${k}">${name}</option>`).join('')
const orderButton=(id,label,symbol)=>`<button type="button" id="arSeq${id}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`

export const sequenceEditor=`<section id="arSequence" aria-label="Drive sequence" hidden>
 <div class="seqHead"><strong>Drive order</strong><output id="arSeqLength" aria-label="Estimated drive duration"></output></div>
 <div id="arSeqList" role="group" aria-label="Select an event to preview and edit"></div>
 <div class="arPair">
  <select id="arSeqAdd" aria-label="Add an event"><option value="" disabled selected>+ Add event</option>${kinds}</select>
  <button type="button" id="arSeqPlay" class="primary">${icon('play')}Play drive</button>
 </div>
 <div class="seqEdit">
  <strong id="arSeqTitle"></strong>
  ${orderButton('Up','Move event earlier','lower')}
  ${orderButton('Down','Move event later','lower')}
  ${orderButton('Remove','Remove event','close')}
 </div>
 <select id="arSeqKind" aria-label="Event type">${kinds}</select>
 <div class="arPair">
  <label><span id="arSeqGapLabel"></span>
   <input id="arSeqGap" aria-describedby="arSeqHelp" type="number" min="5" max="200" step="1" inputmode="numeric" required>
  </label>
  <label id="arSeqSideField"><span id="arSeqSideLabel"></span>
   <select id="arSeqSide"><option value="left">Left</option><option value="right">Right</option></select>
  </label>
 </div>
 <label id="arSeqBendField">Approach to first crossing
  <select id="arSeqBend"><option value="">Straight</option><option value="left">Left bend</option><option value="right">Right bend</option></select>
 </label>
 <small id="arSeqHelp"></small>
 <div id="arSeqError" role="alert"></div>
 <button type="button" id="arSeqApproach">${icon('prev')}Replay approach</button>
</section>`

export function mountSequence($,state,applySequence,jump){
 const sequence=()=>state.setup.scene?.sequence
 const list=$('SeqList'),error=$('SeqError'),gap=$('SeqGap'),add=$('SeqAdd')
 let selected=0,drive,previous,editing=false

 // Keep the live recipe intact until the complete new drive has passed validation.
 function change(edit,index=selected){
  const copy=sequence().map(event=>({...event}))
  const before=selected
  edit(copy)
  selected=index
  editing=true
  try{applySequence(copy,index)}
  catch(e){
   selected=before
   sync()
   error.textContent=e.message+' Previous setup kept.'
  }finally{editing=false}
 }
 function move(step){
  const next=selected+step
  if(next<0||next>=sequence().length)return
  change(events=>events.splice(next,0,...events.splice(selected,1)),next)
 }
 $('SeqUp').onclick=()=>move(-1)
 $('SeqDown').onclick=()=>move(1)
 $('SeqRemove').onclick=()=>{
  const count=sequence().length
  if(count>1)change(events=>events.splice(selected,1),Math.min(selected,count-2))
 }
 add.onchange=()=>{
  const kind=add.value
  if(kind)change(events=>events.push({kind,gap:28,side:'right'}),sequence().length)
 }
 $('SeqKind').onchange=e=>change(events=>events[selected].kind=e.target.value)
 $('SeqSide').onchange=e=>change(events=>events[selected].side=e.target.value)
 gap.onchange=()=>{
  if(!gap.validity.valid){
   gap.value=sequence()[selected].gap
   error.textContent='Enter a whole number from 5 to 200 metres. Kept '+gap.value+' m.'
   return
  }
  change(events=>events[selected].gap=gap.valueAsNumber)
 }
 gap.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();gap.blur()}
 }
 $('SeqPlay').onclick=()=>jump(0,true)
 $('SeqApproach').onclick=()=>jump(drive.events[selected].approach,true)
 list.onclick=e=>{
  const button=e.target.closest('button[data-event]')
  if(!button)return
  selected=Number(button.dataset.event)
  sync()
  jump(drive.events[selected].preview,false)
 }

 function sync(){
  const events=sequence()
  $('Sequence').hidden=!events
  error.textContent=''
  if(!events){previous=null;selected=0;return}
  if(!editing&&previous!==events)selected=0
  previous=events
  selected=Math.min(selected,events.length-1)
  drive=sequenceDrive(events)
  $('SeqLength').value=drive.duration.toFixed(1)+' s'
  // Preserve focus on the preview buttons while changing the selection.
  while(list.children.length>events.length)list.lastElementChild.remove()
  for(const [i,event] of events.entries()){
   let button=list.children[i]
   if(!button){
    button=document.createElement('button')
    button.type='button';button.dataset.event=i
    button.innerHTML=`<b>${i+1}</b><span></span><small></small>${icon('eye')}`
    list.append(button)
   }
   const title=labels[event.kind],time=drive.events[i].preview.toFixed(1)+' s'
   button.querySelector('span').textContent=title
   button.querySelector('small').textContent=time
   button.title='Preview and edit '+title.toLowerCase()+' at '+time
   button.setAttribute('aria-label','Event '+(i+1)+' · '+button.title)
   button.setAttribute('aria-pressed',String(i===selected))
  }
  const {kind,side}=events[selected]
  add.disabled=events.length===3
  add.options[0].textContent=add.disabled?'3 of 3 events':'+ Add event'
  add.value=''
  const pedestrian=kind=>kind==='pedestrian'||crossingConcepts.includes(kind)
  const taken=(kind,omit=-1)=>{
   const others=events.filter((_,i)=>i!==omit)
   return others.some(e=>e.kind===kind)||pedestrian(kind)&&others.filter(e=>pedestrian(e.kind)).length>=2
  }
  for(const option of add.options)if(option.value)option.disabled=taken(option.value)
  $('SeqTitle').textContent='Edit event '+(selected+1)
  $('SeqUp').disabled=selected===0
  $('SeqDown').disabled=selected===events.length-1
  $('SeqRemove').disabled=events.length===1
  for(const option of $('SeqKind').options)option.disabled=taken(option.value,selected)
  $('SeqKind').value=kind
  $('SeqGapLabel').textContent=selected?'Gap (m)':'From start (m)'
  gap.value=events[selected].gap
  $('SeqSideField').hidden=kind==='stack'
  $('SeqSideLabel').textContent=kind==='works'?'Closed lane':['breakdown','door'].includes(kind)?'Stopped in':'Crosses from'
  $('SeqSide').value=side
  $('SeqBendField').hidden=selected!==0||!canBend(events)
  $('SeqBend').value=state.setup.scene.approach||''
  $('SeqHelp').textContent=selected?'Leave 5–200 m after event '+selected+'.':'Set the distance from the start in metres.'
  if(conceptKey(kind))$('SeqHelp').textContent+=' Crossing variant. Weather and lighting apply to the whole drive.'
  if($('Sequence').contains(document.activeElement)&&document.activeElement.disabled)
   list.children[selected].focus({preventScroll:true})
 }
 return sync
}
