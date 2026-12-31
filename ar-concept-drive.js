// The five-second illustrations supply the names only. Each study has
// one physical timeline including the approach and the aftermath.
// All positions and messages are authored, never participant responses.
import {scenes} from './ar-design.js'
import {localPoint} from './ar-traffic-geometry.js'
import {junction} from './ar-junction.js'
import {slipX} from './ar-slip-path.js'
import {left,centre,right,along,lateral,track,crossing,fixed} from './ar-concept-motion.js'

const highway=new Set(['cruise','change','follow','lost','takeover','exit','limit','drift','bend','ghost'])
export const conceptRoute=id=>highway.has(id)?'alpine':'city'
const road=(ego,...actors)=>({ego,actors})
const actor=(id,at,cue=()=>[1],from=0,to=60)=>({id,at,cue,from,to})
const active=(a,b,text,level=2)=>p=>p.time>=a&&p.time<b?[level,text]:[1]
const oncoming=id=>t=>junction(id,t*28/30)
const frame=sample=>t=>{
 const {ego,speed}=sample(t)
 return {...ego,speed:speed*28/30}
}
const approach=(station,speed,stop,leave,brake=6)=>
 along(station,speed,[stop-brake,stop,0],[leave,leave+6,speed])

function intersection(id){
 // The left/right turns use the same distance-parametrized corners as
 // the gallery. Scale approach and departure rates with the new clock.
 if(id==='siren'){
  // Two separate traffic streams. The second, deliberately unmarked by
  // default, arrives after the ambulance has crossed the camera lane.
  const ambulance=t=>({x:2+12*(t-30),s:308,h:Math.PI/2,walked:12*t})
  const response=t=>({x:29-8*(t-30),s:316,h:-Math.PI/2,walked:8*t})
  return road(track(centre,approach(294.5,10.5,29.5,35)),
   actor('ambulance',ambulance,active(25,30.8,'Ambulance from left · stop',3),22,38),
   actor('responseCar',response,active(30.9,33.7,'Response car from right'),25,41))
 }
 if(id==='redlight'){
  const stop=oncoming('02')
  // Keep the cantilever attached to the far pavement, out of the
  // turning lane. It turns green before the turn begins at 32.46 s.
  return road(frame(stop),actor('overhead',t=>({x:4.05,s:322,h:0,progress:t>=32?1:0}),
   p=>p.time<32&&p.z<75?[3,'Stop · red light']:p.time>=32&&p.time<33?[2,'Green · check left']:[1]))
 }
 const rightTurn=id==='right',cut=id==='sudden',sample=oncoming(rightTurn?'06':cut?'05':'02')
 const at=t=>{
  const a=sample(t).actors[0]
  if(rightTurn){
   a.x=Math.max(-13.2,Math.min(13.2,a.x))
   a.walked=13.2-a.x
   a.elevation=.15*Math.min(1,Math.max(0,(Math.abs(a.x)-11.25)/.85))
  }
  return a
 }
 if(cut)return road(frame(sample),actor('lead',at,p=>p.time<28?[1]:p.time<29.35?[2,'Car on your right']:
  p.time<30.7?[3,'Brake · car pulling out']:[1],28,32.3))
 return road(frame(sample),actor(rightTurn?'cyclist':'lead',at,p=>{
  if(p.time<24||p.time>32.2)return [1]
  if(p.time<27)return [2,'Turn '+id+' ahead']
  return [2,rightTurn?'Cyclist on your right':'Give way · oncoming car']
 },rightTurn?19:18,rightTurn?38:41))
}

// Pedestrian stops share the painted crossing at station 300.5. Vary
// walking direction, timing, release and speed for each study question.
// [x at 30 s, m/s across, stop station, approach m/s, release second]
const pedestrians={
 hazard:[6.55,-1.35,290.5,10,34],
 night:[7.7,-1.15,285.5,9,35.6],
 several:[4.15,1.35,289,25/3.6,36.5],
 hidden:[10.75,-1.45,287.5,10,37.5],
 unsure:[8.05,-1.15,284,8.5,35.5],
 gaze:[8.55,-1.55,287.5,10.5,35],
 next:[7.65,-1.28,288.5,10.1,35],
 score:[6.65,-1.42,286.5,10.45,34],
 pillar:[.55,1.35,290.5,9.2,37],
 film:[7.05,-1.5,287.5,10.2,34.3]
}
function crossingDrive(id){
 const [x,v,station,cruise,leave]=pedestrians[id]
 const rider=track(centre,approach(station,cruise,30,leave))
 const words={
  hazard:'Person ahead',night:'Person in fog',several:'Brake · person from left',
  hidden:'Child behind van',unsure:'Something ahead · unsure',gaze:'Look right',
  next:'Person may cross',score:'Person ahead',pillar:'Person on your left',film:'Person on your right'
 }
 const alert=p=>{
  if(p.time<24.5||p.time>leave||p.x*Math.sign(v)>2.9)return [1]
  if(id==='several')return [3,words.several]
  if(id==='hidden'&&p.time<=30.7)return [2,words.hidden]
  if(id==='unsure'&&p.time<=30.4)return [2,words.unsure]
  if(id==='next'&&p.time<=30.3)return [2,words.next]
  if(id==='film'&&p.time>=29.3&&p.time<31)return [3,'Brake · person crossing']
  if(id==='gaze'&&p.time<30.8)return [2,words.gaze]
  if(id==='pillar'&&p.time<31.3)return [2,words.pillar]
  if(Math.abs(p.x)<1.8)return p.time<30?[3,'Brake · pedestrian']:[2,'Person crossing']
  return [2,p.time>30?'Person ahead':words[id]]
 }
 const walker=crossing(x,v,id==='several'?299.7:300.5,id==='hidden'?.76:1)
 const result=road(rider,actor('person',walker,alert,16,47))
 if(id==='hidden')result.actors.push(actor('van',fixed(right,294.5)))
 if(id==='several'){
  const cycle=track(centre+1.1,along(309,5.1))
  result.actors.push(actor('cyclist',t=>({...cycle(t),walked:5.1*t}),active(25,31.2,'Cyclist ahead')),
   actor('otherWalker',crossing(8.85,-1.17,301.7),active(25,34,'Person from right'),16,48))
 }
 return result
}

function city(id){
 if(Object.hasOwn(pedestrians,id))return crossingDrive(id)
 if(id==='crossing'){
  // A real, unoccupied crosswalk with a reference car in the next
  // lane. Do not invent a pedestrian to stand in for the empty stripes.
  return road(track(centre,along(275,9,[26,31,6],[35,39,9])),
   actor('lead',track(left,along(318,9.5)),active(25.8,33.1,'Crossing ahead')))
 }
 if(id==='parking'){
  // Ease into the long opening as the near car falls behind. End
  // parallel to the kerb, before the far van and the zebra crossing.
  const x=lateral(centre,[33,39,right])
  const ego=track(x,along(266,5.2,[24,29,2.8],[36,40,0]))
  return road(ego,actor('parked',fixed(right,273),active(25,32.2,'Space on your right')),
   actor('van',fixed(right,295)))
 }
 if(id==='limits'){
  return road(track(centre,along(279,9.5,[26,30,3.2],[35,41,9.5])),
   actor('van',fixed(right,294.5),active(25,33.4,'Cannot see behind van')))
 }
 return intersection(id)
}

function lakeside(id){
 switch(id){
 case 'cruise':
  return road(track(centre,along(410,13.4)),
   actor('lead',track(centre,along(453,13.4)),active(23,37,'Car ahead · 43 m')))
 case 'change':{
  // The passing car clears the left lane before the illustrative move.
  const ego=track(lateral(centre,[32.5,37,left],[47,52,centre]),along(405,12.5,[25,29,8.5],[33,38,13.5]))
  return road(ego,actor('lead',track(centre,along(428,8.5)),active(29.7,35,'Check left mirror')),
   actor('van',track(left,along(412,15.4)),active(25,29.7,'Wait · van on your left')))
 }
 case 'follow':{
  const rear=along(415,13.3,[28.5,33.3,5],[37,42,12])
  const front=track(centre,along(430.2,13.3,[26,30.8,5],[33.5,38.5,12]))
  return road(track(centre,rear),actor('brake',t=>({...front(t),progress:t>=26&&t<30.8?1:0}),
   (p,speed)=>{
    const gap=p.z/(speed/3.6)
    return gap<1.2?[3,'Too close · brake']:gap<2?[2,'Gap '+gap.toFixed(1)+' s']:[1]
   }))
 }
 case 'lost':
  return road(track(lateral(centre,[28.1,30,centre+.57],[30,32.3,centre]),along(405,13,[28,32,10],[35,39,13])),
   actor('lead',track(centre,along(447,13)),active(28,33,'Lane assist stopped')))
 case 'takeover':{
  const x=lateral(centre,[32,35.7,left],[40,44,centre])
  return road(track(x,along(375,11.5,[26,31,8],[38,43,11.5])),
   actor('roadworks',fixed(centre,449),p=>p.time<25||p.time>38?[1]:
    p.time<32?[3,'Roadworks ahead']:[2,'Roadworks · keep left']))
 }
 case 'exit':{
  const x=(_,s,speed)=>{
   const d=s-431
   return {value:slipX(true,d),speed:speed*(slipX(true,d+.01)-slipX(true,d-.01))/.02}
  }
  return road(track(x,along(395,13.1,[28,34,10.5])),
   actor('lead',track(right,along(431,13.2)),p=>p.time>=25&&p.time<34?
    [2,'Exit right · '+Math.max(0,Math.round(431-p.station))+' m']:[1]))
 }
 case 'limit':
  const station=along(425,50/3.6,[29.5,32.5,30/3.6]),sign=32.5
  return {...road(track(right,station),
   actor('limit',fixed(12.65,station(sign).value),active(25.9,sign,'Slow down · limit 30'))),sign}
 case 'drift':{
  const x=lateral(centre,[27.3,30.35,centre+1.3],[30.35,33.1,centre-.13],[33.1,34.6,centre])
  return road(track(x,along(412,12.5,[28,31,10.1],[34,37,12.5])),
   actor('lead',track(right,along(433,12.5)),p=>p.lateral-centre>.55?[2,'Drifting right · steer left']:[1]))
 }
 case 'bend':
  return road(track(centre,along(310,10.4,[26,31,7.2],[41,47,10.4])),
   actor('lead',track(centre,along(335,8.6)),active(24.6,33,'Sharp bend right · slow down')))
 case 'ghost':
  // The blue guide is a display-only graphic. Only the physical lead
  // vehicle is available for recall, alerting and exposure estimates.
  return road(track(lateral(centre,[31,35.5,left],[45,49.5,centre]),along(392,12.3)),
   actor('lead',track(centre,along(427,8.5)),active(26,35,'Follow the blue guide')))
 default:throw Error('Unknown highway concept.')
 }
}

const cache=new Map()
export function conceptDrive(id,registry){
 if(!Object.hasOwn(scenes,id))throw Error('Unknown study concept.')
 if(cache.has(id))return cache.get(id)
 const {ego,actors,sign=Infinity}=highway.has(id)?lakeside(id):city(id)
 const items={}
 for(const [i,{id:key,at,cue,from,to}] of actors.entries()){
  if(!registry[key]||items[key])throw Error('Missing or repeated study actor: '+key)
  const pose=t=>{
   const base=ego(t),a=at(t)
   const local=localPoint(base,a,id==='bend'?'right':null)
   return {...local,time:t,station:base.s,lateral:base.x,scale:a.scale??1,elevation:a.elevation??0}
  }
  // Bound accounting to the actual encounter, independently of any
  // display switches. Geometric visibility is tested separately.
  const close=t=>{
   const {x,z}=pose(t)
   return Math.abs(x)<42&&Math.abs(z)<150
  }
  let first=300,last=300
  while(first>from*10&&close((first-1)/10))first--
  while(last<to*10&&close((last+1)/10))last++
  items[key]={...registry[key],from:first/10,to:last/10,at:pose,judge:cue,weight:i?2:6}
 }
 const drive={name:scenes[id].title,items,sign,pose:t=>{
  const {x,s,h}=ego(t)
  return {x,s,h}
 },speedAt:t=>ego(t).speed,distanceAt:t=>ego(t).s}
 cache.set(id,drive)
 return drive
}
