import assert from 'node:assert/strict'
import test from 'node:test'
import {itineraryClock} from '../ar-itinerary-clock.js'
import {tunnelSpans,tunnelCover} from '../ar-itinerary-street.js'
import {eventRoad} from '../ar-event-road.js'
import {catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf} from '../ar-drive.js'
import {makeRecipe} from '../ar-recipe.js'

const close=(v,w)=>assert.ok(Math.abs(v-w)<1e-7,v+' vs '+w)
const clip=scene=>({scene,recipe:makeRecipe(gallerySetup(scene),[])})
const row=(speed=100,traffic='light',road='highway')=>({speed,traffic,road})
const ceiling=({speed,traffic})=>speed*({light:1,normal:.94,heavy:.65})[traffic]
function journey(ids,gaps,itinerary){
 return eventRoad({clips:ids.map(clip),gaps,itinerary},driveOf)
}
function check(d,gaps,itinerary){
 let station=60
 for(const [i,l] of d.legs.entries()){
  if(i)station+=gaps[i-1]
  for(const t of [l.start,l.trigger,l.end])assert.equal(t*10,Math.round(t*10))
  assert.equal(l.station,station)
  assert.equal(d.distanceAt(l.start),i?station-gaps[i-1]/2:0)
  assert.equal(d.distanceAt(l.end),station+(gaps[i]==null?54:gaps[i]/2))
  assert.equal(d.distanceAt(l.trigger),station)
  assert.equal(d.locate(l.start).leg.index,i)
  if(l.event.dwell){
   close(d.distanceAt(l.trigger+l.event.dwell),station)
   assert.equal(d.speedAt(l.trigger),0)
  }
 }
 assert.equal(d.speedAt(d.duration),0)
 assert.equal(d.distanceAt(d.duration+1),station+54)
 let max=0
 for(let tick=1;tick<=Math.round(d.duration*10);tick++){
  const t=tick/10,v=d.speedAt(t),w=d.speedAt((tick-1)/10)
  const {leg,distance}=d.locate(t)
  assert.ok(v>=0&&v<=ceiling(itinerary[leg.index])+1e-7)
  const a=(v-w)/.36
  assert.ok(a>=-3.100001&&a<=2.100001)
  close(distance-d.distanceAt((tick-1)/10),(v+w)/72)
  close(d.speedAt((tick-.5)/10),(v+w)/2)
  max=Math.max(v,max)
 }
 return max
}

test('All gallery conflicts survive high and low pace changes, repeated IDs and stationary holds',()=>{
 for(const {id} of catalogue){
  const opts=[row(20,'heavy','suburb'),row(120),row(21,'normal','country')]
  const d=journey([id,id,id],[101,100],opts)
  check(d,[101,100],opts)
  for(const l of d.legs){
   const actors=d.actors(l.trigger).filter(o=>o.eventNumber===l.index+1)
   assert.ok(actors.length,id)
   assert.ok(actors.every(o=>Number.isFinite(o.x)&&Number.isFinite(o.z)),id)
   assert.ok(actors.some(o=>o.id===l.event.target),id)
  }
 }
})
test('Distance limits attainable pace and heavy traffic slows the same route',()=>{
 const speeds=[]
 for(const traffic of ['light','normal','heavy']){
  const rows=[row(110,traffic),row(110,traffic)]
  const d=journey(['urban','doors'],[1200],rows)
  speeds.push(check(d,[1200],rows))
  const shorter=journey(['urban','doors'],[100],rows)
  assert.ok(check(shorter,[100],rows)<70)
 }
 assert.ok(speeds[0]>109&&speeds[0]<=110&&speeds[1]<speeds[0]&&speeds[2]<speeds[1])
})
test('Ten long sections with repeated road changes stay reproducible on seek and replay',()=>{
 const ids=['urban','exit','construction','doors','stack','breakdown','merge','concept-left','carla-15','cycleout']
 const roads=['suburb','city','highway','tunnel','country']
 const rows=ids.map((_,i)=>row(i%2?120:20,i%3?'heavy':'normal',roads[i%5]))
 const gaps=ids.slice(1).map((_,i)=>1200-i)
 const a=journey(ids,gaps,rows),b=journey(ids,gaps,rows)
 check(a,gaps,rows)
 assert.equal(a.duration,b.duration)
 for(const {trigger} of [...a.legs].reverse()){
  assert.deepEqual(a.actors(trigger),b.actors(trigger))
  assert.equal(a.distanceAt(trigger-.04),b.distanceAt(trigger-.04))
 }
})
test('Invalid clocks are rejected before playback',()=>{
 const legs=[{station:60,event:{dwell:0}},{station:210,event:{dwell:0}}]
 for(const r of [null,row(19),row(121),row(23.4),row(22,'jam'),row(42,'normal','moon')])
  assert.throws(()=>itineraryClock(legs,[row(),r]),RangeError)
 assert.throws(()=>itineraryClock(legs,[row()]),RangeError)
 for(const gap of [99,1201,Infinity,NaN])assert.throws(()=>itineraryClock([legs[0],{...legs[1],station:60+gap}],[row(),row()]),RangeError)
})
test('Cross streets and flyovers interrupt the tunnel, consecutive sections join, ramps fit',()=>{
 const rows=['city','tunnel','tunnel','city'].map((road,i)=>({road,start:i*200,end:(i+1)*200}))
 const openings=[{station:520,radius:42,stack:true},{station:285,radius:9,street:true},{station:390,radius:100,rightOnly:true}]
 const spans=tunnelSpans(rows,openings)
 assert.equal(spans.length,3)
 assert.ok(spans.every(p=>p.wide))
 for(const s of [0,200,276,285,294,478,520,562,600,700])assert.equal(tunnelCover(spans,s),0)
 for(const s of [205,269,350,400,471,590])assert.equal(tunnelCover(spans,s),1)
 assert.equal(tunnelCover(spans,202.5),.5)
})
