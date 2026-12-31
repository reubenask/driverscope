// Map the original five-second concepts into the gallery's 3D road coordinates.
// No study recipe, participant input, or display fault drives the world.
import {join,lane} from './ar-encounters.js'
import {slipX} from './ar-slip-path.js'
import {scenes} from './ar-design.js'

const pi=Math.PI
const city=new Set(['several','hazard','hidden','limits','night','parking','film','gaze','next','score','pillar','unsure'])
const junction=312,exitStart=join-32
// The flat illustrations compress distance. Keep a stationary sign, bend,
// parking bay and crossing pedestrians anchored to the 3D pavement. Work
// backwards from their final positions using the stated approach speed.
export function conceptAt(id,u){
 const s=scenes[id].make(u),remaining=(1-u)*5*(s.speed??50)/3.6
 // The stop line sits on the approach. Mount the signal beyond the
 // 18 m cross street so its post lands on the far pavement.
 if(s.stop)s.hazard={...s.hazard,z:s.junction+19}
 if(s.limit)s.hazard={...s.hazard,x:3.3,z:13+remaining}
 if(s.bend){s.bend=10+remaining;s.hazard.z=s.bend+8}
 if(s.bay)s.bay=9+remaining
 if(s.unmarked){
  s.hazard.z=11+remaining
  s.unmarked.z=12+remaining
 }
 return s
}
export function exitGuide(z){
 return Array.from({length:41},(_,i)=>{
  const d=i*1.2,blend=Math.min(1,d/26)
  return [(slipX(true,d+exitStart-join)-9.35)*blend*blend*(3-2*blend),z+d]
 })
}
export function sketchFrame(id,u){
 const s=conceptAt(id,u),start=conceptAt(id,0),end=conceptAt(id,1)
 const t=u*5,list=[],h=s.hazard
 // Static landmarks retain their scripted distances. Derive approach
 // speed from their displacement, including the stationary emergency view.
 const landmark=v=>v.junction??v.crossing??v.bay??v.exit??v.bend??v.van?.z??
  (['works','sign','person'].includes(v.hazard?.kind)?v.hazard.z:undefined)
 const travel=landmark(s)==null?null:landmark(start)-landmark(s)
 const speed=travel===null?s.speed??50:Math.round((landmark(start)-landmark(end))*.72)
 const d=travel??speed*t/3.6
 const light=s.period==='Night'?'night':'day'
 const route=s.junction||s.crossing||city.has(id)?'city':'alpine'
 const cameraX=s.route==='left'?2.15:s.route==='right'?8.55:s.exit?9.35:
  s.bay?lane+1.2:id==='limit'?9.35:lane+(s.offset??0)
 const distance=s.junction?junction-s.junction-(s.stop?8:0):
  s.crossing?junction-13-s.crossing:s.exit?exitStart-s.exit:s.bend?319-s.bend:8+d
 const authority={steering:s.steer==='car'?'System':s.steer==='handover'?'Take over':'Driver',pedals:null}
 const scene={sketch:id,cockpit:'driver',route,light,weather:'Clear',cameraX,fog:s.bend?99:s.fog??0,
  faded:!!s.faded,...(s.exit?{event:{kind:'exit'}}:{}),...(s.bend?{event:{turn:'right'}}:{})}
 const add=(id,o,yaw=0,metres=0,scale=1)=>list.push({id,road:true,x:o.x,z:o.z,yaw,metres,scale})
 if(s.lead)add('lead',s.lead,0,d+s.lead.z)
 if(s.change)add('parked',{x:-3.6,z:-6-u*28},0,d-28*u)
 if(s.van)add('van',s.van)
 if(s.bay){
  add('parked',{x:3.4-s.offset,z:s.bay+7.5})
  add('lead',{x:3.4-s.offset,z:s.bay+15})
 }
 if(s.bike)add('cyclist',s.bike,-pi/2,d+s.bike.z)
 if(s.unmarked)add('otherWalker',s.unmarked,0,start.unmarked.x-s.unmarked.x)
 if(s.second)add('responseCar',s.second,pi/2,start.second.x-s.second.x)
 if(h)switch(h.kind){
  case 'person':add('person',h,h.x>start.hazard.x?pi:0,Math.abs(start.hazard.x-h.x),h.h/1.72);break
  case 'bike':add('cyclist',h,-pi/2,d+h.z);break
  case 'car':add('lead',h,h.front?pi:0,(h.front?-1:1)*(d+h.z));break
  case 'side':add('lead',h,pi/2,start.hazard.x-h.x);break
  case 'light':add('overhead',h);break
  case 'sign':add('limit',h);break
  case 'works':add('roadworks',h);break
  case 'amb':add('ambulance',h,-pi/2,h.x-start.hazard.x,.81);break
 }
 return {scene,frame:{t,sceneTime:t,distance,speed,limit:s.limit??50,authority,list}}
}
