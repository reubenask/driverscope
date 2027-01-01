// Fictional values exercise the recorded contract. No participant files.
import test from 'node:test'
import assert from 'node:assert/strict'
import {signals} from '../transitions-session.js'
import {derive,example,readSource,workloadData,workloadSource} from '../transitions-sources-model.js'
import {makeLiveDrive} from '../wet-dwam-signals.js'
import {body,groups,resources,estimate,fit,completeDrive} from '../wet-dwam-model.js'
const base=signals()
const driver={mode:'manual',steering:'Driver',pedals:'Driver',phase:'driving',modeSince:0}
const file=(length=5)=>{
 const f=example(base,length)
 f.provenance='RECORDED'
 for(const r of f.rows){
  r.allocation='Manual'
  for(const [k,s] of Object.entries(r.conditions))
   Object.assign(s,{fixation:.4,coverage:.8,pupilBins:3,pupil:k==='Manual'?.4:0,visits:1,blinkEnds:0})
 }
 return f
}
function single(f,compact=false){
 for(const row of f.rows){
  if(compact){row.observation=row.conditions.Manual;delete row.conditions}
  else for(const k of ['ACC','LKA','NOP'])row.conditions[k]=null
 }
 return f
}
const reference=()=>({kind:'independent',provenance:'RECORDED',centers:{
 V:[.4,1,0,0],...Object.fromEntries(body.map(k=>[k,groups[k].map(()=>0)]))}})
function source(f,quality){
 const m=workloadSource(base)
 m.choose('recorded',{data:readSource(f),quality})
 return m.signalAt
}
const cleanBody=s=>body.forEach(k=>assert.ok(Number.isFinite(s[k]),k))
test('The shared estimator rejects impossible coverage even when called without the importer',()=>{
 const series=['Manual','ACC','LKA','NOP'].map(mode=>makeLiveDrive(42,'D01',mode))
 const calibration=fit(undefined,series)
 for(const row of series)for(const point of row.series)
  Object.assign(point,{fixation:.005,coverage:.01,pupilBins:5,pupil:.3})
 for(const r of [estimate(series[0],2,calibration),completeDrive(series[0],38,calibration)]){
  assert.equal(r.V,null)
  cleanBody(r)
 }
 // At a declared 500 Hz, 1% represents five valid samples. A low protocol
 // cutoff is a separate question from the mathematical consistency test.
 for(const row of series)row.eyeHz=500
 assert.equal(estimate(series[0],2,calibration).V,0)
 series[1].series[1].fixation=.02
 assert.equal(estimate(series[0],2,calibration).V,null)
})
test('One percent coverage and five bins cannot score V. Raw quality and independent physical regions survive.',()=>{
 const f=file()
 for(const r of f.rows)for(const s of Object.values(r.conditions))s.coverage=.01,s.pupilBins=5
 const at=source(f)
 const value=at(driver,2).score
 assert.equal(value.V,null)
 cleanBody(value)
 assert.equal(value.quality.coverage,.01)
 assert.equal(value.quality.pupilBins,5)
 assert.match(value.quality.reasons.V,/bins/)
 assert.equal(value.quality.eyeSeconds,0)
 assert.equal(value.quality.windowsByRegion.upper,1)
 assert.equal(at.block(driver,0).V,null)
 assert.equal(source(f,{minCoverage:0,minPupilBins:1})(driver,2).score.V,null)
})
test('Inclusive provisional thresholds apply per second and per condition, separate from the formula',()=>{
 const f=file()
 const before=source(f)(driver,2).score
 assert.ok(Math.abs(before.V-.375)<1e-10)
 assert.equal(before.quality.eyeSeconds,2)
 assert.equal(before.quality.usablePupilBins,6)
 const coverage=source(f,{minCoverage:.81})(driver,2).score
 assert.equal(coverage.V,null)
 assert.match(coverage.quality.reasons.V,/coverage/i)
 cleanBody(coverage)
 const bins=source(f,{minPupilBins:4})(driver,2).score
 assert.equal(bins.V,null)
 assert.match(bins.quality.reasons.V,/bins/i)
 f.rows[1].conditions.NOP.coverage=.79
 const excluded=source(f)(driver,2).score
 assert.equal(excluded.V,null)
 assert.match(excluded.quality.reasons.V,/NOP/)
 cleanBody(excluded)
 assert.ok(Math.abs(source(f,{minCoverage:.79})(driver,2).score.V-.375)<1e-10)
 for(const q of [{minCoverage:-.01},{minCoverage:1.01},{minCoverage:null},{minPupilBins:1.1},{minPupilBins:0},{minPupilBins:6}])assert.throws(()=>source(f,q))
})
test('Missing, inconsistent and absent eye data preserve missingness and regional measurements',()=>{
 for(const bad of [{coverage:null},{pupilBins:null},{pupil:null},{pupilBins:0},{pupilBins:0,pupil:null},{coverage:0},{fixation:.95}]){
  const f=file()
  Object.assign(f.rows[1].conditions.Manual,bad)
  const value=source(f)(driver,2).score
  assert.equal(value.V,null)
  assert.equal(value.quality.coverage,'coverage' in bad?bad.coverage:.8)
  assert.equal(value.quality.pupilBins,'pupilBins' in bad?bad.pupilBins:3)
  assert.ok(value.quality.reasons.V)
  cleanBody(value)
 }
 const f=file(7)
 f.rows.splice(1,2)
 const at=source(f)
 assert.equal(at(driver,2).score.observed,null)
 assert.match(at(driver,2).score.quality.reasons.V,/missing/i)
 assert.equal(at(driver,4).score.V,null)
 assert.ok(Math.abs(at(driver,5).score.V-.375)<1e-10)
})
test('A lone observed condition is visible without calibration or manufactured comparisons',()=>{
 for(const compact of [false,true]){
  const f=single(file(),compact)
  delete f.scales
  const at=source(f)
  assert.equal(at.info().scales,null)
  assert.equal(at.info().reference,null)
  const s=at(driver,2).score
  assert.equal(s.observed.pupil,.4)
  assert.ok(Number.isFinite(s.observed.motion.lower[0]))
  assert.equal(s.quality.allocation,'Manual')
  assert.equal(s.quality.eyeSeconds,2)
  assert.equal(s.reference,null)
  for(const k of resources)assert.equal(s[k],null)
 }
})
test('Independent reference is frozen, scores change with observations, matched fields remain unavailable',()=>{
 const f=single(file(4),true)
 f.reference=reference()
 f.rows[2].observation.pupil=f.rows[3].observation.pupil=.8
 const at=source(f)
 f.reference.centers.V[2]=20;f.scales.V[2]=2
 const s=at(driver,2).score
 assert.ok(Math.abs(s.reference.V-.5)<1e-12)
 assert.ok(Math.abs(at(driver,4).score.reference.V-.75)<1e-12)
 const head=[0,1,2].map(j=>Math.log1p((f.rows[0].observation.motion.head[j]+f.rows[1].observation.motion.head[j])/2)/f.scales.head[j])
 assert.ok(Math.abs(s.reference.head-head.reduce((a,b)=>a+b)/3)<1e-12)
 assert.equal(s.V,null)
 assert.equal(at.info().reference.centers.V[2],0)
 assert.equal(at.info().scales.V[2],.2)
 const other=single(file())
 other.reference=reference()
 other.reference.provenance='SIMULATED'
 assert.throws(()=>source(other))
 other.reference=reference();other.reference.centers.head=[0]
 assert.throws(()=>source(other))
})
test('Measured streams cannot switch to synthetic controls, collapse higher modes or bridge a conflict',()=>{
 const f=single(file(),true)
 f.reference=reference()
 f.rows[1].allocation='LKA'
 f.rows[3].allocation=null
 const at=source(f)
 for(const t of [2,3,4]){
  const s=at(driver,t).score
  assert.equal(s.observed.pupil,.4)
  assert.equal(s.reference.V,null)
  assert.match(s.quality.reasons.V,/allocation/i)
 }
 const matched=file()
 for(const r of matched.rows)r.allocation='NOP'
 const logged=source(matched)
 const active={...driver,steering:'System',pedals:'System'}
 assert.ok(Number.isFinite(logged({...active,mode:'combined'},2).score.V))
 for(const mode of ['conditional','automated','future']){
  const s=logged({...active,mode},2).score
  assert.equal(s.V,null)
  assert.match(s.quality.reasons.V,/unsupported/i)
  assert.ok(s.observed)
 }
})
test('Live one-condition inputs use only completed observations. Score export includes a de-identified audit.',()=>{
 const f=single(file(),true)
 f.reference=reference()
 f.rows[0].observation.owner='private field'
 f.rows[1].observation.pupilBins=2
 const data=workloadData(f),m=workloadSource(base)
 m.choose('live',{data})
 data.append(f.rows[0],1)
 assert.equal(m.signalAt(driver,2).score.observed,null)
 data.append(f.rows[1],2)
 const s=m.signalAt(driver,2).score
 assert.equal(s.reference.V,null)
 assert.ok(Number.isFinite(s.reference.lower))
 assert.equal(m.signalAt.info().provenance,'LIVE')
 const out=derive(m.signalAt.info(),[{...s,t:2,owner:'private field'}])
 assert.equal(out.audit[0].quality.pupilBins,2)
 assert.match(out.audit[0].quality.reasons.V,/bins/)
 assert.equal(out.audit[0].observed.coverage,.8)
 assert.equal(out.source.quality.minCoverage,.8)
 assert.equal(out.source.quality.minPupilBins,3)
 assert.equal(out.audit[0].reference.lower,s.reference.lower)
 assert.doesNotMatch(JSON.stringify(out),/private field/)
})
test('Default thresholds preserve all 38 seconds of the four-condition example without contaminating matched scores',()=>{
 const f=example(base,38)
 const at=source(f)
 for(const steering of ['Driver','System'])for(const pedals of ['Driver','System']){
  const state={...driver,steering,pedals}
  // At the end the homepage template restarts, while a file still has its 38th observation.
  for(let t=1;t<38;t++){
   const actual=at(state,t).score,expected=base(state,t).score
   for(const key of resources)assert.equal(actual[key],expected[key])
  }
  const last=at.block(state,36),expected=base.block(state,36)
  for(const key of resources)assert.equal(last[key],expected[key])
 }
})
test('Sampling grid and visual gates remain independent of missing motion and of an external center',()=>{
 const f=file()
 f.reference=reference()
 f.eyeHz=20
 for(const r of f.rows){
  const s=r.conditions.Manual
  Object.assign(s,{coverage:.2,pupilBins:5,fixation:.1})
  s.motion.head[1]=null
 }
 const bad=source(f,{minCoverage:.2})(driver,2).score
 assert.match(bad.quality.eyeIssue,/bins/)
 assert.equal(bad.reference.V,null)
 assert.equal(bad.head,null)
 assert.equal(bad.reference.head,null)
 assert.ok(Number.isFinite(bad.upper))
 f.eyeHz=25
 const ok=source(f,{minCoverage:.2})(driver,2).score
 assert.ok(Number.isFinite(ok.reference.V))
 assert.ok(Number.isFinite(ok.V))
 assert.equal(ok.head,null)
 assert.equal(ok.quality.windowsByRegion.head,0)
 assert.equal(ok.quality.windowsByRegion.upper,1)
 f.eyeHz=0
 assert.throws(()=>source(f))
})
