import {test} from 'node:test'
import assert from 'node:assert/strict'
import {drivingSession,preset,presets,signals} from '../transitions-session.js'
import {scenes} from '../transitions-road.js'
import {csv,summarize,workbench} from '../transitions-review.js'
import {validateStudy,writeJSON,writeExcel,readTables} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'
import {compare} from '../wet-compare.js'
import {bounds,report} from '../wet-report.js'

const signalAt=signals()
const close=(v,w)=>assert.ok(Math.abs(v-w)<1e-8,v+' differs from '+w)
function drive(key='planned',inputs=[],end){
 const d=drivingSession(preset(key),signalAt)
 try{
  d.inputs.push(...inputs)
  return d.report(end??d.limit())
 }finally{d.dispose()}
}
const manual=t=>({t,mode:'manual'})
async function read(run){
 const original=structuredClone(run)
 const study=workbench(run),json=writeJSON(validateStudy(study))
 assert.deepEqual(original,run)
 assert.equal(JSON.stringify(workbench(run)),json)
 const {study:s,warnings}=await readTables(new File([json],'transitions.json'))
 assert.deepEqual(warnings,[])
 assert.deepEqual(s,JSON.parse(json))
 assert.deepEqual(s.transitions.run,JSON.parse(JSON.stringify(run)))
 assert.deepEqual(s.transitions.summary,JSON.parse(JSON.stringify(summarize(run))))
 const prepared=s.sources.map(prepareSource)
 for(const p of prepared){
  assert.equal(p.source.provenance,'SIMULATED')
  assert.deepEqual(p.quality.errors,[])
  assert.equal(p.quality.duplicates+p.quality.missingTimes+p.quality.outOfOrder+(p.quality.gaps??0),0)
  assert.ok(!p.series.some(c=>['human_steer','applied_brake','gaze_x','tlx_mental'].includes(c.key)))
 }
 assert.doesNotThrow(()=>compare(s,prepared))
 assert.doesNotThrow(()=>report(s,prepared))
 return {study:s,prepared,at:(id,t)=>snapshot(prepared.find(p=>p.source.id===id),t).values}
}
test('Every shared preset reopens in Workbench with intact plan, timeline, simulated provenance and exportable report',async()=>{
 for(const key of Object.keys(presets)){
  const run=drive(key)
  const {study,prepared}=await read(run)
  close(bounds(prepared).end,run.elapsed)
  close(Object.values(summarize(run).durations).reduce((a,b)=>a+b,0),run.elapsed)
  close(Object.values(summarize(run).phases).reduce((a,b)=>a+b,0),run.elapsed)
  for(const c of study.conditions){
   if(/conditional|automated|stopped|braking/i.test(c.label))assert.equal(c.mode,'unknown')
  }
  assert.equal(study.annotations.filter(a=>a.type==='point').length,run.events.length)
 }
})
test('Fractional takeover changes the actual strip immediately and preserves monitoring versus fallback',async()=>{
 const run=drive('planned',[manual(16.325)])
 const s=summarize(run)
 close(s.durations.conditional,6.325)
 close(s.durations.manual,18.675)
 close(s.phases.request,1.325)
 assert.equal(s.windows[1].latency,1.325)
 assert.equal(s.windows[1].trigger,'response')
 assert.equal(s.windows[1].source,'driver')
 const {at,study}=await read(run)
 const state=t=>at('control_roles',t)
 assert.equal(state(5).monitoring,'Driver')
 assert.equal(state(10).monitoring,'System')
 assert.equal(state(15).phase,'request')
 assert.equal(state(16.324).fallback,'Driver')
 assert.equal(state(16.324).lateral_authority,'machine')
 assert.equal(state(16.325).lateral_authority,'human')
 assert.equal(state(16.325).longitudinal_authority,'human')
 assert.equal(state(16.325).mode,'manual')
 assert.equal(state(30).mode,null)
 assert.equal(at('control_samples',14).signal_proxy,'NOP')
 assert.equal(state(14).mode,'conditional')
 assert.equal(at('control_samples',15).pwr_head,null)
 assert.equal(at('control_samples',17).visual_workload,null)
 assert.deepEqual(study.conditions.map(c=>c.mode),['manual','combined','unknown','unknown','manual'])
})
test('Self-reports stay sparse. Missing, unsure, low confidence and contradictory answers remain distinct',async()=>{
 const run=drive()
 const actual={steering:'System',pedals:'System',monitoring:'System',fallback:'Driver'}
 const b={t:15,...actual,confidence:0,actual}
 run.beliefs=[b,{...b,confidence:80,steering:'Unsure'}, {...b,t:15.25,confidence:null,fallback:'System'},
  {...b,t:16,confidence:null,actual:{...actual,steering:null}}]
 const {beliefs}=summarize(run)
 assert.deepEqual([beliefs.n,beliefs.matched,beliefs.unsure,beliefs.different,beliefs.unknown],[4,1,1,1,1])
 assert.equal(beliefs.axes.fallback.different,1)
 assert.equal(beliefs.confidence,40)
 assert.equal(beliefs.confidenceN,2)
 const {at}=await read(run)
 assert.equal(at('control_reports_0',15).confidence,0)
 assert.equal(at('control_reports_1',15).believed_steering,'Unsure')
 assert.equal(at('control_reports_0',15.1).believed_steering,null)
 assert.equal(at('control_reports_0',15.25).actual_fallback,'Driver')
 assert.equal(at('control_reports_0',15.25).believed_fallback,'System')
})
test('Matched half-open windows preserve zero, reject held PWR repeats, and flag truncated drives',()=>{
 const run=drive()
 run.samples=run.samples.map(s=>({...s,V:s.t===11?null:s.t,head:s.t,upper:null,lower:0,motionEnd:2*Math.floor(s.t/2)}))
 const {windows:[w]}=summarize(run)
 assert.equal(w.t,15)
 assert.equal(w.complete,true)
 assert.deepEqual(w.before.V,{n:4,mean:(10+12+13+14)/4})
 assert.deepEqual(w.after.V,{n:5,mean:17})
 assert.deepEqual(w.before.head,{n:3,mean:12})
 assert.deepEqual(w.after.head,{n:2,mean:17})
 assert.deepEqual(w.after.upper,{n:0,mean:null})
 assert.deepEqual(w.after.lower,{n:2,mean:0})
 assert.equal(summarize(drive('planned',[],16)).windows[0].complete,false)
})
test('CSV is safe to open, contains event and observation rows, and keeps exact request and response times',async()=>{
 const run=drive('planned',[manual(21.1)])
 const actual={steering:'Driver',pedals:'Driver',monitoring:'Driver',fallback:'Driver'}
 run.beliefs=[{t:21.2,actual,...actual,confidence:0}]
 run.events[0].detail='=sum(1,2) "example"\nnext'
 const {tables:[table],warnings}=await readTables(new File([csv(run)],'review.csv'))
 assert.deepEqual(warnings,[])
 const [keys,...rows]=table.rows
 const data=rows.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]])))
 assert.equal(data.length,run.events.length+run.samples.length+run.beliefs.length)
 assert.equal(data[0].detail,"'"+run.events[0].detail)
 assert.equal(data.find(r=>r.record==='check-in').confidence_pct,'0')
 const late=data.find(r=>r.event==='takeover')
 assert.deepEqual([late.trigger,late.latency_s,late.time_s,late.missed_deadline],['late','6.1','21.1','true'])
 assert.equal(data.find(r=>r.event==='request').deadline_s,'21')
 assert.equal(data.find(r=>r.record==='sample'&&r.time_s==='0').vwi,'')
 assert.equal(data.find(r=>r.record==='sample'&&r.time_s==='15').fresh_motion,'0')
})
test('No false hold across final sub-period changes, no unearned duration, no non-finite timestamps',async()=>{
 const start=drive('planned',[],0)
 const {study}=await read(start)
 assert.equal(study.conditions.length,0)
 assert.equal(summarize(start).beliefs.confidence,null)
 const r=drive('planned',[manual(16.325)],16.34)
 const {at,prepared}=await read(r)
 close(bounds(prepared).end,r.elapsed)
 assert.equal(at('control_last',16.34).end_mode,'manual')
 assert.equal(at('control_roles',16.326).mode,null)
 assert.equal(at('control_roles',16.324).mode,'conditional')
 assert.throws(()=>workbench({...r,elapsed:NaN}),/duration/)
 assert.throws(()=>workbench({...r,beliefs:[{t:99}]}),/times/)
 assert.throws(()=>workbench({...r,beliefs:[{t:1,confidence:105}]}),/Confidence/)
 assert.throws(()=>workbench({...r,samples:[...r.samples,r.samples.at(-1)]}),/times/)
 assert.throws(()=>workbench({...r,samples:[{t:0,motionEnd:4}]}),/Motion windows/)
})
test('The existing Excel exporter preserves the simulation snapshot, fractional control change and findings',async()=>{
 const {study,prepared}=await read(drive('planned',[manual(16.325)]))
 const data=await writeExcel(study,report(study,prepared))
 const {study:reopened}=await readTables(new File([data],'control.xlsx'))
 assert.deepEqual(reopened,study)
})
test('Every gallery scene can reopen as a synchronized simulation study',async()=>{
 assert.equal(scenes.length,78)
 for(const {id,weather,light} of scenes){
  const plan=preset()
  plan.clips=[{id,weather}]
  plan.light=light
  const d=drivingSession(plan,signalAt)
  try{
   const {study}=await read(d.report(d.limit()))
   assert.equal(study.transitions.run.samples[0].scene,id)
  }finally{d.dispose()}
 }
})
