import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {signals,drivingSession,preset} from '../transitions-session.js'
import {summarize,csv,workbench} from '../transitions-review.js'
import {readTables,writeJSON,writeExcel,validateStudy} from '../wet-io.js'
import {prepareSource} from '../wet-time.js'
import {report} from '../wet-report.js'

const axes=['steering','pedals','monitoring','fallback']
const expected={steering:'System',pedals:'System',monitoring:'System',fallback:'Driver'}
const input={t:35,steering:'Driver',pedals:'Unsure',monitoring:'System',fallback:'Driver',confidence:90}
const d=drivingSession(preset('journey'),signals())
d.inputs.push({type:'accept',t:34,offerAt:32})
const actual=d.at(35).state
const run=d.report(36)
const read=beliefs=>summarize({...run,beliefs}).beliefs

test('A confident steering error and unsure pedals both count at the same 35 s check-in',()=>{
 for(const k of axes)assert.equal(actual[k],expected[k])
 const b=read([{...input,actual}])
 assert.equal(b.axes.steering.different,1)
 assert.equal(b.axes.pedals.unsure,1)
 assert.equal(b.different,1)
 assert.equal(b.unsure,1)
 assert.equal(b.mixed,1)
 assert.equal(b.matched,0)
 assert.equal(b.unknown,0)
 assert.equal(b.highConfidenceWrong,1)
 assert.equal(b.n,1)
})

test('All 256 four-role patterns have exhaustive per-role counts and overlapping error flags',()=>{
 // Independent combinatorial oracle. Each role has four outcomes. Avoiding a
 // category leaves three choices per role, so 4^4 - 3^4 rows include it.
 const rows=[]
 const values=k=>[expected[k],expected[k]==='System'?'Driver':'System','Unsure',null]
 for(const steering of values('steering'))for(const pedals of values('pedals'))
  for(const monitoring of values('monitoring'))for(const fallback of values('fallback'))
   rows.push({t:35,steering,pedals,monitoring,fallback,actual})
 const b=read(rows)
 assert.equal(b.n,256)
 assert.equal(b.matched,1)
 assert.equal(b.different,175)
 assert.equal(b.unsure,175)
 assert.equal(b.unknown,175)
 assert.equal(b.mixed,210)
 assert.equal(b.highConfidenceWrong,0)
 for(const k of axes)for(const category of ['matched','different','unsure','unknown'])
  assert.equal(b.axes[k][category],64)
})

test('Confidence is optional and check-in level. Unsure alone never becomes an error',()=>{
 const right={t:35,...expected,actual}
 const confidence=[null,0,79,80,100]
 const b=read([...confidence.map(v=>({...input,actual,confidence:v})),
  {...right,confidence:100,monitoring:'Unsure'},{...right,confidence:90,actual:{...actual,steering:null}},
  {...right,confidence:100}])
 assert.equal(b.highConfidenceWrong,2)
 assert.equal(b.highConfidenceCutoff,80)
 assert.equal(b.wrongWithConfidence,4)
 assert.equal(b.different,5)
 assert.equal(b.unsure,6)
 assert.equal(b.unknown,1)
 assert.equal(b.matched,1)
 assert.equal(b.confidenceN,7)
})

test('Independent flags and denominators survive event CSV, study JSON and Excel round trips',async()=>{
 const snapshot={...run,beliefs:[{...input,actual}]}
 const row=Papa.parse(csv(snapshot),{header:true,skipEmptyLines:true}).data.find(r=>r.record==='check-in')
 assert.equal(row.any_incorrect,'true')
 assert.equal(row.any_unsure,'true')
 assert.equal(row.any_unknown,'false')
 assert.equal(row.all_correct,'false')
 assert.equal(row.mixed_report,'true')
 assert.equal(row.high_confidence_incorrect,'true')
 const study=validateStudy(workbench(snapshot))
 const data=await writeExcel(study,report(study,study.sources.map(prepareSource)))
 for(const file of [new File([writeJSON(study)],'check.json'),new File([data],'check.xlsx')]){
  const {study:copy}=await readTables(file)
  const b=copy.transitions.summary.beliefs
  assert.deepEqual([b.n,b.different,b.unsure,b.mixed,b.highConfidenceWrong],[1,1,1,1,1])
  assert.equal(copy.transitions.run.beliefs[0].pedals,'Unsure')
 }
})
