import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {fresh} from '../ar-drive.js'
import {makeRecipe} from '../ar-recipe.js'
import {studyDrive} from '../ar-schedule.js'
import {runRows,toCSV} from '../ar-study.js'
import {cueRows,cueRecall} from '../ar-cue-recall.js'

const sample=(setup,stops)=>({
 id:'abc',participant:'P01',session:'S01',condition:'C1',started:'',finished:true,synthetic:true,
 recipe:makeRecipe(setup,stops.map(stop=>stop.t)),stops
})
const answer=(t,kind,x)=>({t,said:kind?[{kind,x,noticed:'Unsure'}]:[]})
const all=cueRecall,mixed=run=>cueRecall(run,{mixedOnly:true})
const count=(total,recalled=0,located=0)=>({total,recalled,located})

// Two eligible marked users, one unmarked user, one missed detection, and
// one phantom. Only one pause permits a comparison within the same scene.
const setup=fresh()
setup.items.motorbike.driver=false
setup.items.person.car=setup.items.person.driver=false
setup.items.ambulance.road=false
const run=sample(setup,[answer(9,'car',.5),answer(26,'bike',.67),answer(39,'person',.67),answer(54,'siren',.09)])
const before=structuredClone(run)
assert.deepEqual(all(run),{
 withCue:count(2,2,2),marker:count(2,2,2),line:count(0),none:count(2,1,1),
 pauses:4,mixedPauses:1,selectedPauses:4,wrongLocks:0,delayed:0,stale:0,extraReports:1,falseCues:1,excluded:1
})
assert.deepEqual(mixed(run),{
 withCue:count(1,1,1),marker:count(1,1,1),line:count(0),none:count(1),
 pauses:4,mixedPauses:1,selectedPauses:1,wrongLocks:0,delayed:0,stale:0,extraReports:0,falseCues:0,excluded:0
})
const csv=toCSV(cueRows(run,{mixedOnly:true}))
assert.equal(csv,toCSV(cueRows(run,{mixedOnly:true})))
const file=Papa.parse(csv,{header:true,skipEmptyLines:true})
assert.deepEqual(file.errors,[])
assert.deepEqual(file.data.map(r=>[r.item,r.included,r.exclusion]),[
 ['lead','no','not_mixed'],['cyclist','yes',''],['motorbike','yes',''],
 ['person','no','not_mixed'],['ambulance','no','false_detection']
])
assert.ok(file.data.every(r=>r.run_id==='abc'&&r.selection==='mixed'&&r.world_source==='SIMULATED'&&r.answer_source==='SIMULATED'))
assert.equal(cueRows({...run,synthetic:false})[0].answer_source,'Browser response')
assert.deepEqual(run,before)
console.log('PASS cue identity, same-pause denominators, false detections, deterministic CSV and source provenance')

// Expect distinct displayed marker and line, even though both road users
// have the same display permission. A direction error still permits recall.
const two=sample(fresh(),[{t:26,said:[{kind:'bike',x:.33},{kind:'moto',x:.33}]}])
assert.deepEqual(all(two).marker,count(1,1,0))
assert.deepEqual(all(two).line,count(1,1,1))
assert.deepEqual(all(two).withCue,count(2,2,1))
assert.equal(mixed(two).selectedPauses,0)
assert.deepEqual(mixed(two).withCue,count(0))
for(const config of [{style:'none'},{opt:{threshold:96}}]){
 const hidden=sample({...fresh(),...config},two.stops)
 assert.deepEqual(all(hidden).none,count(2,2,1))
 assert.ok(cueRows(hidden).every(r=>r.cue_planned==='yes'&&r.cue_group==='none'))
}
const outside=sample({...fresh(),opt:{field:'outside'}},two.stops)
assert.deepEqual(all(outside).line,count(2,2,1))
assert.deepEqual(all(outside).marker,count(0))
const wrong=sample({...fresh(),opt:{fault:'wrong'}},two.stops)
assert.equal(all(wrong).wrongLocks,1)
const wrongRow=cueRows(wrong).find(r=>r.wrong_lock==='yes')
assert.deepEqual([wrongRow.item,wrongRow.locked_to,wrongRow.cue_group],['cyclist','motorbike','marker'])
const delayed=sample({...fresh(),opt:{latency:1000}},[answer(17.5)])
assert.equal(all(delayed).delayed,3)
assert.equal(all(delayed).stale,1)
assert.equal(all(delayed).falseCues,0)
assert.deepEqual(all(delayed).withCue,count(1))
assert.equal(cueRows(delayed).find(r=>r.cue_after_exit==='yes').exclusion,'cue_after_exit')
// The submitted frame takes precedence over the planned question time.
// At 22.5 s a bike is present but still waiting for its delayed cue.
const onset=sample({...fresh(),opt:{latency:1000}},[{...answer(21.9,'bike',.67),shownTime:22.5}])
assert.deepEqual(mixed(onset).line,count(1))
assert.deepEqual(mixed(onset).none,count(1,1,1))
const waiting=cueRows(onset).find(r=>r.item==='cyclist')
assert.deepEqual([waiting.stop_time_s,waiting.frame_s,waiting.cue_planned,waiting.cue_group],[21.9,22.5,'yes','none'])
console.log('PASS marker and line counts, directional agreement, threshold, field fallback, wrong locks, stale cues and latency')

// Exclude a sign even when the sign is designated as the researcher target.
const sign=fresh()
sign.opt={target:'limit'}
sign.items.motorbike.driver=false
const signRun=sample(sign,[answer(18,'limit',.67)])
assert.equal(cueRows(signRun).find(r=>r.role==='target').exclusion,'sign')
assert.equal(all(signRun).mixedPauses,0)
assert.deepEqual(all(signRun).none,count(1))
const noRoad=sample(fresh(),[answer(1),answer(1.5,'other',.5)])
assert.deepEqual(cueRows(noRoad).map(r=>r.exclusion),['empty_scene','unmatched_report'])
assert.deepEqual(all(noRoad).withCue,count(0))
assert.deepEqual(all(noRoad).none,count(0))
const partial={...run,finished:false,stops:run.stops.slice(0,2)}
assert.equal(all(partial).pauses,2)
assert.equal(all(partial).withCue.total+all(partial).none.total,3)
const blank={...partial,stops:[]}
assert.equal(cueRows(blank)[0].exclusion,'no_submitted_pause')
assert.equal(all(blank).selectedPauses,0)
const missingPosition=sample(fresh(),[answer(9,'car',null)])
assert.deepEqual(all(missingPosition).withCue,count(1,1,0))
assert.equal(cueRows(missingPosition)[0].zone_match,'')
assert.equal(cueRows(missingPosition)[0].reported_place,'')
for(const x of [undefined,null,'0.5',NaN,-0.1,1.3]){
 const rows=runRows(sample(fresh(),[answer(9,'car',x)]))
 assert.deepEqual([rows[0].kind_match,rows[0].zone_match,rows[0].reported_place],['yes','',''])
 assert.equal(rows[0].answer_source,'SIMULATED')
}
const duplicate=sample(fresh(),[{t:9,said:[{kind:'car',x:.5},{kind:'car',x:.5}]}])
assert.deepEqual(all(duplicate).withCue,count(1,1,1))
assert.equal(all(duplicate).extraReports,1)
console.log('PASS sign exclusion, empty scenes, unmatched or duplicate reports, interrupted runs and unavailable directions')

for(const variant of [1,2,3,4])for(const style of ['none','line','quiet','all']){
 const q=studyDrive(variant)
 const run=sample({...fresh(),items:q.items,opt:{variant,target:q.target},style},q.stops.map(t=>answer(t)))
 const counts=all(run),off=style==='none'
 assert.equal(counts.mixedPauses,off?0:1)
 assert.equal(counts.falseCues,off?0:1)
 assert.equal(counts.withCue.total,off?0:1)
 assert.equal(counts.none.total,off?3:2)
 assert.equal(counts.line.total,Number(style==='line'))
 assert.equal(counts.marker.total,Number(style==='quiet'||style==='all'))
 assert.equal(mixed(run).none.total,off?0:1)
}
console.log('PASS four study drives × four display conditions, including no eligible mixed comparison')
