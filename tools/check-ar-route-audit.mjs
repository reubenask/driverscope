// Check the actual scripted placements and HUD meshes. No image comparison
// can tell us whether the coloured path runs under a vehicle or an obstacle.
import assert from 'node:assert/strict'
import * as T from 'three'
import {traffic} from '../ar-street.js'
import {createGlass} from '../ar-glass.js'
import {moments,roadEvent,guidance,deerOpenings,previewReach} from '../ar-scenes.js'
import {driveOf,drives} from '../ar-drive.js'
import {studyDrive} from '../ar-schedule.js'
import {encounters,newEvent,lane} from '../ar-encounters.js'
import {laneResponse} from '../lane-response.js'
import {distanceAt} from '../environment-clock.js'
import {FRAMES} from '../environment-study.js'
import {scenes,view} from '../ar-design.js'
import {sketchExit} from '../ar-draw.js'

const paint=new Proxy({},{get:(ctx,k)=>ctx[k]??(()=>({addColorStop(){}}))})
globalThis.document={createElement:()=>({getContext:()=>paint})}
const cars=new T.Group(),place=traffic(cars)
// Placement is independent of wheel rotation and tail-light materials.
for(const body of cars.children)body.userData.move=()=>{}
const hud=new T.Group(),draw=createGlass(hud)
delete globalThis.document
const camera=new T.PerspectiveCamera(60,16/9,.1,480)
camera.position.set(lane,1.35,0)
camera.updateMatrixWorld()
const forward=hud.getObjectByName('Forward route'),area=hud.getObjectByName('Mirror check area')
const box=new T.Box3()
const remaining=distanceAt(FRAMES)
const modes=['Manual','Steering Support','Pedal Support','Combined Support']
const ids=Object.keys(moments)
assert.equal(ids.length,24)
const close=(a,b)=>Math.abs(a-b)<1e-5
const intersects=(a,b)=>Math.abs(a.x-b.x)<a.w+b.w&&Math.abs(a.z-b.z)<a.l+b.l
const car=(x,z)=>({x,z,w:1.122,l:2.45})
let samples=0
for(const name of ids){
 const paths=modes.map(mode=>laneResponse(mode))
 for(let i=0;i<=2640;i++){
  const d=i/4,event=roadEvent(name,d)
  const state=place({speed:40,brake:0},d,event)
  const toDestination=d<=remaining?remaining-d:330-d%330
  const guide=guidance(event,toDestination)
  const seen=cars.children.filter(o=>o.visible).map(o=>car(o.position.x,o.position.z))
  const mark=name+' at '+d+' m'
  if(event.warning)assert.ok(!guide.extent&&guide.status,mark+' warning contradicted by route')
  for(const a of [event.crossing,event.second])if(a){
   if(a.marked)assert.ok(a.visible&&!a.blocked,mark+' missing target')
   if(a.visible){
    if(a.kind==='deer'){
     assert.ok(Math.abs(a.x)<=12.65)
     assert.ok(deerOpenings(d).some(s=>close(s,d+a.distance)))
    }
    seen.push({x:a.x,z:-a.distance,w:a.w/2,l:a.depth/2})
   }
  }
  // The rotated road and flyover have their own world-space sweep.
  if(!event.route){
   for(const [j,a] of seen.entries())for(let k=0;k<j;k++)
    assert.ok(!intersects(a,seen[k]),mark+' actors overlap '+JSON.stringify([a,seen[k]]))
   for(const [j,path] of paths.entries()){
    const {offset,heading}=path.sample(d),ego=car(lane+offset,0)
    ego.w+=ego.l*Math.abs(Math.sin(heading))
    ego.l+=ego.w*Math.abs(Math.sin(heading))
    for(const a of seen)assert.ok(!intersects(a,ego),mark+' '+modes[j]+' overlaps '+JSON.stringify(a))
   }
  }
  draw({camera,...state,...guide,event,mode:'route',ego:lane,heading:0,metres:Math.ceil(toDestination),distance:d,
   aspect:16/9,screenHeight:900,waypoint:'Station',speed:40,driveMode:'Manual'})
  if(forward.visible){
   box.setFromObject(forward)
   assert.ok(-box.min.z<=toDestination+1e-4,mark+' beyond destination')
   if(event.showLead)assert.ok(-box.min.z< -state.lead.z-2.45,mark+' enters lead car')
  }
  if(event.move){
   const x=lane+3.6*event.move
   const occupied=seen.some(a=>close(a.x,x)&&a.z<=16&&-(a.z+a.l)<=previewReach)
   assert.equal(area.visible,!occupied,mark+' side-lane clearance')
   assert.equal(guide.status,occupied?'Wait':event.move<0?'Check left':'Check right')
   if(area.visible){
    box.setFromObject(area)
    assert.ok(box.min.x>x-1.8&&box.max.x<x+1.8,mark+' highlights another lane')
   }
   assert.equal(forward.visible,false)
  }
  samples++
 }
}
console.log('PASS',ids.length,'home scenes,',samples,'route samples, actor envelopes, lane checks and HUD bounds')

// Adversarial intervals beyond the initial 38-second demonstration.
for(let k=0;k<14;k++){
 const d=312+330*k
 assert.ok(deerOpenings(d-20).includes(d))
 for(const name of ['left','right']){
  const anchor=(name==='left'?95:135)+330*k
  for(const z of [-10,-18,-29.6,-29.7]){
   const event=roadEvent(name,anchor+(12.8-z)/.32)
   assert.ok(close(event.rearDistance,z))
   assert.equal(event.conflict,z>=-29.65)
  }
 }
}
for(const [distance,expected] of [[62,false],[42,true],[32,false]]){
 assert.equal(roadEvent('blind',80.5-distance).crossing.blocked,expected)
}
assert.equal(roadEvent('blind',80.5-39,false,null,4.65).crossing.blocked,false)
assert.equal(roadEvent('blind',80.5-39,false,null,6.85).crossing.blocked,true)
console.log('PASS repeat checkpoints, passing vehicle clears preview, parked SUV occlusion responds to eye position')

let count=0
for(const [kind,spec] of Object.entries(encounters)){
 if(!spec.rate)continue
 for(const side of ['left','right'])for(const turn of spec.bend?['left','right']:[null]){
  const event={...newEvent(kind),side,...(turn?{turn}:{})}
  const drive=driveOf({scene:{event}}),actor=drive.items[spec.target]
  for(let i=0;i<=3600;i++){
   const t=i/60
   if(t<actor.from||t>actor.to)continue
   const p=actor.at(t)
   assert.ok(Math.abs(lane+p.offset)<=12.65+1e-6,kind+' leaves verge')
   if(spec.city&&Math.abs(lane+p.offset)>12.1)assert.equal(p.elevation,.15)
   if(Math.abs(p.offset)<2.5)assert.ok(p.z>5,kind+' enters car')
  }
  count++
 }
}
const shape={lead:[1.122,2.45],motorbike:[.46,1.24],ambulance:[1.34,3.21],person:[.55,.3],cyclist:[.37,.96],limit:[.45,.06]}
for(const [index,drive] of drives.entries()){
 // A–D deliberately include one false alarm each. Only a road object
 // has a physical footprint, even when the alert itself is visible.
 const assigned=index>=1&&index<=4?studyDrive(index).items:null
 for(let i=0;i<=3600;i++){
  const t=i/60,objects=[car(0,0)]
  for(const [id,o] of Object.entries(drive.items)){
   if(t<o.from||t>o.to||assigned&&!assigned[id].road)continue
   const [w,l]=shape[id],a={...o.at(t),w,l}
   assert.ok(!objects.some(b=>intersects(a,b)),drive.name+' '+id+' overlap at '+t)
   objects.push(a)
  }
 }
}
console.log('PASS',count,'standalone crossing variants and',drives.length,'original scripts at 60 Hz')

for(const id of Object.keys(scenes)){
 const start=view(id,0)
 for(let i=0;i<=300;i++){
  const s=view(id,i/300)
  if(s.route){
   assert.equal(s.turnCue,id==='redlight'?'stop':s.main.level==='guide'?'preview':'yield')
   assert.equal(view(id,i/300,'full','off').turnCue,null)
   assert.equal(view(id,i/300,'full','missed').turnCue,'preview')
  }
  if(s.junction||s.exit){
   const key=s.exit?'exit':'junction'
   assert.ok(close(s.travel+s[key],start[key]))
   assert.ok(Math.abs(s.travel-s.speed/3.6*i/60)<.7)
  }
  if(s.exit){
   const {path,sign}=sketchExit(s.exit)
   assert.deepEqual(path[0],[0,s.exit])
   for(let j=1;j<path.length;j++){
    const [x,z]=path[j-1],[x1,z1]=path[j]
    const a=new T.Vector2(x,z),v=new T.Vector2(x1,z1).sub(a),q=new T.Vector2(sign.x,sign.z).sub(a)
    const f=T.MathUtils.clamp(q.dot(v)/v.lengthSq(),0,1)
    assert.ok(q.addScaledVector(v,-f).length()>2.35+.07,'Sign in the slip lane')
   }
  }
 }
}
console.log('PASS',Object.keys(scenes).length,'concept sketches, approach travel, yield and stop precedence, exit sign clearance')
