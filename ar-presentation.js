// Canonical 16:9 scene coordinates. The renderer and freeze probes use this
// same pure function. In particular, delayed graphics never move the world.
import {authorityAt,driveOf,items,moment,plan,journeySetup} from './ar-drive.js'
import {clipBox,G,toScreen,zoom,rise} from './ar-draw.js'
import {driverGlass,throughCabin} from './ar-cockpit-layout.js'
import {focal} from './ar-design.js'
import {conceptKey} from './ar-concepts.js'
import {labLabels,preparePolicy,parallax} from './ar-policies.js'

export const width=1600/9,lineY=77
const fieldOfView=clipBox(width,'today')
const drift=width*focal*zoom*Math.tan(3*Math.PI/180)
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
export const onGlass=o=>o.z>5.5&&Math.abs(o.x/o.z)<.62
// Unscaled fraction for response matching, or scene units when a width is supplied.
export function lineX(o,w){
 if(w===undefined)return lineX(o,width)/width
 if(onGlass(o))return clamp(toScreen(G(o.x,o.z,w),w).x,25,w-25)
 const e=11+11*clamp((o.z+60)/66,0,1)
 return o.x<0?e:w-e
}

// The original scripts reuse slots at different times. Gallery cases and
// custom drives can show up to three simultaneous objects. Reserve slots by
// script, never by which objects happen to be detected in the current frame.
const originalSlots={lead:0,limit:8,cyclist:8,motorbike:-8,person:0,ambulance:-8}
function displaySlots(setup,sample){
 if(sample.section?.sameRoad)return Object.fromEntries(sample.told.map((o,i)=>[o.id,[0,-8,8][i%3]]))
 if(!setup.scene?.caseId&&!setup.scene?.sequence)return originalSlots
 const ids=Object.keys(driveOf(setup).items),free=new Set([0,-8,8]),slots={}
 for(const id of ids)if(free.delete(originalSlots[id]))slots[id]=originalSlots[id]
 for(const id of ids)if(slots[id]===undefined){
  const [x]=free
  slots[id]=x
  free.delete(x)
 }
 return slots
}
// Keep captions on separate rows even when targets line up in depth.
// Three rows fit between the rear-view mirror and the road horizon.
function captionRow(slots,source){
 if(!slots)return 30
 if(slots===originalSlots)return ['lead','motorbike','ambulance'].includes(source.id)?26:34
 return 28+7*Math.sign(slots[source.id])
}

function locateMarker(source,snapshot,slots,opt,labs,ambient=false,driver=false){
 const cockpit=labs?.cockpit??'original',matched=cockpit!=='original',cluster=cockpit==='cluster',band=cockpit==='band'
 const fixed=matched?cockpit!=='spatial':opt.registration==='fixed'
 let anchor=source,reason=fixed?'Fixed cue':'Road marker',lockedTo=null
 if(opt.fault==='wrong'&&!ambient){
  // Incorrect association deliberately points at a different physical
  // object in the captured image, never an absent false detection.
  const next=snapshot.list.find(q=>q.id!==source.id&&q.road&&onGlass(q))
  if(fixed)reason='Fixed cue · no object lock'
  else if(!next)reason='Road marker · no second object'
  else {anchor=next;lockedTo=next.id;reason='Wrong lock · '+items[next.id].name}
 }
 const foot=G(anchor.markX??anchor.x,anchor.markZ??anchor.z,width),p=toScreen(foot,width)
 if(anchor.id==='overhead')p.y-=3.7*foot.k*zoom
 if(driver)p.y+=driverGlass.horizon-rise
 if(fixed){
  const dx=slots?.[source.id]??0
  p.x=width/2+dx*(band?5:1)-(cluster?24:0)
  p.y=cluster?(driver?82:94):band?(driver?driverGlass.band:75):(driver?driverGlass.fixed:52)
 }
 if(matched)reason=labLabels.cockpit[cockpit]+(lockedTo?' · '+reason:'')
 const shift=labs&&!cluster?parallax(p,fixed?Infinity:anchor.markZ??anchor.z,width,labs):{offsetX:0,offsetY:0}
 if(!cluster&&opt.fault==='drift'){shift.offsetX+=drift;reason+=' · 3° right'}
 p.x+=shift.offsetX;p.y+=shift.offsetY
 if(!cluster&&opt.field==='outside')return {reason:'Outside eye box',shift}
 // At short range ground contact can be below the dash. Keep the bearing
 // and record an edge cue instead of drawing a target on the instruments.
 const edge=driver&&!fixed&&p.y>53.5
 if(edge){p.y=53.5;reason+=' · lower edge'}
 if(driver&&!fixed&&!throughCabin(p.x,p.y,width))return {reason:'Outside windscreen',shift}
 const b=opt.field==='narrow'&&!cluster?markerBounds(driver,band):{x:1,y:0,w:width-2,h:100}
 if(p.x<b.x||p.x>b.x+b.w||p.y<b.y||p.y>b.y+b.h||
   (matched&&(p.x<4||p.x>width-4||p.y<4||(!cluster&&p.y>(driver?58:79)))))
   return {reason:'Outside marker field',shift}
 const echo=!cluster&&opt.fault==='double'
 if(echo)reason+=' · double image'
 const marker={...p,fixed:matched||fixed,echo,radius:clamp((anchor.markX!=null?.52:anchor.w*.5+.32)*foot.k*zoom,1.7,14),scale:foot.k*zoom}
 if(matched)marker.registered=!fixed&&!edge
 return {reason,lockedTo,marker,...(labs?{shift}:{})}
}

// Render pass eligibility only. The cabin, canvas edges and other objects
// may occlude pixels. No claim about what the participant could perceive.
export function viewChannel(o){
 if(!o.road)return 'absent'
 if(o.z< -3)return 'mirror candidate'
 if(o.z>3.2&&Math.abs(o.x/o.z)<.62)return 'forward candidate'
 return 'outside or edge'
}
function markerBounds(driver,band){
 if(band)return {...fieldOfView,y:driver?driverGlass.band-6:69}
 return driver?{...fieldOfView,y:fieldOfView.y+driverGlass.horizon-rise}:fieldOfView
}
function journeyFrame(t,setup,steps){
 const trip=driveOf(setup)
 const {leg,gap,link,localTime,distance,speed,shift=0}=trip.locate(t)
 const local=journeySetup(setup,leg)
 if(link){
  const i=link.index
  link.fromLight=trip.legs[i].recipe.scene.light
  link.toLight=trip.legs[i+1].recipe.scene.light
 }
 const child=presentation(localTime,local,steps.legs[leg.index])
 const section={kind:gap?'connector':'scenario',number:(gap??leg).index+1,id:gap?null:leg.id,
  localTime:gap?t-gap.start:localTime,start:(gap??leg).start,
  gap:gap?.length??trip.gaps[leg.index-1]?.length??0,
  target:gap?null:local.opt.target,scene:local.scene,authority:local.opt.authority}
 if(gap){
  child.list=[];child.told=[];child.main=null
  child.authority={...child.authority,message:''}
  child.policy=null
  if(child.ego){
   const {h=0,x,s}=child.ego
   child.ego={...child.ego,x:x+shift*Math.sin(h),s:s+shift*Math.cos(h)}
  }
 }else for(const o of child.list)if(o.cueTime!=null)o.cueTime+=leg.start
 return {...child,t,distance,speed:Math.round(speed),section,roadTime:localTime,roadDistance:child.distance+shift*Math.cos(child.ego?.h??0),
  ...(link?{link:{...link,globalMetres:distance,seconds:t}}:{})}
}
export function presentation(t,setup,steps=plan(setup)){
 if(setup.scene?.journey&&!driveOf(setup).sameRoad)return journeyFrame(t,setup,steps)
 const driver=setup.scene?.cockpit==='driver'
 const {opt={},style}=setup,latency=(opt.latency??0)/1000,confidence=(opt.confidence??95)/100
 const s=moment(t,setup,steps),time=t-latency
 const captured=!latency?s:time<0?{list:[],told:[],main:null}:moment(time,setup,steps)
 const policy=opt.labs?preparePolicy(captured,time,t,setup):null
 const sample=policy?.sample??captured
 const enabled=style!=='none',weak=!policy&&confidence<(opt.threshold??0)/100
 const matched=policy&&policy.labs.cockpit!=='original'
 const slots=style==='all'||matched?displaySlots(setup,sample):null
 const list=s.list.slice()
 // A cue can still be on screen after the physical target has left.
 if(enabled&&!weak&&latency)for(const o of sample.told){
  if(!list.some(q=>q.id===o.id))list.push({...o,road:false,car:false,driver:false})
 }
 const rows=list.map(o=>{
  const row={...o,viewChannel:viewChannel(o),confidence:o.car?confidence:null,shown:'nothing',stale:false,
   cueTime:null,cueX:null,cueY:null,cueLevel:null,cueText:null,cueConfidence:null,lockedTo:null}
  const a=sample.told.find(q=>q.id===o.id&&q.eventNumber===o.eventNumber)
  if(policy)row.decision={...policy.state,offsetX:null,offsetY:null,...policy.decisions.get(o.id),action:'suppress'}
  if(!enabled||weak||!a){
   const reason=policy?(!enabled?'No AR':row.decision.reason??'Waiting for display'):
    o.vanBlocked?'Centre hidden by van':!o.car?'Missed detection':!enabled?'No AR':o.scheduled===false?'Outside cue interval':!o.driver?'Withheld':weak?'Below threshold':'Waiting for display'
   if(policy)row.decision.reason=reason
   return {...row,reason}
  }
  const main=sample.main?.id===a.id
  const x=lineX(a,width)
  let result
  const ambient=style==='line'||(style==='quiet'&&!main)
  if(matched){
   const spatial=policy.labs.cockpit==='spatial'
   result=spatial&&!onGlass(a)?{reason:'Outside forward view'}:locateMarker(a,sample,slots,opt,policy.labs,ambient,driver)
   if(!result.marker){
    Object.assign(row.decision,result.shift,{reason:result.reason})
    return {...row,reason:result.reason}
   }
   if(ambient){result.stripe=result.marker;delete result.marker}
  }
  else if(style==='line')result={reason:'Line only'}
  else if(style==='quiet'&&!main)result={reason:'Ambient cue'}
  else if(!onGlass(a))result={reason:'Peripheral cue'}
  else result=locateMarker(a,sample,slots,opt,policy?.labs,false,driver)
  const {marker}=result
  const label=matched?null:style==='quiet'&&main?a.words:style==='all'&&marker?a.words??items[a.id].name:null
  const via=row.decision?.source
  const reason=[latency?'Delayed '+opt.latency+' ms':'',via==='external'?'Relay':via==='fused'?'Local + relay':'',result.reason,opt.fault==='glare'?'low contrast':''].filter(Boolean).join(' · ')
  if(policy)Object.assign(row.decision,result.shift,{action:'show',reason})
  const point=marker??result.stripe
  // The authored auxiliary graphics use the same delayed observation as
  // the primary cue. Do not leak a second target or bypass display faults.
  const key=a.concept??conceptKey(setup.scene?.caseId)
  const illustrated=key&&main&&label&&!matched&&opt.field==='full'&&opt.registration==='world'&&
   !['wrong','drift','double'].includes(opt.fault)&&(marker||['pillar','siren','change','lost'].includes(key))
  const illustration=illustrated?{key,actor:a,ego:a.cuePose??sample.ego,phase:a.phase??sample.sceneTime}:null
  return {...row,...result,...(illustration?{illustration}:{}),reason,shown:marker?'marker':'line',stale:latency>0,
   cueTime:time,cueX:(point?.x??x)/width,cueY:(point?.y??(driver?driverGlass.line:lineY))/100,cueLevel:a.level,cueText:label,captionY:label?captionRow(slots,a)-(driver?14:0):null,
   cueConfidence:row.decision?.cueConfidence??confidence,lineX:x,lineDistance:Math.abs(a.z)}
 })
 const told=rows.filter(q=>q.shown!=='nothing')
 return {...s,...(driver?{driverView:true,assistTransfer:opt.authority==='accepted'}:{}),authority:authorityAt(t,setup),list:rows,told,
  main:told.find(q=>q.id===sample.main?.id)??null,
  ...(policy?{policy:policy.state}:{}),
  markerField:opt.field==='narrow'&&policy?.labs.cockpit!=='cluster'?markerBounds(driver,policy?.labs.cockpit==='band'):null,
  contrast:policy?.state.opacity??(opt.fault==='glare'?.24:1)}
}
