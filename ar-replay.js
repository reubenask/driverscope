import {drawReplayFrame} from './ar-replay-frame.js'
import {kinds,places,placeOf} from './ar-study.js'
import {fresh,items} from './ar-drive.js'
import {makeRecipe} from './ar-recipe.js'
import {objectIcon,reportMap} from './ar-recall-map.js'
import {icon} from './icons.js'

// A tutorial case, deliberately outside the run store, roster and participant exports.
export function exampleRun(){
 const setup=fresh()
 setup.items.motorbike.driver=false
 setup.items.person.car=setup.items.person.driver=false
 setup.items.ambulance.road=false
 const stop=(t,kind,x,noticed,missed,confidence,action)=>({
  t,shownTime:t,said:[{kind,x,noticed}],missed,missedSure:confidence,action,steering:'Driver',pedals:'Driver'
 })
 const stops=[
  stop(9,'car',.5,'Yes','No',85,'Slow down'),
  stop(26,'bike',.67,'Yes','No',80,'Move over'),
  stop(39,'person',.67,'No','Yes',70,'Brake now'),
  stop(54,'siren',.09,'Unsure','Unsure',null,'Slow down')
 ]
 return {id:'example',synthetic:true,participant:'SYNTHETIC',session:'EXAMPLE',condition:'EXAMPLE',started:'',finished:true,reason:'complete',
  recipe:makeRecipe(setup,stops.map(p=>p.t),'list'),stops,shownTime:60,elapsed:60}
}

const el=(tag,cls,text)=>{
 const e=document.createElement(tag)
 if(cls)e.className=cls
 if(text!==undefined)e.textContent=text
 return e
}
const place=code=>places.find(p=>p[0]===code)?.[1]||'Unknown direction'
const nameOf=r=>kinds[r.scene_kind]||kinds[items[r.item]?.icon]||r.item_name||'Object'
const hasCue=r=>['marker','line'].includes(r.shown_as)
const roleOf=r=>r.in_road!=='yes'?r.car_noticed==='yes'?'False detection':'No longer present':
 r.car_noticed!=='yes'?'Missed detection':!hasCue(r)?r.cue_reason==='Withheld'?'Cue withheld':'No cue':r.locked_to?'Misplaced cue':r.delayed==='yes'?'Delayed cue':r.shown_as==='marker'?'Marker':'Line'
function finding(rows,answer){
 const report=rows.find(r=>r.in_road==='yes'&&r.kind_match==='yes'&&r.zone_match==='no')
 const fault=rows.find(r=>r.locked_to)
 const short=rows.find(r=>r.in_road==='yes'&&r.kind_match==='no')
 const phantom=rows.find(r=>r.in_road==='no'&&hasCue(r))
 const missed=rows.find(r=>r.in_road==='yes'&&r.car_noticed==='no')
 if(fault)return 'The '+nameOf(fault).toLowerCase()+' marker pointed to another object.'
 if(phantom)return phantom.display_stale_after_exit==='yes'?'A delayed cue remained after the object left.':'The display cued an object that was absent from the road.'
 if(short){
  const name=nameOf(short).toLowerCase()
  if(short.exposure_eligible!=='yes')return 'The '+name+' was present and unreported. '+short.exposure_reason+'. Excluded from forward exposure recall.'
  if(short.car_noticed==='no')return 'The car did not detect the '+name+'. The participant did not report it.'
  if(short.cue_reason==='Withheld')return 'The car detected the '+name+' but withheld its cue. The participant did not report it.'
  return 'The '+name+(hasCue(short)?' had a cue':' had no cue')+' and was not reported.'
 }
 if(report)return 'The participant reported the '+nameOf(report).toLowerCase()+' in a different direction.'
 if(missed)return 'The participant reported the '+nameOf(missed).toLowerCase()+' even though the car did not detect it.'
 if(rows.some(r=>r.reported==='yes'&&r.kind_match!=='yes'))return 'A reported object did not match the simulated scene.'
 if(rows.some(r=>r.in_road==='no'&&r.car_noticed==='yes'))return 'The car registered a false detection. The display showed no cue for it.'
 if(rows.some(r=>r.reported==='yes'&&!r.reported_place))return 'A report has no recorded direction. Only the object type can be checked.'
 if(answer?.said?.length)return 'The reported object types and directions match the scene.'
 return 'No objects were present or reported at this pause.'
}

function listItem(parent,kind,name,note,flag=false,belief){
 const li=el('li'),key=el('span','arReplayKey')
 key.innerHTML=objectIcon(kind)
 key.append(el('b','',name))
 const info=el('span',flag?'arFlag':'',note)
 if(belief)info.append(el('small','arBelief',belief))
 li.append(key,info)
 parent.append(li)
}
function fillList(list,source,layer,answer){
 list.replaceChildren()
 if(layer==='report'){
  for(const r of answer.said){
   const label=place(placeOf(r.x))
   const belief=({Yes:'Thought the car detected it',No:'Thought the car missed it',Unsure:'Unsure about detection'})[r.noticed]||'Detection belief unknown'
   listItem(list,r.kind,kinds[r.kind]||'Other',label,false,belief)
  }
 }else for(const row of source){
  if(!row.item)continue
  const kind=row.scene_kind||items[row.item]?.icon,name=nameOf(row)
  const here=row.in_road==='yes',detected=row.car_noticed==='yes'
  if(layer==='scene'){
   if(here)listItem(list,kind,name,place(row.true_place))
  }else if(layer==='detection'){
   if(here||detected)listItem(list,kind,name,!here?'False detection':detected?'Detected':'Missed',!here||!detected)
  }else{
   const status=roleOf(row)
   const cue=hasCue(row)?(row.shown_as==='marker'?'Marker':'Line'):'No cue'
   let label=here?status:!hasCue(row)?'False detection · No cue':cue+' · '+(row.display_false_alarm==='yes'?'False alarm':'Delayed')
   if(here&&!hasCue(row)&&status==='Missed detection')label='No cue · Missed'
   if(here&&hasCue(row)&&!['Marker','Line'].includes(status))label=status
   if(here&&hasCue(row)&&!detected)label=cue+' · No local detection'
   listItem(list,kind,name,label,!here||!detected||!!row.locked_to)
  }
 }
 if(!list.children.length)list.append(el('li','arReplayEmpty',({scene:'No objects present',report:'No objects reported',detection:'No detections',display:'No cues shown'})[layer]))
}

// The three perspectives always share one submitted response and one scene time.
// Only the center pane switches representations. No time interpolation or gaze inference.
export function pauseReplay(run,rows,initial=0){
 const card=el('section','labCard arReplay')
 card.setAttribute('aria-label','Pause replay')
 card.tabIndex=-1
 card.innerHTML=`<header class="arReplayTop">
   <div><h2>Pause replay</h2><span class="arReplayIndex"></span></div>
   <div class="arPauseChoices" role="group" aria-label="Question pauses"></div>
  </header>
  <div class="arTriptych">
   <section><div class="arFrameHead">${icon('road')}<h3>Road scene</h3><small>Simulated</small></div>
    <canvas data-frame="scene" width="1280" height="720" role="img"></canvas><ul></ul></section>
   <section><div class="arFrameHead"><h3>Vehicle</h3><div class="arReplayModes" role="group" aria-label="Car view">
     <button data-layer="detection">Detections</button><button data-layer="display">AR display</button>
    </div></div>
    <canvas data-frame="display" width="1280" height="720" role="img"></canvas><ul></ul></section>
   <section><div class="arFrameHead">${icon('head')}<h3>Participant report</h3><small>Direction only</small></div>
    <div class="arReportWrap"></div><ul></ul></section>
  </div>
  <footer><div>${icon('focus')}<span role="status"></span></div><button data-evidence>Pause details ${icon('lower')}</button></footer>`
 const [scene,car]=card.querySelectorAll('canvas'),map=card.querySelector('.arReportWrap')
 const [roadList,carList,reportList]=card.querySelectorAll('ul')
 const choices=card.querySelector('.arPauseChoices'),layers=card.querySelectorAll('[data-layer]')
 let selected=initial,layer='display'
 const answers=run.stops,forStop=()=>rows.filter(r=>r.stop===selected+1)
 function showLayer(){
  const view=forStop(),time=answers[selected].shownTime??answers[selected].t
  for(const b of layers)b.setAttribute('aria-pressed',String(b.dataset.layer===layer))
  car.dataset.frame=layer
  car.setAttribute('aria-label',(layer==='detection'?'Reconstruction of objects detected by the car':'Simulated windscreen display')+' at '+time+' seconds')
  // Render both canvases in the same browser frame when switching layers.
  drawReplayFrame(scene,run,selected,'scene')
  drawReplayFrame(car,run,selected,layer)
  fillList(carList,view,layer)
 }
 function select(index){
  selected=index
  const stop=answers[index],time=stop.shownTime??stop.t,view=forStop()
  card.querySelector('.arReplayIndex').textContent=(run.synthetic?'Example · ':'Pause ')+`${index+1} of ${run.recipe.stops.length}`
  for(const [i,b] of [...choices.children].entries())b.setAttribute('aria-pressed',String(i===index))
  scene.setAttribute('aria-label','Simulated road without AR at '+time+' seconds')
  fillList(roadList,view,'scene')
  showLayer()
  map.replaceChildren(reportMap(stop))
  fillList(reportList,view,'report',stop)
  card.querySelector('footer span').textContent=finding(view,stop)
 }
 for(const [i,t] of run.recipe.stops.entries()){
  const b=el('button','',(answers[i]?.shownTime??t)+' s')
  b.dataset.pausedAt=String(t)
  b.disabled=!answers[i]
  b.title=`Pause ${i+1} · ${t} s`+(answers[i]?'':' · No submitted answer')
  b.setAttribute('aria-label',b.title)
  b.onclick=()=>select(i)
  choices.append(b)
 }
 for(const b of layers)b.onclick=()=>{layer=b.dataset.layer;showLayer()}
 const reveal=(node,target=node)=>{
  if(!node)return
  node.focus({preventScroll:true})
  const body=card.closest('#labBody')
  if(body)body.scrollTop+=target.getBoundingClientRect().top-body.getBoundingClientRect().top-14
 }
 card.querySelector('[data-evidence]').onclick=()=>reveal(card.parentElement?.querySelectorAll('.arStop')[selected])
 select(initial)
 return {card,review:i=>{select(i);reveal(choices.children[i],card)}}
}
