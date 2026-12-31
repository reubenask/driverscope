import assert from 'node:assert/strict'
import {cockpitSteer,handAngle} from '../ar-cockpit-pose.js'
import {throughCabin} from '../ar-cockpit-layout.js'
import {catalogue} from '../ar-catalogue.js'
import {driveOf,fresh,plan} from '../ar-drive.js'
import {encounters,newEvent} from '../ar-encounters.js'
import {presentation} from '../ar-presentation.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {caseInfo} from '../ar-traffic.js'

function galleryScene({id,caseId},seconds){
 const scene={...newScene(),seconds,cockpit:'driver'}
 if(caseId)return {...scene,caseId,route:caseInfo(caseId).route}
 if(id==='construction')return {...scene,works:newWorks()}
 return {...scene,event:newEvent(id),route:encounters[id].city?'city':'alpine'}
}
function fixture(scene){
 const setup={...fresh(),scene}
 for(const key of Object.keys(driveOf(setup).items))setup.items[key]={road:true,car:true,driver:true}
 const steps=plan(setup)
 return t=>presentation(t,setup,steps)
}

// Some actors merge, pull out or turn while the observing car stays straight.
const straight=new Set(['construction','passback','bicycle','mist','breakdown','stack','urban','merge','exit',
 'carla-04','carla-05','carla-08','carla-09','carla-18','carla-20','unlit','filtering','leftwalk','headlights','rolling'])
const width=1600/9
for(const [x,y,clear] of [[89,37,true],[88,62,false],[23,42,false],[4,42,true],[136,10,false],[89,10,true],[13,50,false]]){
 assert.equal(throughCabin(x,y,width),clear)
}
const hz=60,full=new Map()
let count=0,stopped=0,maxStep=0,maxDifference=0
assert.equal(catalogue.length,78)
const steeringConcepts=new Set(['left','right','redlight','exit','change','lost','drift','bend','ghost','takeover','parking'])
for(const card of catalogue){
 if(card.id.startsWith('concept-')&&!steeringConcepts.has(card.id.slice(8)))straight.add(card.id)
 for(const seconds of [60,30,15]){
  const scene=galleryScene(card,seconds),frame=fixture(scene)
  const angles=new Float64Array(seconds*hz+1)
  if(seconds===60)full.set(card.id,angles)
  for(let i=0;i<angles.length;i++){
   const s=frame(i/hz),angle=cockpitSteer(s,scene)
   const label=card.id+' '+seconds+' s at frame '+i
   for(const {marker} of s.told)if(marker&&!marker.fixed){
    assert.ok(throughCabin(marker.x,marker.y,width),label+' hidden cue')
    assert.ok(marker.y+Math.max(.56,.23*marker.radius)<57.5,label+' ring over instruments')
   }
   assert.ok(Number.isFinite(angle)&&Math.abs(angle)<=.49,label+' out of reach')
   if(!s.speed){assert.equal(angle,0,label+' stationary');stopped++}
   if(straight.has(card.id))assert.equal(angle,0,label+' straight')
   if(i>0)maxStep=Math.max(maxStep,Math.abs(angle-angles[i-1]))
   angles[i]=angle
   const expected=full.get(card.id)[Math.round(s.sceneTime*hz)]
   maxDifference=Math.max(maxDifference,Math.abs(angle-expected))
   assert.ok(Math.abs(angle-expected)<1e-7,label+' clip changed steering')
   count++
  }
  // Revisit selected samples in the opposite order after playing the whole clip.
  for(let i=angles.length-1;i>=0;i-=hz/2)assert.equal(cockpitSteer(frame(i/hz),scene),angles[i],card.id+' reverse seek')
 }
 assert.equal(full.get(card.id).some(a=>Math.abs(a)>.01),!straight.has(card.id),card.id+' path')
}
assert.ok(stopped>0&&maxStep<.06)
console.log('PASS',catalogue.length,'scenes × 15/30/60 s at 60 Hz,',count,'poses,',stopped,'stationary,',straight.size,'straight paths')
console.log('PASS reverse seek and clip boundaries, peak difference',maxDifference,'rad, peak frame step',maxStep,'rad')

const at=(id,t)=>full.get(id)[Math.round(t*hz)]
assert.ok(at('carla-02',35)<-.45&&at('carla-03',35)>.45&&at('carla-06',35)>.45,'signed 90° turns')
assert.equal(at('carla-03',41),0,'eastbound straight')
assert.ok(at('carla-07',25)>.1&&at('carla-07',27)<-.04,'merge and countersteer')
assert.ok(at('carla-10',29)<-.01&&at('carla-10',31)>.1,'exit')
assert.ok(at('carla-15',25)>.15&&at('carla-15',29)<-.3,'bend plus independent lateral motion')
assert.ok(at('doors',29)<-.4&&at('doors',30)>.4,'door avoidance')
console.log('PASS left/right turns, constant eastbound heading, observer vs lead-car ramps, bend and lateral corrections')

const sequence=[{kind:'pedestrian',side:'right',gap:54},{kind:'works',side:'left',gap:30}]
const custom={...newScene(),route:'alpine',sequence}
for(const base of [custom,galleryScene(catalogue.find(c=>c.id==='dog'),60)]){
 const side=turn=>base.sequence?{...base,approach:turn}:{...base,event:{...base.event,turn}}
 const left=side('left'),right=side('right')
 const sample=fixture(left),end=driveOf({scene:left}).duration
 let peak=0
 for(let i=0;i<=end*hz;i++){
  const s=sample(i/hz),a=cockpitSteer(s,left),b=cockpitSteer(s,right)
  assert.ok(a<=0&&Math.abs(a+b)<1e-10)
  if(!s.speed)assert.equal(a,0)
  if(base.sequence)assert.equal(cockpitSteer(s,base),0)
  peak=Math.max(peak,b)
 }
 assert.ok(peak>.15)
}
const scene=galleryScene(catalogue.find(c=>c.id==='carla-03'),30)
const sample=fixture(scene)(35-driveOf({scene}).offset)
const before=structuredClone({scene,sample})
assert.equal(cockpitSteer({...sample,authority:null,list:[],told:[],main:null},{...scene,light:'night',weather:'Rain'}),cockpitSteer(sample,scene))
assert.deepEqual({scene,sample},before)
assert.equal(cockpitSteer(sample,undefined),0)
console.log('PASS mirrored single and custom bends, straight custom drive, stationary hold, cue and weather independence, immutable inputs')

for(const authority of ['manual','steering','combined','pedal','accepted','declined']){
 const setup={...fresh(),scene,opt:{authority}}
 const frames=[23.999,24,24.25,24.5].map(t=>presentation(t,setup))
 assert.deepEqual(frames.map(s=>handAngle(s,.4)),authority==='accepted'?[.4,.4,.2,0]:
  ['combined','steering'].includes(authority)?[0,0,0,0]:[.4,.4,.4,.4])
 if(authority==='accepted')assert.equal(frames[1].authority.steering,'System')
}
console.log('PASS hands and wheel independent under steering support, smooth assist transfer and unchanged command timing')
