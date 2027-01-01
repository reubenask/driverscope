// Reconstruct the geometric opportunity to see a target, separately from
// detection and the HUD. These are pilot choices, not perceptual cutoffs.
import {around,driveOf} from './ar-drive.js'
import {eye,focal} from './ar-design.js'
import {zoom,rise} from './ar-draw.js'
import {width} from './ar-presentation.js'
import {driverGlass,throughCabin} from './ar-cockpit-layout.js'

export const exposureRule=Object.freeze({
 version:'forward-grid/1',basis:'SIMULATED · reconstructed clip geometry',view:'forward',clearCenter:true,
 minFraction:.5,minDegrees:.5,minMs:250,historyMs:2000,stepMs:50,grid:'11 × 7',
 cueOverlap:'Fraction of exposed samples inside any marker footprint. Excludes labels and ambient line.'
})

// Nominal envelope height and longitudinal extent (m). Width follows
// each scene's authored target. Use a conservative rectangular silhouette.
const dims={
 car:[1.48,4.9],queue:[1.48,4.9],van:[2.57,5.54],siren:[2.68,6.3],
 bike:[1.75,1.84],moto:[1.8,2.1],person:[1.72,.5],deer:[1.6,.65],dog:[.76,.48],
 limit:[.9,.08],barrier:[1.16,.6],debris:[.62,1],signal:[1.48,.32]
}
const deg=180/Math.PI,scale=width*focal*zoom
const finite=(...args)=>args.every(Number.isFinite)
const rounded=x=>Number(x.toFixed(6))
function envelope(o,three){
 const d=dims[o.icon]
 if(!d||!finite(o.x,o.z,o.w,o.yaw??0,o.elevation??0)||o.w<=0||o.site)return null
 const base=(o.elevation??0)+(o.icon==='limit'?1.7:o.icon==='signal'?4.21:0),yaw=o.yaw??0
 const c=Math.cos(yaw),s=Math.sin(yaw)
 const w=o.icon==='van'?2:o.w,h=d[0]*(o.scale??1),length=three?d[1]:0
 return {x:o.x,z:o.z,w,h,base,length,c,s,id:o.id}
}
// A compact worksite is distributed geometry. Its full bounds can rule
// out an obstruction, never establish one. Keep the site itself unscored.
// These conservative extents cover the cones, sign and machinery on
// either side of the road. The anchor is the board in ar-worksite.js.
function siteBounds(o,events){
 const site=events?.[o.eventNumber-1]
 if(!o.site||site?.kind!=='works'||!finite(site.length,o.z)||site.length<18||site.length>50)return null
 const front=Math.min(15,.4*site.length)
 const centre=site.length/2-front,c=Math.cos(o.yaw??0),s=Math.sin(o.yaw??0)
 return {x:o.x-s*centre,z:o.z+c*centre,w:4.2,h:5,base:0,
  length:site.length+1,c,s,uncertain:true}
}
// The moving panel has its own onset. Seeing the parked vehicle before
// the door opened gives no exposure to the open door.
const isDoor=o=>o.id==='door'&&o.progress>=.05
function targetBox(o,shape){
 if(!isDoor(o)){
  const w=shape.w*Math.abs(shape.c)+shape.length*Math.abs(shape.s)
  return {...shape,w}
 }
 if(!finite(o.markX,o.markZ))return null
 const dir=o.flip?1:-1
 const x=o.x+shape.c*.904*dir-shape.s*1.06,z=o.z+shape.s*.904*dir+shape.c*1.06
 return {x:(x+o.markX)/2,z:(z+o.markZ)/2,w:Math.abs(x-o.markX),base:.18,h:1.25}
}
// Slab intersection on the finite camera-to-sample segment in the
// blocker coordinate frame. Surfaces beyond the sample must never count.
function intersects(b,x,y,z,eyeY,eyeZ){
 const {c,s}=b,dz=z-eyeZ
 let near=0,far=1
 function clip(start,delta,lo,hi){
  if(Math.abs(delta)<1e-10)return start>=lo&&start<=hi
  const a=(lo-start)/delta,v=(hi-start)/delta
  near=Math.max(near,Math.min(a,v))
  far=Math.min(far,Math.max(a,v))
  return near<=far
 }
 return clip(-c*b.x+s*(eyeZ-b.z),c*x+s*dz,-b.w/2,b.w/2)&&
  clip(s*b.x+c*(eyeZ-b.z),-s*x+c*dz,-b.length/2,b.length/2)&&
  clip(eyeY,y-eyeY,b.base,b.base+b.h)&&near<1&&far>0
}
function project(x,y,z,mirror,three){
 if(!mirror)return [width/2+scale*x/z,rise+scale*(eye-y)/z]
 if(!three){
  const k=78/(5-z)
  return [width/2+x*k*.62,10+Math.min(8.2,k*1.15)-y*k*.6]
 }
 // Same centre, pitch, 20° field, 4:1 mirror and horizontal reversal
 // as the illustrated study camera. Angles refer to the virtual road.
 const d=-z-.25,dy=y-1.45,c=Math.cos(.024),s=Math.sin(.024)
 const k=6/Math.tan(10/deg)/(c*d-s*dy)
 return [width/2+k*x,96/9-k*(c*dy+s*d)]
}
function inFrame(x,y,mirror,three,driver){
 if(mirror)return Math.abs(x-width/2)<24&&Math.abs(y-(three?96/9:11))<6
 if(driver)return throughCabin(x,y,width)
 // Approximate the pillars and headliner. The dash follows the cabin
 // quadratic. The central rear-view mirror occludes the forward image.
 const u=x/width,edge=Math.max(0,10-y*.185)
 return x>edge&&x<width-edge&&y>=5&&y<90-15*u*(1-u)&&!(Math.abs(x-width/2)<25&&y<18)
}
function marked(x,y,frame){
 const b=frame.markerField
 if(b&&(x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h))return false
 for(const o of frame.told??[]){
  const m=o.marker
  if(!m)continue
  const within=(a,u)=>m.fixed?Math.abs(a)<=3.35&&Math.abs(u)<=3.35:
   (a/m.radius)**2+(u/Math.max(.56,m.radius*.23))**2<=1
  if(within(x-m.x,y-m.y)||m.echo&&within(x-m.x-1.7,y-m.y+1))return true
 }
 return false
}
const unavailable=(view,reason)=>({view,reason,eligible:view==='unknown'?null:false,visibleFraction:null,
 angularSizeDeg:null,centerBlocked:null,cueOverlapFraction:null,blocker:null})

// Frame test for the active task. Never consult car detection or cue
// status to decide geometric eligibility. Marker overlap is diagnostic.
export function exposureFrame(frame,id,three=true){
 if(!Array.isArray(frame?.list))return unavailable('unknown','Missing scene')
 const o=frame.list.find(q=>q.id===id)
 if(!o||o.road===false)return unavailable('absent','Absent from road')
 if(o.road!==true)return unavailable('unknown','Presence unknown')
 // Portal geometry is not in the actor visibility model. The drive
 // marks only the transition and its nearby entrance and exit frames.
 if(frame.link)return unavailable('unknown','Connector visibility not modeled')
 const shape=envelope(o,three),box=shape&&targetBox(o,shape)
 if(!box||!finite(box.x,box.z,box.w,box.base,box.h))return unavailable('unknown',o.site?'Distributed work zone':'Unsupported geometry')
 const {x,z,w,base,h}=box,mirror=z<0
 if(three?Math.abs(z)<.35:z>=-3&&z<=3.2)return {...unavailable('outside','Beside camera'),visibleFraction:0}
 const eyeZ=mirror&&three?-.25:0,eyeY=mirror&&three?1.45:eye
 const blockers=[]
 for(const q of frame.list){
  if(!q.road||q.id===o.id)continue
  const b=envelope(q,three)??siteBounds(q,frame.section?.scene?.roadEvents)
  if(!b)return unavailable('unknown','Unmodelled obstruction')
  blockers.push(b)
 }
 const angle=deg*(Math.atan2(x+w/2,Math.abs(z-eyeZ))-Math.atan2(x-w/2,Math.abs(z-eyeZ)))
 let inside=0,clear=0,overlap=0,center=false,blocker=null
 for(let i=-5;i<=5;i++)for(let j=-3;j<=3;j++){
  const u=x+w*i/11,v=base+h*(.5+j/7)
  const [a,raw]=project(u,v,z,mirror,three)
  const b=frame.driverView&&!mirror?raw+driverGlass.horizon-rise:raw
  if(!inFrame(a,b,mirror,three,frame.driverView))continue
  inside++
  const blocked=blockers.find(q=>intersects(q,u,v,z,eyeY,eyeZ))
  if(blocked?.uncertain)return unavailable('unknown','Possible obstruction by work zone')
  if(!i&&!j){
   center=true
   blocker=blocked?.id??null
  }
  if(blocked)continue
  clear++
  if(marked(mirror&&frame.driverView?a+driverGlass.mirrorShift:a,b,frame))overlap++
 }
 const view=!inside?'outside':mirror?'mirror':'forward',fraction=clear/77
 const reason=!inside?'Outside displayed view':mirror?'Rear mirror only':!center?'Centre outside frame':
  blocker?'Centre blocked by '+blocker:fraction<exposureRule.minFraction?'Under 50% exposed':
  angle<exposureRule.minDegrees?'Below 0.5° width':''
 return {view,eligible:!reason,reason:reason||'Meets frame criteria',visibleFraction:rounded(fraction),
  angularSizeDeg:rounded(angle),centerBlocked:center?!!blocker:null,blocker,cueOverlapFraction:clear?rounded(overlap/clear):null}
}

// Sample the two seconds leading up to each freeze, independent of
// browser speed. Never bridge gaps or count questionnaire time. A
// previous glimpse can be reported even if the centre is now blocked.
export function probeExposure(frame,setup){
 const {historyMs,stepMs,minMs}=exposureRule,three=!!setup.scene
 const records=new Map()
 for(const o of frame.list){
  const now=exposureFrame(frame,o.id,three)
  records.set(o.id,{...now,door:isDoor(o),exposureMs:now.eligible===null?null:0,
   ...(o.eventNumber?{eventNumber:o.eventNumber}:{}),
   priorExposureMs:0,unknownMs:0,continuous:now.eligible})
 }
 if(![...records.values()].some(r=>r.view!=='absent'))return records
 // On a single road, an actor may cross a section boundary. Match by
 // source event as well as ID so repeated actors never share exposure.
 const available=frame.section?.sameRoad?frame.t:(frame.section?.localTime??frame.t)
 const history=Math.min(historyMs,available*1000+1e-6)
 const journey=frame.section&&driveOf(setup)
 for(let ms=stepMs;ms<=history;ms+=stepMs){
  const t=Math.max(0,(frame.t*1000-ms)/1000),s={list:around(t,setup),driverView:frame.driverView}
  if(frame.section?.sameRoad)s.section=frame.section
  else if(journey)s.link=journey.locate(t).link
  for(const [id,r] of records){
   const earlier=s.list.find(o=>o.id===id&&o.road&&o.eventNumber===r.eventNumber)
   if(!earlier||isDoor(earlier)!==r.door||r.view==='absent'){r.continuous=false;continue}
   const {eligible}=exposureFrame(s,id,three)
   if(eligible===null)r.unknownMs+=stepMs
   if(eligible)r.priorExposureMs+=stepMs
   if(!eligible)r.continuous=false
   if(r.continuous)r.exposureMs+=stepMs
  }
 }
 for(const r of records.values()){
  if(r.eligible&&r.exposureMs<minMs){
   r.eligible=r.unknownMs?null:false
   r.reason=r.unknownMs?'History uncertain':'Under 250 ms continuous'
  }else if(r.eligible)r.reason='Meets criteria'
  if(r.unknownMs&&!r.priorExposureMs)r.priorExposureMs=null
 }
 return records
}
