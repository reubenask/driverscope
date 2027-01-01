import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkJourney,loadJourney} from '../transitions-itinerary.js'
import {drivingSession,displayReplay,preset,signals} from '../transitions-session.js'
import {workloadSource} from '../transitions-sources-model.js'
import {profiles,alternatives} from '../transitions-phases.js'
import {evidenceLog,behaviourPose,cueText} from '../transitions-observe.js'

const base=signals()
const accept={t:34,type:'accept',offerAt:32,playback:'playing'}
const frame=(run,t)=>{
 const s=run.at(t).state
 return run.road.frameAt(run.frame(t,s),s)
}

test('All three canned journeys allow a full two-second comparison block. Custom spacing retains exact time',()=>{
 for(const [key,time] of [['journey',91],['conflict',53],['outage',67]]){
  const p=preset(key),d=drivingSession(p,base)
  if(key==='journey')d.inputs.push(accept)
  const ep=profiles(d.report(d.limit(),'request'))[0]
  assert.equal(ep.request,time)
  const opts=alternatives(d,ep)
  assert.deepEqual(opts.map(o=>o.delay),[2,5,null])
  assert.deepEqual(opts[0].profile.during.blocks,[time])
  assert.equal(opts.at(-1).profile.outcome,'timeout')
  assert.equal(d.at(d.limit()).state.speed,0)
  assert.ok(d.limit()<d.road.duration)
 }
 const p=preset('journey')
 p.gaps[2]=420
 const d=drivingSession(p,base)
 d.inputs.push(accept)
 const ep=profiles(d.report(d.limit(),'request'))[0]
 assert.equal(ep.request,90.7)
 assert.deepEqual(alternatives(d,ep)[0].profile.during.blocks,[])
})

test('Manual suburb, explicit offer, tunnel, split takeover, city and final stop remain continuous',()=>{
 const d=drivingSession(preset('journey'),base)
 assert.equal(d.at(35).state.mode,'manual')
 assert.equal(d.at(35).state.offer,'conditional')
 assert.equal(d.at(70).state.offer,null)
 d.inputs.push(accept,{t:92,type:'steer'},{t:94,type:'brake'})
 assert.equal(d.at(69).state.road,'tunnel')
 assert.equal(d.at(69).state.arFault,'degraded')
 assert.equal(d.at(91).state.phase,'request')
 assert.equal(d.at(93).state.partialAt,92)
 assert.equal(d.at(93).state.pedals,'System')
 assert.equal(d.at(94).state.mode,'manual')
 assert.equal(d.at(94).events.at(-1).latency,3)
 assert.equal(d.at(122).state.arFault,'miss')
 assert.equal(d.limit(),157.6)
 assert.equal(d.at(d.limit()).state.speed,0)
 assert.equal(d.road.distanceAt(d.limit()),2058)
 for(let i=1;i<d.road.legs.length;i++){
  const a=d.road.legs[i].start
  assert.ok(Math.abs(d.road.distanceAt(a)-d.road.distanceAt(a-.001))<.04)
 }
})

test('Independent AR faults alter presentation or detection while retaining world objects and control roles',()=>{
 const s=drivingSession(preset('journey'),base)
 const state=s.at(9).state
 const expect={ok:'marker',stale:'marker',wrong:'marker',miss:'nothing',off:'nothing',degraded:'marker',conflict:'marker'}
 for(const [arFault,shown] of Object.entries(expect)){
  const f=s.road.frameAt(9,{...state,arFault})
  const p=f.list.find(o=>o.id==='person')
  assert.equal(p.shown,shown)
  assert.equal(p.car,arFault!=='miss')
  assert.ok(p.road)
  assert.equal(f.authority.steering,'Driver')
  if(arFault==='conflict')assert.equal(cueText(f.context),'System steering')
  if(arFault==='stale')assert.equal(p.cueTime,8)
  if(arFault==='wrong')assert.match(p.reason,/3°/)
  if(arFault==='degraded')assert.ok(f.contrast<.5)
 }
})

test('Matched AR policies freeze actions, road, times and control without copying a response into a new run',()=>{
 const d=drivingSession(preset('conflict'),base)
 d.inputs.push({t:22,type:'display',arStyle:'quiet'},{t:57,mode:'manual'})
 d.beliefs.push({t:24})
 const before=structuredClone(d.plan)
 for(const p of ['none','authored','priority']){
  const r=displayReplay(d,p,base)
  assert.deepEqual(r.beliefs,[])
  for(const t of [1,24,52,54,57,87]){
   assert.equal(r.at(t).state.mode,d.at(t).state.mode)
   const a=frame(r,t),b=frame(d,t)
   assert.equal(a.distance,b.distance)
   assert.deepEqual(a.list.filter(o=>o.road).map(o=>[o.id,o.x,o.z]),b.list.filter(o=>o.road).map(o=>[o.id,o.x,o.z]))
  }
  const x=frame(r,54).context
  assert.equal(x.behaviour,'away')
  assert.equal(x.effective,p==='none'?'none':p==='priority'?'line':'quiet')
  assert.equal(x.extra,p==='authored'?'route':'none')
  assert.equal(frame(r,57).context.effective,p==='none'?'none':'quiet')
 }
 assert.deepEqual(d.plan,before)
 const local=workloadSource(base)
 local.choose('live')
 assert.throws(()=>displayReplay(d,'priority',local.signalAt))
})

test('Submitted event evidence separates inspection, play, stale time, unavailable view and a discarded branch',()=>{
 const log=evidenceLog(),d=drivingSession(preset('journey'),base)
 const send=(t,w,playing=true,available=true)=>log.submit(frame(d,t),d.at(t).state,t,playing,w,available)
 send(9,300,false)
 assert.equal(log.report('button',350).elapsedSinceGroupMs,null)
 send(9.05,400);send(9.1,450)
 assert.equal(log.report('button',500).elapsedSinceGroupMs,100)
 assert.equal(log.report('button',880).elapsedSinceGroupMs,null)
 log.pause()
 const paused=log.report('key',885)
 assert.equal(paused.playing,false)
 assert.equal(paused.elapsedSinceGroupMs,null)
 log.interrupt()
 assert.equal(log.report('key',1100),null)
 send(9.5,1200,true,false)
 assert.equal(log.report('key',1230),null)
 send(10,1600)
 log.report('button',1610)
 log.branch(9)
 assert.equal(log.latestReport,9)
 assert.equal(log.snapshot().reports.length,1)
 assert.equal(log.last,null)
 assert.ok(log.snapshot().frames.every(f=>f.t<=9))
})

test('Designer accepts repeated scenes and strips extras, invalid edits never become a scenario',()=>{
 const p=preset('journey')
 p.clips[2].id=p.clips[0].id
 assert.ok(drivingSession(p,base).road.duration>0)
 const text=JSON.stringify({...p,priorResults:[{}],clips:p.clips.map(c=>({...c,extra:'x'}))})
 assert.deepEqual(loadJourney(text),p)
 for(const key of ['road','weather','id','mode','sensor','behaviour','traffic','demand','arStyle','arFault','speed','offset','seconds']){
  const bad=structuredClone(p)
  bad.clips[0][key]='invalid'
  assert.throws(()=>checkJourney(bad))
 }
 assert.throws(()=>loadJourney(JSON.stringify({...p,gaps:[30,30,30,30,30]})))
 assert.throws(()=>loadJourney(JSON.stringify({...p,version:4})))
})

test('Scripted poses cover mirrors, instrument glance, hands and foot without feeding the signal source',()=>{
 for(const [behaviour,area] of Object.entries({left:'Left mirror',right:'Right mirror',rear:'Rearview mirror',away:'Instruments'})){
  const p=behaviourPose({behaviour,envelope:1},{})
  assert.equal(p.area,area)
  assert.ok(Number.isFinite(p.yaw))
 }
 const pose=behaviour=>behaviourPose({behaviour,envelope:1},{footRest:0})
 assert.equal(pose('rest').footRest,1)
 assert.equal(pose('one').rightRelease,1)
 assert.equal(pose('both').leftRelease,1)
 const p=preset('journey'),a=drivingSession(p,base)
 p.clips[0].behaviour='distracted'
 const b=drivingSession(p,base)
 assert.equal(frame(b,9).leftRelease,1)
 assert.equal(frame(a,9).leftRelease,0)
 for(const k of ['V','head','upper','lower'])assert.equal(a.sample(9)[k],b.sample(9)[k])
})
