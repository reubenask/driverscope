// Offline manipulations. Road truth and local detection never depend on policy.
// All times are elapsed clip seconds, except fields explicitly suffixed Ms.
import {around,switches} from './ar-drive.js'
import {focal} from './ar-design.js'
import {rise,zoom} from './ar-draw.js'

export const labLabels={
 policy:{always:'Always on',priority:'Prioritize hazards',adaptive:'Adapt to gaze zone'},
 zone:{unknown:'Unknown',forward:'Road ahead',away:'Away',cycle:'Alternate zones'},
 relay:{off:'Local only',confirmed:'High confidence',uncertain:'Uncertain',conflict:'Identity conflict',gap:'Two-second outage',missing:'No messages'},
 relayCue:{all:'Include uncertain',confirmed:'Confirmed only',off:'Hide relay cues'},
 cockpit:{original:'Original AR',cluster:'Instrument cluster',hud:'Fixed HUD',band:'Wide low band',spatial:'Spatial AR'},
 background:{normal:'Neutral',bright:'Bright wash',dark:'Dark surround'}
}
export const labDefaults=Object.freeze({version:1,policy:'always',zone:'unknown',quality:95,
 relay:'off',relayCue:'all',lagMs:100,ttlMs:600,relayConfidence:90,
 cockpit:'original',eyeX:0,eyeY:0,seat:0,depth:8,yaw:0,opacity:100,background:'normal'})
export const labLimits={
 version:[1,1],quality:[0,100],lagMs:[0,2500],ttlMs:[200,5000],relayConfidence:[0,100],
 eyeX:[-120,120],eyeY:[-90,90],seat:[-300,300],depth:[1,50],yaw:[-5,5],opacity:[10,100]
}
export function readLabs(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!Object.hasOwn(labDefaults,k)))throw Error('Unknown cue experiment.')
 const labs={...labDefaults}
 for(const key of Object.keys(labs)){
  if(!Object.hasOwn(raw,key))continue
  const v=raw[key],range=labLimits[key]
  if(range?!Number.isInteger(v)||v<range[0]||v>range[1]:typeof v!=='string'||!Object.hasOwn(labLabels[key],v))throw Error('Check the cue setting for '+key+'.')
  labs[key]=v
 }
 return labs
}

const round=v=>Math.round(v*1e6)/1e6
const zoneAt=t=>t%12<8?'forward':'away'
// Synthetic state must persist for 0.75 s before a switch. Reversible
// seeking is independent of render rate. Unknown never silences a cue.
export function policyState(labs,t){
 const {policy,zone,quality,cockpit}=labs
 const variable=zone==='cycle',raw=variable?zoneAt(t):zone
 const held=variable?zoneAt(Math.max(0,t-.75)):zone
 const fallback=policy==='adaptive'&&(raw==='unknown'||quality<80)
 const effective=policy!=='adaptive'?policy:fallback?'always':held==='away'?'priority':'context'
 return {policy,effective,zone:policy==='adaptive'?raw:null,
  heldZone:policy==='adaptive'&&!fallback?held:null,quality:policy==='adaptive'&&raw!=='unknown'?quality:null,
  fallback,cockpit}
}

function beacon(t,frame,setup,labs){
 const target=setup.opt.target,empty={fusion:'off',messageId:null,objectId:null,messageDetectedAt:null,
  receivedAt:null,expiresAt:null,messageAgeMs:null,messageConfidence:null,staleAtDisplay:null}
 if(labs.relay==='off')return empty
 const missing={...empty,fusion:'missing'}
 if(labs.relay==='missing'||t<0)return missing
 // A synthetic roadside observer publishes 5 Hz snapshots. In the outage
 // case no new observations are sent during [14,16) s of each 30 s block.
 let capture=Math.floor((t-labs.lagMs/1000)*5+1e-7)/5
 if(labs.relay==='gap'&&capture%30>=14&&capture%30<16)capture=Math.floor(capture/30)*30+13.8
 if(capture<0)return missing
 const report=around(capture,setup).find(q=>q.id===target&&q.road)
 if(!report)return missing
 const objectId=labs.relay==='conflict'?'other-'+target:target
 const expiresAt=round(capture+labs.ttlMs/1000),receivedAt=round(capture+labs.lagMs/1000)
 const uncertain=labs.relay==='uncertain'||labs.relayConfidence<80
 const fusion=t+1e-9>=expiresAt?'stale':objectId!==target?'conflict':uncertain?'uncertain':'confirmed'
 return {report,fusion,objectId,messageId:'R1-'+objectId+'-'+Math.round(capture*5),messageDetectedAt:capture,
  receivedAt,expiresAt,messageAgeMs:Math.round((frame-capture)*1000),
  messageConfidence:labs.relayConfidence/100,staleAtDisplay:frame+1e-9>=expiresAt}
}

export function preparePolicy(sample,time,frame,setup){
 const {opt}=setup,labs={...labDefaults,...opt.labs},state=policyState(labs,Math.max(0,time))
 const link=beacon(time,frame,setup,labs)
 const threshold=(opt.threshold??0)/100,localConfidence=(opt.confidence??95)/100
 const decisions=new Map(),allowed=[]
 for(const o of sample.list){
  const target=o.id===opt.target,{report,...msg}=target?link:{fusion:'off'}
  const local=o.driver&&localConfidence>=threshold
  const usable=msg.fusion==='confirmed'||(msg.fusion==='uncertain'&&labs.relayCue==='all')
  // Losing optical contact does not create a local detection. A manual
  // decision to withhold or disable an object always takes precedence.
  const permitted=o.cueAllowed??switches(o.id,setup).driver
  const relay=usable&&labs.relayCue!=='off'&&msg.messageConfidence>=threshold&&permitted&&report?.eventNumber===o.eventNumber
  const source=local?(relay&&msg.fusion==='confirmed'?'fused':'local'):relay?'external':'none'
  if(source==='fused')msg.fusion='corroborated'
  let candidate=null
  if(local)candidate=o
  else if(relay)candidate={...report,words:(msg.fusion==='uncertain'?'Possible ':'Reported ')+
   (o.id==='person'?'pedestrian':o.id==='cyclist'?'cyclist':'hazard')+' · relay'}
  const reason=candidate?null:!permitted?'Cue disabled':
   o.driver?'Below threshold':o.vanBlocked?'Centre hidden by van':'No detection'
  decisions.set(o.id,{...state,...msg,source,reason,decisionTime:round(time),
   cueConfidence:source==='external'?msg.messageConfidence:local?localConfidence:null})
  if(candidate)allowed.push(candidate)
 }
 // Preserve the script's 1.5 s equal-priority hold. A new urgent external
 // cue can pre-empt it, but cannot displace an equally urgent local cue.
 let main=allowed.find(a=>a.id===sample.main?.id)
 for(const a of allowed)if(a.level>1&&(!main||a.level>main.level))main=a
 const told=allowed.filter(a=>{
  if(main?.id===a.id||a.level===3)return true
  if(state.effective==='priority')decisions.get(a.id).reason='Lower priority'
  else if(state.effective==='context'&&main&&a.level===1)decisions.get(a.id).reason='Routine cue during hazard'
  else return true
  return false
 })
 const opacity=round(labs.opacity/100*({normal:1,bright:.55,dark:1}[labs.background])*(opt.fault==='glare'?.24:1))
 return {labs,state:{...state,opacity,background:labs.background},decisions,sample:{...sample,main,told}}
}

// Compare a virtual plane to a reference object at depth z. With the road
// camera fixed, show only the relative registration error. Positive x is
// right, positive eye height is up, positive seat travel is forward.
export function parallax(p,z,w,labs){
 const f=w*focal*zoom,forward=labs.seat/1000
 const inverse=1/(labs.depth-forward)-(Number.isFinite(z)&&z>.5?1/(z-forward):0)
 return {offsetX:round(((p.x-w/2)*forward-f*labs.eyeX/1000)*inverse+f*Math.tan(labs.yaw*Math.PI/180)),
  offsetY:round(((p.y-rise)*forward+f*labs.eyeY/1000)*inverse)}
}
