// A journey preserves the authored 30-second clips on one elapsed clock.
// Map station can stop or run backwards during a turn. The odometer always
// integrates longitudinal speed, independent of the coordinate system.
import {eventRoad} from './ar-event-road.js'
const odometers=new WeakMap(),journeys=new WeakMap()
const tenth=v=>Math.round(v*10)/10
function odometer(drive){
 if(odometers.has(drive))return odometers.get(drive)
 const table=[0],hz=60
 for(let i=0;i<30*hz;i++)table.push(table[i]+Math.max(0,drive.speedAt((i+.5)/hz))/(3.6*hz))
 const at=t=>{
  const x=Math.min(30,Math.max(0,t))*hz,i=Math.min(table.length-2,Math.floor(x))
  return table[i]+(x-i)*(table[i+1]-table[i])
 }
 odometers.set(drive,at)
 return at
}

// Blend the endpoint velocities to a cruise speed, then back. Solve for the
// plateau after rounding duration to the study's 100 ms grid. This gives the
// exact selected distance without jumping speed at the scene boundaries.
export function connector(metres,from,to){
 const a=Math.max(0,from/3.6),b=Math.max(0,to/3.6)
 const cruise=Math.max(7,Math.min(19,(a+b)/2))
 const ramp=.35,edge=ramp*(a+b)/2
 const duration=tenth(metres/(edge+(1-ramp)*cruise))
 const top=(metres/duration-edge)/(1-ramp),span=ramp*duration
 const speed=(t,v)=>v+(top-v)*t*t*(3-2*t)
 const metresAt=(t,v)=>span*(v*t+(top-v)*t*t*t*(1-t/2))
 return {duration,
  speedAt:t=>3.6*(t<span?speed(t/span,a):t>duration-span?speed((duration-t)/span,b):top),
  distanceAt:t=>t<span?metresAt(t/span,a):t>duration-span?metres-metresAt((duration-t)/span,b):metresAt(1,a)+top*(t-span)}
}

export function journeyDrive(spec,driveOf){
 if(journeys.has(spec))return journeys.get(spec)
 if(spec.spacing==='events'){
  const road=eventRoad(spec,driveOf)
  journeys.set(spec,road)
  return road
 }
 const legs=[],gaps=[],items={},intervals=[]
 let time=0,metres=0
 for(const [index,clip] of spec.clips.entries()){
  const {scene:id,recipe}=clip,drive=driveOf(recipe)
  if(index){
   const length=spec.gaps[index-1],prev=legs[index-1]
   const link=connector(length,prev.drive.speedAt(30),drive.speedAt(0))
   gaps.push({...link,index:index-1,start:time,end:tenth(time+link.duration),metres,length})
   time=gaps.at(-1).end
   metres+=length
  }
  const odometerAt=odometer(drive),length=odometerAt(30)
  const leg={index,id,recipe,drive,start:time,end:tenth(time+30),metres,length,odometerAt}
  legs.push(leg)
  for(const [key,item] of Object.entries(drive.items)){
   const from=leg.start+item.from,to=leg.start+item.to
   if(to<from)continue
   if(!items[key])items[key]={...item,from,to}
   else items[key].to=to
   const flags=recipe.items[key],other=recipe.focus&&recipe.focus!==key
   const road=flags.road&&(!other||recipe.rest!=='gone')
   intervals.push({leg:index+1,scenario:id,id:key,from_s:from,to_s:to,road,
    car:other?road&&flags.car:flags.car,driver:!other&&flags.car&&flags.driver})
  }
  time=leg.end
  metres+=length
 }
 const duration=time
 function locate(seconds){
  const t=Math.max(0,Math.min(seconds,duration))
  const leg=legs.find(l=>t>=l.start&&t<=l.end)
  if(leg){
   const localTime=t===leg.end?30:Math.round((t-leg.start)*1e9)/1e9,progress=leg.odometerAt(localTime),distance=leg.metres+progress
   const before=gaps[leg.index-1],after=gaps[leg.index]
   let link
   if(before&&localTime<=6&&progress<50)link={index:before.index,length:before.length,position:before.length+progress,outsideSeconds:localTime}
   if(after&&localTime>=24&&leg.length-progress<50)link={index:after.index,length:after.length,position:progress-leg.length,outsideSeconds:30-localTime}
   return {leg,t,localTime,distance,speed:leg.drive.speedAt(localTime),link}
  }
  const gap=gaps.find(g=>t>g.start&&t<g.end)
  const elapsed=t-gap.start,position=gap.distanceAt(elapsed)
  const incoming=position>=gap.length/2
  return {gap,leg:legs[gap.index+(incoming?1:0)],t,localTime:incoming?0:30,
   distance:gap.metres+position,speed:gap.speedAt(elapsed),shift:position-(incoming?gap.length:0),
   link:{index:gap.index,length:gap.length,position,outsideSeconds:0}}
 }
 const result={journey:true,name:'Continuous drive · '+legs.length+' scenarios',duration,legs,gaps,intervals,items,locate,
  preview:legs[0].drive.preview,speedAt:t=>locate(t).speed,distanceAt:t=>locate(t).distance}
 journeys.set(spec,result)
 return result
}

// The child owns its road, detection switches and scripted authority. A single
// display treatment and camera across all legs permit matched comparisons.
export function journeySetup(setup,leg){
 const {recipe}=leg,scene={...recipe.scene}
 if(setup.scene.cockpit)scene.cockpit=setup.scene.cockpit
 else delete scene.cockpit
 return {...recipe,scene,style:setup.style,opt:{...setup.opt,target:recipe.opt.target,authority:recipe.opt.authority}}
}
