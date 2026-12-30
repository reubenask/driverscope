import {cueRecall,cueRows} from './ar-cue-recall.js'
import {toCSV} from './ar-study.js'
import {icon} from './icons.js'

const fraction=group=>group.total?group.recalled+' / '+group.total:'—'
const bar=(name,group)=>`<div class="arRecallRow">
 <span>${name}</span>
 <span aria-hidden="true" class="arRecallTrack${group.total?'':' unavailable'}"><i style="width:${group.total?100*group.recalled/group.total:0}%"></i></span>
 <b aria-label="${group.total?group.recalled+' of '+group.total+' reported':'No eligible road users'}">${fraction(group)}</b>
</div>`

export function recallChart(run,example,download,say){
 const card=document.createElement('section')
 card.className='labCard arRecall'
 card.setAttribute('aria-label','Recall by cue')
 card.innerHTML=`<header><h2>Recall by cue</h2>
  <div><div class="arScope" role="group" aria-label="Pauses to compare">
    <button data-scope="all">All pauses</button><button data-scope="mixed">Mixed pauses</button>
   </div><button data-cue-export>${icon('save')} Cue CSV</button></div></header>
  <div aria-live="polite" aria-atomic="true"><div class="arRecallBody"></div><p></p></div>
  <details><summary>How recall is counted</summary>
   <p>Each road user present at an answered pause counts once. A report counts when its type matches, even if the direction differs. Extra reports, speed signs and false detections stay out of both fractions.</p>
   <p>Mixed pauses include road users with and without a cue in the same scene. A marker or line counts for its intended object even if it appeared late or in the wrong place. The CSV flags these cases and identifies excluded rows.</p>
   <p>These counts describe recall. They cannot establish where someone looked or whether a cue changed what they remembered.</p>
  </details>`
 let mixedOnly=false
 const switches=card.querySelectorAll('[data-scope]')
 function draw(){
  for(const b of switches)b.setAttribute('aria-pressed',String(mixedOnly===(b.dataset.scope==='mixed')))
  const result=cueRecall(run,{mixedOnly})
  const {withCue,none,marker,line,selectedPauses,extraReports,wrongLocks,delayed}=result
  card.querySelector('.arRecallBody').innerHTML=`<div class="arRecallBars">
   ${bar('With a cue',withCue)}${bar('Without a cue',none)}</div>
   <div class="arRecallStats">
    <div><span>Marker</span><strong>${fraction(marker)}</strong></div>
    <div><span>Line only</span><strong>${fraction(line)}</strong></div>
    <div><span>Extra reports</span><strong>${selectedPauses?extraReports:'—'}</strong></div>
   </div>`
  let note
  if(!selectedPauses)note='No answered pause included both a cued and an uncued road user.'
  else if(!withCue.total&&!none.total)note='No road users were present at the answered pauses.'
  else{
   const times=mixedOnly?[...new Set(cueRows(run,{mixedOnly}).filter(r=>r.included==='yes').map(r=>r.frame_s+' s'))]:[]
   const period=mixedOnly?'mixed pauses ('+times.join(', ')+')':selectedPauses+' answered '+(selectedPauses===1?'pause':'pauses')
   note='Matching reports / road users present at '+period+'. False cues excluded. A dash means no eligible road users.'
  }
  if(wrongLocks||delayed)note+=' Delayed cues ('+delayed+') and misplaced markers ('+wrongLocks+') are flagged in the CSV.'
  card.querySelector('p').textContent=(example?'Simulated reports · ':'')+note
 }
 for(const b of switches)b.onclick=()=>{mixedOnly=b.dataset.scope==='mixed';draw()}
 card.querySelector('[data-cue-export]').onclick=()=>{
  try{
   const name=example?'synthetic-example':run.id
   download('ar-recall-'+name+(mixedOnly?'-mixed':'-all')+'.csv',toCSV(cueRows(run,{mixedOnly})))
   say(example?'Example CSV requested. All responses are simulated.':'Cue CSV requested for this run. Save all runs separately for a full backup.')
  }catch(error){say(error.message)}
 }
 draw()
 return card
}
