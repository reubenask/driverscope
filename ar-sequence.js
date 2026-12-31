// One continuous, scripted trajectory in road metres. Only the event list
// determines the clock. Detector settings, display and weather cannot change it.
import {encounters,relative,crossing} from './ar-encounters.js'
import {conceptKey,crossingConcepts} from './ar-concepts.js'

// Keep the first crossing on the exit tangent. Every later event retains
// its exact metre spacing, including extended construction equipment.
export const canBend=rows=>['pedestrian','dog','deer','bicycle',...crossingConcepts].includes(rows[0]?.kind)
export function curvePosition(scene,distance){
 const station=distance+crossing+65-scene.sequence[0].gap
 return {station,place:(x,z)=>relative(scene.approach,station,x,station+z)}
}

// Guardrail gaps belong to the road, even when a detector or actor is off.
// Bent layouts use stations on the same exit tangent as the crossing models.
export function crossingStations(scene,events){
 if(scene.event?.turn)return [crossing]
 return events.filter(e=>!extent[e.kind]).map(e=>scene.approach?curvePosition(scene,e.start).station:e.start)
}

export const newSequence=()=>[{kind:'works',gap:54,side:'right'},{kind:'pedestrian',gap:28,side:'left'}]
const extent={works:50,breakdown:17,door:5,pedestrian:0,dog:0,deer:0,bicycle:0,stack:42,...Object.fromEntries(crossingConcepts.map(key=>[key,0]))}
const isPerson=k=>k==='pedestrian'||crossingConcepts.includes(k)
export function readSequence(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>3)throw Error('Choose one to three events.')
 const seen=new Set(),out=[]
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==3||
    !['kind','gap','side'].every(k=>Object.hasOwn(row,k)))throw Error('Each event needs a type, gap and side.')
  const {kind,gap,side}=row
  if(typeof kind!=='string'||!Object.hasOwn(extent,kind))throw Error('Choose a supported event.')
  if(seen.has(kind))throw Error('Choose a different event for each stop along the road.')
  if(!Number.isInteger(gap)||gap<5||gap>200)throw Error('Enter a whole number from 5 to 200 metres for each gap.')
  if(!['left','right'].includes(side))throw Error('Choose the left or right side.')
  if(isPerson(kind)&&out.filter(e=>isPerson(e.kind)).length>=2)throw Error('Use a study series for three pedestrian crossings.')
  out.push({kind,gap,side})
  seen.add(kind)
 }
 return out
}

// Speed envelope on metre boundaries. Limit both acceleration and braking
// before integrating each interval exactly at constant acceleration. A short
// first approach therefore starts more slowly, even with no previous event.
function clock(events){
 const last=events.at(-1).end+48
 const speed=new Float64Array(last+1).fill(10),dwell=new Float64Array(last+1)
 for(const {kind,start,end} of events){
  if(kind==='works'||kind==='breakdown'){
   const cap=kind==='works'?7:8
   for(let x=Math.max(0,start-5);x<=end;x++)speed[x]=Math.min(speed[x],cap)
  }else if(extent[kind]===0||kind==='door'){
   if(start<14)throw Error('Leave at least 14 m before the first '+(kind==='door'?'parked car':'crossing')+' so the vehicle has room to stop.')
   speed[start-9]=0
   dwell[start-9]=isPerson(kind)?3.5:2.6
  }
 }
 for(let x=1;x<=last;x++)speed[x]=Math.min(speed[x],Math.sqrt(speed[x-1]**2+2*1.8))
 for(let x=last-1;x>=0;x--)speed[x]=Math.min(speed[x],Math.sqrt(speed[x+1]**2+2*2.15))
 const arrival=new Float64Array(last+1)
 for(let x=1;x<=last;x++)arrival[x]=arrival[x-1]+dwell[x-1]+2/(speed[x-1]+speed[x])
 const duration=Math.ceil(arrival[last])
 if(duration>60)throw Error('This drive needs '+duration+' seconds. Shorten a gap or remove an event to fit 60 seconds.')
 function sample(t,position){
  let x=0,high=last+1
  while(high-x>1){
   const mid=(high+x)>>1
   if(arrival[mid]<=t)x=mid
   else high=mid
  }
  const elapsed=t<0?t:Math.max(0,t-arrival[x]-dwell[x])
  const delta=x===last||t<0?0:(speed[x+1]**2-speed[x]**2)*.5*elapsed
  return position?x+(speed[x]+delta*.5)*elapsed:3.6*(speed[x]+delta)
 }
 return {duration,distanceAt:t=>sample(t,true),speedAt:t=>sample(t,false),arrival}
}

const users={
 person:['Pedestrian','person',.65],dog:['Dog','dog',1.38],
 deer:['Deer','deer',1.82],cyclist:['Cyclist','bike',1.84]
}
function crossingItem({kind,side,start},time,{duration,distanceAt}){
 const concept=conceptKey(kind)
 const {target,rate}=encounters[concept?'pedestrian':kind],[label,icon,w]=users[target]
 const dir=side==='right'?1:-1,near=dir>0?6.9:18.4,far=25.3-near
 return {name:label+' crossing',icon,w,weight:6,from:Math.max(0,Math.floor(time-near/rate)-3),to:Math.min(duration,Math.ceil(time+far/rate)),
  at:t=>{
   // Rounding the animation end up to a whole second must not propel a
   // fast crossing actor beyond the opposite shoulder and down the bank.
   const walked=Math.min(near+far,Math.max(0,near+(t-time)*rate)),offset=(near-walked)*dir
   return {x:offset,z:start-distanceAt(t),walked,offset,flip:dir<0,crossing:true,
    ...(concept?{concept,phase:t-time+30}:{})}
  },
  judge:(p,v)=>{
   const remaining=p.offset*dir
   if(remaining< -3.2||p.z>68)return [1]
   if(remaining>5.6)return [2,label+' on the '+side]
   if(concept&&remaining>0){
    const warning={gaze:'Look '+side,next:'Person may cross',unsure:'Possible pedestrian',film:'Person on your '+side}
    if(warning[concept])return [2,warning[concept]]
   }
   return [v>4?3:2,label+' crossing']
  }}
}

// The fixed lane cannot pass a fully extended door. Stop before the
// parked car, then let its door close before the speed envelope resumes.
function doorItem(start,dir,stop,{arrival,duration,distanceAt}){
 const x=dir*2.43,parked=start+2.5
 return {name:'Car door',icon:'car',w:2,weight:6,
  from:arrival[Math.max(0,start-160)],to:arrival[start+105]??duration,
  at:t=>{
   const z=parked-distanceAt(t),progress=Math.max(0,Math.min(1,t-stop+2,stop+1.6-t))
   const pose={x,z,progress,flip:dir<0}
   if(progress>0){
    // Project the same hinge and panel as the standalone door case.
    const a=1.24*progress*progress*(3-2*progress)
    pose.markX=x-dir*(.904+1.28*Math.sin(a))
    pose.markZ=z+1.06-1.28*Math.cos(a)
   }
   return pose
  },
  judge:p=>p.progress<.05?[1]:[3,'Car door · '+(dir>0?'right':'left')]}
}

// Repeated calls during plan generation and scrubbing reuse one immutable
// trajectory. Editing a gap always builds a new one, including during replay.
let previous
export function sequenceDrive(rows){
 const events=readSequence(rows),key=JSON.stringify(events)
 if(key===previous?.key)return previous.drive
 let cursor=0
 for(const event of events){
  event.start=cursor+event.gap
  cursor=event.end=event.start+extent[event.kind]
 }
 const trajectory=clock(events),{arrival,distanceAt,speedAt,duration}=trajectory,items={}
 for(const e of events){
  const {kind,start,side,gap}=e,dir=side==='right'?1:-1
  if(!extent[kind]){
   const {target,rate}=encounters[isPerson(kind)?'pedestrian':kind],time=arrival[start-9]
   items[target==='person'&&items.person?'otherWalker':target]=crossingItem(e,time,trajectory)
   e.preview=time-1.1/rate
  }else if(kind==='works'){
   items.roadworks={name:'Lane barricade',icon:'barrier',w:2.6,weight:3,
    from:arrival[Math.max(0,start-160)],to:arrival[e.end+32]??duration,
    at:t=>({x:dir*3.6,z:start+15-distanceAt(t),site:true}),
    judge:p=>p.z<65&&p.z>0?[2,'Roadworks · '+side+' lane']:[1]}
   e.preview=arrival[start]
  }else if(kind==='door'){
   const stop=arrival[start-9]
   items.door=doorItem(start,dir,stop,trajectory)
   e.preview=stop-.7
  }else if(kind==='breakdown'){
   const parked=start+12
   items.breakdown={name:'Stopped car',icon:'car',w:1.95,weight:5,
    from:arrival[Math.max(0,parked-160)],to:arrival[parked+100]??duration,
    at:t=>({x:dir*3.6,z:parked-distanceAt(t)}),
    judge:p=>p.z<74&&p.z>0?[2,'Stopped car · '+side+' lane']:[1]}
   e.preview=arrival[start-Math.min(gap-1,8)]
  }else e.preview=arrival[kind==='stack'?start-Math.min(gap-1,46):start]
  e.preview=Math.round(e.preview*10)/10
  e.approach=Math.max(0,Math.round((e.preview-5)*10)/10)
  Object.freeze(e)
 }
 // A constant-gap reference car is suitable only on a scenery-only drive.
 // It would otherwise obscure a crossing or pass through an actor.
 if(!Object.keys(items).length)items.lead={name:'Car ahead',icon:'car',w:1.8,weight:2,from:0,to:duration,
  at:()=>({x:0,z:23}),judge:()=>[2,'Car ahead · 23 m']}
 for(const item of Object.values(items))Object.freeze(item)
 const drive=Object.freeze({name:'Custom drive',distanceAt,speedAt,sign:Infinity,items:Object.freeze(items),events:Object.freeze(events),duration})
 previous={key,drive}
 return drive
}
