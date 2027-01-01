// Adapt the gallery renderer to the transition clock. Only the transition
// controller can assign authority. Gallery scripts still own road geometry,
// actor motion, hazard detection, dashboard and the shared driver's-eye rig.
import {checkJourney,sectionContext} from './transitions-itinerary.js'
import {catalogue,cardById} from './ar-catalogue.js'
import {gallerySetup,galleryScene} from './ar-gallery-setup.js'
import {isWorkZone} from './ar-event-actors.js'
import {journeyRoutes,lightLevels} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'
import {driveOf,plan,fresh} from './ar-drive.js'
import {eventWeatherAt} from './ar-event-weather.js'
import {linkRecipe,makeRecipe,setupFrom} from './ar-recipe.js'
import {presentation} from './ar-presentation.js'
import {drawDriveFrame} from './ar-line.js'
import {backlogSite,fadedMarkings} from './ar-study-world.js'
import {compactSiteExtents} from './ar-worksite.js'
import {cockpitSteer,handAngle} from './ar-cockpit-pose.js'

const roadName=route=>route==='alpine'?'highway':route
export const scenes=catalogue.map(({id,name,category})=>{
 const {route,light,weather}=galleryScene(id)
 return {id,name,group:category,road:roadName(route),workZone:isWorkZone(id),light,weather:weather.toLowerCase()}
})
export const weathers=conditions.map(name=>({id:name.toLowerCase(),name}))
const thumbnails=globalThis.BIN?.arThumbs
export function thumbnail(id){
 if(!Object.hasOwn(cardById,id))throw Error('Unknown gallery scenario.')
 return thumbnails?.[id]||'./assets/ar-scenes/'+id+'.webp?v=cockpit1'
}

function configured(id,weather,light){
 const setup=gallerySetup(id)
 if(weather!==undefined){
  const preset=weathers.find(v=>v.id===weather)
  if(!preset)throw Error('Choose a gallery weather preset.')
  setup.scene.weather=preset.name
 }
 if(light!==undefined){
  if(!Object.hasOwn(lightLevels,light))throw Error('Choose day, dusk or night.')
  setup.scene.light=light
 }
 return setup
}

export function createRoad(id,weather,light){
 return roadAdapter(configured(id,weather,light),id)
}

// Shared roads keep each conflict, not the original street layout or turn.
// The existing link recipe enforces distinct scenes and 30–500 m spacing.
export function createEventRoad(events,gaps,road='highway',light='day'){
 // Reuse the uninterrupted road geometry and odometer. Only its surroundings
 // and the operating segment change at the start of leg two.
 const commute=road==='commute'
 const route=commute?'country':Object.keys(journeyRoutes).find(key=>roadName(key)===road)
 if(!route)throw Error('Choose a shared road.')
 if(!Array.isArray(events)||![2,3].includes(events.length))throw Error('Choose two or three events.')
 const clips=events.map(({id,weather})=>({scene:id,recipe:makeRecipe(configured(id,weather,light),[])}))
 const weather=clips.map(clip=>clip.recipe.scene.weather)
 return roadAdapter(setupFrom(linkRecipe(clips,gaps,'list','events',route,weather)),undefined,commute)
}

// Designer studies have their own versioned schema. Feed checked gallery
// recipes directly into the common event engine without expanding the
// separate, public 2–3 clip gallery interchange format.
export function createJourneyRoad(p){
 checkJourney(p)
 const clips=p.clips.map(({id,weather})=>({scene:id,recipe:makeRecipe(configured(id,weather,p.light),[])}))
 const journey={clips,gaps:p.gaps,spacing:'events',weatherByEvent:true,itinerary:p.clips}
 const scene={route:'country',weather:clips[0].recipe.scene.weather,light:p.light,cockpit:'driver',journey}
 const setup={...fresh(),scene,opt:gallerySetup('urban').opt}
 for(const id of Object.keys(driveOf(setup).items))setup.items[id]={road:true,car:true,driver:true}
 return roadAdapter(setup,undefined,false,p)
}

// Study boundaries along the route, independent of cue visibility and of
// which lane the driver occupies. On shared roads the exclusion begins at
// the cue station or the first cone, whichever comes first. A short site
// can therefore trigger before its geometry, a long one before its cue.
function workZones(drive,scene,singleId){
 if(drive.sameRoad)return drive.legs.filter(l=>l.event.kind==='works').map(({station,event})=>{
  const {front,rear}=compactSiteExtents(event.length)
  return [Math.min(station,event.station-front),event.station+rear]
 })
 const site=singleId==='backlog'?backlogSite:scene.works
 if(site)return [[site.start,site.start+15+site.length]] // full site includes a 15 m taper
 if(!drive.items.roadworks)return []
 // The remaining clips have a standalone barrier. Its six cones extend
 // approximately 13 m upstream. Use a rounded 14 m approach and 1 m tail.
 // These particular scenes begin straight on the road's station axis.
 const board=drive.distanceAt(0)+drive.items.roadworks.at(0).z
 return [[board-14,board+1]]
}

function roadAdapter(setup,singleId,commute=false,p=null){
 const initialStyle=setup.style
 const drive=driveOf(setup),{duration}=drive
 const zones=workZones(drive,setup.scene,singleId)
 const road=roadName(setup.scene.route),{light}=setup.scene
 const legs=drive.sameRoad?drive.legs.map(({id,start,end,trigger,station,recipe})=>({
  id,start,end,trigger,station,weather:recipe.scene.weather.toLowerCase(),workZone:isWorkZone(id)
 })):[{id:singleId,start:0,end:duration,weather:setup.scene.weather.toLowerCase(),workZone:isWorkZone(singleId)}]
 const itinerary=p&&legs.map((l,i)=>{
  const {road,speed}=p.clips[i]
  Object.assign(l,{index:i,road})
  return {road,start:drive.distanceAt(l.start),end:drive.distanceAt(l.end),speed}
 })
 const originalOpt=setup.opt
 const highwayAt=commute?legs[1].start:null
 const highwayStart=commute?drive.distanceAt(highwayAt):null
 const time=t=>{
  if(!Number.isFinite(t))throw Error('Expected elapsed seconds.')
  return Math.max(0,Math.min(t,duration))
 }
 const speedAt=t=>drive.speedAt(time(t))
 // A legacy shared clip can finish in motion. Extend its odometer only
 // for finishing an intervention beyond that clip. Designer drives and
 // single gallery trials have no rolling tail.
 const tailSpeed=drive.sameRoad?drive.speedAt(duration)/3.6:0
 const distanceAt=t=>drive.distanceAt(time(t))+Math.max(0,t-duration)*tailSpeed
 function environmentAt(seconds){
  const t=time(seconds)
  const leg=drive.sameRoad?legs[drive.locate(t).leg.index]:legs[0]
  const distance=drive.distanceAt(t)
  const state=drive.weatherByEvent?eventWeatherAt(drive,distance):null
  const from=state?.from.toLowerCase()??leg.weather,to=state?.to.toLowerCase()??leg.weather,blend=state?.blend??0
  // Same fade onset as the original single-clip renderer. Shared roads
  // reproduce the lane conflict and cue only, with unaltered lane paint.
  const markings=fadedMarkings(singleId,t+(drive.offset??0))?'faded':'clear'
  const workZone=zones.some(([a,b])=>distance>=a&&distance<b)
  return {id:leg.id,...(p?{segment:leg.index}:{}),road:p?leg.road:commute?(t<highwayAt?'suburb':'highway'):road,light,weather:blend<.5?from:to,from,to,blend,workZone,markings}
 }
 // Delay cue planning until a frame is viewed. The engine can ask for
 // route durations, speeds and weather before any graphics are required.
 let steps
 function frameAt(seconds,authority){
  const t=time(seconds)
  // Reapply the replayed display on *every* seek. It cannot change the
  // underlying road, cue plan, driving authority or workload source.
  const leg=p?legs[drive.locate(t).leg.index]:null
  const ctx=p?sectionContext(p,leg,t):null
  const fault=authority.arFault??'ok'
  const reduced=ctx?.policy==='priority'&&authority.phase==='request'
  const disabled=fault==='off'||ctx?.policy==='none'||authority.arStyle==='none'
  setup.style=disabled?'none':reduced?'line':authority.arStyle??initialStyle
  setup.opt=fault==='ok'?originalOpt:{...originalOpt,latency:fault==='stale'?1000:0,
   fault:fault==='wrong'?'drift':fault==='degraded'?'glare':'none',
   ...(fault==='miss'?{confidence:0,threshold:1}:{})}
  const frame=presentation(t,setup,steps??=plan(setup))
  if(commute)frame.section.scene.highwayStart=highwayStart
  if(tailSpeed&&seconds>duration){
   // Hold the final scene in world coordinates as the car rolls out.
   // Preserve the authored lane positions, without inventing new actors.
   const extra=(seconds-duration)*tailSpeed
   frame.distance=frame.roadDistance=distanceAt(seconds)
   frame.roadTime=seconds
   for(const o of frame.list){
    o.z-=extra
    if(o.markZ!=null)o.markZ-=extra
   }
  }
  if(fault==='miss')for(const o of frame.list){
   o.car=false;o.driver=false;o.confidence=null;o.reason='Missed detection'
  }
  if(p){
   frame.section.scene.itinerary=itinerary
   frame.limit=itinerary[leg.index].speed
   const both=['distracted','both'].includes(ctx.behaviour)
   frame.leftRelease=both?ctx.envelope:0
   frame.rightRelease=both||ctx.behaviour==='one'?ctx.envelope:0
   frame.context={...ctx,effective:setup.style,fault,reduced,
    extra:disabled||reduced?'none':ctx.demand,
    contradiction:!disabled&&!reduced&&fault==='conflict'?(authority.steering==='Driver'?'System steering':'Driver steering'):null}
  }
  const {steering,pedals,speed=speedAt(t)}=authority
  if(!Number.isFinite(speed)||speed<0)throw Error('Invalid simulated speed.')
  frame.authority={steering,pedals,message:''}
  frame.assistTransfer=false
  frame.speed=speed
  if(frame.section)frame.section.authority=authority.mode
  // Remove assumptions tied to the old seven-second scripted handover
  // and a fixed fog preset. This presentation is fresh on every seek.
  for(const row of frame.list){
   const neutral=row.words==='Lane assist stopped'?'Check lane markings':
    row.words==='Person in fog'?'Pedestrian ahead':
    row.words==='Drifting right · steer left'?'Drifting right':null
   if(!neutral)continue
   row.words=neutral
   if(row.cueText)row.cueText=neutral
   if(row.illustration)row.illustration.actor={...row.illustration.actor,words:neutral}
  }
  return frame
 }
 function poseAt(seconds,authority){
  // Geometry only. Avoid running the hazard planner again for every
  // observer frame, including when the cockpit itself is off-screen.
  const t=time(seconds)
  const frame={t,authority,distance:distanceAt(seconds),speed:authority.speed??speedAt(t)}
  const steer=cockpitSteer(frame,drive.sameRoad?{roadEvents:drive.roadEvents}:setup.scene)
  return {steer,handSteer:handAngle(frame,steer)}
 }
 function draw(canvas,t,authority){
  return drawDriveFrame(canvas,setup,frameAt(t,authority))
 }
 // During an intervention use the odometer to address the authored scene.
 // Invert a monotone interval only up to its next hold. Two frames in an
 // authored crossing pause can occupy the same road station.
 function timeAtDistance(distance,start=0,end=duration){
  if(distance<=distanceAt(start))return start
  if(distance>=distanceAt(end))return end
  for(let i=0;i<50;i++){
   const middle=(start+end)/2
   if(distanceAt(middle)<distance)start=middle
   else end=middle
  }
  return end
 }
 // The shared renderer belongs to the AR lab, not to an individual leg.
 return {duration,legs,...(p?{itinerary,contextAt:t=>sectionContext(p,legs[drive.locate(time(t)).leg.index],time(t))}:{}),...(commute?{highwayAt,highwayStart}:{}),speedAt,environmentAt,poseAt,frameAt,draw,
  ...(drive.sameRoad?{distanceAt,timeAtDistance,tailSpeed}:{}),
  dispose(){steps=undefined}}
}
