import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluate} from '../transitions-engine.js'
import {episodes} from '../transitions-episodes.js'

const clear={road:'highway',weather:'clear',visibility:600,speed:54,markings:true,
 workZone:false,mapped:true,night:false,sensor:'ok',emergency:false}
const step=(t,mode=null,env={},planned=false)=>({t,mode,env:{...clear,...env},planned})
const fog={weather:'fog',visibility:55}
const plan=[step(0,'conditional'),step(21,null,fog,true)]
const manual=t=>({t,mode:'manual'})
function log(elapsed,inputs=[],steps=plan,config={}){
 const {events}=evaluate({lead:6,timeout:6,...config},steps,inputs,elapsed)
 return {events,elapsed}
}
const span=(start,end,complete=true)=>({start,end,complete})

test('Fractional manual confirmation splits the phases exactly without changing the journal',()=>{
 const run=log(28,[manual(17.325)]),original=structuredClone(run)
 assert.deepEqual(episodes(run),[{
  index:0,request:15,deadline:21,response:17.325,braking:null,stopped:null,outcome:'responded',
  before:span(10,15),during:span(15,17.325),after:span(17.325,22.325)
 }])
 assert.deepEqual(run,original)
 const [short]=episodes(run,2)
 assert.deepEqual(short.before,span(13,15))
 assert.deepEqual(short.after,span(17.325,19.325))
})

test('An unfinished request stays pending despite denied commands and a planned deadline',()=>{
 assert.deepEqual(episodes(log(14.99)),[])
 const [e]=episodes(log(19.25,[{t:16,mode:'combined'}]))
 assert.equal(e.outcome,'pending')
 assert.equal(e.response,null)
 assert.equal(e.braking,null)
 assert.equal(e.after,null)
 assert.deepEqual(e.during,span(15,19.25,false))
})

test('Immediate and exact-deadline responses count, including a zero-length observation',()=>{
 for(const t of [15,21]){
  const [e]=episodes(log(t,[manual(t)]))
  assert.equal(e.outcome,'responded')
  assert.deepEqual(e.during,span(15,t))
  assert.deepEqual(e.after,span(t,t,false))
  assert.equal(e.braking,null)
 }
})

test('Unanswered requests distinguish active braking from observed standstill',()=>{
 const [braking]=episodes(log(22.2))
 assert.equal(braking.outcome,'timeout')
 assert.equal(braking.stopped,null)
 assert.equal(braking.response,null)
 assert.deepEqual(braking.during,span(15,21))
 assert.deepEqual(braking.after,span(21,22.2,false))
 const [stopped]=episodes(log(26))
 assert.equal(stopped.stopped,26)
 assert.equal(stopped.braking,21)
 assert.deepEqual(stopped.after,span(21,26))
})

test('Late override ends the braking interval and a restart never answers a request',()=>{
 const [late]=episodes(log(30,[manual(21.001)]))
 assert.equal(late.outcome,'late')
 assert.equal(late.response,21.001)
 assert.equal(late.stopped,null)
 assert.deepEqual(late.during,span(15,21))
 assert.deepEqual(late.after,span(21,21.001,false))
 const [resume]=episodes(log(30,[manual(26.5)]),10)
 assert.equal(resume.outcome,'timeout')
 assert.equal(resume.response,null)
 assert.equal(resume.stopped,26)
 assert.deepEqual(resume.after,span(21,26.5,false))
})

test('Emergency interruption and independent system stops never count as missed deadlines',()=>{
 const emergency=[plan[0],step(15,null,fog),step(18,null,{emergency:true})]
 const [e]=episodes(log(30,[manual(19)],emergency))
 assert.equal(e.outcome,'interrupted')
 assert.equal(e.response,19)
 assert.deepEqual(e.during,span(15,18))
 assert.deepEqual(e.after,span(18,19,false))
 const atDeadline=[plan[0],step(21,null,{...fog,emergency:true},true)]
 assert.equal(episodes(log(26,[manual(22)],atDeadline))[0].outcome,'interrupted')
 assert.deepEqual(episodes(log(30,[],[step(0,'automated'),plan[1]])),[])
 assert.deepEqual(episodes(log(30,[manual(1.5)])),[])
})

test('Adjacent requests clip each other and the run boundaries',()=>{
 const steps=[step(0,'conditional'),step(1,null,fog),step(2),step(4,null,fog)]
 const inputs=[manual(2),{t:3,mode:'conditional'},manual(5)]
 const [a,b]=episodes(log(6,inputs,steps))
 assert.equal(a.index,0)
 assert.equal(b.index,1)
 assert.deepEqual(a.before,span(0,1,false))
 assert.deepEqual(a.after,span(2,4,false))
 assert.deepEqual(b.before,span(2,4,false))
 assert.deepEqual(b.after,span(5,6,false))
})

test('A new baseline starts no earlier than the prior braking override',()=>{
 const steps=[...plan,step(23),step(25,null,fog)]
 const [a,b]=episodes(log(30,[manual(22.2),{t:24,mode:'conditional'}],steps))
 assert.equal(a.outcome,'late')
 assert.deepEqual(b.before,span(22.2,25,false))
})

test('Zero timeout and zero speed preserve same-time request, braking and stop order',()=>{
 const steps=[plan[0],step(3,null,{...fog,speed:0})]
 const [e]=episodes(log(3,[],steps,{timeout:0}))
 assert.equal(e.outcome,'timeout')
 assert.equal(e.stopped,3)
 assert.deepEqual(e.during,span(3,3))
 assert.deepEqual(e.after,span(3,3,false))
})

test('Reject invalid widths, non-finite and out-of-range or unsorted event times',()=>{
 for(const width of [-1,0,NaN,Infinity])assert.throws(()=>episodes(log(30),width),RangeError)
 for(const times of [[2,1],[NaN],[31],[-1]]){
  assert.throws(()=>episodes({elapsed:30,events:times.map(t=>({t,type:'request'}))}),RangeError)
 }
})
