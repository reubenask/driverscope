// Original authored demonstrations of the public traffic scenario descriptions.
// No CARLA connection or recording. X points right, S forward, h clockwise.
import {additional,extraTraffic,vanBlocks} from './ar-extra-traffic.js'
import {junction} from './ar-junction.js'
import {manoeuvre,previewTimes} from './ar-manoeuvres.js'
import {localPoint} from './ar-traffic-geometry.js'
export {localPoint}
import {lane} from './ar-encounters.js'
import {conceptKey,conceptInfo} from './ar-concepts.js'
import {conceptDrive,conceptRoute} from './ar-concept-drive.js'

export const trafficItems={
 otherWalker:{name:'Second pedestrian',icon:'person',w:.65},responseCar:{name:'Emergency car',icon:'car',w:1.95},
 overhead:{name:'Traffic light',icon:'signal',w:.56},
 brake:{name:'Braking car',icon:'car',w:1.9},door:{name:'Car door',icon:'car',w:2},
 parked:{name:'Parked car',icon:'car',w:1.9},queue:{name:'Stopped traffic',icon:'queue',w:2},
 roadworks:{name:'Lane barricade',icon:'barrier',w:3},debris:{name:'Road debris',icon:'debris',w:1.7},
 van:{name:'Van',icon:'van',w:2.1}
}
const names={
 '01':['Drift & recovery','Adjacent vehicle'],
 '02':['Left turn across traffic','Oncoming car'],
 '03':['Right turn into traffic','Cross traffic'],
 '04':['Unsignalized crossing','Cross traffic'],
 '05':['Cross traffic runs a red light','Car from the right'],
 '06':['Turning across a cycle path','Cyclist crossing'],
 '07':['Joining a busy highway','Car in the through lane'],
 '08':['A car cuts in from the ramp','Car merging'],
 '09':['Cut-in from a stopped queue','Car pulling out'],
 '10':['Crossing traffic to take an exit','Car in the exit lane'],
 '11':['Making room for an ambulance','Ambulance passing'],
 '12':['Lane closure with passing traffic','Lane blocked'],
 '12a':['Lane closure facing oncoming traffic','Lane blocked'],
 '13':['A parked car door opens','Door opening'],
 '14':['Passing a cyclist','Cyclist ahead'],
 '14a':['Cyclist with opposing traffic','Cyclist ahead'],
 '15':['Oncoming car over the line','Car in lane'],
 '16':['Lead car brakes hard','Car braking'],
 '17':['A crate in the lane','Debris ahead'],
 '18':['Pedestrian behind a van','Pedestrian emerging'],
 '19':['Cyclist during a lane change','Cyclist crossing'],
 '19a':['Stopped car after a lane change','Stopped car'],
 '20':['Pulling out of a parking bay','Car pulling out'],
 '21':['Leaving a parallel parking space','Passing traffic'],
 'doors':['A door opens in a queue','Door opening'],
 'mist':['Slow traffic in fog','Slow traffic'],
 'backlog':['Braking at a work zone','Traffic slowing'],
 'unlit':['Night crossing between junctions','Pedestrian crossing']
}
const cityCases=['02','03','04','05','06']
export const trafficIds=[...Object.keys(names).sort(),...Object.keys(extraTraffic)]
// A laboratory fixture has a separate setup entry, outside the numbered gallery.
export const relayCase='blindcycle'
const isCity=id=>cityCases.includes(id)
const titles={'01':'Control loss','02':'Junctions','03':'Junctions','04':'Junctions','05':'Junctions','06':'Junctions','07':'Highway','08':'Highway','09':'Highway','10':'Highway','11':'Emergency','12':'Obstacles','12a':'Obstacles','13':'Obstacles','14':'Obstacles','14a':'Obstacles','15':'Obstacles','16':'Braking','17':'Braking','18':'Crossings','19':'Crossings','19a':'Braking','20':'Parking','21':'Parking',doors:'Obstacles',mist:'Visibility',backlog:'Construction',unlit:'Visibility'}
export function caseInfo(id){
 const key=conceptKey(id)
 if(key)return {...conceptInfo(key),route:conceptRoute(key)}
 if(id===relayCase)return {name:'Cyclist behind a van',detail:'Cyclist crossing',route:'alpine',preview:26.2}
 if(Object.hasOwn(extraTraffic,id))return {...extraTraffic[id],route:'alpine'}
 const [name,detail]=names[id]
 return {name,detail,category:titles[id],preview:previewTimes[id]??(id==='unlit'?29.1:28),route:isCity(id)?'city':'alpine'}
}
// These variants isolate a circumstance. Locations, participants and timings
// from the reports are deliberately not recreated.
function path(id,t){
 if(id===relayCase||Object.hasOwn(extraTraffic,id))return additional(id,t)
 if(isCity(id))return junction(id,t)
 if(id==='doors'){
  const state=manoeuvre('13',t)
  state.actors.push({kind:'queue',x:8.18,s:388,h:0},{kind:'parked',x:8.18,s:375,h:0})
  return state
 }
 if(id==='backlog'){
  const state=manoeuvre('16',t)
  state.actors[1]={kind:'roadworks',x:lane,s:438,h:0}
  return state
 }
 if(id==='mist'){
  const state=manoeuvre('16',t)
  const {s}=state.actors[0]
  state.actors=[{...state.actors[0],x:lane},{kind:'van',x:lane,s:s+9,h:0}]
  state.ego.x=lane;state.ego.h=0
  state.actors[0].h=0
  return state
 }
 if(id==='unlit'){
  const state=manoeuvre('18',t)
  state.actors=[state.actors[0]]
  return state
 }
 return manoeuvre(id,t)
}
const cache=new Map()
export function trafficDrive(id,registry){
 if(cache.has(id))return cache.get(id)
 const key=conceptKey(id)
 if(key){
  const drive=conceptDrive(key,registry)
  cache.set(id,drive)
  return drive
 }
 const {name,detail,preview}=caseInfo(id),turn=id==='15'?'right':null
 const items={}
 const at=t=>path(id,t)
 for(const [index,actor] of at(preview).actors.entries()){
  const kind=actor.kind
  const pose=t=>{
   const state=at(t)
   const actor=state.actors[index],p=localPoint(state.ego,actor,turn)
   if(id==='06'){
    // Keep the rider on the crosswalk and the two sidewalks. Limit the
    // encounter in street coordinates, before the driver's view rotates.
    p.streetX=actor.x
    p.elevation=.15*Math.min(1,Math.max(0,(Math.abs(actor.x)-11.2)/.85))
   }
   if(!index&&vanBlocks(id,t,state.actors,state.ego))p.vanBlocked=true
   if(kind==='door'&&actor.progress>0){
    // Project the moving door edge, while the parent car stays parked.
    const u=actor.progress,a=1.24*u*u*(3-2*u)
    const edge=localPoint(state.ego,{...actor,x:actor.x-.904-1.28*Math.sin(a),s:actor.s+1.06-1.28*Math.cos(a)},turn)
    p.markX=edge.x;p.markZ=edge.z
   }
   return p
  }
  // Restrict trial accounting to the encounter. A scheduled object is
  // distinct from a verified line of sight (e.g. behind a van).
  const eligible=t=>{
   const p=pose(t)
   if(id==='06'&&Math.abs(p.streetX)>15.5)return false
   return Math.abs(p.x)<(isCity(id)?28:38)&&Math.abs(p.z)<115
  }
  let a=Math.round(preview*10),b=a
  while(a>0&&eligible((a-1)/10))a--
  while(b<600&&eligible((b+1)/10))b++
  items[kind]={...registry[kind],weight:index?2:6,from:a/10,to:b/10,at:pose,
   judge:p=>{
    if(index||p.z< -20||p.z>65||Math.abs(p.x)>17)return [1]
    if(kind==='door'&&p.progress<.05)return [1]
    if(kind==='brake'&&p.progress<.5)return [1]
    return [p.z>0&&p.z<18?3:2,detail]
   }}
 }
 const script={name,items,sign:Infinity,pose:t=>at(t).ego,speedAt:t=>at(t).speed,distanceAt:t=>at(t).ego.s}
 cache.set(id,script)
 return script
}
