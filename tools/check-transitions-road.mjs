import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync} from 'node:fs'
import {catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan} from '../ar-drive.js'
import {presentation} from '../ar-presentation.js'
import {createRoad,createEventRoad,scenes,thumbnail,weathers} from '../transitions-road.js'

const human={steering:'Driver',pedals:'Driver',mode:'manual'}
const system={steering:'System',pedals:'System',mode:'conditional'}
const location=frame=>frame.list.map(({id,x,z,road,car})=>({id,x,z,road,car}))

test('All 78 individual clips use original actors, timing, geometry, lighting and rig',()=>{
 assert.equal(scenes.length,78)
 assert.deepEqual(scenes.map(s=>s.id),catalogue.map(c=>c.id))
 for(const {id,name,group,weather,light,road} of scenes){
  const card=catalogue.find(c=>c.id===id),setup=gallerySetup(id),source=driveOf(setup),original=plan(setup)
  assert.equal(card.name,name)
  assert.equal(card.category,group)
  assert.ok(existsSync(new URL('../'+thumbnail(id).split('?')[0],import.meta.url)))
  assert.equal(setup.scene.light,light)
  assert.equal(setup.scene.weather.toLowerCase(),weather)
  assert.equal(setup.scene.route,road==='highway'?'alpine':road)
  const session=createRoad(id)
  assert.equal(session.duration,30)
  for(const t of [0,card.preview,30,7.4]){
   const frame=session.frameAt(t,system),ref=presentation(t,setup,original)
   assert.equal(frame.driverView,true)
   assert.deepEqual(location(frame),location(ref),id+' '+t)
   assert.equal(frame.distance,ref.distance)
   assert.equal(session.speedAt(t),source.speedAt(t))
   assert.equal(frame.speed,source.speedAt(t))
   assert.ok(Number.isFinite(frame.speed)&&frame.speed>=0)
   assert.equal(frame.authority.steering,'System')
   assert.equal(frame.authority.pedals,'System')
   assert.equal(frame.authority.message,'')
   const active=session.poseAt(t,human)
   assert.ok(Number.isFinite(active.steer))
   assert.equal(active.steer,active.handSteer)
   assert.equal(session.poseAt(t,system).handSteer,0)
  }
  session.dispose()
  assert.deepEqual(gallerySetup(id),setup)
 }
})

test('Handover countdown and automatic authority changes stay in the original study only',()=>{
 const original=gallerySetup('concept-takeover')
 const takeover=createRoad('concept-takeover'),lost=createRoad('concept-lost')
 assert.match(presentation(13,original).authority.message,/Take over/)
 assert.equal(presentation(18,original).authority.steering,'Driver')
 assert.equal(takeover.frameAt(13,human).authority.message,'')
 assert.equal(takeover.frameAt(13,human).authority.steering,'Driver')
 assert.equal(takeover.frameAt(18,system).authority.steering,'System')
 assert.equal(lost.environmentAt(10.999).markings,'clear')
 assert.equal(lost.environmentAt(11).markings,'faded')
 assert.equal(lost.frameAt(14,system).main.cueText,'Check lane markings')
 assert.equal(createRoad('concept-night','clear').frameAt(12,system).main.cueText,'Pedestrian ahead')
 const selected={mode:'pedal',steering:'Driver',pedals:'System',speed:8.4}
 assert.deepEqual(takeover.frameAt(13,selected).authority,{steering:'Driver',pedals:'System',message:''})
 assert.equal(takeover.frameAt(13,selected).speed,8.4)
 assert.equal(takeover.frameAt(13,{...system,speed:0}).speed,0)
 assert.deepEqual(takeover.poseAt(18,{...system,speed:0}),{steer:0,handSteer:0})
 assert.match(presentation(13,original).authority.message,/Take over/)
})

test('All 78 events on shared roads preserve the event clock, explicit roles and 30 m spacing',()=>{
 const weather=['clear','rain','fog']
 for(const road of ['highway','country','city']){
  for(let i=0;i<scenes.length;i+=3){
   const events=scenes.slice(i,i+3).map(({id},j)=>({id,weather:weather[j]}))
   const session=createEventRoad(events,[30,30],road,'dusk')
   for(const [j,leg] of session.legs.entries()){
    assert.equal(leg.id,events[j].id)
    assert.equal(leg.station,60+30*j)
    assert.equal(leg.start,j?session.legs[j-1].end:0)
    assert.equal(leg.id,session.environmentAt(leg.start).id)
    assert.equal(session.distanceAt(leg.trigger),leg.station)
    const frame=session.frameAt(leg.trigger,system)
    const env=session.environmentAt(leg.trigger)
    assert.equal(env.weather,weather[j])
    assert.equal(env.road,road)
    assert.equal(env.light,'dusk')
    assert.equal(env.workZone,scenes[i+j].workZone)
    assert.equal(frame.driverView,true)
    assert.equal(frame.section.id,leg.id)
    assert.equal(frame.section.authority,'conditional')
    assert.equal(frame.authority.message,'')
    assert.ok(Number.isFinite(session.poseAt(leg.trigger,human).steer))
   }
   assert.equal(session.legs.at(-1).end,session.duration)
  }
 }
})

test('Weather reflects the displayed blend, independent of screen refresh and seek direction',()=>{
 assert.equal(weathers.length,6)
 for(const {id} of weathers)assert.equal(createRoad('doors',id,'night').environmentAt(0).weather,id)
 const shared=createEventRoad([{id:'passback',weather:'clear'},{id:'mist',weather:'fog'}],[30])
 const t=8,expected=shared.environmentAt(t),frame=shared.frameAt(t,system)
 assert.ok(expected.blend>0&&expected.blend<.5)
 assert.equal(expected.from,'clear')
 assert.equal(expected.to,'fog')
 assert.equal(expected.blend,frame.section.scene.weatherState.blend)
 assert.equal(shared.environmentAt(9).weather,'fog')
 assert.deepEqual(shared.environmentAt(t),expected)
 assert.equal(shared.environmentAt(shared.duration).weather,'fog')
})

test('Roadwork exclusions follow the simulated station and clear after the site',()=>{
 const clip=createRoad('construction')
 assert.equal(clip.environmentAt(8.63).workZone,false)
 assert.equal(clip.environmentAt(8.64).workZone,true) // 120 m from start at 50 km/h
 assert.equal(clip.environmentAt(12.95).workZone,true)
 assert.equal(clip.environmentAt(12.96).workZone,false) // taper + 45 m closure
 for(const {id} of scenes.filter(s=>s.workZone)){
  const road=createRoad(id)
  assert.equal(road.environmentAt(0).workZone,false,id)
  assert.ok(Array.from({length:301},(_,k)=>road.environmentAt(k/10).workZone).some(Boolean),id)
  assert.equal(road.environmentAt(30).workZone,false,id)
 }
 const events=[{id:'walker'},{id:'construction'},{id:'doors'}]
 for(const gap of [30,120]){
  const road=createEventRoad(events,[gap,gap],'country')
  const {start,trigger}=road.legs[1]
  assert.equal(road.environmentAt(start).workZone,false)
  assert.equal(road.environmentAt(trigger).workZone,true)
  assert.equal(road.environmentAt(road.legs[2].trigger).workZone,false)
  assert.equal(road.environmentAt(trigger-.01).workZone,gap===120)
 }
})

test('Invalid source, settings and clock rejected before rendering',()=>{
 assert.throws(()=>createRoad('missing'))
 assert.throws(()=>createRoad('mist','unknown'))
 assert.throws(()=>createRoad('mist','clear','sun'))
 assert.throws(()=>createRoad('mist').frameAt(7,{...system,speed:-1}))
 assert.throws(()=>createRoad('mist').speedAt(NaN))
 const pair=[{id:'mist'},{id:'doors'}]
 assert.throws(()=>createEventRoad(pair,[29]))
 assert.throws(()=>createEventRoad(pair,[501]))
 assert.throws(()=>createEventRoad(pair,[30],'town'))
 assert.throws(()=>createEventRoad([pair[0],pair[0]],[30]))
})
