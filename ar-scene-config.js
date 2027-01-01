import {caseInfo,trafficIds,relayCase} from './ar-traffic.js'
import {conceptKey} from './ar-concepts.js'
import {canBend,readSequence,sequenceDrive} from './ar-sequence.js'
import {newEvent,encounters} from './ar-encounters.js'
// Fixed road layout and illumination belong to the stimulus, independent of AR.
import {conditions} from './environment-weather.js'
import {driveOf,switches} from './ar-drive.js'

export const routes={city:'City boulevard',alpine:'Lakeside highway'}
// The gallery's shared road has its own scenery choices. Original scripts
// keep their authored maps, including the older lakeside route identifier.
export const journeyRoutes={city:'City road',alpine:'Highway',country:'Country road'}
export const lightLevels={day:42,dusk:0,night:-15}
export const newScene=()=>({route:'city',light:'day',weather:'Clear',works:null})
export const newWorks=()=>({side:'right',start:120,length:45,equipment:'excavator',barrier:'concrete'})
const keys=(obj,template)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===Object.keys(template).length&&Object.keys(template).every(k=>Object.hasOwn(obj,k))
export function readScene(scene,allowedRoutes=routes){
 // Absence preserves the exact recipe and projection of earlier road-only trials.
 if(scene&&Object.hasOwn(scene,'cockpit')){
  const {cockpit,...spec}=scene
  if(cockpit!=='driver')throw Error('Unknown 3D camera view.')
  return {...readScene(spec,allowedRoutes),cockpit}
 }
 if(scene&&Object.hasOwn(scene,'approach')){
  const {approach,...spec}=scene
  if(!['left','right'].includes(approach)||!spec.sequence||!canBend(spec.sequence))throw Error('Choose a crossing first to use a bend.')
  return {...readScene(spec),approach}
 }
 if(scene&&Object.hasOwn(scene,'seconds')){
  const {seconds,...spec}=scene
  if(![15,30,60].includes(seconds)||!(spec.caseId||spec.event||spec.works))throw Error('Invalid study duration.')
  return {...readScene(spec),seconds}
 }
 const event=scene?.event,sequence=scene?.sequence,caseId=scene?.caseId
 if(!keys(scene,event?{...newScene(),event}:sequence?{...newScene(),sequence}:caseId?{...newScene(),caseId}:newScene())||!Object.keys(allowedRoutes).includes(scene.route)||!Object.keys(lightLevels).includes(scene.light)||!conditions.includes(scene.weather))
  throw Error('Invalid 3D road or weather.')
 const {route,light,weather,works}=scene
 if(caseId){
  if((caseId!==relayCase&&!trafficIds.includes(caseId)&&!conceptKey(caseId))||works!==null||caseInfo(caseId).route!==route)throw Error('Invalid traffic case.')
  return {route,light,weather,works,caseId}
 }
 if(sequence){
  if(route!=='alpine'||works!==null)throw Error('Invalid sequence layout.')
  const rows=readSequence(sequence)
  sequenceDrive(rows)
  return {route,light,weather,works,sequence:rows}
 }
 if(event){
  const {kind,turn,side,distance}=event
  if(typeof kind!=='string'||!Object.hasOwn(encounters,kind)||!keys(event,newEvent(kind))||works!==null)throw Error('Invalid encounter.')
  const spec=encounters[kind]
  if((kind!=='breakdown'&&route!==(spec.city?'city':'alpine'))||
    (spec.bend&&!['left','right'].includes(turn))||(spec.side&&!['left','right'].includes(side))||
    (kind==='breakdown'&&(!Number.isInteger(distance)||distance<6||distance>30)))throw Error('Invalid encounter geometry.')
  return {route,light,weather,works,event:{...newEvent(kind),...event}}
 }
 if(works===null)return {route,light,weather,works}
 if(!keys(works,newWorks()))throw Error('Incomplete construction layout.')
 const {side,start,length,equipment,barrier}=works
 if(!['left','right'].includes(side)||!Number.isInteger(start)||start<40||start>420||!Number.isInteger(length)||length<25||length>90||
   !['excavator','truck','none'].includes(equipment)||!['concrete','cones'].includes(barrier))throw Error('Invalid work zone.')
 return {route,light,weather,works:{side,start,length,equipment,barrier}}
}
// Find the preview time even when vehicle speed varies or reaches zero.
export function atDistance(drive,metres){
 let low=0,high=60
 for(let i=0;i<24;i++){
  const t=(low+high)/2
  if(drive.distanceAt(t)<metres)low=t
  else high=t
 }
 return Math.round(10*high)/10
}
export function siteConflicts(setup){
 const w=setup.scene?.works
 if(!w||setup.scene.seconds)return []
 const drive=driveOf(setup),hits=[]
 const dir=w.side==='left'?-1:1
 for(const [id,item] of Object.entries(drive.items)){
  if(!switches(id,setup).road)continue
  const buffer=id==='ambulance'?3.3:1.35
  for(let i=Math.ceil(item.from*20);i<=item.to*20;i++){
   const t=i/20,p=item.at(t),z=drive.distanceAt(t)+p.z-w.start
   if(z>=-buffer&&z<=15+w.length+buffer&&p.x*dir+item.w/2>=1.8){
    hits.push(item.name)
    break
   }
  }
 }
 return hits
}
