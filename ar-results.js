import {drives,items,styles} from './ar-drive.js'
import {kinds,runRows,summarize,probes,toCSV} from './ar-study.js'
import {arWorkbench} from './ar-workbench.js'
import {recipeID,readRecipe} from './ar-recipe.js'
import {validCode} from './research-codes.js'

const storageKey='driverscope.ar.pilot.2.'
export function persist(run){
 if(run.local) localStorage.setItem(storageKey+run.id,JSON.stringify(run))
}
export function recover(){
 const runs=[]
 let invalid=0
 try{
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(storageKey))){
   try{
    const r=JSON.parse(localStorage.getItem(key))
    if(![r.id,r.participant,r.session,r.condition].every(validCode)||storageKey+r.id!==key||
     !r.local||!Array.isArray(r.stops)||r.stops.length>6)throw Error()
    r.recipe=readRecipe(r.recipe)
    if(r.stops.some((s,i)=>s.t!==r.recipe.stops[i]||!Array.isArray(s.said)||s.said.length>200))throw Error()
    runRows(r)
    if(r.reason==='in-progress')r.reason='interrupted'
    runs.push(r)
   }catch{invalid++}
  }
 }catch{invalid++}
 return {runs:runs.sort((a,b)=>String(a.started).localeCompare(String(b.started))),invalid}
}
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
const fraction=([n,d])=>d?n+' / '+d:'—'
const fractionOf=(rows,test)=>fraction([rows.filter(test).length,rows.length])
const isCued=r=>r.shown_as==='line'||r.shown_as==='marker'

// Compare like with like. Count opportunities only for items present at the
// probe. Keep phantom cues and unmatched reports in the item-level ledger.
function matrix(rows,p){
 const card=el('section','labCard arStop'),heading=el('h2','','Stop '+p.stop+'  ·  '+p.frame_s+' s  ·  '+p.situation)
 const times=[]
 if(p.first_response_ms!=='')times.push(p.first_response_ms+' ms to first response')
 if(p.total_ms!=='')times.push(p.total_ms+' ms total')
 heading.append(el('small','',times.join(' · ')||'Timing unavailable'))
 const real=rows.filter(r=>r.in_road==='yes'),summary=el('div','arTotals')
 const counts=[[real.length,real.length===1?'road item':'road items'],[fractionOf(real,r=>r.car_noticed==='yes'),'detected'],[fractionOf(real,isCued),'cued'],[fractionOf(real,r=>r.kind_match==='yes'),'recalled']]
 for(const [n,label] of counts){
  const cell=el('span')
  cell.append(el('b','',String(n)),' '+label)
  summary.append(cell)
 }
 const titles=['Road item','Car detected','Display','Reported','Believes car detected','Interpretation']
 const table=el('table','arMatrix'),head=table.createTHead().insertRow()
 table.setAttribute('aria-label','Stop '+p.stop+' · simulated scene and participant report')
 for(const name of titles){
  const h=el('th','',name)
  h.scope='col'
  head.append(h)
 }
 const body=table.createTBody()
 for(const r of rows.filter(r=>r.item||r.reported==='yes')){
  const row=body.insertRow(),item=el('th','',r.item_name||'Unmatched report')
  item.scope='row'
  const here=r.in_road==='yes',hasItem=!!r.item,detected=r.car_noticed==='yes'
  if(hasItem)item.append(el('small',here?'':'arFlag',here?'Present · '+r.view_channel:'Absent'))
  row.append(item)
  const cell=(value,state='',note='')=>{
   const td=row.insertCell()
   td.dataset.label=titles[td.cellIndex]
   td.append(el('span',state,value))
   if(note)td.append(el('small','',note))
  }
  if(!hasItem)cell('N/A','arMuted')
  else if(detected)cell(here?'Yes':'False alarm',here?'arOn':'arFlag',r.detection_confidence===''?'':Math.round(r.detection_confidence*100)+'% confidence')
  else cell(here?'Missed':'No',here?'arFlag':'arMuted')
  const cue={nothing:'None',marker:'Marker',line:'Line'}[r.shown_as]
  cell(cue||'N/A',!isCued(r)?'arMuted':here&&!r.locked_to?'arOn':'arFlag',!here&&r.delayed==='yes'?'Delayed cue':r.display_false_alarm==='yes'?'False alarm':r.cue_reason)
  cell(r.reported==='yes'?(kinds[r.reported_kind]||r.reported_kind):'No report',r.reported==='yes'?'':'arMuted')
  // This belief concerns the item as named by the participant. It is not
  // evidence about the real item if that item was not correctly recalled.
  cell(r.thinks_car_noticed||'Unknown',r.thinks_car_noticed?'':'arMuted',r.reported==='no'?'Not asked':r.kind_match!=='yes'?'About this report':'')
  cell(r.result)
 }
 card.append(heading,summary)
 if(body.rows.length)card.append(table)
 else card.append(el('p','labNote','No item was present, cued or reported at this stop.'))
 const answers=el('div','arJudgments')
 function answer(label,value,highlight=false){
  const pair=el('span')
  pair.append(label+' ',el('b',highlight?'arFlag':'',value||'Unknown'))
  answers.append(pair)
 }
 answer('Steering',p.steering+' → '+(p.believed_steering||'Unknown'),p.steering_grade==='incorrect')
 answer('Pedals',p.pedals+' → '+(p.believed_pedals||'Unknown'),p.pedals_grade==='incorrect')
 answer('Car missed anything?',p.actual_miss+' → '+(p.thinks_car_missed_something||'Unknown')+(p.confidence!==''?' ('+p.confidence+'% sure)':''),p.miss_grade==='incorrect')
 answer('Intended action',p.next_action)
 card.append(answers)
 return card
}
export function showResults(box,runs,download,say,load,exported){
 box.replaceChildren()
 if(!runs.length){box.append(el('div','labCard arEmpty','No runs yet. In Build, enter a participant code and start a run.'));return}
 const bar=el('div','labCard arBar'),pick=el('select'),out=el('div')
 pick.setAttribute('aria-label','Recorded run')
 pick.append(...runs.map((r,i)=>new Option(r.participant+' · '+r.session+' · '+r.condition+' · '+new Date(r.started).toLocaleString()+(r.finished?'':' · partial'),i)))
 pick.selectedIndex=runs.length-1
 const selected=()=>runs[pick.selectedIndex]
 bar.append(pick)
 const button=(label,fn)=>{const b=el('button','',label);b.onclick=()=>{try{fn(selected())}catch(e){say(e.message)}};bar.append(b);return b}
 button('Review setup',r=>load(r.recipe))
 button('Save all as CSV',()=>{download('driverscope-ar-results.csv',toCSV(runs.flatMap(runRows)));exported()})
 const study=button('Workbench study',r=>download('ar-'+r.id+'.json',JSON.stringify(arWorkbench(r))))
 button('Save backup',()=>{download('driverscope-ar-backup.json',JSON.stringify(runs,null,1));exported()})
 button('Delete this run',r=>{
  if(!confirm('Delete the selected run from this browser? This cannot be undone.'))return
  if(r.local)localStorage.removeItem(storageKey+r.id)
  runs.splice(pick.selectedIndex,1);showResults(box,runs,download,say,load,exported)
 })
 function draw(){
  const run=selected(),rows=runRows(run),stats=summarize(run)
  study.disabled=run.shownTime==null
  out.replaceChildren()
  out.append(el('p','arSetup',[styles[run.recipe.style],run.recipe.focus?items[run.recipe.focus].name:'Drive '+drives[run.recipe.opt.variant].name,'Setup '+recipeID(run.recipe),run.finished?'Complete':'Partial · '+run.reason,run.local?'Saved in browser':'Tab only'].join(' · ')))
  const chart=el('section','labCard arStats')
  const target=items[rows[0].target].name
  for(const [key,v,context] of [
   ['Answered stops',fraction([run.stops.length,run.recipe.stops.length]),'of scheduled stops'],
   ['Target recalled',fraction(stats.target),target],
   ['Other road users',fraction(stats.other),'recalled / present'],
   ['False AR cues',stats.falseCues,'at answered stops'],
   ['Extra reports',stats.extra,'including wrong kinds'],
   ['Confidence error',stats.n?stats.mse.toFixed(3):'—',stats.n+' definite · '+stats.unsure+' unsure']
  ]){
   const cell=el('div')
   cell.append(el('span','',key),el('b','',String(v??'—')),el('small','',context))
   chart.append(cell)
  }
  out.append(chart,el('p','labNote arLegend','Arrows show scenario → answer. Counts use road items present at answered stops. Unknown means no belief was recorded. A dash means no eligible observations.'))
  if(run.clippedMs>0)out.append(el('p','labNote','Slow frames extended this clip by approximately '+run.clippedMs+' ms. Longest drawing interval '+run.maxFrameMs+' ms. Review timing before using these responses.'))
  const details=el('details','arMethod')
  details.append(el('summary','','Scoring and exports'),el('p','labNote','Recall counts matching kinds per road item, including items outside the forward view. View labels describe drawing regions only. Other road users exclude signs. A cue can be a line or marker. False cues and extra reports are counts across answered stops. Belief refers to the reported item. Unsure is an explicit choice. N/A means there is no corresponding simulated item.'),el('p','labNote','Confidence error is the mean squared difference between certainty (0–1) and correctness (0 or 1) on “Did the car miss anything?” across '+stats.n+' definite answers. Lower is closer. Unsure answers ('+stats.unsure+') are separate. Group CSV rows by run and stop before using these values.'))
  details.append(el('p','labNote','Workbench study exports one run. Open the JSON with Analytical Workbench → Open file. Simulated signals use clip time. Answers refer to the freeze frame. The simulator never measures braking, gaze or steering response. Save backup includes all codes and responses.'))
  out.append(details)
  if(!run.stops.length)out.append(el('div','labCard arEmpty','This attempt ended before a response was submitted.'))
  for(const p of probes(run))out.append(matrix(rows.filter(r=>r.stop===p.stop),p))
 }
 pick.onchange=draw;box.append(bar,out);draw()
}
