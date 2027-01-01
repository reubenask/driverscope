import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {workloadSource,example,readSource} from '../transitions-sources-model.js'
import {evidenceLog,observationCSV} from '../transitions-observe.js'
import {csv,contextTracks,workbench,summarize} from '../transitions-review.js'
import {comparisonCSV} from '../transitions-phases.js'
import {review} from '../transitions-charts.js'
import {readTables,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'

const base=signals()
const parse=data=>{
 const parsed=Papa.parse(data,{header:true,skipEmptyLines:true})
 assert.deepEqual(parsed.errors,[])
 return parsed.data
}
function drive(kind='demo',opts={}){
 const source=workloadSource(base)
 source.choose(kind,opts)
 const session=drivingSession(preset('conflict'),source.signalAt)
 try{
  const request=session.report(session.limit()).events.find(e=>e.type==='request').t
  const t=request+1.125
  session.inputs.push({t,type:'steer',playback:'playing'},{t,type:'fault',arFault:'miss',playback:'playing'})
  const s=session.at(t).state
  const log=evidenceLog()
  const context={segment:s.segment,effective:s.arStyle,extra:'route',behaviour:'normal'}
  const object={id:'car',eventNumber:s.segment+1,icon:'car',x:0,z:16,w:1.8,road:true,car:false,shown:'nothing'}
  const frame={t,context,list:[object]}
  log.submit(frame,s,t,true,4000,true)
  log.report('button',4125)
  log.interrupt()
  log.submit(frame,s,t,false,4300,true)
  log.report('key',4500)
  const actual={...s,distance:session.road.distanceAt(t),objects:log.last.items,frameTime:t,extra:log.last.extra}
  const b={t,steering:'Driver',pedals:'System',monitoring:'Unsure',fallback:'Driver',confidence:0,actual}
  session.beliefs.push({...b,reportedHazard:'Vehicle',reportedAR:'No'},{...b,reportedHazard:'',reportedAR:''})
  return {...session.report(session.limit(),'request'),observations:log.snapshot()}
 }finally{session.dispose()}
}

test('Event and frame CSV keep input, operational state, report origin and separate clocks',()=>{
 const run=drive(),rows=parse(csv(run))
 const [a,b]=rows.filter(r=>r.record==='check-in')
 assert.deepEqual(Object.keys(a).slice(-2),['road','ar_style'])
 assert.deepEqual([a.reported_hazard,a.reported_ar,a.workload_source,a.confidence_pct],['Vehicle','No','demo','0'])
 assert.deepEqual([b.reported_hazard,b.reported_ar],['',''])
 const e=rows.find(r=>r.event==='intervention')
 assert.equal(+e.distance_m,run.beliefs[0].actual.distance)
 assert.deepEqual([e.action,e.section,e.ar_fault,e.partial_at_s],['steer',a.section,'ok',e.time_s])
 assert.equal(rows.find(r=>r.event==='fault').ar_fault,'miss')
 assert.equal(rows.find(r=>r.event==='braking').partial_at_s,e.time_s)
 const reports=rows.filter(r=>r.record==='hazard-report')
 assert.deepEqual(reports.map(r=>[r.action,r.pass,r.elapsed_group_ms]),[['button','1','125'],['key','2','']])
 const frames=parse(observationCSV(run.observations))
 assert.equal(frames.length,4)
 assert.deepEqual(frames.map(r=>[r.world,r.detected,r.shown]),Array(4).fill(['true','false','nothing']))
 assert.deepEqual(frames.filter(r=>r.record==='report').map(r=>[r.submitted_ms,r.input_ms]),[['4000','4125'],['4300','4500']])
})

test('Workbench reopens the exact script, frame evidence, simultaneous check-ins and fault timeline',async()=>{
 const run=drive(),expected=JSON.parse(JSON.stringify(run))
 const tracks=contextTracks(run)
 assert.deepEqual(tracks.map(t=>t.key),['road','arStyle','arFault'])
 assert.deepEqual(tracks[2].spans.map(s=>s.value),['ok','miss'])
 const study=workbench(run),time=run.beliefs[0].t
 run.observations.frames[0].items[0].world=false
 run.inputs[0].type='brake'
 const reopened=await readTables(new File([writeJSON(study)],'journey.json'))
 assert.deepEqual(reopened.warnings,[])
 const copy=reopened.study
 assert.deepEqual(copy.transitions.run,expected)
 const points=copy.annotations.filter(a=>a.type==='point'&&a.start===time)
 assert.equal(points.filter(a=>a.label==='Hazard report').length,2)
 assert.equal(points.filter(a=>a.label==='Control check-in').length,2)
 assert.ok(points.some(a=>a.label.startsWith('AR operation')&&a.notes.includes('steering · Driver')))
 assert.ok(points.every(a=>a.end===null))
 const read=id=>snapshot(prepareSource(copy.sources.find(s=>s.id===id)),time).values
 assert.equal(read('control_reports_0').reported_hazard,'Vehicle')
 assert.equal(read('control_reports_1').reported_hazard,null)
 assert.equal(read('control_reports_0').actual_ar_fault,'miss')
 assert.equal(read('control_roles').lateral_authority,'human')
 assert.equal(read('control_roles').longitudinal_authority,'machine')
})

test('Earlier inspection passes never extend the active drive timeline after a rewind',()=>{
 const run=drive()
 run.observations.reports.push({...run.observations.reports[0],t:run.elapsed+.25})
 const study=workbench(run)
 assert.equal(study.transitions.run.observations.reports.length,3)
 assert.equal(study.annotations.filter(a=>a.label==='Hazard report').length,2)
 assert.ok(study.annotations.every(a=>a.start<=run.elapsed))
 assert.ok(parse(csv(run)).every(r=>+r.time_s<=run.elapsed))
})

test('Hypothetical changes and settings are explicit in both CSV outputs and the study file',()=>{
 const settings={pupil:.15,head:-12,upper:20,lower:0}
 const run=drive('hypothetical',{settings}),study=workbench(run)
 assert.deepEqual(study.transitions.run.workloadSource.settings,settings)
 assert.match(study.transitions.workload,/0.15 mm.*-12%.*20%.*0%/)
 for(const row of parse(csv(run))){
  assert.equal(row.workload_source,'hypothetical')
  assert.equal(row.workload_note,study.transitions.workload)
 }
 const entries=[{kind:'attempt',profile:summarize(run).takeovers[0]}]
 assert.deepEqual(JSON.parse(parse(comparisonCSV(entries,run.workloadSource))[0].workload_note),settings)
})

test('Recorded and live adapters never fork outcomes or export scores through the simulation pathway',()=>{
 for(const kind of ['recorded','live']){
  const run=drive(kind,{data:readSource(example(base,100))})
  assert.throws(()=>workbench(run),/Save scores/)
  assert.throws(()=>csv(run),/Save scores/)
  // A minimal host verifies the restricted path never calls session.fork,
  // binds study downloads or needs browser storage. Frame export is separate.
  delete run.observations
  const ids=new Map()
  const host={querySelector(id){if(!ids.has(id))ids.set(id,{});return ids.get(id)},querySelectorAll(){return []}}
  review(host,run,()=>{},()=>{},{view:{width:5}})
  const html=ids.get('#ct-comparison').innerHTML
  assert.match(html,/Scripted alternatives are unavailable/)
  assert.match(html,/Incomplete takeover/)
  assert.match(html,/Partial control at/)
  assert.match(html,/Before.*During.*After/)
  assert.doesNotMatch(html,/No response|data-watch|ct-phase-csv/)
  assert.doesNotMatch(host.innerHTML,/D01/)
  assert.match(host.innerHTML,/Save scores/)
  for(const key of ['csv','json','bench'])assert.deepEqual(ids.get('#ct-'+key),{hidden:true,disabled:true})
 }
})
