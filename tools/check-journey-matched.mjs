import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {drivingSession,preset,signals} from '../transitions-session.js'
import * as analysis from '../transitions-phases.js'
import {resources} from '../wet-dwam-model.js'
import {workbench} from '../transitions-review.js'
import {readTables,writeJSON} from '../wet-io.js'

const {profiles,alternatives,comparisonCSV,comparisonSnapshot}=analysis
const source=signals()
function session(t,plan=preset()){
 const d=drivingSession(plan,source)
 t.after(()=>d.dispose())
 return d
}
function actual(d,elapsed=d.limit()){
 const run=d.report(elapsed,'request')
 return {kind:'attempt',run,profile:profiles(run)[0]}
}
const matched=(entries,interval=2)=>comparisonSnapshot(entries,{basis:'matched',interval})
const cases=(t,delays,plan)=>{const d=session(t,plan);return alternatives(d,actual(d).profile,5,delays)}

test('Whole-phase means differ with exposure length even though all three first blocks are identical',t=>{
 const group=cases(t)
 assert.deepEqual(group.map(e=>e.profile.during.scores.V.n),[1,2,3])
 assert.equal(new Set(group.map(e=>e.profile.during.scores.V.mean)).size,3)
 const {entries,settings}=matched(group)
 assert.equal(settings.interval,2)
 for(const k of resources){
  const target=group[0].profile.during.scores[k].mean
  for(const entry of entries){
   assert.deepEqual(entry.matched[k].starts,[0])
   assert.equal(entry.matched[k].mean,target)
   assert.equal(entry.matched[k].n,1)
  }
 }
 assert.deepEqual(entries[1].trajectory.map(b=>b.start),[0,2,5,7])
 assert.deepEqual(entries[2].trajectory.map(b=>b.start),[0,2,4])
 assert.deepEqual(entries[2].trajectory.map(b=>b.proxy),['NOP','NOP','NOP'])
 assert.equal(entries[2].transfer.firstInput,null)
 assert.equal(entries[2].transfer.complete,null)
 assert.equal(entries[2].transfer.stabilization,'unmeasured')
 assert.deepEqual(matched(group,6).entries.map(e=>e.matched.V.starts),[[0,2],[0,2],[0,2]])
})

test('Intersection is by elapsed time and metric. Missing support never becomes zero or silently shifts the interval',t=>{
 const group=cases(t)
 const first=group[0].run.blocks.find(b=>b.start===15)
 first.V=null
 first.head=0
 group[1].run.blocks.find(b=>b.start===17).lower=null
 const small=matched(group)
 for(const row of small.entries){
  assert.equal(row.matched.V.mean,null)
  assert.equal(row.matched.V.n,0)
  assert.equal(row.matched.V.reason,'missing-signal')
 }
 assert.equal(small.entries[0].matched.head.mean,0)
 for(const row of matched(group,4).entries){
  assert.deepEqual(row.matched.V.starts,[2])
  assert.deepEqual(row.matched.lower.starts,[0])
  assert.deepEqual(row.matched.upper.starts,[0,2])
 }
 assert.equal(matched([group[0]]).entries[0].matched.head.reason,'one-case')
 assert.throws(()=>matched(group,0),/interval/)
})

test('Short or fractional requests leave unmatched time blank. Never bridge a change of role',t=>{
 const short=cases(t,[1.75,2.275,null])
 const common=matched(short)
 assert.ok(common.entries.every(e=>e.matched.V.reason==='no-common-block'))
 assert.equal(common.entries[0].transfer.complete.t,16.75)
 assert.equal(common.entries[1].transfer.firstInput.t,17.275)
 assert.equal(common.entries[1].trajectory[1].start,3)
 const plan=preset()
 plan.config.lead=5.75
 const fractional=cases(t,[2,5,null],plan)
 assert.equal(fractional[0].profile.request,15.25)
 assert.equal(matched(fractional).entries[1].matched.V.n,0)
 const partial=matched(fractional.slice(1),4)
 assert.deepEqual(partial.entries[0].matched.V.starts,[.75])
 assert.throws(()=>matched([short[0],fractional[1]]),/same request/)
})

test('First input, two axis returns and completed transfer remain distinct at the exact deadline',t=>{
 const d=session(t)
 d.inputs.push({type:'display',t:15.1,arStyle:'none'},{type:'steer',t:16.125,playback:'playing'})
 const summary=()=>matched([actual(d)]).entries[0].transfer
 const partial=summary()
 assert.equal(partial.firstInput.t,16.125)
 assert.equal(partial.firstInput.delay,1.125)
 assert.equal(partial.firstInput.action,'steer')
 assert.equal(partial.steering.t,16.125)
 assert.equal(partial.pedals.t,null)
 assert.equal(partial.complete,null)
 d.inputs.push({type:'brake',t:21,playback:'playing'})
 const complete=summary()
 assert.equal(complete.pedals.t,21)
 assert.equal(complete.complete.delay,6)
 assert.equal(complete.stabilization,'unmeasured')
 d.inputs.pop()
 d.inputs.push({mode:'manual',t:21.125,playback:'paused'})
 assert.equal(summary().complete.t,21.125)
 assert.equal(actual(d).profile.outcome,'late')
})

test('Already-owned axes, non-control clicks, pending cases and post-stop restarts cannot invent a return',t=>{
 const plan=preset()
 plan.cues[2].mode='steering'
 const d=session(t,plan)
 d.inputs.push({mode:'conditional',t:15.125})
 const p=matched([actual(d,16)]).entries[0]
 assert.equal(p.transfer.pedals.status,'retained')
 assert.equal(p.transfer.pedals.t,null)
 assert.equal(p.transfer.steering.status,'pending')
 assert.equal(p.transfer.firstInput,null)
 assert.equal(p.transfer.complete,null)
 d.inputs.push({mode:'manual',t:26})
 const stopped=matched([actual(d)]).entries[0]
 assert.equal(stopped.transfer.firstInput,null)
 assert.equal(stopped.transfer.complete,null)
 assert.deepEqual(stopped.trajectory.map(b=>b.start),[0,2,4])
})

test('CSV and detached JSON preserve the selected cases, intervals, raw inputs and aligned blocks through Workbench',async t=>{
 const group=cases(t,[2.375,5,null]),settings={basis:'matched',interval:4,metric:'head'}
 const {errors,data}=Papa.parse(comparisonCSV(group,null,settings),{header:true,skipEmptyLines:true})
 assert.deepEqual(errors,[])
 assert.equal(data.length,12)
 const payload=comparisonSnapshot(group,settings)
 assert.ok(data.every(row=>row.phase==='matched'&&row.matched_interval_s==='4'&&row.stabilization==='unmeasured'))
 const row=data.find(r=>r.comparison_case==='response_2.375s'&&r.resource==='pwr_head')
 assert.equal(row.first_input_s,'17.375')
 assert.equal(row.pedals_return_s,'17.375')
 assert.equal(row.role_transfer_delay_s,'2.375')
 assert.equal(row.valid_blocks,'1')
 assert.equal(+row.mean,payload.entries[0].matched.head.mean)
 assert.deepEqual(JSON.parse(row.trajectory_json).map(b=>b.start),[0,3,5,7])
 const study=workbench(group[2].run)
 study.transitions.takeoverComparison=payload
 group[0].run.inputs[0].mode='pedal'
 assert.equal(payload.entries[0].inputs[0].mode,'manual')
 const {study:copy}=await readTables(new File([writeJSON(study)],'takeover.json'))
 assert.deepEqual(copy.transitions.takeoverComparison,payload)
 assert.equal(copy.transitions.run.inputs.length,0)
})
