import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,evaluate,modes} from '../transitions-engine.js'

const clear={road:'highway',weather:'clear',visibility:500,speed:54,markings:true,workZone:false,mapped:true,night:false,sensor:'ok',emergency:false}
const step=(t,mode=null,overrides={},planned=false)=>({t,mode,planned,env:{...clear,...overrides}})
const weather={weather:'fog',visibility:50}
const driver=(t,mode='manual')=>({t,mode})
const run=(steps,t,inputs=[],c={})=>evaluate(c,steps,inputs,t)
const first=(result,type)=>result.events.find(e=>e.type===type)
const times=(result,type)=>result.events.filter(e=>e.type===type).map(e=>e.t)
const owners=s=>[s.steering,s.pedals,s.monitoring,s.fallback]
const planned=[step(0,'conditional'),step(30,null,weather,true)]
const sudden=[step(0,'conditional'),step(30,null,weather)]
const D='Driver',S='System'

test('seven mode allocations distinguish monitoring and fallback despite identical steering and speed owners',()=>{
 const expected={manual:[D,D,D,D],steering:[S,D,D,D],pedal:[D,S,D,D],combined:[S,S,D,D],
  conditional:[S,S,S,D],automated:[S,S,S,S],future:[S,S,S,S]}
 assert.deepEqual(Object.keys(expected),Object.keys(modes))
 for(const [mode,who] of Object.entries(expected)){
  const s=run([step(0,mode)],1).state
  assert.equal(s.mode,mode)
  assert.deepEqual(owners(s),who)
 }
})
test('schedule, driver override, non-change and voluntary takeover retain their own sources',()=>{
 const r=run([step(0),step(5,'pedal'),step(15,'combined')],26,[driver(16,'steering'),driver(17,'steering'),driver(23)])
 assert.deepEqual(r.events.filter(e=>e.type==='mode').map(e=>[e.t,e.mode,e.source]),
  [[5,'pedal','schedule'],[15,'combined','schedule'],[16,'steering','driver']])
 assert.equal(first(r,'unchanged').t,17)
 assert.equal(first(r,'takeover').trigger,'voluntary')
 assert.equal(first(r,'takeover').latency,null)
 assert.equal(r.state.mode,'manual')
 assert.equal(r.state.since,23)
})
test('activation checks all enabled criteria inclusively and reports missing values separately',()=>{
 const tests=[
  [{road:'country'},{roads:['highway']},'Road type'],[{weather:'snow'},{},'Weather'],
  [{visibility:99},{},'Visibility'],[{speed:130.01},{},'Speed'],[{markings:false},{},'markings'],
  [{workZone:true},{},'Roadworks'],[{mapped:false},{},'mapped'],[{night:true},{night:false},'Night'],
  [{sensor:'fault'},{},'Sensor'],[{emergency:true},{},'hazard']
 ]
 for(const [bad,c,why] of tests){
  const r=run([step(0,'conditional',bad)],8,[],c)
  assert.equal(r.state.mode,'manual')
  assert.equal(r.state.odd,'outside')
  assert.ok(first(r,'denied').detail.includes(why),why)
  assert.equal(first(r,'denied').requested,'conditional')
 }
 for(const key of ['sensor','road','weather','visibility','speed','mapped','markings','workZone','night']){
  const r=run([step(0,'conditional',{[key]:null})],8,[],{night:false})
  assert.equal(r.state.odd,'unknown',key)
  assert.equal(r.state.mode,'manual')
 }
 assert.equal(run([step(0,'combined',{weather:'Rain',visibility:100,speed:130})],1).state.mode,'combined')
 assert.equal(run([step(0,'conditional',{mapped:false,workZone:true,markings:false,night:true})],2,[],
  {mapped:false,workZones:true,markings:false}).state.mode,'conditional')
})
test('a planned exit prompts early, preserving system command until confirmation',()=>{
 const before=run(planned,19.999),request=run(planned,20),confirmed=run(planned,32,[driver(25.325)])
 assert.equal(before.state.odd,'inside')
 assert.equal(request.state.odd,'approaching')
 assert.equal(request.state.phase,'request')
 assert.equal(request.state.deadline,30)
 assert.equal(request.state.requestAt,20)
 assert.equal(first(request,'request').trigger,'planned')
 assert.deepEqual(owners(request.state),[S,S,S,D])
 assert.equal(confirmed.state.mode,'manual')
 assert.equal(first(confirmed,'takeover').latency,5.325)
 assert.equal(first(confirmed,'takeover').source,'driver')
 assert.equal(first(confirmed,'braking'),undefined)
 assert.equal(confirmed.state.odd,'outside')
})
test('planned deadline bounded by earlier of available lead and response time',()=>{
 const short=run(planned,30,[],{lead:3,timeout:10})
 assert.equal(first(short,'request').deadline,30)
 assert.equal(first(short,'braking').t,30)
 const long=run(planned,27,[],{lead:12,timeout:5})
 assert.equal(first(long,'request').t,18)
 assert.equal(first(long,'braking').t,23)
})
test('no activation into an imminent planned exit, and no warning based on unannounced events',()=>{
 const denied=run(planned,21,[driver(12),driver(20,'conditional')])
 assert.equal(first(denied,'denied').t,20)
 assert.equal(denied.state.mode,'manual')
 const r=run([...sudden,step(31,null,weather,true)],30)
 assert.equal(first(r,'request').trigger,'unexpected')
 assert.deepEqual(times(r,'request'),[30])
 assert.equal(r.state.deadline,40)
})
test('schedule cannot respond, take away authority on request, or clear a pending request',()=>{
 const r=run([...sudden,step(31,'manual'),step(32,'combined')],39,[driver(33,'automated')])
 assert.equal(r.state.mode,'conditional')
 assert.equal(r.state.phase,'request')
 assert.equal(r.state.odd,'inside')
 assert.equal(r.state.deadline,40)
 assert.deepEqual(times(r,'denied'),[31,32,33])
 assert.deepEqual(times(r,'takeover'),[])
 assert.deepEqual(times(r,'available'),[31])
 assert.deepEqual(times(r,'request'),[30])
})
test('response at the deadline is on time, even if exactly coincident with a planned boundary',()=>{
 for(const [steps,due] of [[sudden,40],[planned,30]]){
  const r=run(steps,50,[driver(due)])
  assert.equal(first(r,'braking'),undefined)
  const response=first(r,'takeover')
  assert.equal(response.trigger,'response')
  assert.equal(response.latency,10)
  assert.equal(response.missedDeadline,false)
 }
})
test('missing a deadline produces a speed-based stop with explicit override only',()=>{
 const steps=[...sudden,step(41,'manual'),step(46,'conditional'),step(48,'manual')]
 const braking=run(steps,42.5),stopped=run(steps,52,[driver(47,'combined')])
 assert.equal(braking.state.phase,'braking')
 assert.equal(braking.state.brakeSpeed,54)
 assert.equal(braking.state.brakeStart,40)
 assert.equal(braking.state.speed,27)
 assert.equal(braking.state.stopTime,45)
 assert.deepEqual(owners(braking.state),[S,S,S,S])
 assert.equal(stopped.state.phase,'stopped')
 assert.equal(stopped.state.speed,0)
 assert.deepEqual(times(stopped,'braking'),[40])
 assert.deepEqual(times(stopped,'stopped'),[45])
 assert.deepEqual(times(stopped,'denied'),[41,46,47,48])
 assert.deepEqual(times(stopped,'takeover'),[])
 const late=run(steps,42,[driver(40.05)])
 assert.equal(late.state.mode,'manual')
 assert.equal(late.state.phase,'driving')
 assert.equal(first(late,'takeover').trigger,'late')
 assert.equal(first(late,'takeover').missedDeadline,true)
 assert.equal(first(late,'takeover').latency,10.05)
 assert.deepEqual(times(late,'stopped'),[])
 const restart=run(steps,52,[driver(50)])
 assert.equal(first(restart,'takeover').trigger,'resume')
 assert.equal(first(restart,'takeover').latency,null)
 assert.equal(restart.state.mode,'manual')
})
test('lateral and longitudinal support retain independent authority until explicitly taken over',()=>{
 for(const [mode,s,p] of [['steering',S,D],['pedal',D,S],['combined',S,S]]){
  const r=run([step(0,mode),step(1,null,{sensor:'unknown'})],2)
  assert.equal(r.state.odd,'unknown')
  assert.deepEqual(owners(r.state),[s,p,D,D])
  assert.equal(r.state.phase,'request')
 }
})
test('limited automated mode anticipates a planned exit and handles fallback independently',()=>{
 const steps=[step(0,'automated'),planned[1]]
 const before=run(steps,25),after=run(steps,31)
 assert.equal(before.state.odd,'approaching')
 assert.equal(before.state.phase,'driving')
 assert.equal(after.state.phase,'braking')
 assert.deepEqual(times(after,'request'),[])
 assert.equal(first(after,'braking').trigger,'planned')
 assert.equal(after.state.brakeStart,30)
 assert.equal(run(steps,40,[driver(31)]).state.mode,'manual')
})
test('future concept retains environmental capability, but faults, unknown health and hazards still trigger fallback',()=>{
 for(const problem of [{sensor:'unknown'},{sensor:'fault'},{emergency:true}]){
  const steps=[step(0,'future',{...weather,mapped:false,workZone:true,markings:false}),step(10,null,problem)]
  assert.equal(run(steps,5).state.mode,'future')
  const r=run(steps,11)
  assert.equal(r.state.brakeStart,10)
  assert.deepEqual(times(r,'request'),[])
  assert.equal(first(r,'braking').trigger,problem.emergency?'emergency':'unexpected')
 }
})
test('emergency overrides an outstanding conditional request without waiting for the timer',()=>{
 const emergency=step(33,null,{emergency:true})
 const r=run([...sudden,emergency],33)
 assert.equal(r.state.phase,'braking')
 assert.equal(r.state.brakeStart,33)
 assert.equal(first(r,'braking').trigger,'emergency')
 const manual=run([step(0),emergency],34)
 assert.equal(manual.state.mode,'manual')
 assert.equal(first(manual,'braking'),undefined)
})
test('unknown speed cannot invent stopped status, genuine zero can, and off-grid speed drives exact braking',()=>{
 const unknown=run([step(0,'automated'),step(3,null,{speed:null})],40)
 assert.equal(unknown.state.stopTime,null)
 assert.equal(unknown.state.speed,null)
 assert.equal(unknown.state.phase,'braking')
 const zero=run([step(0,'automated'),step(3,null,{speed:0,sensor:'fault'})],3)
 assert.equal(zero.state.phase,'stopped')
 assert.equal(zero.state.stopTime,3)
 const timed=run(sudden,35.2,[],{timeout:3.2,speedAt:t=>t===33.2?43.2:54})
 assert.equal(timed.state.brakeSpeed,43.2)
 assert.equal(timed.state.stopTime,37.2)
 assert.ok(Math.abs(timed.state.speed-21.6)<1e-9)
})
test('seeks, repeated calls and unsorted driver inputs are deterministic and preserve the recipe',()=>{
 const c=defaults(),inputs=[driver(35),driver(25,'steering'),driver(48,'future')]
 const snapshot=structuredClone({c,sudden,inputs})
 const end=run(sudden,55,inputs,c)
 for(const t of [0,20,25,29.99,30,35,47.99,48,53,22,0]){
  const r=run(sudden,t,inputs,c)
  assert.deepEqual(r.events,end.events.filter(e=>e.t<=t))
 }
 assert.deepEqual(run(sudden,55,inputs,c),end)
 assert.deepEqual({c,sudden,inputs},snapshot)
})
test('invalid recipes and unknown inputs are rejected',()=>{
 for(const steps of [[],[step(1)],[step(0),step(0)],[step(0,'unrecognized')],[step(0),step(-1)]] )
  assert.throws(()=>run(steps,2),RangeError)
 assert.throws(()=>run(sudden,2,[driver(1,'unknown')]),RangeError)
 assert.throws(()=>run(sudden,2,[],{timeout:-1}),RangeError)
 assert.throws(()=>run(sudden,NaN),RangeError)
})
test('near-threshold floating-point noise does not change eligibility or the logged raw speed',()=>{
 const firstStep={...step(0,'combined',{speed:36.00000000000001}),scene:'doors'}
 const r=run([firstStep],1,[],{maxSpeed:36})
 assert.equal(r.state.mode,'combined')
 assert.equal(r.state.speed,firstStep.env.speed)
 assert.equal(first(r,'mode').scene,'doors')
 assert.equal(first(r,'mode').weather,'clear')
})
test('zero advance notice still respects a planned boundary and does not delay emergency braking',()=>{
 const atLimit=run(planned,30,[],{lead:0,timeout:12})
 assert.equal(first(atLimit,'request').t,30)
 assert.equal(first(atLimit,'request').deadline,30)
 assert.equal(first(atLimit,'braking').t,30)
 const unannounced=run(sudden,30,[],{lead:0,timeout:12})
 assert.equal(unannounced.state.deadline,42)
 const emergency=run([step(0,'conditional'),step(30,null,{emergency:true},true)],30,[],{lead:0,timeout:12})
 assert.equal(first(emergency,'braking').trigger,'emergency')
 assert.equal(first(emergency,'request'),undefined)
})
test('no scheduled reactivation after an explicit manual override, only a fresh driver command',()=>{
 const steps=[step(0,'combined'),step(10,'conditional')]
 const a=run(steps,11,[driver(8)])
 assert.equal(a.state.mode,'manual')
 assert.match(first(a,'denied').detail,/override/)
 assert.equal(run(steps,12,[driver(8),driver(11,'conditional')]).state.mode,'conditional')
})
test('a scheduled clearance cannot release a braking latch before the vehicle stops',()=>{
 const steps=[step(0,'automated'),step(3,null,{workZone:true}),step(5)]
 const a=run(steps,12)
 assert.equal(a.state.phase,'stopped')
 assert.equal(a.state.reason,'Roadworks ahead')
 assert.deepEqual(times(a,'available'),[])
})
