import {test} from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {drivingSession,signals,preset,checkpoint} from '../transitions-session.js'
import {profiles,alternatives,comparisonCSV} from '../transitions-phases.js'
import {workbench} from '../transitions-review.js'
import {writeJSON,validateStudy} from '../wet-io.js'
import {makeLiveDrive} from '../wet-dwam-signals.js'
import {fit,estimate,resources,modes} from '../wet-dwam-model.js'

const at=signals()
function drive(t,plan=preset()){
 const session=drivingSession(plan,at)
 t.after(()=>session.dispose())
 return session
}
const manual=t=>({mode:'manual',t,playback:'playing'})
const numberClose=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-10,x+' differs from '+y)
function parse(entries){
 const {data,errors}=Papa.parse(comparisonCSV(entries),{header:true,skipEmptyLines:true})
 assert.deepEqual(errors,[])
 return data
}

test('Completed 2 s blocks use the original matched DWAM calibration and exclude straddling bins',t=>{
 const d=drive(t)
 d.inputs.push(manual(18))
 const r=d.report(30),[p]=profiles(r)
 assert.equal(p.outcome,'responded')
 assert.deepEqual([p.before.blocks,p.during.blocks,p.after.blocks],[[10,12],[16],[18,20]])
 assert.ok(r.blocks.some(b=>b.start===14&&b.end===16))
 const rows=Object.keys(modes).map(k=>makeLiveDrive(42,'D01',k)),model=fit(undefined,rows)
 function score(mode,end){return estimate(rows.find(r=>r.mode===mode),end,model,2)}
 for(const [phase,mode,ends] of [['before','NOP',[2,4]],['during','NOP',[8]],['after','Manual',[2,4]]]){
  for(const key of resources){
   const values=ends.map(end=>score(mode,end)[key])
   const expected=values.reduce((a,b)=>a+b,0)/values.length
   const s=p[phase].scores[key]
   assert.equal(s.n,values.length)
   numberClose(s.mean,expected)
   if(phase==='before')assert.equal(s.change,null)
   else numberClose(s.change,expected-p.before.scores[key].mean)
  }
 }
 const rolling=r.samples.find(s=>s.t===18)
 assert.equal(rolling.V,null)
 assert.ok(Number.isFinite(p.during.scores.V.mean))
})

test('Pending, short response and truncated follow-up preserve insufficient data and exact non-integer times',t=>{
 const d=drive(t)
 assert.deepEqual(profiles(d.report(14.9)),[])
 const [pending]=profiles(d.report(16.75))
 assert.equal(pending.outcome,'pending')
 assert.equal(pending.after,null)
 assert.equal(pending.during.complete,false)
 assert.equal(pending.during.reason,'no-full-block')
 d.inputs.push(manual(16.75))
 const [short]=profiles(d.report(18.75))
 assert.equal(short.during.end,16.75)
 assert.equal(short.after.start,16.75)
 assert.equal(short.after.complete,false)
 for(const phase of [short.during,short.after]){
  for(const k of resources)assert.deepEqual(phase.scores[k],{mean:null,n:0,change:null})
 }
 const [later]=profiles(d.report(19))
 assert.deepEqual(later.after.blocks,[17])
 assert.equal(later.after.complete,false)
 assert.deepEqual(profiles(d.report(30),2)[0].after.blocks,[])
 assert.deepEqual(profiles(d.report(30),10)[0].before.blocks,[5,7,10,12])
})

test('Deadline inclusivity, late override and stop never manufacture workload for automatic braking',t=>{
 const d=drive(t)
 const run=d.report(d.limit()),[none]=profiles(run)
 assert.equal(none.outcome,'timeout')
 assert.deepEqual(none.during.blocks,[16,18])
 assert.equal(none.braking,21)
 assert.equal(none.stopped,run.elapsed)
 assert.equal(none.brakeSpeed,run.events.find(e=>e.type==='braking').speed)
 assert.equal(none.after.reason,'automatic-stop')
 assert.ok(run.blocks.every(b=>b.end<=21))
 assert.equal(profiles(d.report(21.5))[0].stopped,null)
 for(const key of resources)assert.deepEqual(none.after.scores[key],{mean:null,n:0,change:null})
 d.inputs.push(manual(21))
 const [onTime]=profiles(d.report(30))
 assert.equal(onTime.outcome,'responded')
 assert.equal(onTime.braking,null)
 assert.deepEqual(onTime.after.blocks,[21,23])
 d.inputs[0]=manual(21.5)
 const [late]=profiles(d.report(30))
 assert.equal(late.outcome,'late')
 assert.equal(late.response,21.5)
 assert.equal(late.after.end,21.5)
 assert.equal(late.after.reason,'automatic-stop')
 assert.deepEqual(late.after.blocks,[])
})

test('Regional missingness and genuine zeroes are independent, including changes from baseline',t=>{
 const d=drive(t)
 d.inputs.push(manual(18))
 const r=d.report(30)
 for(const b of r.blocks)Object.assign(b,{V:b.start===12?null:0,head:b.start<15?null:3,upper:b.start<15?-1:0,lower:null})
 const [p]=profiles(r)
 assert.deepEqual(p.before.scores.V,{n:1,mean:0,change:null})
 assert.deepEqual(p.after.scores.V,{n:2,mean:0,change:0})
 assert.deepEqual(p.after.scores.head,{n:2,mean:3,change:null})
 assert.deepEqual(p.during.scores.upper,{n:1,mean:0,change:1})
 assert.deepEqual(p.during.scores.lower,{n:0,mean:null,change:null})
 const missing=profiles({...r,blocks:undefined})[0]
 assert.equal(missing.before.reason,'no-block-data')
 assert.equal(missing.before.scores.V.mean,null)
 const rows=parse([{kind:'current',profile:p}])
 const metric=k=>rows.find(row=>row.resource===k&&row.phase==='during')
 assert.equal(metric('vwi').mean,'0')
 assert.equal(metric('pwr_lower').mean,'')
 assert.equal(metric('pwr_lower').missing_reason,'missing-signal')
 assert.equal(metric('pwr_head').change_from_before,'')
})

test('Reject repeated, overlapping, malformed or out-of-range time blocks',t=>{
 const d=drive(t),r=d.report(20)
 const [b]=r.blocks
 for(const blocks of [[b,b],[b,{start:1,end:3}],[{start:0,end:1}],[{start:NaN,end:2}],[{start:19,end:21}]]){
  assert.throws(()=>profiles({...r,blocks}),/block times/)
 }
})

test('Matched examples share the road and antecedent control history, with no mutation or export into the original trial',t=>{
 const d=drive(t)
 d.inputs.push({mode:'conditional',t:9,playback:'paused'},manual(17.625))
 d.beliefs.push({t:11,monitoring:'Unsure',actual:{monitoring:'System'}})
 const original=structuredClone(d.report(30)),[p]=profiles(original)
 const [yes,no]=alternatives(d,p,5,[3,null])
 assert.equal(yes.track.road,d.road)
 assert.equal(no.track.road,d.road)
 assert.deepEqual(yes.profile.before,no.profile.before)
 assert.deepEqual(yes.profile.before,p.before)
 assert.equal(yes.profile.response,18)
 assert.equal(no.profile.response,null)
 assert.equal(no.profile.outcome,'timeout')
 assert.equal(yes.run.inputs.at(-1).playback,'scripted')
 assert.deepEqual(no.run.inputs,[d.inputs[0]])
 for(const ex of [yes,no])assert.deepEqual(ex.run.beliefs,[])
 yes.track.inputs[0].mode='manual'
 assert.deepEqual(d.report(30),original)
 const json=JSON.parse(writeJSON(validateStudy(workbench(d.report(30)))))
 assert.deepEqual(json.transitions.run,JSON.parse(JSON.stringify(original)))
 assert.deepEqual(json.transitions.summary.takeovers,[p])
 assert.equal(json.transitions.summary.takeovers[0].response,17.625)
})

test('CSV distinguishes pending, scripted answer and unanswered cases, with no fabricated after values',t=>{
 const d=drive(t),[p]=profiles(d.report(16))
 const rows=parse([{kind:'current',profile:p},...alternatives(d,p,5,[3,null])])
 assert.equal(rows.length,36)
 assert.ok(rows.every(r=>r.provenance==='SIMULATED'&&r.request_s==='15'))
 const find=(kind,phase)=>rows.find(r=>r.timeline===kind&&r.phase===phase&&r.resource==='vwi')
 assert.equal(find('current','after').missing_reason,'request-pending')
 assert.equal(find('current','after').start_s,'')
 assert.equal(find('answered','during').response_s,'18')
 assert.equal(find('answered','during').valid_blocks,'1')
 assert.equal(find('answered','after').block_starts_s,'18 | 20')
 assert.equal(find('unanswered','after').mean,'')
 assert.equal(find('unanswered','after').missing_reason,'automatic-stop')
 assert.equal(find('unanswered','after').braking_s,'21')
 assert.equal(find('unanswered','after').response_s,'')
})

test('System-managed stop, emergency interruption and zero deadline do not offer a fictitious matched response',t=>{
 const managed=drive(t,preset('managed'))
 assert.deepEqual(profiles(managed.report(managed.limit())),[])
 const emergency=preset('fault')
 emergency.cues.splice(3,0,checkpoint(15,null,{emergency:true}))
 const a=drive(t,emergency)
 const [p]=profiles(a.report(a.limit()))
 assert.equal(p.outcome,'interrupted')
 assert.deepEqual(alternatives(a,p),[])
 const plan=preset()
 plan.config.timeout=0
 const b=drive(t,plan)
 const [q]=profiles(b.report(b.limit()))
 assert.deepEqual(alternatives(b,q).map(x=>x.kind),['unanswered'])
})

test('The final two seconds of a 38 s signal cycle are retained and the next cycle starts fresh',()=>{
 const manualState={modeSince:0,phase:'driving',steering:'Driver',pedals:'Driver'}
 const last=at.block(manualState,36),next=at.block(manualState,38)
 assert.equal(last.end,38)
 assert.equal(next.end,40)
 for(const key of resources){
  assert.ok(Number.isFinite(last[key]))
  assert.equal(next[key],at.block(manualState,0)[key])
 }
 assert.equal(at.block(manualState,37),null)
 assert.equal(at.block({...manualState,phase:'braking'},38),null)
})
