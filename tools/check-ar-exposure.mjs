import assert from 'node:assert/strict'
import Papa from 'papaparse'
import {fresh,driveOf,around,plan} from '../ar-drive.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {makeRecipe} from '../ar-recipe.js'
import {presentation,width} from '../ar-presentation.js'
import {exposureRule,exposureFrame,probeExposure} from '../ar-exposure.js'
import {runRows,summarize,toCSV} from '../ar-study.js'
import {cueRows,cueRecall} from '../ar-cue-recall.js'

const target={road:true,id:'person',icon:'person',x:0,z:20,w:.65}
const van={road:true,id:'van',icon:'van',x:0,z:10,w:2.1}
const check=(o,...others)=>exposureFrame({list:[o,...others]},o.id)
const full=check(target)
assert.equal(full.view,'forward')
assert.equal(full.eligible,true)
assert.equal(full.visibleFraction,1)
assert.ok(Math.abs(full.angularSizeDeg-360/Math.PI*Math.atan(.325/20))<1e-6)
assert.deepEqual(check(target,{...van,z:25}),full,'Blockers behind a target do not count')
assert.deepEqual(check(target,{...van,z:-10}),full)
assert.deepEqual(check(target,{...van,road:false}),full)
assert.deepEqual(check(target,{...van,elevation:2.1}),full)
assert.equal(check(target,van).visibleFraction,0)
assert.equal(check(target,van).cueOverlapFraction,null,'No exposed samples for the overlap denominator')
const partial=check(target,{...van,x:.95})
assert.ok(partial.visibleFraction>0&&partial.visibleFraction<.5)
assert.equal(partial.blocker,'van')
assert.equal(partial.eligible,false)
assert.equal(check({...target,x:17}).view,'outside')
assert.equal(check({...target,x:0,z:100}).reason,'Below 0.5° width')
assert.equal(check({...target,z:-20}).view,'mirror')
assert.equal(check({...target,z:-20}).eligible,false)
assert.equal(check({...target,z:-20,x:24}).view,'outside')
assert.equal(check({...target,z:null}).eligible,null)
assert.equal(check({...target,road:false}).view,'absent')
assert.equal(exposureFrame({},'person').eligible,null)
const fixed={marker:{fixed:true,x:width/2,y:51}}
const overlay=exposureFrame({list:[target],told:[fixed]},'person')
assert.ok(overlay.cueOverlapFraction>0&&overlay.cueOverlapFraction<1)
assert.equal(overlay.eligible,full.eligible)
assert.equal(exposureFrame({list:[target],told:[fixed],markerField:{x:0,y:0,w:5,h:4}},'person').cueOverlapFraction,0)
console.log('PASS finite sightlines, partial obstruction, size, mirror, outside, unknown, false blockers and marker overlap')

function setupFor(caseId){
 const setup={...fresh(),scene:{...newScene(),route:'alpine',seconds:30,caseId}}
 const ids=Object.keys(driveOf(setup).items)
 for(const key of ids)setup.items[key]={road:true,car:true,driver:true}
 setup.opt={target:ids[0]}
 return setup
}
function probe(setup,t,said=[]){
 const recipe=makeRecipe(setup,[t])
 return {synthetic:true,id:'GEOMETRY',participant:'SYNTHETIC',condition:'OFFLINE',session:'S1',
  recipe,stops:[{t:recipe.stops[0],shownTime:t,said}]}
}
for(const [caseId,t,prior] of [['18',10.75,500],['leftwalk',11.75,800],['hiddenqueue',6.75,0]]){
 const setup=setupFor(caseId),id=setup.opt.target
 const run=probe(setup,t,[{kind:'van',x:.5}]),before=structuredClone(run)
 const rows=runRows(run),r=rows.find(row=>row.item===id)
 assert.equal(r.frame_s,t,'Use shown frame over rounded scheduled stop')
 assert.deepEqual([r.in_road,r.car_noticed,r.shown_as,r.view_channel],['yes','no','nothing','forward candidate'])
 assert.deepEqual([r.exposure_view,r.centre_blocked,r.centre_blocker,r.exposure_eligible],['forward','yes','van','no'])
 assert.equal(r.exposure_reason,'Centre blocked by van')
 assert.equal(r.exposure_ms,0)
 assert.equal(r.prior_exposure_ms,prior)
 assert.equal(r.visible_fraction,caseId==='18'?.454545:0)
 assert.deepEqual([r.world_recalled,r.world_n,r.exposed_recalled,r.exposed_n],[1,2,1,1])
 const stats=summarize(run)
 assert.deepEqual(stats.target,[0,1])
 assert.deepEqual(stats.exposedTarget,[0,0])
 assert.deepEqual(stats.exposedOther,[1,1])
 assert.equal(cueRecall(run).mixedPauses,1)
 assert.equal(cueRecall(run,{exposedOnly:true}).mixedPauses,0)
 const active=cueRows(run,{exposedOnly:true})
 assert.equal(active.find(q=>q.item===id).exclusion,'outside_exposure_rule')
 const file=Papa.parse(toCSV(active),{header:true,skipEmptyLines:true})
 assert.deepEqual(file.errors,[])
 const saved=file.data.find(q=>q.item===id)
 assert.deepEqual([saved.exposure_rule,saved.exposure_reason,saved.exposure_eligible,saved.world_n,saved.exposed_n],
  [exposureRule.version,'Centre blocked by van','no','2','1'])
 assert.deepEqual(run,before)
 const hit=runRows(probe(setup,t,[{kind:r.scene_kind,x:.5}])).find(a=>a.item===id)
 assert.equal(hit.kind_match,'yes')
 assert.equal(hit.exposed_recalled,0)
 assert.equal(hit.world_recalled,1)
 assert.equal(hit.zone_match,caseId==='hiddenqueue'?'yes':'no')
 for(const style of ['none','line','quiet','all']){
  const same=runRows({...run,recipe:{...run.recipe,style}}).find(q=>q.item===id)
  for(const k of ['exposure_ms','exposure_view','prior_exposure_ms','visible_fraction','centre_blocker','exposure_eligible'])assert.equal(same[k],r[k])
 }
 let frames=0
 for(let i=0;i<=1800;i++){
  const list=around(i/60,setup)
  if(!list[0]?.vanBlocked)continue
  const e=exposureFrame({list},id)
  assert.equal(e.blocker,'van')
  assert.equal(e.eligible,false)
  frames++
 }
 assert.ok(frames>100)
 console.log('PASS',caseId,t+' s',frames,'van-blocked frames at 60 Hz. Prior qualifying time',prior+' ms. World 1/2, forward 1/1.')
}

const demo=fresh(),steps=plan(demo)
const record=t=>probeExposure(presentation(t,demo,steps),demo).get('lead')
assert.equal(record(2).exposureMs,0)
assert.equal(record(2.2).eligible,false)
assert.equal(record(2.25).eligible,true)
assert.equal(record(2.25).exposureMs,250)
assert.equal(record(9).exposureMs,2000)
const edge=runRows(probe(demo,31)).find(r=>r.item==='cyclist')
assert.equal(edge.exposure_view,'outside')
assert.equal(edge.exposure_eligible,'no')
assert.ok(edge.prior_exposure_ms>0)
const mirror=runRows(probe(demo,54))[0]
assert.deepEqual([mirror.exposure_view,mirror.exposure_eligible,mirror.exposed_n,mirror.world_n],['mirror','no',0,1])
const door=runRows(probe(setupFor('doors'),14.5)).find(q=>q.item==='door')
assert.equal(door.scene_kind,'door')
assert.equal(door.exposure_ms,250)
const work={...fresh(),scene:{...newScene(),works:newWorks(),seconds:30},opt:{target:'roadworks'}}
work.items.roadworks={road:true,car:true,driver:true}
const unknown=runRows(probe(work,8))[0]
assert.deepEqual([unknown.exposure_eligible,unknown.visible_fraction,unknown.exposure_ms,unknown.exposure_unknown_n],['unknown','','',1])
assert.equal(runRows({...probe(demo,26),stops:[]})[0].world_n,'')
const delayed={...fresh(),opt:{latency:1000}}
const row=(setup,t)=>cueRows(probe(setup,t)).find(r=>r.item==='lead')
const stale=row(delayed,17.5)
assert.deepEqual([stale.display_false_alarm,stale.display_stale_after_exit,stale.cue_after_exit],['no','yes','yes'])
delayed.items.lead.road=false
const phantom=row(delayed,17.5)
assert.deepEqual([phantom.display_false_alarm,phantom.display_stale_after_exit,phantom.exclusion],['yes','no','false_detection'])
const unshown=row({...delayed,style:'none'},12)
assert.deepEqual([unshown.false_detection,unshown.display_false_alarm],['yes','no'])
console.log('PASS strict 250 ms boundary, capped history, rear and prior-only views, door transition, unmodelled worksite, interrupted and stale vs false cues')
