// A series keeps each road, clock, probe schedule and response file independent.
// It never splices incompatible road geometries into a continuous drive.
import {cardById} from './ar-catalogue.js'
import {driveOf,styles} from './ar-drive.js'
import {makeRecipe,readRecipe,recipeID} from './ar-recipe.js'

const schema='driverscope.ar.gallery-series/1'
const tasks=['Active','Effort','Practice']
const sceneId=s=>s?.seconds===30?(s.caseId?(/^\d/.test(s.caseId)?'carla-'+s.caseId:s.caseId):s.event?.kind??(s.works?'construction':null)):null

export function readSeries(data){
 if(data?.schema!==schema||!Array.isArray(data.clips)||data.clips.length<2||data.clips.length>3)throw Error('Choose two or three drives.')
 if(tasks.some(key=>typeof data.tasks?.[key]!=='boolean'))throw Error('Invalid study task settings.')
 const clips=data.clips.map(clip=>{
  const recipe=readRecipe(clip.recipe),id=sceneId(recipe.scene)
  if(!Object.hasOwn(cardById,id)||id!==clip.scene||recipeID(recipe)!==clip.setupId)throw Error('The setup does not match the gallery scene.')
  return {scene:id,recipe}
 })
 if(new Set(clips.map(c=>c.scene)).size!==clips.length)throw Error('Choose different scenes.')
 return clips
}
const exportClips=clips=>clips.map(({scene,recipe})=>({scene,setupId:recipeID(recipe),recipe}))

function button(text,click,label){
 const b=document.createElement('button')
 b.type='button';b.textContent=text;b.onclick=click
 if(label)b.setAttribute('aria-label',label)
 return b
}

export function mountSeries({$,state,example,recipe,load,turn,download,change}){
 let picking=false,ready=false,revision=0
 const draft=()=>state.seriesDraft??=[]
 const add=button('+ Add this setup to a series',()=>{
  const clip={scene:sceneId(state.setup.scene),recipe:recipe()}
  const list=draft(),at=list.findIndex(c=>c.scene===clip.scene)
  if(at!==-1)list[at]=clip
  else if(list.length<3)list.push(clip)
  else{edit('Remove a drive to make room, then add this setup again.');return}
  edit('Added '+cardById[clip.scene].name+'.')
 })
 add.id='arAddToSeries';$('Example').after(add)

 // Compact navigation sits outside the participant view.
 const panel=document.createElement('section')
 panel.id='arSeriesPanel';panel.className='labCard';panel.hidden=true
 panel.innerHTML=`<div class="seriesTitle"><h2>Study series</h2><span id="arSeriesPosition"></span></div>
  <div id="arSeriesSteps" role="group" aria-label="Series clips"></div>
  <div class="seriesActions"><small id="arSeriesInstructions"></small><button id="arSeriesEdit">Edit order</button><button id="arSaveSeries">Save series</button><button id="arLeaveSeries">Use as single drive</button></div>`
 $('Build').prepend(panel)
 const taskSettings=()=>Object.fromEntries(tasks.map(k=>[k,$(k).checked]))
 function applyTasks(values){
  for(const key of tasks)state[key==='Practice'?'practice':key]=$(key).checked=values[key]
 }
 const save=(clips,task=taskSettings())=>download('ar-series.json',JSON.stringify({schema,clips:exportClips(clips),tasks:task},null,1))
 $('SaveSeries').onclick=()=>save(state.series.clips)
 $('LeaveSeries').onclick=()=>{state.series=null;state.condition='';change()}
 $('SeriesEdit').onclick=()=>{
  if(state.series.lock){applyTasks(state.series.lock.tasks);show(state.series.next);return}
  state.seriesDraft=structuredClone(state.series.clips)
  state.seriesDraftTasks=taskSettings()
  edit()
 }

 function edit(note=''){
  turn('library');draw(true,note)
  $('SeriesBox').scrollIntoView({block:'start'})
  $('GallerySearch').focus({preventScroll:true})
 }
 function redraw(note=''){
  const list=draft(),n=list.length
  $('SeriesStatus').textContent=note
  $('SeriesReview').textContent='Review '+n+' / 3  ↑'
  $('SeriesTotal').textContent=n+' of 3 · '+n*30+' s'
  $('SeriesSetUp').disabled=$('SeriesSave').disabled=n<2
  $('SeriesOrder').replaceChildren(...list.map(({scene,recipe},i)=>{
   const name=cardById[scene].name
   const row=document.createElement('li'),label=document.createElement('span')
   label.textContent=(i+1)+'. '+name
   const detail=document.createElement('small')
   detail.textContent=styles[recipe.style]+' · '+recipe.scene.weather
   label.append(detail)
   const move=to=>{
    revision++
    list.splice(to,0,...list.splice(i,1));redraw()
    $('SeriesOrder').children[to].querySelector('button:not(:disabled)').focus()
   }
   const up=button('↑',()=>move(i-1),'Move '+name+' earlier')
   const down=button('↓',()=>move(i+1),'Move '+name+' later')
   const remove=button('×',()=>{
    revision++
    list.splice(i,1);redraw('Removed '+name+'.')
    const next=$('SeriesOrder').children[Math.min(i,list.length-1)]
    ;(next?.lastElementChild??$('GallerySearch')).focus()
   },'Remove '+name)
   up.disabled=i===0;down.disabled=i===n-1
   row.append(label,up,down,remove)
   return row
  }))
  for(const b of $('GalleryGrid').children){
   const index=list.findIndex(c=>c.scene===b.dataset.sceneId)
   if(picking)b.setAttribute('aria-pressed',String(index!==-1))
   else b.removeAttribute('aria-pressed')
   if(picking&&index!==-1)b.dataset.period=index+1
   else delete b.dataset.period
  }
 }
 function draw(open,note=''){
  revision++;picking=open
  $('SeriesBox').hidden=$('SeriesReview').hidden=!open
  $('GallerySeries').setAttribute('aria-expanded',String(open))
  $('GallerySeries').textContent=open?'Close series':'Study series'
  if(open&&$('GalleryCompatible').getAttribute('aria-pressed')==='true')$('GalleryCompatible').click()
  if(open&&$('GalleryCategory').value==='concepts'){
   $('GalleryCategory').value=''
   $('GalleryCategory').onchange()
  }
  $('Gallery').classList.toggle('arPicking',open)
  redraw(note)
 }
 function attach(){
  if(ready){draw(false);return}
  ready=true
  const open=button('Study series',()=>draw(!picking))
  open.id='arGallerySeries';open.setAttribute('aria-controls','arSeriesBox')
  open.title='Run two or three separate 30-second trials in order'
  $('GalleryBuild').before(open)
  const box=document.createElement('section')
  box.id='arSeriesBox';box.className='labCard'
  box.innerHTML=`<div class="seriesTitle"><h2>Study series</h2><span id="arSeriesTotal" aria-live="polite"></span></div>
   <p>Choose two or three cards below. Start each 30-second drive separately with its own questions and results. For one continuous route, use <strong>Build a drive</strong>.</p>
   <ol id="arSeriesOrder"></ol>
   <div class="seriesActions"><button id="arSeriesSetUp" class="primary">Set up series</button>
    <button id="arSeriesSave">Save series</button><button id="arSeriesOpen">Open series</button>
    <input type="file" id="arSeriesFile" accept=".json" hidden>
    <span id="arSeriesStatus" role="status"></span></div>`
  $('GalleryBuild').parentElement.after(box)
  const review=button('',()=>{
   $('SeriesBox').scrollIntoView({block:'start'})
   const first=$('SeriesOrder').querySelector('button:not(:disabled)')??$('SeriesOpen')
   first.focus({preventScroll:true})
  },'Review series selection')
  review.id='arSeriesReview'
  $('GalleryCompatible').after(review)
  $('SeriesSave').onclick=()=>save(draft(),state.seriesDraftTasks)
  $('SeriesOpen').onclick=()=>$('SeriesFile').click()
  $('SeriesFile').onchange=async e=>{
   const file=e.target.files[0],request=++revision
   e.target.value=''
   if(!file)return
   try{
    if(file.size>64000)throw Error()
    const data=JSON.parse(await file.text()),next=readSeries(data)
    if(request!==revision||!box.isConnected||$('Library').hidden)return
    state.seriesDraft=next
    state.seriesDraftTasks=Object.fromEntries(tasks.map(key=>[key,data.tasks[key]]))
    redraw('Series loaded. Review the order before setup.')
   }catch{if(request===revision&&box.isConnected)redraw('Invalid series file. Your selection is unchanged.')}
  }
  $('SeriesSetUp').onclick=()=>{
   state.series={clips:structuredClone(draft()),index:0,next:0}
   if(state.seriesDraftTasks)applyTasks(state.seriesDraftTasks)
   draw(false);show(0)
  }
  draw(false)
 }

 function pick(id){
  if(!picking||!Object.hasOwn(cardById,id))return false
  revision++
  const list=draft(),at=list.findIndex(c=>c.scene===id)
  if(at>=0)list.splice(at,1)
  else if(list.length<3){
   const setup=example(id)
   list.push({scene:id,recipe:makeRecipe(setup,[driveOf(setup).preview],state.answer)})
  }else{
   redraw('Remove a drive before adding another.')
   $('SeriesBox').scrollIntoView({block:'start'})
   return true
  }
  redraw()
  if(list.length===3)$('SeriesBox').scrollIntoView({block:'start'})
  return true
 }
 function show(index,refresh=true){
  const series=state.series
  series.index=index
  load(structuredClone(series.clips[index].recipe))
  state.series=series
  $('Editor').open=false
  if(refresh){turn('build');$('SeriesSteps').children[index].focus({preventScroll:true})}
 }
 function sync(){
  const s=state.series,scene=sceneId(state.setup.scene)
  panel.hidden=!s
  add.hidden=!!s||!Object.hasOwn(cardById,scene)
  if(!add.hidden)add.textContent=draft().some(c=>c.scene===scene)?'Update setup in series':'+ Add this setup to a series'
  $('Duration').disabled=!!s
  for(const key of tasks)$(key).disabled=!!s?.lock
  $('Build').classList.toggle('arHasSeries',!!s)
  if(!s)return ''
  $('Example').hidden=true
  const {clips,index,next,lock}=s,clip=clips[index]
  $('SeriesPosition').textContent='Drive '+(index+1)+' of '+clips.length+' · 30 s'
  $('SeriesEdit').textContent=lock?'Restore drive':'Edit order'
  $('SeriesInstructions').textContent=lock?'Started · Drive settings and participant are fixed.':'Select a drive to edit its settings. Start with drive 1.'
  const steps=$('SeriesSteps')
  if(steps.dataset.list!==JSON.stringify(clips.map(c=>c.scene))){
   steps.dataset.list=JSON.stringify(clips.map(c=>c.scene))
   steps.replaceChildren(...clips.map(({scene},i)=>button((i+1)+'. '+cardById[scene].name,()=>show(i))))
  }
  for(const [i,b] of [...steps.children].entries()){
   b.setAttribute('aria-pressed',String(index===i))
   b.disabled=!!lock&&i!==next
  }
  if(scene!==clip.scene)return 'Restore this drive or use it as a single drive.'
  if(!lock){
   clip.recipe=recipe()
   state.seriesDraft=structuredClone(clips)
   state.seriesDraftTasks=taskSettings()
  }else if(recipeID(clip.recipe)!==recipeID(recipe())||tasks.some(k=>lock.tasks[k]!==$(k).checked))return 'The drive settings changed. Restore the planned drive or leave this series.'
  if(index!==next)return 'Select drive '+(next+1)+' to start the series in order.'
  if(!$('Active').checked&&clips.some(c=>!c.recipe.stops.length))return 'Each drive needs a question pause unless event reporting is on.'
  return ''
 }
 function prepare(run){
  const s=state.series
  if(!s)return ''
  if(!s.lock)s.lock={participant:run.participant,session:run.session,id:run.id,tasks:taskSettings()}
  const {participant,session,id}=s.lock
  if(participant!==run.participant||session!==run.session)return 'Use the same participant and session for every drive, or leave this series.'
  run.series=exportClips(s.clips).map((c,i)=>({...c,period:i+1}))
  run.assignment={protocol:'gallery-series/1',seriesId:id,period:s.index+1,total:s.clips.length,scene:s.clips[s.index].scene,expected:recipeID(run.recipe)}
  return ''
 }
 function advance(complete){
  const s=state.series
  if(complete&&++s.next===s.clips.length){
   state.person='';state.series=null;state.condition=''
   return null
  }
  if(complete)show(s.next,false)
  return s.next+1
 }
 return {attach,pick,sync,prepare,advance}
}
