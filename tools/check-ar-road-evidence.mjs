// Run with node tools/check-ar-road-evidence.mjs. All submissions below
// are synthetic. The assertions check provenance, not participant outcomes.
import assert from 'node:assert/strict'
import {cardById,catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan} from '../ar-drive.js'
import {makeRecipe,linkRecipe,setupFrom,recipeID,toCode,fromCode,readRecipe,journeyRoutes} from '../ar-recipe.js'
import {presentation} from '../ar-presentation.js'
import {freezeExperiment,newCapture,observeFrame,reportInput} from '../ar-response.js'
import {runRows,toCSV} from '../ar-study.js'
import {replayFrame} from '../ar-replay-frame.js'
import {labDefaults} from '../ar-policies.js'
import {arWorkbench} from '../ar-workbench.js'
import {readTables,validateStudy,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'
import {exchange} from '../wet-scenario-package.js'

const clip=scene=>({scene,recipe:makeRecipe(gallerySetup(scene),[cardById[scene].preview])})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
function create(recipe){
 const duration=driveOf(recipe).duration
 const run={id:'SYNTHETIC',participant:'SYN',session:'S1',condition:'ROAD',synthetic:true,recipe,
  started:'2026-01-01T12:00:00Z',elapsed:duration,shownTime:duration,phase:'end',finished:true,
  stops:recipe.stops.map(t=>({t,shownTime:t,said:[],missed:'Unsure',action:'Not sure',steering:'Unsure',pedals:'Unsure'}))}
 run.manifest=freezeExperiment(run,{active:true,workload:false},{},{})
 return run
}
const road=(ids,gaps)=>linkRecipe(ids.map(clip),gaps,'list','events')
const sample=road(['walker','construction','doors'],[30,30])
const run=create(sample),d=driveOf(sample),rows=runRows(run)
assert.deepEqual(run.manifest.script.event_gaps_m,[30,30])
assert.deepEqual(run.manifest.script.journey.map(l=>l.event_station_m),[60,90,120])
assert.deepEqual(run.manifest.script.journey.map(l=>l.event_reference_m),[72,102,132])
assert.equal(d.gaps.length,0)
assert.ok(sample.stops[0]>d.legs[0].trigger)
assert.ok(rows.some(r=>r.item_event_number!==r.journey_leg&&r.item_cue_window==='no'))
assert.equal(rows.find(r=>r.stop===1&&r.item==='person').exposure_eligible,'yes')
assert.equal(rows.find(r=>r.stop===2&&r.item==='roadworks').exposure_eligible,'unknown')
assert.equal(rows.find(r=>r.stop===2&&r.item==='door').exposure_eligible,'unknown')
assert.equal(rows.find(r=>r.stop===3&&r.item==='door').exposure_eligible,'yes')
for(const r of rows){
 const section=d.legs[r.journey_leg-1],owner=d.legs[r.item_event_number-1]
 assert.equal(r.route,'alpine')
 assert.equal(r.event_trigger_s,section.trigger)
 assert.equal(r.item_event_trigger_s,owner.trigger)
 assert.equal(r.item_scenario,owner.id)
 near(r.distance_m,d.distanceAt(r.frame_s))
 near(r.event_station_m,d.distanceAt(r.event_trigger_s))
 near(r.item_event_station_m,d.distanceAt(r.item_event_trigger_s))
 assert.equal(r.item_event_reference_m,owner.station+12)
 if(owner!==section)assert.notEqual(r.role,'target')
}
for(const key of ['event_trigger_s','event_station_m','event_reference_m','item_scenario','distance_m'])
 assert.ok(toCSV(rows).split('\n')[0].split(',').includes(key))
const {pack}=exchange(sample)
assert.deepEqual(exchange(pack).pack,pack)
assert.deepEqual(pack.script.gaps,[])
assert.deepEqual(pack.script.event_gaps_m,[30,30])
assert.deepEqual(pack.script.legs.map(r=>r.event_trigger_s),d.legs.map(l=>l.trigger))
assert.equal(pack.mapping.xosc,null)
const invalid=structuredClone(pack)
invalid.script.legs[1].event_station_m++
assert.throws(()=>exchange(invalid))

const json=writeJSON(validateStudy(arWorkbench(run)))
const {study,warnings}=await readTables(new File([json],'road.json',{type:'application/json'}))
assert.deepEqual(warnings,[])
assert.equal(study.ar.setupID,recipeID(sample))
assert.equal(study.ar.spacing,'events')
assert.deepEqual(study.ar.journey,run.manifest.script.journey)
const track=prepareSource(study.sources[0])
assert.deepEqual(track.quality.errors,[])
assert.equal(track.quality.gaps,0)
assert.deepEqual(study.annotations.filter(a=>a.id.startsWith('event_trigger')).map(a=>a.start),d.legs.map(l=>l.trigger))
for(const l of d.legs){
 const v=snapshot(track,l.trigger).values
 near(v.distance_m,l.station)
 near(v.event_station_m,l.station)
 near(v.event_reference_m,l.station+12)
 assert.equal(v.event_trigger_s,l.trigger)
 assert.equal(v.journey_scenario,l.id)
}
const early=snapshot(track,sample.stops[0]).values
assert.equal(early.roadworks_event_number,2)
assert.equal(early.roadworks_cue_window,0)
const end=d.legs[1].trigger-.1
const partial=validateStudy(arWorkbench({...run,finished:false,shownTime:end,elapsed:end,stops:run.stops.slice(0,1)}))
assert.equal(partial.ar.journey.length,3)
assert.equal(partial.annotations.filter(a=>a.id.startsWith('event_trigger')).length,1)
assert.ok(partial.annotations.every(a=>a.start<=end))
console.log('PASS exact stations, delayed probes, adjacent objects, site uncertainty, CSV, exchange, Workbench round trip and partial run')

// Identical event schedules must produce distinct, recoverable study
// conditions. The original clips retain their authored route metadata.
const example=sample.scene.journey.clips,identifiers=new Set()
for(const route of Object.keys(journeyRoutes)){
 const r=linkRecipe(example,[30,30],'list','events',route)
 identifiers.add(recipeID(r))
 if(route==='alpine')assert.deepEqual(r,sample)
 assert.deepEqual(fromCode(toCode(r)),r)
 const saved=create(r),records=runRows(saved)
 assert.equal(saved.manifest.recipe.scene.route,route)
 assert.deepEqual(saved.manifest.script.journey,run.manifest.script.journey)
 assert.deepEqual(r.scene.journey.clips,example)
 assert.ok(records.length&&records.every(row=>row.route===route))
 const {pack}=exchange(r)
 assert.deepEqual(exchange(pack).pack.payload,r)
 const {study:copy}=await readTables(new File([writeJSON(validateStudy(arWorkbench(saved)))],'test.json',{type:'application/json'}))
 assert.equal(copy.ar.recipe.scene.route,route)
 const source=prepareSource(copy.sources[0])
 for(const leg of d.legs){
  const row=snapshot(source,leg.trigger).values
  near(row.distance_m,leg.station)
  assert.equal(row.route,route)
 }
 for(const gaps of [[30],[500,500],[37,493]]){
  const o=linkRecipe(example.slice(0,gaps.length+1),gaps,'list','events',route)
  const drive=driveOf(o)
  assert.deepEqual(drive.legs.map(l=>drive.distanceAt(l.trigger)),[60,...gaps.map((g,i)=>60+g+(i?gaps[0]:0))])
 }
}
assert.equal(identifiers.size,3)
for(const route of [null,'','mountain','toString',{},['city']])assert.throws(()=>linkRecipe(example,[30,30],'list','events',route))
const malformed=structuredClone(sample)
malformed.scene.route='country'
delete malformed.scene.journey.spacing
assert.throws(()=>readRecipe(malformed))
console.log('PASS three distinct road conditions, timings, legacy ID, deep link, exports, Workbench and route validation')

// Same signal in two different scenarios, with a different detection switch.
const mixed=road(['concept-gaze','concept-takeover','concept-several'],[30,30])
mixed.scene.journey.clips[0].recipe.items.person={road:true,car:false,driver:false}
mixed.opt.labs={...labDefaults}
const variant=create(mixed),original=structuredClone(mixed)
assert.ok(replayFrame(variant,0,'scene').objects.some(o=>o.id==='person'))
assert.ok(!replayFrame(variant,0,'detection').objects.some(o=>o.id==='person'))
assert.ok(replayFrame(variant,2,'detection').objects.some(o=>o.id==='person'&&o.eventNumber===3))
assert.deepEqual(mixed,original)
const world=setupFrom(mixed),steps=plan(world),log=newCapture()
for(const t of mixed.stops)observeFrame(log,variant.manifest.task,presentation(t,world,steps),true,
 {raf:t*1000-3,submitted:t*1000,delta:16,focused:true})
assert.deepEqual([...new Set(log.decisions.filter(o=>o.item==='person').map(o=>o.item_event_number))],[1,3])

// A synthetic frame deliberately shows the next target before the section changes.
// Its first eligible submission, not a planned trigger, starts the response clock.
const active=road(['construction','walker'],[30])
active.opt.target='person'
const task=create(active)
task.capture=newCapture()
observeFrame(task.capture,task.manifest.task,{t:5,distance:48,section:{kind:'scenario',sameRoad:true,number:1,id:'construction'},
 list:[{id:'person',icon:'person',road:true,eventNumber:2,x:0,z:24,w:.65,shown:'nothing'}]},true,
 {raf:4997,submitted:5000,delta:16,focused:true})
reportInput(task.capture,5350,'F')
const result=runRows(task)[0]
assert.equal(result.active_rt_ms,350)
assert.equal(result.active_onset_leg,2)
assert.equal(result.active_onset_section,1)
assert.equal(result.active_onset_distance_m,48)
assert.equal(result.active_event_station_m,90)
assert.equal(result.active_event_reference_m,102)
assert.equal(result.active_event_trigger_s,driveOf(active).legs[1].trigger)
console.log('PASS separate detection switches and policy provenance, active input attributed to source event before its trigger')

for(let i=0;i<catalogue.length;i+=3){
 const r=road(catalogue.slice(i,i+3).map(c=>c.id),[30,70])
 const evidence=runRows(create(r))
 for(const [n,leg] of driveOf(r).legs.entries()){
  const set=evidence.filter(row=>row.stop===n+1)
  assert.ok(set.length&&set.every(row=>row.journey_scenario===leg.id))
  assert.ok(set.every(row=>row.event_trigger_s===leg.trigger))
 }
}
const old=create(linkRecipe(['walker','doors'].map(clip),[60]))
assert.deepEqual(old.manifest.script.journey.map(e=>e.kind),['scenario','connector','scenario'])
assert.ok(!Object.hasOwn(old.manifest.script,'spacing'))
assert.ok(!Object.hasOwn(runRows(old)[0],'event_station_m'))
console.log('PASS all '+catalogue.length+' gallery entries in triples and backward compatibility for full clips with connectors')
