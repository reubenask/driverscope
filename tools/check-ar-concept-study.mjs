import assert from 'node:assert/strict'
import {catalogue} from '../ar-catalogue.js'
import {conceptKey,defaultConcept} from '../ar-concepts.js'
import {caseInfo} from '../ar-traffic.js'
import {driveOf,fresh,authorityAt} from '../ar-drive.js'
import {settings} from '../ar-schedule.js'
import {makeRecipe,readRecipe,recipeID,setupFrom} from '../ar-recipe.js'
import {freezeExperiment} from '../ar-response.js'
import {presentation} from '../ar-presentation.js'
import {runRows,kinds} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'
import {readTables,validateStudy,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'

// Exercise the participant export path, including the exposure channels
// that only exist when a study has an actual experiment manifest.
const concepts=catalogue.filter(c=>conceptKey(c.caseId))
assert.equal(concepts.length,28)
for(const {caseId,number,preview,duration,light,weather} of concepts){
 const key=conceptKey(caseId),scene={caseId,seconds:duration,light,weather,works:null,route:caseInfo(caseId).route,cockpit:'driver'}
 const setup={...fresh(),scene,opt:settings()}
 const ids=Object.keys(driveOf(setup).items)
 for(const id of ids)setup.items[id]={road:true,car:true,driver:true}
 setup.opt.target=ids[0]
 defaultConcept(setup,key)
 const recipe=makeRecipe(setup,[preview])
 const run={recipe,id:'SYN_'+number,participant:'SYN',session:'S1',condition:'PILOT',started:'2026-01-01T12:00:00Z',
  finished:true,reason:'complete',phase:'end',elapsed:30,shownTime:30,synthetic:true,
  stops:[{t:15,shownTime:15,steering:'Unsure',pedals:'Unsure',missed:'Unsure',action:'Not sure',said:[]}]}
 run.manifest=freezeExperiment(run,{active:false,workload:false},{viewport:[1440,900]},{build:'test'})
 assert.deepEqual(recipe.stops,[15])
 assert.equal(run.manifest.script.offset_s,15)
 const sample=presentation(15,setupFrom(recipe))
 assert.equal(sample.main?.id,recipe.opt.target,caseId)
 const rows=runRows(run)
 assert.ok(rows.some(r=>r.role==='target'&&r.in_road==='yes'))
 assert.ok(rows.every(r=>r.encounter===caseId&&r.scene_s===30&&r.frame_s===15&&r.answer_source==='SIMULATED'&&Object.hasOwn(kinds,r.scene_kind)),caseId)
 const json=writeJSON(validateStudy(arWorkbench(run)))
 const {study,warnings}=await readTables(new File([json],caseId+'.json',{type:'application/json'}))
 assert.deepEqual(warnings,[])
 assert.equal(study.ar.experiment.setupId,recipeID(recipe))
 assert.deepEqual(readRecipe(study.ar.recipe),recipe)
 assert.deepEqual(study.sources.map(s=>s.provenance),['SIMULATED','SIMULATED','ESTIMATED'])
 const [road,answers,exposure]=study.sources.map(prepareSource)
 for(const source of [road,answers,exposure])assert.deepEqual(source.quality.errors,[],caseId)
 assert.equal(road.times.length,300)
 assert.equal(snapshot(road,15).values.scene_s,30)
 assert.equal(snapshot(road,30).rowIndex,null)
 assert.equal(snapshot(answers,15).values.report_count,0)
 assert.equal(snapshot(exposure,15).values.world_n,rows[0].world_n)
 if(['lost','takeover'].includes(key)){
  const transition=key==='lost'?13:17
  assert.deepEqual(study.conditions.map(c=>[c.start,c.end,c.mode]),[[0,transition,'steering'],[transition,30,'manual']])
  for(const seconds of [15,30,60]){
   const shorter={...setup,scene:{...scene,seconds}}
   const change=transition+15-driveOf(shorter).offset
   assert.equal(authorityAt(change-.01,shorter).steering,'System')
   assert.equal(authorityAt(change,shorter).steering,'Driver')
  }
 }
 if(['several','siren'].includes(key)){
  const secondary=key==='several'?'otherWalker':'responseCar'
  const row=rows.find(r=>r.item===secondary)
  assert.deepEqual([row.in_road,row.cue_planned,row.shown_as],['yes','no','nothing'])
  const partial=validateStudy(arWorkbench({...run,finished:false,reason:'hidden',phase:'drive',elapsed:14.97,shownTime:14.97,stops:[]}))
  assert.deepEqual(partial.sources.map(s=>s.id),['ar_scene','ar_last'])
  assert.equal(partial.ar.probeEvidence.length,0)
  assert.equal(partial.annotations.length,0)
 }
}
console.log('PASS 28 concept studies, 8,400 simulated samples, manifest and exposure round trips, handbacks, unmarked actors and interruptions')
