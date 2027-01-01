import {cardById} from './ar-catalogue.js'
import {driveOf,items} from './ar-drive.js'
import {journeyRoutes,linkRecipe} from './ar-recipe.js'
import {lightLevels} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'

const displayTime=n=>Math.round(n*10)/10+' s'
export const weatherField=id=>`<label class="ajEnvironment">Weather<select id="ar${id}Weather">
 <option value="events">By event</option><optgroup label="Whole drive">${conditions.map(v=>`<option>${v}</option>`).join('')}</optgroup>
</select></label>`
export const environmentField=id=>`<label class="ajEnvironment">Environment<select id="ar${id}Environment">${Object.entries(journeyRoutes).map(([route,name])=>`<option value="${route}">${name}</option>`).join('')}</select></label>`
const approaches={
 'carla-02':'Oncoming traffic at a left turn','carla-03':'Cross traffic at a right turn',
 'carla-06':'Cyclist at a turn','carla-17':'Crate in the next lane','carla-19':'Cyclist crossing',
 'carla-19a':'Stopped car in the next lane','concept-redlight':'Red light at a junction',
 'concept-crossing':'Marked crossing','concept-left':'Left turn approach','concept-right':'Right turn approach',
 'concept-night':'Pedestrian in low visibility','concept-drift':'Lane departure warning',
 'carla-10':'Traffic at an exit','carla-21':'Passing traffic by parked cars',
 'carla-07':'Through traffic at a merge','concept-parking':'Parking space ahead'
}
const nameOf=leg=>(leg.event&&approaches[leg.id])||cardById[leg.id].name
const previewAt=leg=>Math.round((leg.start+leg.drive.preview)*10)/10
// Give each pause exactly one owner, even where two event windows meet.
// Follow a retained event's trigger when its approach time changes.
function movePauses(times,before,after){
 if(!times.length)return []
 const result=after.legs.filter(leg=>!before.legs.some(p=>p.id===leg.id)).map(previewAt)
 for(const t of times){
  const {leg,gap}=before.locate(t)
  if(gap){
   const next=after.gaps[gap.index]
   const ratio=(t-gap.start)/gap.duration
   if(next)result.push(next.start+ratio*next.duration)
   else if(after.sameRoad&&after.legs[gap.index+1]){
    const from=after.legs[gap.index].trigger,to=after.legs[gap.index+1].trigger
    result.push(from+ratio*(to-from))
   }
   continue
  }
  const next=after.legs.find(l=>l.id===leg.id)
  if(!next)continue
  const anchor=l=>l.trigger??previewAt(l)
  const mapped=t===previewAt(leg)?previewAt(next):anchor(next)+(t-anchor(leg))
  const edge=after.sameRoad?.1:0
  result.push(Math.max(next.start+edge,Math.min(next.end-edge,mapped)))
 }
 const round=t=>Math.max(1,Math.min(after.duration-1,Math.round(t*10)/10))
 const unique=[...new Set(result.map(round))].sort((a,b)=>a-b)
 if(unique.length>6)throw Error('Reduce the number of pauses to six before adding another scene.')
 return unique
}
const choice=(name,values,value,action)=>{
 const label=document.createElement('label'),select=document.createElement('select')
 label.textContent=name
 for(const v of values)select.add(new Option(v[0].toUpperCase()+v.slice(1),v))
 select.value=value;select.onchange=()=>action(select.value)
 label.append(select);return label
}

export function eventWeatherField(index,name,value,update){
 const label=choice('Weather',conditions,value,update),select=label.querySelector('select')
 label.className='ajEventWeather'
 select.dataset.eventWeather=index
 select.setAttribute('aria-label','Weather for event '+(index+1)+' · '+name)
 return label
}

export function mountJourney({$,state,load,turn,change,pause,paint,edit}){
 const panel=document.createElement('section')
 panel.id='arJourney';panel.className='labCard';panel.hidden=true
 panel.innerHTML=`<div class="ajIntro"><h2>Continuous drive</h2><span id="arJourneySummary"></span>${environmentField('Journey')}${weatherField('Journey')}<button id="arJourneyEdit">Edit order &amp; gaps</button></div>
  <div id="arJourneySteps" role="group" aria-label="Preview route sections"></div>
  <div class="ajFoot"><span id="arJourneyNow"></span><button id="arJourneyPauses"></button></div>`
 $('Build').prepend(panel)
 const config=document.createElement('details')
 config.id='arJourneyConfig';config.hidden=true
 config.innerHTML='<summary>Scenario settings</summary><p></p><div></div>'
 $('Editor').before(config)
 const steps=$('JourneySteps')
 const environment=$('JourneyEnvironment')
 const weather=$('JourneyWeather')
 weather.onchange=()=>customize(null,(recipe,journey)=>{
  if(weather.value==='events')journey.weatherByEvent=true
  else{
   delete journey.weatherByEvent
   recipe.scene.weather=weather.value
  }
 })
 environment.onchange=()=>{
  // Keep the event clock, any custom pauses and the current preview position.
  state.setup.scene={...state.setup.scene,route:environment.value}
  change()
 }
 const spec=()=>state.setup.scene.journey
 const jump=t=>{pause();state.t=t;paint()}
 const pauses=()=>driveOf(state.setup).legs.map(previewAt)
 let savedStops,previous
 $('JourneyEdit').onclick=()=>{pause();edit(spec().clips,spec().gaps,spec().spacing??'clips',sameRoad()?weather.value:undefined)}
 $('JourneyPauses').onclick=()=>{
  if(state.stops.length){savedStops=state.stops;state.stops=[]}
  else state.stops=savedStops??pauses()
  change()
 }
 function customize(i,mutate){
  const {scene}=state.setup
  const journey=structuredClone(spec())
  if(i===null)journey.clips.forEach(({recipe})=>mutate(recipe,journey))
  else mutate(journey.clips[i].recipe)
  const first=journey.clips[0].recipe.scene
  state.setup.scene={...scene,journey,light:first.light,weather:first.weather}
  const suppressed=savedStops
  change()
  savedStops=suppressed
 }
 function climate(index,scene){
  const row=document.createElement('div')
  row.className='arPair ajClimate'
  for(const [key,label,values] of [['light','Light',Object.keys(lightLevels)],['weather','Weather',conditions]]){
   if(key==='weather'&&spec().weatherByEvent)continue
   row.append(choice(label,values,scene[key],v=>customize(index,r=>r.scene[key]=v)))
  }
  return row
 }
 function options(leg){
  const {index,recipe}=leg
  const box=document.createElement('fieldset'),title=document.createElement('legend')
  title.textContent=(index+1)+'. '+nameOf(leg)
  box.append(title)
  if(!sameRoad())box.append(climate(index,recipe.scene))
  for(const key of Object.keys(leg.drive.items)){
   const f=recipe.items[key]
   const value=!f.road?(f.car?'False detection':'Absent'):!f.car?'Missed':f.driver?'Allow cue':'Withhold cue'
   const select=choice(items[key].name,['Allow cue','Withhold cue','Missed','Absent','False detection'],value,v=>customize(index,r=>{
    r.focus=null
    r.items[key]={road:!['Absent','False detection'].includes(v),car:!['Absent','Missed'].includes(v),driver:['Allow cue','False detection'].includes(v)}
   }))
   box.append(select)
  }
  return box
 }
 function sameRoad(){return spec().spacing==='events'}
 function sectionButton(label,detail,t,kind,leg){
  const b=document.createElement('button'),small=document.createElement('small')
  b.type='button';b.className=kind;b.textContent=label;small.textContent=detail
  b.append(small);b.onclick=()=>jump(t)
  b.title='Preview at '+displayTime(t)
  if(!leg||!spec().weatherByEvent){steps.append(b);return}
  const section=document.createElement('div')
  section.className='ajEvent'
  section.append(b,eventWeatherField(leg.index,nameOf(leg),leg.recipe.scene.weather,
   value=>customize(leg.index,r=>r.scene.weather=value)))
  steps.append(section)
 }
 function sync(){
  const route=state.setup.scene?.journey
  panel.hidden=config.hidden=!route
  $('Rows').closest('.arItems').hidden=!!route
  if(!route){previous=null;savedStops=null;return}
  $('Editor').hidden=true
  const d=driveOf(state.setup)
  environment.parentElement.hidden=weather.parentElement.hidden=!d.sameRoad
  if(d.sameRoad)environment.value=state.seriesEnvironment=state.setup.scene.route
  if(d.sameRoad)weather.value=route.weatherByEvent?'events':state.setup.scene.weather
  $('JourneyPauses').textContent=state.stops.length?'Skip all question pauses':'Restore question pauses'
  if(previous!==route){
   const focused=[...config.querySelectorAll('select')].indexOf(document.activeElement)
   const selected=[...steps.querySelectorAll('select')].indexOf(document.activeElement)
   savedStops=null;previous=route
   const total=d.distanceAt(d.duration)
   panel.querySelector('h2').textContent=d.sameRoad?'One road':'Full clips'
   $('JourneySummary').textContent=d.legs.length+(d.sameRoad?' events':' scenarios')+' · '+Math.round(total).toLocaleString()+' m · '+displayTime(d.duration)
   steps.replaceChildren()
   for(const leg of d.legs){
    const gap=d.gaps[leg.index-1]
    if(gap)sectionButton(gap.length+' m','Gap',(gap.start+gap.end)/2,'ajGap')
    const detail=d.sameRoad?leg.station+' m · '+displayTime(previewAt(leg)):displayTime(leg.start)+' – '+displayTime(leg.end)
    sectionButton((leg.index+1)+'. '+nameOf(leg),detail,previewAt(leg),'ajScene',leg)
   }
   if(selected>=0)steps.querySelectorAll('select')[selected]?.focus({preventScroll:true})
   config.querySelector('p').textContent=d.sameRoad?
    (route.weatherByEvent?'Weather changes gradually between event markers.':'Choose By event above to vary the weather.')+
    ' Lighting stays the same. Choose detection and cues per event. Junctions show the approach only. The driver stays in the through lane.':
    'Choose the weather, lighting and simulated detection for each clip. The camera and display apply to the full drive.'
   const shared=d.sameRoad?[climate(null,state.setup.scene)]:[]
   config.querySelector('div').replaceChildren(...shared,...d.legs.map(options))
   if(focused>=0)config.querySelectorAll('select')[focused]?.focus({preventScroll:true})
  }
  for(const gap of d.gaps){
   const band=document.createElement('span')
   band.className='ajBand'
   band.style.left=100*gap.start/d.duration+'%'
   band.style.width=100*gap.duration/d.duration+'%'
   band.title='Between clips · '+gap.length+' m'
   $('Ticks').append(band)
  }
  if(d.sameRoad)for(const leg of d.legs){
   const mark=document.createElement('span')
   mark.className='ajStation'
   mark.style.left=100*leg.trigger/d.duration+'%'
   mark.title=nameOf(leg)+' · '+leg.station+' m'
   $('Ticks').append(mark)
  }
 }
 function track(s){
  if(!s.section)return
  const part=s.section,link=part.kind==='connector',i=part.number-1
  const current=sameRoad()?i:2*i+(link?1:0)
  for(const [n,b] of steps.querySelectorAll('button').entries())b.setAttribute('aria-current',n===current?'step':'false')
  let location=link?'Between clips · '+Math.round(s.link.length-s.link.position)+' m left':'Scene '+(i+1)+' of '+spec().clips.length
  if(sameRoad()){
   const target=driveOf(state.setup).legs.find(leg=>leg.station>=s.distance-.01)
   const left=target&&Math.round(target.station-s.distance)
   location=target?(left?left+' m to event ':'At event ')+(target.index+1):'Past final event'
  }
  $('JourneyNow').textContent=Math.round(s.distance)+' m travelled · '+location+(spec().weatherByEvent?' · '+part.scene.weather:'')
 }
 function start(clips,gaps,fresh=false,spacing='events',route='alpine',eventWeather){
  const old=state.setup
  const next=linkRecipe(clips,gaps,state.answer,spacing,route,eventWeather)
  let suppressed
  if(old.scene?.journey&&!fresh){
   next.style=old.style
   next.opt={...old.opt,target:driveOf(next).items[old.opt.target]?old.opt.target:next.opt.target}
   if(old.scene.cockpit)next.scene.cockpit=old.scene.cockpit
   else delete next.scene.cockpit
   const before=driveOf(old),after=driveOf(next)
   if(before.sameRoad&&after.sameRoad){
    // Keep lighting when changing which event comes first.
    next.scene.light=old.scene.light
   }
   const sameEvents=before.sameRoad&&after.sameRoad&&before.legs.length===after.legs.length&&
    before.legs.every((l,i)=>l.id===after.legs[i].id&&l.station===after.legs[i].station)
   next.stops=sameEvents?state.stops:movePauses(state.stops,before,after)
   if(sameEvents)suppressed=savedStops
  }
  pause();load(next);turn('build')
  savedStops=suppressed
  $('Play').focus({preventScroll:true})
 }
 return {sync,track,start}
}
