import {test} from 'node:test'
import assert from 'node:assert/strict'
import {preset,signals,drivingSession,checkpoint} from '../transitions-session.js'
import {summarize,csv} from '../transitions-review.js'

const signalAt=signals()
const drive=p=>drivingSession(p,signalAt)

test('Roadwork changes respect the approach, remain latched under braking, then stop on an earlier road frame',()=>{
 const p=preset('switch')
 p.clips[0].id='construction'
 const d=drive(p)
 d.inputs.push({t:1,mode:'conditional'})
 const result=d.at(d.limit())
 assert.equal(result.events.find(e=>e.type==='request').t,2.7)
 assert.equal(result.state.brakeStart,8.7)
 assert.equal(result.state.phase,'stopped')
 assert.equal(result.state.speed,0)
 assert.equal(result.state.reason,'Roadworks ahead')
 const frame=d.frame(d.limit(),result.state)
 assert.equal(d.road.environmentAt(frame).workZone,true)
 assert.equal(d.road.environmentAt(d.limit()).workZone,false)
 assert.equal(result.events.some(e=>e.type==='available'),false)
 assert.equal(d.frame(d.limit()+1,result.state),frame)
})
test('An unanswered fault near the end continues the timer and the stop with a held last frame',()=>{
 const p=preset('switch')
 p.cues=[checkpoint(0,'conditional'),checkpoint(29,null,{sensor:'fault'})]
 const d=drive(p)
 assert.equal(d.at(30).state.phase,'request')
 assert.ok(d.limit()>35)
 assert.equal(d.at(d.limit()).state.phase,'stopped')
 assert.equal(d.sample(35).roadTime,30)
 d.inputs.push({t:32.375,mode:'manual',playback:'playing'})
 assert.equal(d.limit(),32.375)
 const r=d.report(d.limit())
 assert.equal(r.events.at(-1).latency,3.375)
 assert.equal(r.events.at(-1).playback,'playing')
 assert.match(csv(r),/playing/)
})
test('Timetable and driver override stay independent from D01 proxy accumulation',()=>{
 const d=drive(preset())
 assert.equal(d.sample(4).proxy,'Manual')
 assert.equal(d.sample(5).V,null)
 assert.equal(d.sample(7).motionEnd,7)
 assert.equal(d.sample(8).motionEnd,7)
 assert.equal(d.sample(10).upper,null)
 assert.equal(d.sample(15).proxy,'NOP')
 assert.equal(d.sample(22).proxy,null)
 d.inputs.push({t:16.7,mode:'manual',playback:'paused'})
 assert.equal(d.sample(18).V,null)
 assert.ok(Number.isFinite(d.sample(19).V))
 assert.equal(d.sample(19).motionEnd,19)
 assert.equal(d.sample(19).proxy,'Manual')
 assert.equal(d.sample(28).mode,'manual')
 assert.equal(d.limit(),30)
 const r=d.report(30)
 assert.equal(r.events.at(-1).type,'available')
 assert.equal(summarize(r).windows.at(-1).latency,1.7)
})
test('The same three conflicts are spaced at exactly 30 m on each road, with independent weather and authority',()=>{
 for(const road of ['city','highway','country']){
  const p=preset('mixed')
  p.road=road
  p.gaps=[30,30]
  p.cues=[checkpoint(0,'combined')]
  const d=drive(p)
  assert.deepEqual(d.road.legs.map(l=>l.station),[60,90,120])
  for(const l of d.road.legs){
   const sim=d.road.environmentAt(l.trigger)
   assert.equal(sim.road,road)
   assert.equal(sim.weather,l.weather)
   assert.ok(Math.abs(d.road.distanceAt(l.trigger)-l.station)<.0001)
  }
 }
})
test('Reject ambiguous editing instead of silently moving an event or clipping its clock',()=>{
 for(const t of [0,30,-1,NaN,3.5]){
  const p=preset('switch')
  p.cues.push(checkpoint(t,'combined'))
  assert.throws(()=>drive(p))
 }
})
