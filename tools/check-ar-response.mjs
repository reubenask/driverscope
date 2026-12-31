import assert from 'node:assert/strict'
import {newCapture,observeFrame,nextPaint,reportInput,logEvent,responseStats,freezeExperiment} from '../ar-response.js'
import {matchedPlan} from '../ar-matched.js'
import {fresh} from '../ar-drive.js'
import {makeRecipe,recipeID} from '../ar-recipe.js'
import {runRows,toCSV} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'
import {clockStudy} from '../ar-clock-study.js'
import {readTables,validateStudy,writeJSON} from '../wet-io.js'
import {prepareSource} from '../wet-time.js'
import {relayExample} from '../ar-policy-panel.js'

const create=()=>{
 const run={id:'SYNTH',participant:'SYNTH',session:'S0',condition:'T',started:'2026-01-01T00:00:00Z',recipe:makeRecipe({...fresh(),opt:{target:'lead'}},[]),
  assignment:null,finished:true,reason:'complete',shownTime:60,elapsed:60,phase:'end',stops:[],capture:newCapture(),synthetic:true}
 run.manifest=freezeExperiment(run,{active:true,workload:true},{viewport:[1440,900]},{build:'test'})
 return run
}
const run=create(),c=run.capture
run.recipe.items.lead.road=false
assert.ok(run.manifest.recipe.items.lead.road)
assert.throws(()=>{run.manifest.recipe.items.lead.road=false})
run.recipe.items.lead.road=true
const frame=(r,t,ms,actor,delta=16)=>observeFrame(r.capture,r.manifest.task,{list:actor?[{id:'lead',icon:'car',road:true,x:0,z:22,w:2,shown:'nothing'}]:[],t},true,{raf:ms-3,submitted:ms,delta,focused:true})
frame(run,1.9,1900,false)
reportInput(c,1950,'F')
nextPaint(c,2110)
frame(run,2,2113,true,210)
reportInput(c,2463,'button')
reportInput(c,2600,'F')
reportInput(c,4113,'F')
logEvent(c,'blur',4400)
logEvent(c,'resize',4440)
logEvent(c,'end',62000)
c.workload=0
assert.equal(c.frames[0][4],2110)
assert.equal(c.frames[1][6],110)
assert.equal(c.lateIntervals,1)
assert.deepEqual(responseStats(run),{status:'reported',rt_ms:350,unmatched:2,false_inputs:null,repeats:1,workload:0,flags:['focus loss','display resized','motion clamped']})
assert.match(toCSV(runRows(run)),/active_rt_ms/)
const scenario=(end,complete=true)=>{
 const r=create()
 frame(r,2,2000,true)
 logEvent(r.capture,complete?'freeze':'interrupted',end)
 r.finished=complete
 return r
}
assert.equal(responseStats(scenario(3999)).status,'censored')
assert.equal(responseStats(scenario(4000)).status,'missed')
assert.equal(responseStats(scenario(3000,false)).status,'censored')
const partial=create();partial.finished=false
assert.equal(responseStats(partial).status,'incomplete')
const catchRun=create()
catchRun.recipe.items.lead.road=false
catchRun.manifest=freezeExperiment(catchRun,{active:true,workload:false},{},{build:'test'})
frame(catchRun,3,3000,false)
reportInput(catchRun.capture,3010,'F')
assert.equal(responseStats(catchRun).status,'no eligible onset')
assert.equal(responseStats(catchRun).false_inputs,1)
const missing=create()
observeFrame(missing.capture,missing.manifest.task,{t:1,list:[{id:'lead',road:true,site:true}]},true,{raf:997,submitted:1000,delta:50,focused:true})
assert.equal(responseStats(missing).status,'unknown exposure')
assert.equal(responseStats({}),null)
console.log('PASS frozen manifest, first submitted frame, 350 ms hit, exact 2 s boundary, early/late/repeat, unfinished, unknown, focus, clamp and zero effort')
for(const seed of [1,171,83759]){
 const counts=new Map(),pairs=new Set(),orders=new Set()
 for(let slot=1;slot<=18;slot++){
  const all=matchedPlan(seed,slot)
  assert.deepEqual(all,matchedPlan(seed,slot))
  const series=all.slice(0,3)
  assert.equal(new Set(series.map(r=>r.caseId)).size,3)
  orders.add(series.map(q=>q.condition).join('/'))
  for(const [i,q] of series.entries()){
   const k=q.caseId+'-'+q.condition
   counts.set(k,(counts.get(k)??0)+1)
   if(i)pairs.add(series[i-1].code+'-'+q.code)
  }
  for(const q of all){
   assert.equal(q.id,recipeID(q.recipe))
   const rows=runRows({recipe:q.recipe,stops:[{t:q.recipe.stops[0],said:[]}]})
   if(q.stratum==='comparison'){
    assert.equal(rows.length,2)
    assert.ok(rows.every(r=>r.exposure_eligible==='yes'))
    assert.deepEqual(rows.map(r=>r.shown_as),{NO_AR:['nothing','nothing'],ONE_MARK:['marker','line'],PRIORITY:['marker','nothing']}[q.code])
   }else if(q.stratum==='occluded')assert.equal(rows.find(r=>r.item==='queue').centre_blocked,'yes')
   else assert.ok(rows.some(r=>r.display_false_alarm==='yes'))
  }
 }
 assert.equal(pairs.size,6);assert.equal(orders.size,6)
 assert.equal(counts.size,9);assert.ok([...counts.values()].every(n=>n===6))
}
console.log('PASS all 6 orders and 6 ordered pairs, 18-slot clip balance, two exposure-eligible objects, three distinct cue designs, occlusion and false-control strata')
const r={...create(),recipe:relayExample(),stops:[{t:15,shownTime:15,said:[]},{t:17,shownTime:17,said:[]}],elapsed:30,shownTime:30}
r.manifest=freezeExperiment(r,{active:true,workload:true},{},{build:'test'})
for(const original of [run,r]){
 const study=arWorkbench(original)
 const text=writeJSON(validateStudy(study))
 const {study:opened}=await readTables(new File([text],'ar.json'))
 assert.deepEqual(JSON.parse(text),opened)
 assert.deepEqual(opened.ar.experiment.recipe,original.recipe)
 for(const s of opened.sources)assert.deepEqual(prepareSource(s).quality.errors,[])
 if(original===r){
  assert.ok(opened.ar.policyDecisions.some(q=>q.source==='external'))
  assert.ok(opened.ar.probeEvidence.some(q=>q.centre_blocked==='yes'&&q.car_noticed==='no'))
  assert.equal(opened.sources.find(s=>s.id==='ar_exposure').rows.length,2)
 }else{
  assert.equal(opened.ar.taskResult.rt_ms,350)
  assert.equal(opened.annotations.filter(q=>q.label.startsWith('Report')).length,4)
 }
}
console.log('PASS Workbench JSON round trip, response clocks, connected decision traces, obstruction evidence and sparse pause metrics')
const clock=clockStudy(run)
const wb=validateStudy(clock),device=prepareSource(wb.sources[0])
assert.deepEqual(device.quality.errors,[])
assert.deepEqual(device.times,[1.9,2.113])
assert.deepEqual(device.until,device.times)
assert.equal(wb.ar.hardwareAlignment,'UNKNOWN')
assert.equal(wb.annotations.find(a=>a.label==='Report · hit').start,2.463)
assert.throws(()=>clockStudy({}))
console.log('PASS continuous browser clock, no hold or interpolation between frames, absent clock rejected')
