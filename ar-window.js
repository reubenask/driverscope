// A shorter study observes a bounded part of the same approach, without
// speeding up the vehicle or re-timing the hazard.
import {caseInfo} from './ar-traffic.js'
import {encounters} from './ar-encounters.js'
export function centre(scene){
 if(scene.caseId)return caseInfo(scene.caseId).preview
 if(scene.event)return encounters[scene.event.kind].preview
 return Math.round(scene.works.start*3.6/50*10)/10
}
export function timeWindow(focus,seconds){
 const offset=Math.max(0,Math.min(60-seconds,Math.round((focus-seconds/2)*10)/10))
 return {offset,preview:Math.round((focus-offset)*10)/10}
}
const windows=new WeakMap()
export function clipped(script,scene){
 if(!scene.seconds)return script
 const duration=scene.seconds,focus=centre(scene)
 const {offset,preview}=timeWindow(focus,duration)
 let view=windows.get(script)
 if(view?.duration===duration&&view.offset===offset)return view
 const at=fn=>t=>fn(t+offset)
 const items={}
 for(const [id,item] of Object.entries(script.items)){
  const from=Math.max(0,item.from-offset),to=Math.min(duration,item.to-offset)
  items[id]={...item,from,to,at:at(item.at)}
 }
 view={...script,items,duration,offset,preview,distanceAt:at(script.distanceAt),speedAt:at(script.speedAt),pose:script.pose&&at(script.pose)}
 windows.set(script,view)
 return view
}
let cached
export function workZone(scene){
 const {start,side,length}=scene.works
 if(cached?.start===start&&cached.side===side&&cached.length===length)return cached
 const distanceAt=t=>t*50/3.6,dir=side==='right'?1:-1
 // Keep the 15 m taper and the complete closure in the rear view as well.
 const item={name:'Lane barricade',icon:'barrier',w:2.6,weight:4,from:Math.max(0,(start-98)*3.6/50),to:(start+15+length+98)*3.6/50,
  at:t=>({x:dir*3.6,z:start+15-distanceAt(t),site:true}),judge:p=>p.z<65&&p.z>0?[2,'Roadworks · '+side+' lane']:[1]}
 cached={start,side,length,name:'Road construction',items:{roadworks:item},sign:Infinity,distanceAt,speedAt:()=>50}
 return cached
}
