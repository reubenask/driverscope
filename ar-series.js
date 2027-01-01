// One gallery selection can become separate trials, a drive with events on
// one road, or a sequence of full 30-second clips with travel in between.
import {cardById} from './ar-catalogue.js'
import {environmentField,weatherField,eventWeatherField} from './ar-journey-panel.js'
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

export function mountSeries({$,state,example,recipe,load,turn,download,change,linkDrive,linkDuration}){
 let picking=false,continuous=false,ready=false,revision=0,spacing='events'
 const sharedRoad=()=>continuous&&spacing==='events'
 const draft=()=>state.seriesDraft??=[]
 const gaps=()=>state.seriesGaps??=[]
 // Store overrides separately so editing a drive cannot change a study series.
 let weather
 const targets=new WeakMap()
 const weatherFor=clip=>targets.get(clip)??clip.recipe.scene.weather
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

 function editDrive(clips,metres,mode='events',weatherChoice){
  spacing=mode
  weather=weatherChoice
  state.seriesDraft=structuredClone(clips)
  state.seriesGaps=[...metres]
  state.seriesDraftTasks=taskSettings()
  edit('',true)
 }
 function edit(note='',linked=false){
  turn('library');draw(true,note,linked)
  $('SeriesBox').scrollIntoView({block:'start'})
  ;($('SeriesOrder').querySelector('input')??$('GallerySearch')).focus({preventScroll:true})
 }
 function removeClip(i){
  draft().splice(i,1)
  // Keep the distance following the first remaining scene on deletion.
  gaps().splice(Math.min(i,draft().length-1),1)
 }
 function updateTotal(){
  const list=draft(),n=list.length,metres=gaps().map(Number)
  let seconds=n*30,issue=''
  if(continuous&&n>=2){
   if(metres.some(d=>!Number.isInteger(d)||d<30||d>500))issue='Enter a whole number from 30 to 500 metres for each gap.'
   else try{seconds=linkDuration(list,metres,spacing)}catch(e){issue=e.message}
  }
  $('SeriesTotal').textContent=n+' of 3'+(issue||n<2?'':' · '+Math.round(seconds*10)/10+' s')
  $('SeriesError').textContent=issue
  $('SeriesSetUp').disabled=n<2||!!issue
  $('SeriesSave').disabled=n<2
 }
 function connection(i){
  const label=document.createElement('label')
  label.className='arLinkGap'
  label.innerHTML='<span>Gap '+(i+1)+' → '+(i+2)+'</span><input type="number" required min="30" max="500" step="1" inputmode="numeric" aria-describedby="arSeriesError"> m'
  const input=label.querySelector('input')
  input.dataset.gap=i
  input.value=gaps()[i]
  input.setAttribute('aria-label','Distance between '+(sharedRoad()?'events ':'clips ')+(i+1)+' and '+(i+2)+' in metres')
  input.oninput=()=>{
   gaps()[i]=input.value
   input.setAttribute('aria-invalid',String(!input.validity.valid))
   updateTotal()
  }
  return label
 }
 function redraw(note=''){
  const list=draft(),n=list.length
  $('SeriesWeather').value=weather??list[0]?.recipe.scene.weather??'Clear'
  // Intervals belong to positions in the route. Reordering scenes leaves
  // the distances between those positions unchanged.
  if(gaps().length>=n)gaps().length=Math.max(0,n-1)
  while(gaps().length<n-1)gaps().push(sharedRoad()?30:60)
  $('SeriesStatus').textContent=note
  $('SeriesReview').textContent='Review '+n+' / 3  ↑'
  updateTotal()
  $('SeriesOrder').replaceChildren(...list.map(({scene,recipe},i)=>{
   const name=cardById[scene].name
   const row=document.createElement('li'),label=document.createElement('span')
   label.textContent=(i+1)+'. '+name
   const detail=document.createElement('small')
   detail.textContent=sharedRoad()?cardById[scene].category:continuous?recipe.scene.weather+' · '+recipe.scene.light:styles[recipe.style]+' · '+recipe.scene.weather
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
    removeClip(i);redraw('Removed '+name+'.')
    const next=$('SeriesOrder').children[Math.min(i,list.length-1)]
    ;(next?.lastElementChild??$('GallerySearch')).focus()
   },'Remove '+name)
   up.disabled=i===0;down.disabled=i===n-1
   if(continuous&&i)row.append(connection(i-1))
   row.append(label)
   if(sharedRoad()&&weather==='events'){
    const clip=list[i]
    row.append(eventWeatherField(i,name,weatherFor(clip),value=>targets.set(clip,value)))
   }
   row.append(up,down,remove)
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
 function draw(open,note='',linked=false){
  revision++;picking=open;continuous=open&&linked
  $('SeriesBox').hidden=$('SeriesReview').hidden=!open
  $('GallerySeries').setAttribute('aria-expanded',String(open&&!continuous))
  $('GallerySeries').textContent=open&&!continuous?'Close series':'Study series'
  $('GalleryContinuous').setAttribute('aria-expanded',String(continuous))
  $('GalleryContinuous').textContent=continuous?'Close builder':'Continuous drive'
  $('SeriesTitle').textContent=continuous?'Continuous drive':'Study series'
  $('SeriesFormat').hidden=!continuous
  $('SeriesSpacing').value=spacing
  $('SeriesEnvironment').parentElement.hidden=$('SeriesWeather').parentElement.hidden=!sharedRoad()
  $('SeriesEnvironment').value=state.seriesEnvironment??'alpine'
  $('SeriesHelp').textContent=sharedRoad()?
   'Choose two or three events, 30–500 m apart. Choose By event to change weather along the road. Junctions show the approach only.':continuous?
   'Keep each original 30-second scene. A tunnel connects each pair of clips. Set the length of each tunnel (30–500 m).':
   'Choose two or three cards. Each 30-second drive runs separately with its own questions and results.'
  $('SeriesSetUp').textContent=continuous?'Set up drive':'Set up series'
  $('SeriesSave').hidden=$('SeriesOpen').hidden=continuous
  $('SeriesSetupHint').hidden=!continuous
  if(open&&$('GalleryCompatible').getAttribute('aria-pressed')==='true')$('GalleryCompatible').click()
  if(open&&$('GalleryCategory').value==='concepts'){
   $('GalleryCategory').value=''
   $('GalleryCategory').onchange()
  }
  $('Gallery').classList.toggle('arPicking',open)
  $('Gallery').classList.toggle('arEventPicking',sharedRoad())
  redraw(note)
 }
 function attach(){
  if(ready){draw(false);return}
  ready=true
  const open=button('Study series',()=>draw(!picking||continuous))
  open.id='arGallerySeries';open.setAttribute('aria-controls','arSeriesBox')
  open.title='Run two or three separate 30-second trials in order'
  const drive=button('Continuous drive',()=>draw(!continuous,'',true))
  drive.id='arGalleryContinuous';drive.setAttribute('aria-controls','arSeriesBox')
  drive.className='primary'
  drive.title='Arrange any two or three encounters on the same road'
  $('GalleryBuild').after(open,drive)
  const box=document.createElement('section')
  box.id='arSeriesBox';box.className='labCard'
  box.innerHTML=`<div class="seriesTitle"><h2 id="arSeriesTitle"></h2><span id="arSeriesTotal" aria-live="polite"></span></div>
   <div id="arSeriesFormat"><label>Drive format<select id="arSeriesSpacing" aria-describedby="arSeriesHelp">
    <option value="events">Events on one road</option><option value="clips">Full clips</option></select></label>
    ${environmentField('Series')}${weatherField('Series')}</div>
   <p id="arSeriesHelp"></p>
   <ol id="arSeriesOrder"></ol>
   <span id="arSeriesError" role="alert"></span>
   <div class="seriesActions"><button id="arSeriesSetUp" class="primary">Set up series</button>
    <button id="arSeriesSave">Save series</button><button id="arSeriesOpen">Open series</button>
    <input type="file" id="arSeriesFile" accept=".json" hidden>
    <small id="arSeriesSetupHint">On the next screen, choose the display and weather or save your setup.</small>
    <span id="arSeriesStatus" role="status"></span></div>`
  $('GalleryBuild').parentElement.after(box)
  $('SeriesSpacing').onchange=e=>{spacing=e.target.value;draw(true,'',true)}
  $('SeriesEnvironment').onchange=e=>{state.seriesEnvironment=e.target.value}
  $('SeriesWeather').onchange=e=>{
   if(e.target.value==='events'&&weather)for(const clip of draft())targets.set(clip,weather)
   weather=e.target.value
   redraw()
  }
  const review=button('',()=>{
   $('SeriesBox').scrollIntoView({block:'start'})
   const first=$('SeriesOrder').querySelector('input')??$('SeriesOrder').querySelector('button:not(:disabled)')??(continuous?drive:$('SeriesOpen'))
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
    state.seriesGaps=[]
    state.seriesDraftTasks=Object.fromEntries(tasks.map(key=>[key,data.tasks[key]]))
    redraw('Series loaded. Review the order before setup.')
   }catch{if(request===revision&&box.isConnected)redraw('Invalid series file. Your selection is unchanged.')}
  }
  $('SeriesSetUp').onclick=()=>{
   if(continuous){
    try{
     const presets=weather==='events'?draft().map(weatherFor):weather
     linkDrive(structuredClone(draft()),gaps().map(Number),spacing,state.seriesEnvironment,sharedRoad()?presets:undefined)
     draw(false)
    }catch(e){$('SeriesError').textContent=e.message}
    return
   }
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
  if(at>=0)removeClip(at)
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
  const journey=state.setup.scene?.journey
  const s=journey?null:state.series,scene=sceneId(state.setup.scene)
  panel.hidden=!s
  add.hidden=!!journey||!!s||!Object.hasOwn(cardById,scene)
  if(!add.hidden)add.textContent=draft().some(c=>c.scene===scene)?'Update setup in series':'+ Add this setup to a series'
  $('Duration').disabled=!!s||!!journey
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
 return {attach,pick,sync,prepare,advance,editDrive}
}
