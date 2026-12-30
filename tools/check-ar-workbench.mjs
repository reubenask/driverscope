import assert from 'node:assert/strict'
import {fresh} from '../ar-drive.js'
import {makeRecipe,recipeID} from '../ar-recipe.js'
import {arWorkbench} from '../ar-workbench.js'
import {readTables,validateStudy,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot,windows} from '../wet-time.js'
import {identityOf} from '../wet-dictionary.js'

const setup=fresh()
setup.opt={authority:'accepted',latency:250,confidence:83}
setup.items.person={road:true,car:false,driver:false}
const run={participant:'007',session:'S01',condition:'SMOKE',id:'SYNTHETIC_01',started:'2026-03-05T12:00:00Z',
 finished:true,reason:'complete',phase:'end',elapsed:60,shownTime:60,
 assignment:{seed:3,slot:2,period:1},recipe:makeRecipe(setup,[26,39]),
 stops:[{t:26,shownTime:26,steering:'Driver',pedals:'Unsure',missed:'No',missedSure:0,
  said:[{kind:'bike',x:.65,noticed:'Yes'},{kind:'moto',x:.2,noticed:'Unsure'}],
  firstMs:370,beliefMs:1203,totalMs:1992,action:'Keep going',seconds:2},
  {t:39,shownTime:39,missed:'Unsure',said:[],missedSure:null,firstMs:890,beliefMs:1000,totalMs:1890}]}
async function ingest(r){
 const original=structuredClone(r),study=arWorkbench(r),json=writeJSON(validateStudy(study))
 assert.deepEqual(original,r)
 assert.equal(JSON.stringify(arWorkbench(r)),json)
 const file=new File([json],'ar-smoke.json',{type:'application/json'})
 const {study:reopened,warnings}=await readTables(file)
 assert.deepEqual(warnings,[])
 assert.deepEqual(JSON.parse(json),reopened)
 const prepared=reopened.sources.map(prepareSource)
 for(const p of prepared){
  assert.deepEqual(identityOf(p.source),{participant:'007',session:'S01',run:'SYNTHETIC_01'})
  assert.equal(p.source.condition,'SMOKE')
  assert.deepEqual(p.quality.errors,[])
  assert.equal(p.quality.missingTimes+p.quality.duplicates+p.quality.outOfOrder,0)
 }
 return {study:reopened,prepared}
}
const {study,prepared:[road,answers]}=await ingest(run)
assert.equal(study.ar.setupID,recipeID(run.recipe))
assert.deepEqual(study.ar.assignment,run.assignment)
assert.deepEqual(study.ar.recipe,run.recipe)
assert.equal(study.ar.hardwareAlignment,'UNKNOWN')
assert.equal(study.ar.manualInput,'UNKNOWN')
assert.deepEqual(study.conditions.map(c=>[c.start,c.end,c.mode]),[[0,24,'manual'],[24,60,'combined']])
assert.deepEqual(study.annotations.map(a=>a.start),[26,39])
assert.equal(road.source.provenance,'SIMULATED')
assert.equal(road.end,60)
assert.equal(road.times.length,600)
assert.equal(road.source.rateHz,10)
assert.equal(road.quality.gaps,0)
const world=t=>snapshot(road,t).values
assert.equal(world(0).speed,50)
assert.equal(world(23.9).lateral_authority,'human')
assert.equal(world(24).longitudinal_authority,'machine')
assert.equal(world(26).cyclist_cue_source_s,25.75)
assert.equal(world(26).scene_s,26)
assert.equal(world(26).cyclist_cue_planned,1)
assert.equal(world(26).cyclist_confidence,.83)
assert.equal(world(26).cyclist_shown,'marker')
assert.equal(world(39).person_road,1)
assert.equal(world(39).person_detected,0)
assert.equal(world(39).person_cue_planned,0)
assert.equal(world(39).person_shown,'nothing')
assert.equal(world(39).person_cue_source_s,null)
assert.equal(world(39).person_confidence,null)
assert.equal(world(60).speed,null)
assert.ok(!Object.hasOwn(world(0),'human_steer'))
assert.equal(answers.source.provenance,'RECORDED')
assert.equal(answers.source.rateHz,null)
assert.deepEqual(answers.times,[26,39])
assert.equal(snapshot(answers,26.01).rowIndex,null)
const a=snapshot(answers,26).values,b=snapshot(answers,39).values
assert.deepEqual([a.believed_steering,a.believed_pedals,a.miss_confidence,a.first_response_ms,a.judgement_ms,a.total_ms],['Driver','Unsure',0,370,1203,1992])
assert.deepEqual([a.report_1_kind,a.report_1_place,a.report_1_x,a.report_2_kind,a.report_2_noticed],['bike','right',.65,'moto','Unsure'])
assert.deepEqual([b.believed_steering,b.believed_pedals,b.miss_confidence,b.report_count,b.report_1_kind],[null,null,null,0,null])
assert.deepEqual(windows(answers,24,28,2).map(w=>w.channels.first_response_ms.count),[0,1])
console.log('PASS synthetic AR → Workbench file, 600 scripted samples, 2 sparse answers, cue timing, control roles, identity, zero vs missing')
const legacy=await ingest({...run,practice:'no',recipe:{...run.recipe,style:'none',opt:{...run.recipe.opt,variant:1}}})
assert.equal(legacy.study.ar.practice,'no')
assert.deepEqual(legacy.study.conditions.map(c=>[c.start,c.end,c.mode]),[[0,25.6,'manual'],[25.6,60,'combined']])
const shifted=snapshot(legacy.prepared[0],26).values
assert.deepEqual([shifted.scene_s,shifted.cyclist_cue_planned,shifted.cyclist_shown],[24.4,1,'nothing'])
console.log('PASS legacy offsets, planned vs displayed cues and practice status survive Workbench round-trip')
const partial={...run,finished:false,reason:'hidden',shownTime:26,elapsed:26,phase:'recall',stops:[]}
const interrupted=await ingest(partial)
assert.deepEqual(interrupted.study.sources.map(s=>s.provenance),['SIMULATED','SIMULATED'])
assert.equal(interrupted.prepared[0].end,26)
assert.equal(snapshot(interrupted.prepared.at(-1),26).values.end_cyclist_cue_source_s,25.75)
assert.equal(interrupted.study.annotations.length,1)
assert.match(interrupted.study.annotations[0].label,/no submission/)
const short=await ingest({...partial,shownTime:.03,elapsed:.03,phase:'drive'})
assert.equal(short.prepared.length,1)
assert.equal(snapshot(short.prepared[0],.02).rowIndex,null)
assert.equal(snapshot(short.prepared[0],.031).rowIndex,null)
const resumed=await ingest({...partial,stops:[run.stops[0]],shownTime:26.29,elapsed:26.29,phase:'drive'})
assert.equal(resumed.prepared[0].times.at(-1),26.1)
assert.equal(resumed.prepared.at(-1).times[0],26.29)
assert.equal(resumed.prepared[1].times.length,1)
assert.throws(()=>arWorkbench({...partial,shownTime:null,elapsed:0}),/No road frame/)
assert.throws(()=>arWorkbench({...partial,phase:'intro'}),/No road frame/)
assert.throws(()=>arWorkbench({...partial,stops:run.stops}),/frame times/)
console.log('PASS interrupted run, unanswered freeze, sub-period frame, invalid timeline and pre-frame rejection')
