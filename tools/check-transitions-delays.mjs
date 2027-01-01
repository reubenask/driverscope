import {test} from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {profiles,alternatives,comparisonCSV,defaultTimes,responseLimit} from '../transitions-phases.js'
import {resources} from '../wet-dwam-model.js'
import {workbench} from '../transitions-review.js'
import {validateStudy,writeJSON} from '../wet-io.js'

const source=signals()
function drive(t,plan=preset()){
 const session=drivingSession(plan,source)
 t.after(()=>session.dispose())
 return session
}
const report=session=>session.report(session.limit(),'request')
const first=session=>profiles(report(session))[0]

test('Three matched outcomes share the drive, clock and baseline, using only full two-second waits',t=>{
 const d=drive(t),[pending]=profiles(d.report(16,'request'))
 assert.equal(pending.outcome,'pending')
 const cases=alternatives(d,pending)
 assert.deepEqual(cases.map(e=>e.delay),[2,5,null])
 assert.deepEqual(cases.map(e=>e.profile.response),[17,20,null])
 assert.deepEqual(cases.map(e=>e.profile.during.end),[17,20,21])
 assert.deepEqual(cases.map(e=>e.profile.after.blocks),[[17,19],[20,22],[]])
 const common=cases[2].run.blocks.filter(b=>b.start>=15)
 assert.deepEqual(common.map(b=>b.start),[15,17,19])
 for(const [i,{track,run,profile:p}] of cases.entries()){
  assert.equal(track.road,d.road)
  assert.deepEqual(run.plan,d.plan)
  assert.deepEqual(run.steps,d.steps)
  assert.equal(p.request,15)
  assert.equal(p.deadline,21)
  assert.equal(p.grid,'request')
  assert.deepEqual(p.before,pending.before)
  assert.deepEqual(run.samples.slice(0,17),cases[0].run.samples.slice(0,17))
  const subset=common.slice(0,i+1)
  assert.deepEqual(p.during.blocks,subset.map(b=>b.start))
  for(const key of resources){
   const expected=subset.reduce((s,b)=>s+b[key],0)/subset.length
   assert.equal(p.during.scores[key].n,subset.length)
   assert.ok(Number.isFinite(expected))
   assert.equal(p.during.scores[key].mean,expected)
   assert.equal(p.during.scores[key].change,expected-p.before.scores[key].mean)
   if(i===2)assert.deepEqual(p.after.scores[key],{n:0,mean:null,change:null})
  }
 }
 assert.equal(cases[2].profile.braking,21)
 assert.equal(cases[2].run.events.at(-1).type,'stopped')
 assert.equal(pending.after,null)
})

test('Custom delays are request-relative, keep the earlier inputs and never leak into the study',t=>{
 const d=drive(t)
 const prior={mode:'conditional',t:9,playback:'paused'}
 d.inputs.push(prior,{mode:'manual',t:17.25,playback:'playing'})
 d.beliefs.push({t:16,monitoring:'Unsure',actual:{monitoring:'System'}})
 const original=structuredClone(report(d))
 const cases=alternatives(d,first(d),10,[3.5,6,null,3.5])
 assert.deepEqual(cases.map(e=>e.delay),[3.5,6,null])
 for(const {delay,run,profile,track} of cases){
  assert.deepEqual(run.inputs,delay===null?[prior]:[prior,{mode:'manual',t:15+delay,playback:'scripted'}])
  assert.deepEqual(run.beliefs,[])
  assert.deepEqual(run.events.filter(e=>e.t<=15),original.events.filter(e=>e.t<=15))
  assert.equal(profile.width,10)
  assert.equal(profile.response,delay===null?null:15+delay)
  assert.equal(profile.outcome,delay===null?'timeout':'responded')
  track.inputs[0].mode='steering'
 }
 assert.equal(cases[1].profile.braking,null)
 assert.deepEqual(report(d),original)
 const exported=JSON.parse(writeJSON(validateStudy(workbench(report(d),10)))).transitions
 assert.equal(exported.blockGrid,'request')
 assert.equal(exported.summary.takeovers[0].response,17.25)
 assert.deepEqual(exported.run,JSON.parse(JSON.stringify(original)))
})

test('Shorter deadlines constrain presets and allow the exact deadline without a late brake',t=>{
 for(const timeout of [0,1.75,2,3.5,5]){
  const p=preset()
  p.config.timeout=timeout
  const d=drive(t,p),ep=first(d)
  assert.equal(responseLimit(ep),timeout)
  const expected=[...new Set([2,timeout].filter(x=>x>0&&x<=timeout)),null]
  assert.deepEqual(defaultTimes(ep),expected)
  const choices=alternatives(d,ep)
  assert.deepEqual(choices.map(c=>c.delay),expected)
  for(const entry of choices.slice(0,-1)){
   assert.equal(entry.profile.outcome,'responded')
   assert.equal(entry.profile.braking,null)
  }
  if(timeout===1.75){
   assert.equal(choices[0].profile.during.reason,'no-full-block')
   assert.equal(choices[0].profile.during.scores.V.mean,null)
  }
  assert.throws(()=>alternatives(d,ep,5,[timeout+.01,null]),RangeError)
 }
})

test('Invalid responses are rejected instead of coercing, clamping or starting a stopped car',t=>{
 const d=drive(t),p=first(d)
 for(const bad of [0,-1,'2',false,undefined,Number.NaN,Infinity,6.001,20,{}]){
  assert.throws(()=>alternatives(d,p,5,[2,bad,null]),RangeError)
 }
 assert.throws(()=>alternatives(d,p,5,null),RangeError)
 assert.deepEqual(alternatives(d,p,5,[]),[])
 assert.deepEqual(alternatives(d,p,5,[null]).map(e=>e.kind),['unanswered'])
 assert.deepEqual(d.inputs,[])
})

test('CSV distinguishes both answered delays and timeout for every resource and phase',t=>{
 const d=drive(t)
 const parsed=Papa.parse(comparisonCSV(alternatives(d,first(d))),{header:true,skipEmptyLines:true})
 assert.deepEqual(parsed.errors,[])
 const rows=parsed.data
 assert.equal(rows.length,36)
 assert.ok(rows.every(r=>r.provenance==='SIMULATED'&&r.block_grid==='request'&&r.request_s==='15'))
 const ids=['response_2s','response_5s','unanswered']
 assert.deepEqual([...new Set(rows.map(r=>r.comparison_case))],ids)
 for(const [i,id] of ids.entries()){
  const group=rows.filter(r=>r.comparison_case===id)
  assert.equal(new Set(group.map(r=>r.resource+'-'+r.phase)).size,12)
  assert.ok(group.every(r=>r.response_delay_s===['2','5',''][i]&&r.response_s===['17','20',''][i]))
  assert.ok(group.filter(r=>r.phase==='during').every(r=>r.valid_blocks===String(i+1)&&r.block_starts_s===[15,17,19].slice(0,i+1).join(' | ')))
  if(i===2)assert.ok(group.filter(r=>r.phase==='after').every(r=>r.mean===''&&r.change_from_before===''&&r.missing_reason==='automatic-stop'))
 }
})
