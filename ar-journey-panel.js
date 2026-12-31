import {cardById} from './ar-catalogue.js'
import {driveOf,items} from './ar-drive.js'
import {linkRecipe} from './ar-recipe.js'
import {lightLevels} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'

const displayTime=n=>Math.round(n*10)/10+' s'
const nameOf=leg=>cardById[leg.id].name
const choice=(name,values,value,action)=>{
 const label=document.createElement('label'),select=document.createElement('select')
 label.textContent=name
 for(const v of values)select.add(new Option(v[0].toUpperCase()+v.slice(1),v))
 select.value=value;select.onchange=()=>action(select.value)
 label.append(select);return label
}

export function mountJourney({$,state,load,turn,change,pause,paint,edit}){
 const panel=document.createElement('section')
 panel.id='arJourney';panel.className='labCard';panel.hidden=true
 panel.innerHTML=`<div class="ajIntro"><h2>Continuous drive</h2><span id="arJourneySummary"></span><button id="arJourneyEdit">Edit order &amp; gaps</button></div>
  <div id="arJourneySteps" role="group" aria-label="Preview route sections"></div>
  <div class="ajFoot"><span id="arJourneyNow"></span><button id="arJourneyPauses"></button></div>`
 $('Build').prepend(panel)
 const config=document.createElement('details')
 config.id='arJourneyConfig';config.hidden=true
 config.innerHTML='<summary>Scenario settings</summary><p>Weather, lighting and simulated detection apply to each scene. The camera, display and display faults apply to the full drive. Each scene keeps its scripted driver controls.</p><div></div>'
 $('Editor').before(config)
 const steps=$('JourneySteps')
 const spec=()=>state.setup.scene.journey
 const jump=t=>{pause();state.t=t;paint()}
 const pauses=()=>driveOf(state.setup).legs.map(l=>Math.round((l.start+l.drive.preview)*10)/10)
 let savedStops,previous
 $('JourneyEdit').onclick=()=>{pause();edit(spec().clips,spec().gaps)}
 $('JourneyPauses').onclick=()=>{
  if(state.stops.length){savedStops=state.stops;state.stops=[]}
  else state.stops=savedStops??pauses()
  change()
 }
 function customize(i,mutate){
  const {scene}=state.setup
  const journey=structuredClone(spec())
  mutate(journey.clips[i].recipe)
  const first=journey.clips[0].recipe.scene
  state.setup.scene={...scene,journey,light:first.light,weather:first.weather}
  change()
 }
 function options(leg){
  const {index,recipe}=leg
  const box=document.createElement('fieldset'),title=document.createElement('legend')
  title.textContent=(index+1)+'. '+nameOf(leg)
  const row=document.createElement('div')
  row.className='arPair'
  for(const [key,label,values] of [['light','Light',Object.keys(lightLevels)],['weather','Weather',conditions]]){
   row.append(choice(label,values,recipe.scene[key],v=>customize(index,r=>r.scene[key]=v)))
  }
  box.append(title,row)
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
 function sectionButton(label,detail,t,kind){
  const b=document.createElement('button'),small=document.createElement('small')
  b.type='button';b.className=kind;b.textContent=label;small.textContent=detail
  b.append(small);b.onclick=()=>jump(t)
  b.title='Preview at '+displayTime(t)
  steps.append(b)
 }
 function sync(){
  const route=state.setup.scene?.journey
  panel.hidden=config.hidden=!route
  $('Rows').closest('.arItems').hidden=!!route
  if(!route){previous=null;savedStops=null;return}
  $('Editor').hidden=true
  const d=driveOf(state.setup)
  $('JourneyPauses').textContent=state.stops.length?'Skip all question pauses':'Restore question pauses'
  if(previous!==route){
   const focused=[...config.querySelectorAll('select')].indexOf(document.activeElement)
   savedStops=null;previous=route
   const total=d.distanceAt(d.duration)
   $('JourneySummary').textContent=d.legs.length+' scenarios · '+Math.round(total).toLocaleString()+' m · '+displayTime(d.duration)
   steps.replaceChildren()
   for(const leg of d.legs){
    const gap=d.gaps[leg.index-1]
    if(gap)sectionButton(gap.length+' m','Tunnel',(gap.start+gap.end)/2,'ajGap')
    sectionButton((leg.index+1)+'. '+nameOf(leg),displayTime(leg.start)+' – '+displayTime(leg.end),leg.start+leg.drive.preview,'ajScene')
   }
   config.querySelector('div').replaceChildren(...d.legs.map(options))
   if(focused>=0)config.querySelectorAll('select')[focused]?.focus({preventScroll:true})
  }
  for(const gap of d.gaps){
   const band=document.createElement('span')
   band.className='ajBand'
   band.style.left=100*gap.start/d.duration+'%'
   band.style.width=100*gap.duration/d.duration+'%'
   band.title='Covered road · '+gap.length+' m'
   $('Ticks').append(band)
  }
 }
 function track(s){
  if(!s.section)return
  const part=s.section,link=part.kind==='connector',i=part.number-1
  const current=2*i+(link?1:0)
  for(const [n,b] of [...steps.children].entries())b.setAttribute('aria-current',n===current?'step':'false')
  $('JourneyNow').textContent=(link?'Covered road · '+Math.round(s.link.length-s.link.position)+' m left':'Scene '+(i+1)+' of '+spec().clips.length)+' · '+Math.round(s.distance)+' m travelled'
 }
 function start(clips,gaps,fresh=false){
  const old=state.setup
  const next=linkRecipe(clips,gaps,state.answer)
  if(old.scene?.journey&&!fresh){
   next.style=old.style
   next.opt={...old.opt,target:driveOf(next).items[old.opt.target]?old.opt.target:next.opt.target}
   if(old.scene.cockpit)next.scene.cockpit=old.scene.cockpit
   else delete next.scene.cockpit
   const before=driveOf(old),after=driveOf(next)
   // Move saved questions with their scenes. New scenes get a default probe.
   next.stops=after.legs.flatMap(l=>{
    const prev=before.legs.find(p=>p.id===l.id)
    if(!prev)return state.stops.length?[l.start+l.drive.preview]:[]
    return state.stops.filter(t=>t>=prev.start&&t<=prev.end).map(t=>t-prev.start+l.start)
   })
   for(const g of after.gaps){
    const prev=before.gaps[g.index]
    if(prev)for(const t of state.stops)if(t>prev.start&&t<prev.end)next.stops.push(g.start+(t-prev.start)/prev.duration*g.duration)
   }
   next.stops=[...new Set(next.stops.map(t=>Math.max(1,Math.min(after.duration-1,Math.round(t*10)/10))))].sort((a,b)=>a-b)
   if(next.stops.length>6)throw Error('Reduce the number of pauses to six before adding another scene.')
  }
  pause();load(next);turn('build')
  $('Play').focus({preventScroll:true})
 }
 return {sync,track,start}
}
