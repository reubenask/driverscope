import assert from 'node:assert/strict'
import {catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan,around} from '../ar-drive.js'
import {presentation} from '../ar-presentation.js'
import {makeRecipe,readRecipe,linkRecipe,recipeID,setupFrom,toCode,fromCode} from '../ar-recipe.js'
import {freezeExperiment} from '../ar-response.js'
import {runRows} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'
import {replayFrame} from '../ar-replay-frame.js'
import {readTables,validateStudy,writeJSON} from '../wet-io.js'
import {exchange} from '../wet-scenario-package.js'

const clips=catalogue.map(c=>({scene:c.id,recipe:makeRecipe(gallerySetup(c.id),[c.preview])}))
const byId=Object.fromEntries(clips.map(c=>[c.scene,c]))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
let pairs=0,triples=0
for(const a of clips)for(const b of clips){
 if(a===b)continue
 const recipe=linkRecipe([a,b],[30])
 assert.deepEqual(readRecipe(recipe),recipe)
 const d=driveOf(recipe)
 const [l,r]=d.legs,[link]=d.gaps
 near(l.end,30);near(r.start,link.end)
 near(link.distanceAt(0),0);near(link.distanceAt(link.duration),30)
 near(link.speedAt(0),l.drive.speedAt(30));near(link.speedAt(link.duration),r.drive.speedAt(0))
 for(let i=1;i<=25;i++)assert.ok(link.distanceAt(i*link.duration/25)>link.distanceAt((i-1)*link.duration/25))
 near(d.distanceAt(r.start)-d.distanceAt(l.end),30)
 assert.equal(d.locate(l.end).localTime,30)
 assert.equal(d.locate(r.start).localTime,0)
 assert.equal(d.locate(r.end).localTime,30)
 pairs++
 // Exhaust the route compiler, not a claim of viewing every rendered frame.
 for(const c of clips){
  if(c===a||c===b)continue
  const trip=driveOf({scene:{journey:{clips:[a,b,c],gaps:[61,500]}}})
  const [x,y,z]=trip.legs
  assert.ok(x.id===a.scene&&y.id===b.scene&&z.id===c.scene&&trip.duration===z.end)
  near(trip.distanceAt(y.start)-trip.distanceAt(x.end),61)
  near(trip.distanceAt(z.start)-trip.distanceAt(y.end),500)
  near(z.end-z.start,30)
  triples++
 }
}
assert.equal(pairs,6006);assert.equal(triples,456456)
console.log('PASS',pairs,'ordered pair recipes and',triples,'ordered three-scenario timelines')
for(const [i,b] of clips.entries()){
 const route=linkRecipe([clips[(i+77)%78],b,clips[(i+1)%78]],[30,130])
 const setup=setupFrom(route),d=driveOf(setup),steps=plan(setup)
 assert.deepEqual(fromCode(toCode(route)),route)
 for(const leg of d.legs){
  const child=leg.recipe,p=plan(child)
  for(const dt of [0,2,leg.drive.preview,18,25,30]){
   const t=leg.start+dt,frame=presentation(t,setup,steps),original=presentation(dt,child,p)
   assert.equal(frame.section.id,leg.id)
   assert.equal(frame.speed,original.speed)
   assert.deepEqual(frame.authority,original.authority)
   near(frame.sceneTime,original.sceneTime)
   assert.deepEqual(around(t,setup),around(dt,child))
   assert.deepEqual(frame.list.map(o=>o.shown),original.list.map(o=>o.shown))
   for(const o of frame.told)near(o.cueTime,t)
  }
 }
 for(const gap of d.gaps){
  const t=(gap.start+gap.end)/2
  const frame=presentation(t,setup,steps)
  assert.equal(frame.section.kind,'connector')
  assert.equal(frame.link.length,gap.length)
  assert.deepEqual(frame.list,[])
  assert.deepEqual(frame.told,[])
  near(frame.distance,frame.link.globalMetres)
  assert.ok(frame.speed>0)
 }
}
console.log('PASS all 78 in each position, approach, event, resolution, handbacks, display, cue clocks and connector isolation')
const make=()=>linkRecipe([byId.walker,byId.construction,byId.doors],[30,90])
for(const mutate of [
 j=>j.clips.pop(),j=>j.clips.push(j.clips[1]),j=>j.clips[1]=j.clips[0],j=>j.clips[2].scene='urban',
 j=>j.clips[1].recipe.scene.journey={},j=>j.clips[0].recipe.scene.seconds=15,
 ...[29,501,42.5,NaN,null,'30',Infinity].map(n=>j=>j.gaps[1]=n)
]){
 const r=make();mutate(r.scene.journey);assert.throws(()=>readRecipe(r))
}
const bad=make();bad.stops.push(driveOf(bad).duration);assert.throws(()=>readRecipe(bad))
for(const r of [make(),linkRecipe([byId['concept-gaze'],byId['concept-takeover'],byId['concept-several']],[500,30])]){
 const d=driveOf(r),duration=d.duration
 assert.ok(r.stops[2]>60)
 const run={id:'SYNTHETIC',participant:'SYN',condition:'DRY_RUN',session:'S1',synthetic:true,recipe:r,
  started:'2026-01-01T12:00:00Z',elapsed:duration,shownTime:duration,phase:'end',finished:true,
  stops:r.stops.map(t=>({t,shownTime:t,steering:'Unsure',pedals:'Unsure',said:[],missed:'Unsure',action:'Not sure'}))}
 run.manifest=freezeExperiment(run,{active:false,workload:false},{},{})
 assert.equal(run.manifest.script.journey.length,5)
 assert.equal(run.manifest.script.duration_s,duration)
 const rows=runRows(run)
 for(const [i,leg] of d.legs.entries()){
  const group=rows.filter(row=>row.journey_leg===i+1)
  assert.ok(group.length)
  assert.ok(group.every(row=>row.journey_scenario===leg.id&&row.frame_s===r.stops[i]))
  for(const layer of ['scene','detection','display'])assert.equal(replayFrame(run,i,layer).section.id,leg.id)
 }
 const json=writeJSON(validateStudy(arWorkbench(run)))
 const {study,warnings}=await readTables(new File([json],'continuous.json',{type:'application/json'}))
 assert.deepEqual(warnings,[])
 assert.equal(study.ar.journey.length,5)
 assert.equal(study.ar.setupID,recipeID(r))
 assert.equal(study.sources[0].rows.length,Math.round(duration*10))
 const {pack}=exchange(r)
 assert.deepEqual(exchange(pack).pack,pack)
 const interrupted={...run,finished:false,elapsed:30.4,shownTime:30.4,stops:run.stops.slice(0,1)}
 const early=validateStudy(arWorkbench(interrupted))
 assert.ok(early.annotations.every(a=>a.start<=30.4))
 assert.equal(early.ar.exportedThrough,30.4)
}
console.log('PASS malformed journey rejection, third stop after 60s, CSV, replay, Workbench, exchange, interruption')
