import test from 'node:test'
import assert from 'node:assert/strict'
import {drivingSession,preset,signals,checkpoint} from '../transitions-session.js'
import {modes} from '../transitions-engine.js'
import {profiles,alternatives} from '../transitions-phases.js'
import {scenes,createRoad} from '../transitions-road.js'
import {catalogue} from '../ar-catalogue.js'

const source=signals()
const drive=(t,p=preset('commute'))=>{
 const run=drivingSession(p,source)
 t.after(()=>run.dispose())
 return run
}
const display=(t,arStyle)=>({type:'display',t,arStyle,playback:'playing'})
const actorList=f=>f.list.map(({id,x,z,road,car})=>({id,x,z,road,car}))
test('One route, driver and cockpit through the seam with markers in each environment',t=>{
 const d=drive(t),r=d.road
 assert.equal(r.highwayStart,150)
 assert.equal(r.highwayAt,24.1)
 const enter=r.highwayAt
 assert.equal(d.at(enter-.001).state.road,'suburb')
 assert.equal(d.at(enter).state.road,'highway')
 assert.ok(r.distanceAt(enter)-r.distanceAt(enter-.001)<.02)
 const frame=at=>r.frameAt(at,d.at(at).state)
 for(const [time,id,owner] of [[10,'urban','Driver'],[34,'passback','System']]){
  const f=frame(time)
  assert.equal(f.section.id,id)
  assert.equal(f.authority.steering,owner)
  assert.equal(f.authority.pedals,owner)
  assert.equal(f.section.scene.highwayStart,150)
  assert.ok(f.driverView&&f.section.sameRoad&&!f.link)
  assert.ok(f.told.some(o=>o.marker&&o.cueText))
 }
 assert.equal(d.at(37).state.phase,'request')
 assert.equal(d.at(44).state.phase,'braking')
 assert.equal(d.at(d.limit()).state.phase,'stopped')
 assert.equal(d.at(d.limit()).state.arStyle,'all')
 d.inputs.push({mode:'manual',t:38.9})
 assert.equal(d.at(53).state.mode,'manual')
 assert.ok(frame(53).told.some(o=>o.marker))
 assert.equal(d.limit(),r.duration)
})
test('Every highway mode can be preselected, all support requests denied in suburb including future concept',t=>{
 for(const mode of Object.keys(modes)){
  const p=preset('commute')
  p.highwayMode=mode
  const d=drive(t,p)
  d.inputs.push({t:1,mode})
  const first=d.at(2)
  assert.equal(first.state.mode,'manual')
  if(mode!=='manual')assert.equal(first.events.at(-1).type,'denied')
  assert.equal(d.at(d.road.highwayAt).state.mode,mode)
 }
})
test('Entry follows edited gaps and yields to an explicit instruction, operating limits or a sensor fault',t=>{
 for(const gap of [30,135,500]){
  const p=preset('commute')
  p.clips.pop();p.gaps=[gap]
  const d=drive(t,p),r=d.road
  assert.ok(Math.abs(r.highwayStart-60-gap/2)<.6)
  assert.equal(d.at(r.highwayAt).state.mode,'conditional')
  assert.equal(d.at(r.highwayAt-.001).state.mode,'manual')
 }
 const p=preset('commute')
 p.config.roads=['city']
 const refused=drive(t,p)
 assert.equal(refused.at(25).state.mode,'manual')
 assert.equal(refused.at(25).events.at(-1).type,'denied')
 p.config.roads.push('highway');p.cues[0].sensor='fault'
 assert.equal(drive(t,p).at(25).state.mode,'manual')
 p.cues[0].sensor='ok';p.gaps=[178,180]
 const at=drive(t,p).road.highwayAt
 assert.ok(Number.isInteger(at))
 p.cues.push(checkpoint(at,'steering'))
 assert.equal(drive(t,p).at(at).state.mode,'steering')
})
test('AR changes are time-local and preserve the same control events, actor geometry and workload',t=>{
 const d=drive(t),base=d.report(d.limit(),'request')
 const f=(at,style)=>d.road.frameAt(at,{...d.at(at).state,arStyle:style})
 for(const at of [10,34]){
  const original=f(at,'all')
  assert.ok(original.told.some(o=>o.marker))
  assert.deepEqual(f(at,'none').told,[])
  const line=f(at,'line')
  assert.ok(line.told.length&&line.told.every(o=>!o.marker&&!o.cueText))
  for(const style of ['line','none','quiet','all'])assert.deepEqual(actorList(f(at,style)),actorList(original))
  assert.deepEqual(f(at,'all'),original)
 }
 d.inputs.push(display(2.5,'none'),display(24.1,'quiet'),display(37.2,'line'),display(42.9,'all'))
 const after=d.report(d.limit(),'request')
 const strip=rows=>rows.map(({arStyle,arSince,...r})=>r)
 assert.deepEqual(strip(after.events.filter(e=>e.type!=='display')),strip(base.events))
 assert.deepEqual(strip(after.samples),strip(base.samples))
 assert.deepEqual(after.blocks,base.blocks)
 assert.equal(after.elapsed,base.elapsed)
 assert.equal(d.at(2.499).state.arStyle,'all')
 assert.equal(d.at(2.5).state.arStyle,'none')
 const matches=alternatives(d,profiles(after)[0])
 assert.deepEqual(matches.map(e=>e.profile.during.blocks.length),[1,2,3])
 for(const {track} of matches){
  assert.equal(track.at(37.2).state.arStyle,'line')
  assert.equal(track.at(42.9).state.arStyle,'all')
 }
 assert.throws(()=>d.fork([display(3,'bogus')]).at(4),/input/)
 assert.throws(()=>d.fork([{...display(3,'all'),mode:'manual'}]).at(4),/input/)
})
test('All 78 gallery cases preserve actors, camera and detection with AR off, then restore on seek',()=>{
 assert.equal(scenes.length,78)
 for(const {id,preview} of catalogue){
  const road=createRoad(id)
  const frame=arStyle=>road.frameAt(preview,{arStyle,mode:'manual',steering:'Driver',pedals:'Driver'})
  const all=frame('all'),off=frame('none')
  assert.equal(off.driverView,true,id)
  assert.deepEqual(off.told,[],id)
  assert.deepEqual(actorList(off),actorList(all),id)
  assert.deepEqual(frame('all').told,all.told,id)
  road.dispose()
 }
})
