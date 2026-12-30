import {driveOf,items,styles} from './ar-drive.js'
import {kinds,places,runRows,summarize,probes,toCSV} from './ar-study.js'
import {arWorkbench} from './ar-workbench.js'
import {recipeID,readRecipe,setupFrom} from './ar-recipe.js'
import {validCode} from './research-codes.js'
import {pauseReplay,exampleRun} from './ar-replay.js'
import {recallChart} from './ar-recall-chart.js'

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
    if(r.stops.some((s,i)=>s.t!==r.recipe.stops[i]||!Array.isArray(s.said)||s.said.length>200||
     (s.shownTime!=null&&(!Number.isFinite(s.shownTime)||s.shownTime<0||s.shownTime>60))))throw Error()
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

const locationOf=code=>places.find(([id])=>id===code)?.[1]||''
const itemName=id=>kinds[items[id]?.icon]||items[id]?.name
const region={'forward candidate':'Forward view','mirror candidate':'Mirror area','outside or edge':'At edge or outside view'}
const reasons={hidden:'tab hidden',closed:'window closed',pagehide:'page left',stopped:'stopped early',interrupted:'interrupted'}

// The script describes the detector. A planned cue can be suppressed by the
// display, arrive late, or point to the wrong item. Report the visible output separately.
function stopLabel(rows,p){
 const cues=rows.filter(isCued)
 if(p.situation==='False alarm')return cues.some(r=>r.display_false_alarm==='yes')?'False alarm shown':'False alarm suppressed'
 if(p.situation==='Empty road'&&cues.length)return 'Empty road · delayed cue'
 if(p.situation==='All detected'&&cues.length===0)return 'All detected · no cues shown'
 return p.situation
}

// Compare like with like. Count opportunities only for items present at the
// probe. Keep phantom cues and unmatched reports in the item-level ledger.
function matrix(rows,p,onReplay){
 const card=el('section','labCard arStop'),heading=el('h2'),title=el('span','arStopTitle')
 title.append(el('span','arStopTime','Pause '+p.stop+' · '+p.frame_s+' s'),stopLabel(rows,p))
 heading.append(title)
 const times=[]
 if(p.first_response_ms!=='')times.push('First response '+p.first_response_ms+' ms')
 if(p.total_ms!=='')times.push('Total '+p.total_ms+' ms')
 const actions=el('div','arStopActions')
 const replay=el('button','','Replay')
 replay.setAttribute('aria-label','Replay pause '+p.stop)
 replay.onclick=()=>onReplay(p.stop-1)
 actions.append(el('small','',times.join(' · ')||'Timing unavailable'),replay)
 heading.append(actions)
 card.tabIndex=-1
 const real=rows.filter(r=>r.in_road==='yes'),summary=el('div','arTotals')
 const counts=[[real.length,real.length===1?'road item':'road items'],[fractionOf(real,r=>r.car_noticed==='yes'),'detected'],[fractionOf(real,isCued),'with a cue'],[fractionOf(real,r=>r.kind_match==='yes'),'recalled']]
 for(const [n,label] of counts){
  const cell=el('span')
  cell.append(el('b','',String(n)),' '+label)
  summary.append(cell)
 }
 const titles=['Simulated scene','Car detection','AR display','Participant report','Participant belief','Interpretation']
 const table=el('table','arMatrix'),head=table.createTHead().insertRow()
 table.setAttribute('aria-label','Pause '+p.stop+' · simulated scene and participant report')
 for(const name of titles){
  const h=el('th','',name)
  h.scope='col'
  head.append(h)
 }
 const body=table.createTBody()
 for(const r of rows.filter(r=>r.item||r.reported==='yes')){
  const row=body.insertRow(),item=el('th','',itemName(r.item)||r.item_name||'Unmatched report')
  item.scope='row'
  const here=r.in_road==='yes',hasItem=!!r.item,detected=r.car_noticed==='yes'
  if(hasItem)item.append(el('small',here?'':'arFlag',here?[locationOf(r.true_place),region[r.view_channel]].filter(Boolean).join(' · '):'Absent'))
  row.append(item)
  const cell=(value,state='',note='')=>{
   const td=row.insertCell()
   td.dataset.label=titles[td.cellIndex]
   td.append(el('span',state,value))
   if(note)td.append(el('small','',note))
  }
  if(!hasItem)cell('N/A','arMuted')
  else if(detected)cell(here?'Detected':'False detection',here?'arOn':'arFlag',r.detection_confidence===''?'':Math.round(r.detection_confidence*100)+'% confidence')
  else cell(here?'Missed':'No',here?'arFlag':'arMuted')
  const cue={nothing:'None',marker:'Marker',line:'Line'}[r.shown_as]
  const detail=r.display_false_alarm==='yes'?'False alarm':!here&&r.delayed==='yes'?'Delayed cue':r.cue_reason
  cell(cue||'N/A',!isCued(r)?'arMuted':here&&!r.locked_to?'arOn':'arFlag',detail)
  cell(r.reported==='yes'?(kinds[r.reported_kind]||r.reported_kind):'No report',r.reported==='yes'?'':'arMuted',locationOf(r.reported_place)||(r.reported==='yes'?'Direction unknown':''))
  // This belief concerns the item as named by the participant. It is not
  // evidence about the real item if that item was not correctly recalled.
  const belief=({Yes:'Car detected it',No:'Car missed it',Unsure:'Unsure'})[r.thinks_car_noticed]
  cell(belief||'Unknown',belief?'':'arMuted',r.reported==='no'?'Not asked':r.kind_match!=='yes'?'About this report':'')
  cell(r.result,'',r.zone_match==='no'?'Different location reported':'')
 }
 card.append(heading,summary)
 if(body.rows.length)card.append(table)
 else card.append(el('p','labNote','No item was present, cued or reported at this pause.'))
 const answers=el('div','arJudgments')
 function answer(label,value,highlight=false){
  const pair=el('span')
  pair.append(label+' ',el('b',highlight?'arFlag':'',value||'Unknown'))
  answers.append(pair)
 }
 answer('Steering',p.steering+' → '+(p.believed_steering||'Unknown'),p.steering_grade==='incorrect')
 answer('Pedals',p.pedals+' → '+(p.believed_pedals||'Unknown'),p.pedals_grade==='incorrect')
 answer('Any missed detections?',p.actual_miss+' → '+(p.thinks_car_missed_something||'Unknown')+(p.confidence!==''?' ('+p.confidence+'% sure)':''),p.miss_grade==='incorrect')
 answer('Intended action',p.next_action)
 card.append(answers)
 return card
}
export function showResults(box,runs,download,say,load,exported,example=false,selectedIndex=runs.length-1){
 box.replaceChildren()
 function switchReview(demo){
  say('')
  showResults(box,runs,download,say,load,exported,demo,selectedIndex)
  const next=box.querySelector(demo?'#arExampleExit':runs.length?'select':'#arOpenExample')
  next?.focus({preventScroll:true})
  const body=box.closest('#labBody')
  if(body)body.scrollTop=0
 }
 function exampleButton(){
  const open=el('button','','Explore an example')
  open.id='arOpenExample';open.onclick=()=>switchReview(true)
  return open
 }
 function addPauses(out,run,rows,review){
  for(const p of probes(run))out.append(matrix(rows.filter(r=>r.stop===p.stop),p,review))
 }
 if(example){
  // The example never enters the recording picker, storage, or real-study downloads.
  const demo=exampleRun(),rows=runRows(demo),replay=pauseReplay(demo,rows,1)
  const body=el('div'),banner=el('div','arFiction'),back=el('button','','Exit example')
  body.id='arExampleReview'
  back.id='arExampleExit';back.onclick=()=>switchReview(false)
  banner.append(el('strong','','Synthetic example'),el('span','','Fictional responses · Kept separate from study runs'),back)
  body.append(banner,replay.card,recallChart(demo,true,download,say))
  addPauses(body,demo,rows,replay.review)
  box.append(body)
  return
 }
 if(!runs.length){
  const empty=el('section','labCard arEmpty arFirstReview')
  empty.append(el('h2','','No runs yet'),el('p','','Start a participant run in Setup or explore four pauses with fictional responses.'),exampleButton())
  box.append(empty)
  return
 }
 const bar=el('div','labCard arBar'),pick=el('select'),out=el('div')
 pick.setAttribute('aria-label','Recorded run')
 pick.append(...runs.map((r,i)=>new Option(r.participant+' · '+r.session+' · '+r.condition+' · '+new Date(r.started).toLocaleString()+(r.finished?'':' · partial'),i)))
 pick.selectedIndex=selectedIndex
 const selected=()=>runs[pick.selectedIndex]
 const controls=el('div','arRunControls'),all=el('div','arAllControls')
 controls.append(pick)
 const caption=el('span','arAllCaption',runs.length+(runs.length===1?' run':' runs'))
 all.append(caption)
 bar.append(controls,all)
 const button=(group,label,fn)=>{
  const b=el('button','',label)
  b.onclick=()=>{try{fn(selected())}catch(e){say(e.message)}}
  group.append(b)
  return b
 }
 function save(name,data){
  download(name,data)
  say('Download requested. Check that the file is saved before closing this tab.')
  exported()
 }
 button(controls,'Load setup',r=>load(r.recipe))
 button(all,'Save all as CSV',()=>save('driverscope-ar-results.csv',toCSV(runs.flatMap(runRows)))).className='primary'
 const study=button(controls,'Workbench study',r=>download('ar-'+r.id+'.json',JSON.stringify(arWorkbench(r))))
 button(all,'Save backup',()=>save('driverscope-ar-backup.json',JSON.stringify(runs,null,1)))
 button(controls,'Delete this run',r=>{
  if(!confirm('Delete this run for '+r.participant+' · '+r.session+' · '+r.condition+' from this browser? This cannot be undone.'))return
  if(r.local)localStorage.removeItem(storageKey+r.id)
  runs.splice(pick.selectedIndex,1)
  say('')
  showResults(box,runs,download,say,load,exported)
  box.querySelector('select')?.focus()
 })
 function draw(){
  const run=selected(),rows=runRows(run),stats=summarize(run)
  study.disabled=!Number.isFinite(run.shownTime)||run.phase==='intro'
  study.title=study.disabled?'This run ended before the drive began.':'Download this run as a JSON file for Analytical Workbench'
  out.replaceChildren()
  const drive=driveOf(setupFrom(run.recipe)).name
  const setup=el('div','arSetup'),tags=[styles[run.recipe.style],run.recipe.focus?itemName(run.recipe.focus):drive==='Demo'?'Demo drive':drive.startsWith('Demo')?drive:'Drive '+drive]
  if(run.assignment)tags.push('Period '+run.assignment.period)
  tags.push('Setup '+recipeID(run.recipe))
  setup.append(el('span','',tags.join(' · ')),el('span',run.finished?'arOn':'arFlag',run.finished?'Complete':'Partial · '+(reasons[run.reason]||'interrupted')),
   el('span','',run.local?'Saved in this browser':'In this tab only'))
  out.append(setup)
  const replay=run.stops.length?pauseReplay(run,rows):null
  if(replay)out.append(replay.card,recallChart(run,false,download,say))
  const chart=el('section','labCard arStats')
  chart.setAttribute('aria-label','Run summary')
  const target=itemName(rows[0].target)
  for(const [key,v,context] of [
   ['Pauses answered',fraction([run.stops.length,run.recipe.stops.length]),'of scheduled pauses'],
   ['Target recalled',fraction(stats.target),target],
   ['Other road users',fraction(stats.other),'recalled / present'],
   ['False cues',stats.falseCues,'shown at pauses'],
   ['Extra reports',stats.extra,'including wrong types'],
   ['Unsure answers',run.stops.length?stats.unsure:null,'on missed detections']
  ]){
   const cell=el('div')
   cell.append(el('span','',key),el('b','',String(v??'—')),el('small','',context))
   chart.append(cell)
  }
  out.append(chart,el('p','labNote arLegend','Arrows show the simulated state followed by the answer. “Unsure” is a response. “Unknown” means no response was recorded. A dash means no eligible events.'))
  if(run.clippedMs>0)out.append(el('p','labNote','Slow frames extended this clip by approximately '+run.clippedMs+' ms. Longest drawing interval '+run.maxFrameMs+' ms. Review timing before using these responses.'))
  const details=el('details','arMethod')
  details.append(el('summary','','How to read and export results'))
  const note=(title,text)=>{
   const line=el('p','labNote')
   line.append(el('b','',title+' '),text)
   details.append(line)
  }
  note('Recall.','Each item present at an answered pause counts once, even outside the forward view. Matching the type counts as recall. Location is checked separately. Signs are excluded from other road users. View labels describe approximate regions and cannot establish what the participant saw.')
  note('Detection and display.','A car detection may have no visible cue. Cues include both lines and markers. The belief refers to the item the participant reported. N/A means there was no corresponding simulated item.')
  note('Confidence error.',(stats.n?stats.mse.toFixed(3)+' across '+stats.n+' definite '+(stats.n===1?'answer.':'answers.'):'No scored answers.')+' For the missed detection question, this is the mean squared difference between confidence (0–1) and correctness (0 or 1). Unsure answers are excluded.')
  note('Downloads.','Workbench study saves only the selected run. Open the JSON file in Analytical Workbench. Cue CSV covers the selected run and flags excluded rows. Save all as CSV and Save backup include every run, code and response. The CSV includes a row for each item or report and preserves empty pauses and interrupted attempts. Group rows by run and pause before counting answers.')
  note('Timing.','Simulated signals follow the drive clock. Answers refer to the paused frame. Response times describe the questionnaire. No driving actions or gaze were measured.')
  out.append(details)
  if(!run.recipe.stops.length)out.append(el('div','labCard arEmpty','This drive had no scheduled questions.'))
  else if(!run.stops.length)out.append(el('div','labCard arEmpty','This attempt ended before a response was submitted.'))
  if(replay)addPauses(out,run,rows,replay.review)
  out.append(exampleButton())
 }
 pick.onchange=()=>{selectedIndex=pick.selectedIndex;say('');draw()};box.append(bar,out);draw()
}
