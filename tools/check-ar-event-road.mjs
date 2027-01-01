import assert from 'node:assert/strict'
import {catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan,around,advanceTime} from '../ar-drive.js'
import {presentation} from '../ar-presentation.js'
import {roadShape} from '../ar-road-shape.js'
import {linkRecipe,makeRecipe,readRecipe,setupFrom,recipeID} from '../ar-recipe.js'

const clips=catalogue.map(({id,preview})=>({scene:id,recipe:makeRecipe(gallerySetup(id),[preview])}))
const select=ids=>ids.map(id=>clips.find(c=>c.scene===id))
const make=(ids,gaps)=>linkRecipe(select(ids),gaps,'list','events')
const close=(a,b,d=.000001)=>assert.ok(Math.abs(a-b)<d,a+' vs '+b)
function stations(d,gaps){
 assert.equal(d.sameRoad,true)
 assert.equal(d.gaps.length,0)
 let m=60
 for(const [i,l] of d.legs.entries()){
  if(i)m+=gaps[i-1]
  assert.equal(l.station,m)
  close(d.distanceAt(l.trigger),m)
  close(d.distanceAt(l.start+l.drive.preview),m)
  close(d.roadEvents[i].station,m+12)
  assert.ok(l.start<l.trigger&&l.trigger<l.end)
  assert.ok(!d.locate(l.trigger).link)
 }
}
const example=['walker','construction','doors']
const r=make(example,[30,30]),setup=setupFrom(r),d=driveOf(setup)
assert.equal(recipeID(readRecipe(r)),recipeID(r))
assert.deepEqual(d.legs.map(l=>l.station),[60,90,120])
assert.deepEqual(d.roadEvents.map(e=>e.station),[72,102,132])
assert.equal(d.roadEvents[1].length,18)
const probes=d.legs.map(l=>l.trigger)
const steps=plan(setup)
for(const [i,t] of probes.entries()){
 const key=['person','roadworks','door'][i]
 assert.equal(advanceTime(setup,t-.036,t+.064),t)
 assert.equal(advanceTime(setup,t,t+.075),t+.075)
 assert.equal(advanceTime(setup,t-.036,t-.001),t-.001)
 const before=presentation(t-.01,setup,steps),s=presentation(t,setup,steps)
 assert.equal(before.main,null)
 assert.equal(s.main?.id,key)
 close(s.main.roadStation,72+i*30)
 if(key==='door'){
  assert.equal(s.main.progress,0)
  assert.equal(around(t+1,setup).find(o=>o.id==='door').progress,1)
 }
 if(key==='person'){
  close(s.main.x,roadShape(d.roadEvents).relative(60,2.2,12).x)
  assert.ok(around(t+3,setup).find(o=>o.id==='person').x<0)
 }
}
const stops=r.stops.map(t=>presentation(t,setup,steps))
assert.deepEqual(stops.map(s=>s.main.id),['person','roadworks','door'])
assert.deepEqual(stops.map(s=>s.distance),[60,90,120])
// The person and site are in the same physical world, including the mirror.
assert.ok(stops[0].list.some(o=>o.site&&o.roadStation-stops[0].distance===42))
assert.ok(stops[2].list.some(o=>o.site&&Math.abs(o.z+18)<.001))
const bends=driveOf(make(['walker','concept-bend','dog'],[30,500]))
const animals=driveOf(make(['deer','dog','bicycle'],[30,30]))
for(const l of animals.legs){
 const actor=t=>animals.actors(l.trigger+t).find(o=>o.id===l.event.target)
 const entering=actor(0),leaving=actor(l.event.dwell)
 assert.ok(entering.crossing&&entering.x>0&&leaving.x<0)
 assert.ok(leaving.walked>entering.walked)
 assert.match(entering.words,/crossing/)
 close(entering.roadStation,l.station+12)
 close(leaving.roadStation,l.station+12)
}
const curve=roadShape(bends.roadEvents)
for(const {station} of bends.roadEvents){
 for(const m of [station-22,station-15,station,station+8]){
  const a=curve.point(m),b=curve.point(m+.01)
  close(Math.hypot(a.x-b.x,a.z-b.z),.01)
  const p=curve.relative(m,3.6,0)
  close(p.x,3.6);close(p.z,0)
 }
}
const old=linkRecipe(select(example),[30,30])
assert.equal(driveOf(old).gaps.length,2)
assert.ok(!Object.hasOwn(old.scene.journey,'spacing'))
assert.notEqual(recipeID(r),recipeID(old))
for(const gap of [0,29,30.1,501,NaN,'30'])assert.throws(()=>make(example,[30,gap]))
assert.throws(()=>make(['doors','doors'],[30]))
const bad=structuredClone(r);bad.scene.journey.spacing='approximate'
assert.throws(()=>readRecipe(bad))
let pairs=0,triples=0
// Enumerate every legal order. This checks the compiler, not every rendered
// frame. Vary the second gap and run the longest variant in the motion test.
for(const a of clips)for(const b of clips){
 if(a===b)continue
 const first=driveOf(linkRecipe([a,b],[30],'list','events'))
 stations(first,[30])
 for(const l of first.legs){
  const targets=first.actors(l.trigger)
  assert.ok(targets.some(o=>o.id===l.event.target&&o.eventNumber===l.index+1),l.id)
 }
 pairs++
 for(const c of clips){
  if(c===a||c===b)continue
  const gaps=[30,31+triples%470]
  const drive=driveOf({scene:{journey:{spacing:'events',clips:[a,b,c],gaps}}})
  assert.equal(drive.legs[2].id,c.scene)
  assert.equal(drive.distanceAt(drive.legs[2].trigger),90+gaps[1])
  assert.equal(drive.gaps.length,0)
  triples++
 }
}
let samples=0
for(let i=0;i<clips.length;i++){
 const ids=[i,(i+1)%78,(i+2)%78].map(n=>clips[n].scene)
 const gaps=i%3===0?[500,500]:i%3===1?[30,30]:[33,71]
 const r=make(ids,gaps),d=driveOf(r),steps=plan(r)
 stations(d,gaps)
 assert.deepEqual(readRecipe(r),r)
 for(const item of d.intervals){
  const leg=d.legs[item.leg-1]
  assert.ok(item.from_s<=leg.trigger&&item.to_s>=leg.trigger+leg.event.probe)
 }
 let prev=0,prevSpeed=10
 for(let n=0;n<=Math.round(d.duration*10);n++){
  const t=n/10,s=presentation(t,r,steps)
  assert.equal(s.section.kind,'scenario')
  assert.equal(s.section.scene.route,'alpine')
  assert.equal(s.section.scene.weather,r.scene.weather)
  assert.equal(s.roadDistance,s.distance)
  assert.equal(s.roadTime,t)
  assert.ok(!s.link&&s.distance>=prev&&s.speed>=0)
  const v=d.speedAt(t)/3.6
  if(n){
   close(s.distance-prev,(v+prevSpeed)/20,.001)
   assert.ok(Math.abs(v-prevSpeed)<.31)
  }
  prev=s.distance;prevSpeed=v
  assert.equal(new Set(s.list.map(o=>o.id)).size,s.list.length)
  for(const o of s.list){
   assert.ok([o.x,o.z,o.w].every(Number.isFinite))
   if(o.shown!=='nothing')assert.ok(t>=d.legs[o.eventNumber-1].trigger)
  }
  samples++
 }
 for(const [j,t] of r.stops.entries()){
  const s=presentation(t,r,steps)
  assert.equal(s.main?.eventNumber,j+1,d.legs[j].id)
 }
}
const altered=structuredClone(r)
const signal=make(['concept-redlight','walker'],[30]),red=driveOf(signal)
const atLight=t=>red.actors(red.legs[0].trigger+t).find(o=>o.id==='overhead').progress
assert.equal(atLight(0),0)
assert.equal(atLight(3.8),1)
altered.scene.weather='Rain';altered.opt.latency=400
altered.scene.journey.clips[1].recipe.items.roadworks.car=false
altered.scene.journey.clips[1].recipe.items.roadworks.driver=false
const wet=setupFrom(altered),wp=plan(wet)
assert.equal(presentation(probes[1]+.6,wet,wp).main,null)
assert.equal(presentation(probes[2]+.1,wet,wp).main,null)
assert.equal(presentation(probes[2]+.6,wet,wp).main.id,'door')
assert.deepEqual(driveOf(wet).legs.map(l=>l.trigger),probes)
console.log({pairs,triples,samples,example:stops.map(s=>[s.main.id,s.distance])})
