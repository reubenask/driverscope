// Canonical 16:9 scene coordinates. The renderer and freeze probes use this
// same pure function. In particular, delayed graphics never move the world.
import {authorityAt,items,moment,plan,sceneTime} from './ar-drive.js'
import {clipBox,G,toScreen,zoom} from './ar-draw.js'
import {focal} from './ar-design.js'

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

function locateMarker(source,snapshot,style,opt){
 const fixed=opt.registration==='fixed'
 let anchor=source,reason=fixed?'Fixed cue':'Road marker',lockedTo=null
 if(opt.fault==='wrong'){
  // Incorrect association deliberately points at a different physical
  // object in the captured image, never an absent false detection.
  const next=snapshot.list.find(q=>q.id!==source.id&&q.road&&onGlass(q))
  if(fixed)reason='Fixed cue · no object lock'
  else if(!next)reason='Road marker · no second object'
  else {anchor=next;lockedTo=next.id;reason='Wrong lock · '+items[next.id].name}
 }
 const foot=G(anchor.x,anchor.z,width),p=toScreen(foot,width)
 // Fixed symbols have stable slots, unlike contact rings that track the road.
 // In "all" the sign and cyclist never overlap in time.
 if(fixed){
  const slots={lead:0,limit:8,cyclist:8,motorbike:-8,person:0,ambulance:-8}
  p.x=width/2+(style==='all'?(slots[source.id]??0):0);p.y=52
 }
 if(opt.fault==='drift'){p.x+=drift;reason+=' · 3° right'}
 if(opt.field==='outside')return {reason:'Outside eye box'}
 const b=opt.field==='narrow'?fieldOfView:{x:1,y:0,w:width-2,h:100}
 if(p.x<b.x||p.x>b.x+b.w||p.y<b.y||p.y>b.y+b.h)return {reason:'Outside marker field'}
 const echo=opt.fault==='double'
 if(echo)reason+=' · double image'
 return {reason,lockedTo,marker:{...p,fixed,echo,radius:clamp((anchor.w*.5+.32)*foot.k*zoom,1.7,14),scale:foot.k*zoom}}
}

// Render pass eligibility only. The cabin, canvas edges and other objects
// may occlude pixels. No claim about what the participant could perceive.
export function viewChannel(o){
 if(!o.road)return 'absent'
 if(o.z< -3)return 'mirror candidate'
 if(o.z>3.2&&Math.abs(o.x/o.z)<.62)return 'forward candidate'
 return 'outside or edge'
}
export function presentation(t,setup,steps=plan(setup)){
 const {opt={},style}=setup,latency=(opt.latency??0)/1000,confidence=(opt.confidence??95)/100
 const s=moment(t,setup,steps),time=t-latency
 const sample=!latency?s:time<0?{list:[],told:[],main:null}:moment(time,setup,steps)
 const enabled=style!=='none',weak=confidence<(opt.threshold??0)/100
 const list=s.list.slice()
 // A cue can still be on screen after the physical target has left.
 if(enabled&&!weak&&latency)for(const o of sample.told){
  if(!list.some(q=>q.id===o.id))list.push({...o,road:false,car:false,driver:false})
 }
 const rows=list.map(o=>{
  const row={...o,viewChannel:viewChannel(o),confidence:o.car?confidence:null,shown:'nothing',stale:false,
   cueTime:null,cueX:null,cueY:null,cueLevel:null,cueText:null,cueConfidence:null,lockedTo:null}
  const a=sample.told.find(q=>q.id===o.id)
  if(!enabled||weak||!a){
   const reason=!o.car?'Missed detection':!enabled?'No AR':!o.driver?'Withheld':weak?'Below threshold':'Waiting for display'
   return {...row,reason}
  }
  const main=sample.main?.id===a.id
  const x=lineX(a,width)
  let result
  if(style==='line')result={reason:'Line only'}
  else if(style==='quiet'&&!main)result={reason:'Ambient cue'}
  else if(!onGlass(a))result={reason:'Peripheral cue'}
  else result=locateMarker(a,sample,style,opt)
  const {marker}=result
  const label=style==='quiet'&&main?a.words:style==='all'&&marker?a.words??items[a.id].name:null
  const reason=[latency?'Delayed '+opt.latency+' ms':'',result.reason,opt.fault==='glare'?'low contrast':''].filter(Boolean).join(' · ')
  return {...row,...result,reason,shown:marker?'marker':'line',stale:latency>0,
   cueTime:time,cueX:(marker?.x??x)/width,cueY:(marker?.y??lineY)/100,cueLevel:a.level,cueText:label,
   cueConfidence:confidence,lineX:x,lineDistance:Math.abs(a.z)}
 })
 const told=rows.filter(q=>q.shown!=='nothing')
 return {...s,authority:authorityAt(t,setup),sceneTime:sceneTime(t,setup),list:rows,told,
  main:told.find(q=>q.id===sample.main?.id)??null,
  markerField:opt.field==='narrow'?fieldOfView:null,contrast:opt.fault==='glare'?.24:1}
}
