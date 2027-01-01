// Independent cross-file checks. Use only the deterministic fictional drive.
import assert from 'node:assert/strict'
import test from 'node:test'
import Papa from 'papaparse'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {alternatives,comparisonSnapshot,comparisonCSV,profiles} from '../transitions-phases.js'
import {csv,workbench} from '../transitions-review.js'
import {readTables,writeJSON,writeExcel,validateStudy} from '../wet-io.js'
import {report} from '../wet-report.js'
import {prepareSource} from '../wet-time.js'

const near=(v,expected)=>assert.ok(Number.isFinite(v)&&Math.abs(v-expected)<1e-7,v+' expected '+expected)
function table(text){
 const {errors,data}=Papa.parse(text,{header:true,skipEmptyLines:true})
 assert.deepEqual(errors,[])
 return data
}
async function copies(original){
 const study=validateStudy(original)
 const book=await writeExcel(study,report(study,study.sources.map(prepareSource)))
 const files=[new File([writeJSON(study)],'fixture.json'),new File([book],'fixture.xlsx')]
 return Promise.all(files.map(async f=>(await readTables(f)).study.transitions))
}

test('Every exported outage sample follows the independent constant-deceleration integral, including a stationary hold',async t=>{
 const d=drivingSession(preset('outage'),signals())
 t.after(()=>d.dispose())
 d.inputs.push({mode:'manual',t:83})
 const run=d.report(84)
 const rows=table(csv(run))
 // Freeze the original pre-intervention position and speed. Do not ask
 // the implementation for a time-to-distance mapping or a stopping time.
 const s=1088.8160760976127,v=85.01382878037148/3.6
 function check(time,metres,kmh){
  const dt=Math.min(time-73,v/3)
  near(metres,s+v*dt-1.5*dt*dt)
  near(kmh,3.6*(v-3*dt))
 }
 const segment=rows.filter(r=>r.record==='sample'&&+r.time_s>=73&&+r.time_s<=83)
 assert.equal(segment.length,11)
 for(const r of segment)check(+r.time_s,+r.distance_m,+r.speed_kmh)
 const stop=rows.find(r=>r.event==='stopped')
 near(+stop.time_s,73+v/3)
 near(+rows.find(r=>r.event==='braking').deceleration_mps2,3)
 check(+stop.time_s,+stop.distance_m,+stop.speed_kmh)
 for(const {run:other} of await copies(workbench(run))){
  const samples=other.samples.filter(r=>r.t>=73&&r.t<=83)
  assert.equal(samples.length,11)
  for(const r of samples)check(r.t,r.distance,r.speed)
  const resume=other.events.find(r=>r.trigger==='resume')
  near(resume.distance,s+v*v/6)
  near(resume.speed,0)
  const next=other.samples.find(r=>r.t===84)
  near(next.distance,s+v*v/6+1.05)
  near(next.speed,7.56)
 }
})

test('Fog ahead preserves the selected matched interval, four measures and three cases in CSV, JSON and Excel',async t=>{
 const d=drivingSession(preset('planned'),signals())
 t.after(()=>d.dispose())
 const run=d.report(d.limit(),'request')
 const group=alternatives(d,profiles(run)[0])
 const settings={basis:'matched',interval:2}
 const snapshot=comparisonSnapshot(group,settings)
 const rows=table(comparisonCSV(group,null,settings))
 // Archived 15–17 s values from the original shortest case.
 const expected={V:-.09099123975,head:-.04623394163,upper:-.56058667851,lower:-.06729322168}
 assert.equal(rows.length,12)
 for(const r of rows){
  near(+r.start_s,15)
  near(+r.end_s,17)
  assert.equal(r.matched_valid_blocks,'1')
  assert.equal(r.matched_starts_relative_s,'0')
  near(+r.mean,expected[r.resource==='vwi'?'V':r.resource.slice(4)])
 }
 for(const study of await copies(workbench(run,5,snapshot))){
  const {entries,settings}=study.takeoverComparison
  assert.equal(settings.interval,2)
  assert.equal(settings.request,15)
  assert.deepEqual(entries.map(e=>e.profile.during.blocks.length),[1,2,3])
  assert.deepEqual(entries.map(e=>e.transfer.complete?.t??null),[17,20,null])
  for(const e of entries)for(const [k,x] of Object.entries(expected)){
   assert.deepEqual(e.matched[k].starts,[0])
   assert.equal(e.matched[k].n,1)
   near(e.matched[k].mean,x)
  }
 }
})
