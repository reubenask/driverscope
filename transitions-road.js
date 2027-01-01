// Adapt the gallery renderer to the transition clock. Only the transition
// controller can assign authority. Gallery scripts still own road geometry,
// actor motion, hazard detection, dashboard and the shared driver's-eye rig.
import {catalogue,cardById} from './ar-catalogue.js'
import {gallerySetup,galleryScene} from './ar-gallery-setup.js'
import {isWorkZone} from './ar-event-actors.js'
import {journeyRoutes,lightLevels} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'
import {driveOf,plan} from './ar-drive.js'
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

function roadAdapter(setup,singleId,commute=false){
 const initialStyle=setup.style
 const drive=driveOf(setup),{duration}=drive
 const zones=workZones(drive,setup.scene,singleId)
 const road=roadName(setup.scene.route),{light}=setup.scene
 const legs=drive.sameRoad?drive.legs.map(({id,start,end,trigger,station,recipe})=>({
  id,start,end,trigger,station,weather:recipe.scene.weather.toLowerCase(),workZone:isWorkZone(id)
 })):[{id:singleId,start:0,end:duration,weather:setup.scene.weather.toLowerCase(),workZone:isWorkZone(singleId)}]
 const highwayAt=commute?legs[1].start:null
 const highwayStart=commute?drive.distanceAt(highwayAt):null
 const time=t=>{
  if(!Number.isFinite(t))throw Error('Expected elapsed seconds.')
  return Math.max(0,Math.min(t,duration))
 }
 const speedAt=t=>drive.speedAt(time(t))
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
  return {id:leg.id,road:commute?(t<highwayAt?'suburb':'highway'):road,light,weather:blend<.5?from:to,from,to,blend,workZone,markings}
 }
 // Delay cue planning until a frame is viewed. The engine can ask for
 // route durations, speeds and weather before any graphics are required.
 let steps
 function frameAt(seconds,authority){
  const t=time(seconds)
  // Reapply the replayed display on *every* seek. It cannot change the
  // underlying road, cue plan, driving authority or workload source.
  setup.style=authority.arStyle??initialStyle
  const frame=presentation(t,setup,steps??=plan(setup))
  if(commute)frame.section.scene.highwayStart=highwayStart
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
  const frame={t,authority,distance:drive.distanceAt(t),speed:authority.speed??speedAt(t)}
  const steer=cockpitSteer(frame,drive.sameRoad?{roadEvents:drive.roadEvents}:setup.scene)
  return {steer,handSteer:handAngle(frame,steer)}
 }
 function draw(canvas,t,authority){
  return drawDriveFrame(canvas,setup,frameAt(t,authority))
 }
 // The shared renderer belongs to the AR lab, not to an individual leg.
 return {duration,legs,...(commute?{highwayAt,highwayStart}:{}),speedAt,environmentAt,poseAt,frameAt,draw,
  ...(drive.sameRoad?{distanceAt:t=>drive.distanceAt(time(t))}:{}),
  dispose(){steps=undefined}}
}
