import assert from 'node:assert/strict'
import {test} from 'node:test'
import {drivingSession,preset,checkpoint} from '../transitions-session.js'

const near=(a,b,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<=epsilon,`${a} ≠ ${b}`)
const base=()=>({score:{}})
function drive(key,commands=[]){
 const d=drivingSession(typeof key==='string'?preset(key):key,base)
 if(key==='journey')d.inputs.push({t:34,type:'accept',offerAt:32})
 d.inputs.push(...commands)
 return d
}
const manual=t=>({mode:'manual',t})
const state=(d,t)=>d.at(t).state
const station=(d,t)=>d.road.distanceAt(d.frame(t,state(d,t)))
const brake=d=>d.at(d.limit()).events.find(e=>e.type==='braking')
const v=(d,t)=>state(d,t).speed/3.6
function derivative(d,t){
 const delta=.0001
 near((station(d,t+delta)-station(d,t-delta))/(delta*2),v(d,t),.0004)
}
function continuous(d,t){
 near(station(d,t-.00001),station(d,t),.0004)
 near(v(d,t-.00001),v(d,t),.00005)
 near(v(d,t+.00001),v(d,t),.00005)
}
test('Outage integrates 85.0138 km/h at 3 m/s² over 92.9443 m',()=>{
 const d=drive('outage'),b=brake(d)
 near(b.t,73);near(b.speed,85.01382878037148)
 near(station(d,d.limit())-station(d,b.t),92.94432978264297)
})
test('Late override keeps speed, distance and actor positions continuous',()=>{
 const d=drive('outage',[manual(78)])
 continuous(d,78)
 near(v(d,78),85.01382878037148/3.6-15)
 const f=t=>d.road.frameAt(d.frame(t,state(d,t)),state(d,t))
 const old=f(77.99999),now=f(78)
 assert.ok(old.list.some(o=>o.road))
 for(const a of old.list.filter(o=>o.road)){
  const current=now.list.find(o=>o.id===a.id&&o.eventNumber===a.eventNumber)
  near(current.x,a.x,.001)
  near(current.z,a.z,.001)
 }
 assert.ok(d.limit()>d.road.duration)
 const end=d.limit()
 near(station(d,end),1503)
 near(v(d,end),0)
 for(let t=72.92;t<end-.01;t+=.111)derivative(d,t)
 const next=d.timeFor(83.4)
 assert.ok(next>83.4)
 assert.equal(state(d,next-.001).segment,3)
 assert.equal(state(d,next).segment,4)
 assert.equal(d.sample(next).segment,4)
 assert.equal(d.at(next).events.findLast(e=>e.type==='available').t,next)
})
test('Stop, stationary hold, restart and revised future schedule all share the road clock',()=>{
 for(const key of ['outage','journey','conflict','commute']){
  const stopped=drive(key),b=brake(stopped),end=stopped.limit(),restart=end+3
  near(station(stopped,end)-station(stopped,b.t),(b.speed/3.6)**2/6)
  near(station(stopped,restart),station(stopped,end))
  assert.equal(stopped.timeFor(stopped.road.duration),null)
  const d=drive(key,[manual(restart)])
  assert.equal(state(d,restart).mode,'manual')
  assert.equal(state(d,restart-1).phase,'stopped')
  continuous(d,b.t)
  continuous(d,end)
  continuous(d,restart)
  assert.ok(d.duration()>d.road.duration)
  near(d.timeFor(d.road.duration),d.duration())
  near(d.limit(),d.duration())
  near(station(d,d.limit()),d.road.distanceAt(d.road.duration))
  for(let t=b.t-.01;t<d.limit()-.01;t+=.19)derivative(d,t)
  const run=d.report(d.limit())
  for(const e of run.events){
   near(e.distance,station(d,e.t))
   near(e.speed,state(d,e.t).speed)
  }
  for(const s of run.samples)near(s.distance,station(d,s.t))
  for(const l of d.road.legs)near(station(d,d.timeFor(l.trigger)),l.station)
 }
})
test('Unbraked and timely complete response preserve gallery timing. Partial response still brakes',()=>{
 for(const [key,t] of [['outage',67],['journey',91],['conflict',53],['commute',37]]){
  const partial=drive(key,[{t:t+1,type:'steer'}])
  assert.equal(brake(partial).t,t+6)
  const d=drive(key,[{t:t+1,type:'steer'},{t:t+3,type:'brake'}])
  assert.equal(brake(d),undefined)
  for(let s=0;s<d.road.duration;s+=.31){
   near(d.frame(s,state(d,s)),s)
   near(d.road.speedAt(s),state(d,s).speed)
  }
  near(d.limit(),d.road.duration)
 }
})
test('Two to ten custom sections preserve station order and physical continuity on override',()=>{
 for(let count=2;count<=10;count++){
  const p=preset('outage')
  p.clips=Array.from({length:count},(_,i)=>({...p.clips[1],id:i%2?'urban':'merge',
   entry:i?'hold':'auto',sensor:i===1?'fault':'ok',speed:[120,38,75,20][i%4]}))
  p.gaps=p.clips.slice(1).map((_,i)=>[100,1200,333,161][i%4])
  p.config.timeout=1
  const original=drive(p),b=brake(original)
  assert.ok(b)
  const t=b.t+.9
  const d=drive(p,[manual(t)])
  continuous(d,t)
  for(let r=b.t-.1;r<Math.min(d.limit()-.01,b.t+25);r+=.081)derivative(d,r)
  for(const l of d.road.legs)near(station(d,d.timeFor(l.trigger)),l.station)
 }
})

test('A fractional delayed restart reaches a new scene on the same tick as its rendered frame',()=>{
 const p=preset('journey')
 p.clips=[['merge',90,'heavy'],['passback',80,'light'],['carla-08',120,'heavy'],['urban',80,'light'],['urban',24,'heavy']]
  .map(([id,speed,traffic],i)=>({...p.clips[1],id,speed,traffic,entry:i?'hold':'auto',sensor:i%2?'fault':'ok'}))
 p.gaps=[130,130,420,100]
 p.config.timeout=4
 const d=drive(p,[manual(16.408864875650032)])
 for(const l of d.road.legs){
  const t=d.timeFor(l.start)
  assert.equal(d.sample(t).segment,l.index)
  assert.equal(state(d,t).segment,l.index)
  near(d.speedAt(t),state(d,t).speed)
  assert.equal(d.frame(t,state(d,t)),l.start)
 }
})
test('A late stop on a rolling-end commute retains the stopping distance and fixed road stations',()=>{
 for(const emergency of [true,false]){
  const p=preset('commute')
  p.clips[2].weather='clear'
  p.cues.push(checkpoint(58,null,emergency?{emergency}:{sensor:'fault'}))
  const d=drive(p),b=brake(d)
  near(b.t,emergency?58:64)
  near(station(d,d.limit())-station(d,b.t),(b.speed/3.6)**2/6)
  near(b.brakeDeceleration,3)
  for(let t=58.3;t<d.limit();t+=.19)derivative(d,t)
  const f=t=>d.road.frameAt(d.frame(t,state(d,t)),state(d,t))
  const atEnd=f(d.limit()),before=f(58)
  near(atEnd.distance,station(d,d.limit()))
  for(const actor of atEnd.list.filter(o=>o.road))near(actor.z+atEnd.distance,actor.roadStation)
  assert.equal(before.section.number,atEnd.section.number)
 }
})
test('New physical delay is carried into a second request and a subsequent stop',()=>{
 const p=preset('outage')
 p.clips=[0,1,2,3].map(i=>({...p.clips[1],entry:i?'hold':'auto',sensor:i%2?'fault':'ok'}))
 p.gaps=[240,370,330]
 p.config.timeout=3
 const d=drive(p),firstStop=d.limit()
 d.inputs.push(manual(firstStop+1))
 d.inputs.push({t:d.timeFor(d.road.legs[2].start)+1,mode:'conditional'})
 const secondRequest=d.timeFor(d.road.legs[3].start)
 assert.ok(secondRequest>d.road.legs[3].start)
 const run=d.report(d.limit())
 near(run.events.findLast(e=>e.type==='request').t,secondRequest)
 assert.equal(run.events.filter(e=>e.type==='stopped').length,2)
 assert.ok(run.effectiveSteps.every((s,i)=>!i||s.t>run.effectiveSteps[i-1].t))
})
