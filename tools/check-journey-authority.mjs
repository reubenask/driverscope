import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate,arFaults,modes,roadLabels} from '../transitions-engine.js'
import {episodes} from '../transitions-episodes.js'

const clear={road:'highway',weather:'clear',visibility:640,speed:54,markings:true,
 workZone:false,mapped:true,night:false,sensor:'ok',emergency:false}
const step=(t,segment,extra={},env={})=>({t,segment,...extra,env:{...clear,...env}})
const input=(t,type,extra={})=>({t,type,playback:'playing',...extra})
const offer=mode=>({offer:true,mode})
const result=(steps,inputs=[],t=30,config={})=>evaluate({lead:6,timeout:6,...config},steps,inputs,t)
const events=(run,type)=>run.events.filter(e=>e.type===type)
const times=(run,type)=>events(run,type).map(e=>e.t)
const episode=(r,elapsed)=>episodes({...r,elapsed})[0]
const roles=s=>[s.mode,s.steering,s.pedals,s.monitoring,s.fallback]
const D='Driver',S='System'
const route=[
 step(0,0,{arStyle:'all'},{road:'suburb'}),
 step(12,1,offer('conditional')),
 step(13,1,{}, {weather:'rain'}),
 step(27,2)
]
const sudden=[step(0,0,{mode:'conditional'}),step(10,1,{}, {sensor:'fault'})]

test('Offering support leaves the original driver in control until acceptance',()=>{
 const waiting=result(route,[input(13.2,'steer')],15)
 assert.deepEqual(roles(waiting.state),['manual',D,D,D,D])
 assert.equal(waiting.state.offer,'conditional')
 assert.equal(waiting.state.offerAt,12)
 assert.deepEqual(times(waiting,'input'),[13.2])
 const r=result(route,[input(16.5,'accept',{offerAt:12})])
 assert.deepEqual(times(r,'offer'),[12])
 assert.deepEqual(times(r,'accepted'),[16.5])
 assert.deepEqual(times(r,'mode'),[16.5])
 assert.equal(events(r,'mode')[0].source,'driver')
 assert.deepEqual(roles(r.state),['conditional',S,S,S,D])
 assert.equal(r.state.offer,null)
 assert.equal(r.state.offerAt,null)
 assert.equal(r.state.modeSince,16.5)
})
test('Ignoring or declining an offer cannot engage it, including stale approvals at a segment change',()=>{
 const ignored=result(route)
 assert.deepEqual(times(ignored,'expired'),[27])
 assert.equal(ignored.state.offer,null)
 assert.equal(ignored.state.mode,'manual')
 const declined=result([...route,step(28,3,{mode:'steering'})],[input(12,'decline'),input(16,'accept')])
 assert.deepEqual(times(declined,'declined'),[12])
 assert.deepEqual(times(declined,'denied'),[16,28])
 assert.equal(declined.state.mode,'manual')
 const later=[...route.slice(0,-1),step(27,2,offer('combined'))]
 const stale=result(later,[input(27,'accept',{offerAt:12})])
 assert.equal(stale.state.mode,'manual')
 assert.equal(stale.state.offer,'combined')
 assert.equal(stale.state.offerAt,27)
})
test('An offered mode expires when its limits fail or approach, with no spontaneous reactivation',()=>{
 for(const [bad,planned] of [[{visibility:50},false],[{sensor:'unknown'},false],[{workZone:true},true]]){
  const p=[...route.slice(0,-1),step(22,1,{planned},bad),step(25,1)]
  const at=planned?16:22
  const r=result(p,[input(at,'accept'),input(26,'accept')])
  assert.deepEqual(times(r,'expired'),[at])
  assert.deepEqual(times(r,'denied'),[at,26])
  assert.equal(r.state.offer,null)
  assert.equal(r.state.mode,'manual')
 }
})
test('Tunnel access is selectable. Scripted manual-only sections exclude all supported modes',()=>{
 assert.equal(roadLabels.tunnel,'Tunnel')
 const tunnel=[step(0,0,{mode:'combined'},{road:'tunnel'})]
 assert.equal(result(tunnel).state.odd,'outside')
 assert.equal(result(tunnel,[],5,{roads:['tunnel']}).state.mode,'combined')
 for(const mode of Object.keys(modes).slice(1)){
  for(const env of [{road:'city',manualOnly:true},{road:'suburb'}]){
   const r=result([step(0,0,offer(mode),env)],[{t:1,mode}])
   assert.equal(r.state.offer,null)
   assert.deepEqual(times(r,'denied'),[0,1])
   assert.equal(r.state.mode,'manual')
  }
 }
})
test('A scheduled manual transition cannot stand in for a response or bypass a planned handover',()=>{
 const plan=[step(0,0,{mode:'conditional'}),step(20,1,{mode:'manual',planned:true},{manualOnly:true})]
 const pending=result(plan,[],19)
 assert.equal(pending.state.phase,'request')
 assert.equal(pending.state.deadline,20)
 const stopped=result(plan)
 assert.deepEqual(times(stopped,'braking'),[20])
 assert.deepEqual(times(stopped,'takeover'),[])
 const confirmed=result(plan,[{t:20,mode:'manual'}])
 assert.equal(episode(confirmed,30).outcome,'responded')
 const noLimit=result([plan[0],step(15,1,{mode:'manual'})])
 assert.deepEqual(times(noLimit,'denied'),[15])
 assert.equal(noLimit.state.mode,'conditional')
})
test('Each physical control overrides only its own axis without changing scripted speed',()=>{
 for(const [action,expected,complement] of [
  ['steer',['pedal',D,S,D,D],'accelerate'],
  ['accelerate',['steering',S,D,D,D],'steer'],
  ['brake',['steering',S,D,D,D],'steer']
 ]){
  const x=[input(11.25,action),input(12,action)]
  const r=result(sudden,x,13)
  assert.deepEqual(roles(r.state),expected)
  assert.equal(r.state.speed,54)
  assert.equal(r.state.phase,'request')
  assert.equal(r.state.since,10)
  assert.equal(r.state.modeSince,11.25)
  assert.equal(r.state.partialAt,11.25)
  assert.equal(r.state.deadline,16)
  assert.deepEqual(times(r,'intervention'),[11.25])
  assert.deepEqual(times(r,'input'),[12])
  assert.deepEqual(times(r,'takeover'),[])
  const taken=result(sudden,[...x,input(16,complement)])
  assert.equal(episode(taken,30).outcome,'responded')
  assert.equal(events(taken,'takeover')[0].action,complement)
  assert.equal(events(taken,'takeover')[0].latency,6)
  assert.deepEqual(roles(taken.state),['manual',D,D,D,D])
  assert.deepEqual(times(taken,'braking'),[])
 }
})
test('Incomplete input leaves the timer active. A late axis input cannot release the braking latch',()=>{
 const p=[...sudden,step(17,2,{mode:'combined'}),step(23,3,offer('steering'))]
 const inputs=[input(14,'brake'),input(16.01,'steer'),input(24,'accept')]
 const no=result(p,inputs)
 assert.equal(episode(no,30).outcome,'timeout')
 assert.match(events(no,'braking')[0].detail,/Incomplete takeover/)
 assert.deepEqual(times(no,'stopped'),[21])
 assert.deepEqual(times(no,'takeover'),[])
 assert.equal(no.state.phase,'stopped')
 assert.equal(no.state.speed,0)
 assert.equal(no.state.offer,null)
 assert.deepEqual(roles(no.state).slice(1),[S,S,S,S])
 const restart=result(p,[...inputs,{mode:'manual',t:25}])
 assert.equal(events(restart,'takeover')[0].trigger,'resume')
 assert.equal(restart.state.mode,'manual')
 assert.equal(restart.state.partialAt,null)
})
test('A partial override remains active through later schedule requests until explicit re-engagement',()=>{
 const p=[step(0,0,{mode:'combined'}),step(8,1,{mode:'automated'}),step(12,2,offer('combined'))]
 const inputs=[input(4,'steer')]
 assert.equal(result(p,inputs).state.mode,'pedal')
 const r=result(p,[...inputs,input(15,'accept')])
 assert.deepEqual(times(r,'denied'),[8])
 assert.equal(r.state.mode,'combined')
 assert.equal(r.state.modeSince,15)
})
test('Two pedal inputs are still one axis. Both axes together at the exact deadline count once',()=>{
 const pedals=result(sudden,[input(11,'accelerate'),input(12,'brake')])
 assert.deepEqual(times(pedals,'takeover'),[])
 assert.deepEqual(times(pedals,'intervention'),[11])
 assert.deepEqual(times(pedals,'braking'),[16])
 for(const actions of [['steer','brake'],['accelerate','steer']]){
  const r=result(sudden,actions.map(a=>input(16,a)))
  assert.deepEqual(times(r,'takeover'),[16])
  assert.equal(episode(r,30).outcome,'responded')
  assert.deepEqual(times(r,'braking'),[])
 }
})
test('Scheduled AR settings change only the intended display at segment boundaries',()=>{
 const p=[step(0,0,{arFault:'off'}),step(6,1,{arFault:'off'}),
  step(10,2,{arFault:'ok',arStyle:'all'}),step(16,3,{arFault:'ok'})]
 const r=result(p,[input(1,'display',{arStyle:'none'})])
 assert.deepEqual(times(r,'display'),[1,10])
 assert.deepEqual(times(r,'fault'),[0,10])
 assert.equal(r.state.arSince,10)
 assert.equal(result(p,[input(1,'display',{arStyle:'none'})],8).state.arStyle,'none')
 assert.equal(r.state.arStyle,'all')
 assert.equal(r.state.modeSince,0)
})
test('Display changes and faults follow their own clock during driving, requests and automatic stops',()=>{
 for(const arFault of Object.keys(arFaults)){
  const p=[step(0,0,{mode:'conditional',arStyle:'all',arFault}),
   step(5,1,{arStyle:'quiet'}),step(10,2,{arStyle:'none',arFault:'off'},{sensor:'fault'})]
  const x=[input(3,'display',{arStyle:'line'}),input(4,'display',{arStyle:'line'}),
   input(13,'fault',{arFault:'stale'}),input(18,'display',{arStyle:'quiet'}),input(22,'fault',{arFault:'ok'})]
  assert.equal(result(p,x,0).state.arFault,arFault)
  assert.equal(result(p,x,4).state.arSince,3)
  assert.equal(result(p,x,5).state.arStyle,'quiet')
  assert.equal(result(p,x,12).state.arFault,'off')
  assert.equal(result(p,x,12).state.arStyle,'none')
  const r=result(p,x)
  assert.deepEqual(times(r,'request'),[10])
  assert.deepEqual(times(r,'braking'),[16])
  assert.deepEqual(times(r,'stopped'),[21])
  assert.equal(r.state.speed,0)
  assert.equal(r.state.arSince,22)
  assert.equal(r.state.arFault,'ok')
  assert.ok(r.events.every(e=>e.arSince<=e.t))
  for(const time of [1,6,14,17,20,21.5,23,7]){
   assert.deepEqual(result(p,x,time).events,r.events.filter(e=>e.t<=time))
  }
 }
})
test('Reject malformed offers, AR faults and ambiguous commands',()=>{
 for(const extras of [{mode:'manual',offer:true},{offer:true},{segment:1.5},{arStyle:'fog'},{arFault:'bogus'}])
  assert.throws(()=>result([step(0,0,extras)]),RangeError)
 for(const row of [input(1,'accept',{mode:'automated'}),input(1,'steer',{mode:'manual'}),
  input(1,'display',{arFault:'off',arStyle:'line'}),input(1,'fault',{arFault:'bad'}),input(1,'unknown')])
  assert.throws(()=>result(sudden,[row]),RangeError)
})
