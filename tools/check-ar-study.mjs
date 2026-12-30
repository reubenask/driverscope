import assert from 'node:assert/strict'
import {items,fresh} from '../ar-drive.js'
import {makeRecipe,readRecipe,recipeID,setupFrom,toCode,fromCode} from '../ar-recipe.js'
import {truth,pair,verdict,runRows,toCSV} from '../ar-study.js'
const base=makeRecipe(fresh(),[39,26])
assert.deepEqual(base.stops,[26,39])
assert.deepEqual(fromCode(toCode(base)),base);assert.deepEqual(makeRecipe(setupFrom(base),base.stops),base)
const other=structuredClone(base);other.items.person={road:true,car:false,driver:false};assert.notEqual(recipeID(other),recipeID(base))
const bad=f=>{const r=structuredClone(base);f(r);assert.throws(()=>readRecipe(r))}
bad(r=>r.version=2);bad(r=>r.style='x');bad(r=>r.focus='x');bad(r=>r.stops=[0]);bad(r=>r.items.dog={road:true,car:true,driver:true});bad(r=>r.items.person={road:true,car:false,driver:true});assert.throws(()=>fromCode('%%'))
const old=structuredClone(base);delete old.items.person;assert.equal(setupFrom(old).items.person.road,false)
assert.deepEqual(truth(base,26).map(o=>[o.id,o.shown]),[['motorbike','line'],['cyclist','marker']])
assert.ok(truth({...base,style:'none'},26).every(o=>o.shown==='nothing'))
const bike=truth(base,26)[1],say=(kind,x,noticed)=>({kind,x,noticed})
assert.equal(verdict(bike,say('bike',bike.x,'Yes')),'Recalled · Correct about detection')
assert.equal(verdict({...bike,car:false},say('bike',bike.x,'Yes')),'Recalled · Assumed the car detected it')
assert.equal(verdict(bike,say('bike',bike.x,'No')),'Recalled · Assumed the car missed it')
assert.equal(verdict({...bike,road:false},say('bike',bike.x,'Yes')),'Reported an absent object')
assert.equal(pair([bike],[say('person',bike.x,'Yes')])[0][0],bike);assert.equal(pair([bike],[say('person',.09,'Yes')])[0][0],null)
assert.equal(verdict({...bike,car:false},say('bike',bike.x,null)),'Recalled · Detection belief unknown')
assert.equal(verdict(bike,say('bike',bike.x,'Unsure')),'Recalled · Unsure about detection')
const rows=runRows({id:'a',participant:'P01',started:'',finished:true,recipe:other,stops:[{t:39,said:[say('person',.65,'Yes')],missed:'No',sure:80,action:'Brake now',seconds:9}]}).filter(r=>r.item==='person')
assert.equal(rows.length,1);assert.equal(rows[0].car_noticed,'no');assert.equal(rows[0].shown_as,'nothing');assert.equal(rows[0].result,'Recalled · Assumed the car detected it')
assert.equal(toCSV(rows).trim().split('\n').length,2);assert.ok(Object.keys(items).length>=6)
console.log('AR recipes and results pass')

import {allocation,settings,study,studyDrive} from '../ar-schedule.js'
import {drives,practiceDrive,driveOf,moment,authorityAt} from '../ar-drive.js'
import {summarize,situation} from '../ar-study.js'
const P='Unmarked road user',M='Missed by the car',F='False alarm',E='Empty road',moments=[null,[P,E,M,F],[M,P,F,E],[F,M,E,P],[E,F,P,M]]
for(const seed of [1,171,87213,2147483647]){
 const schedules=Array.from({length:16},(_,i)=>allocation(seed,i+1))
 const counts=a=>a.reduce((m,k)=>m.set(k,(m.get(k)||0)+1),new Map())
 for(const q of schedules){
  assert.equal(new Set(q.map(x=>x.variant)).size,4)
  assert.equal(new Set(q.map(x=>x.style)).size,4)
  for(const entry of q){
   const r=makeRecipe({...fresh(),style:entry.style,items:entry.items,opt:{variant:entry.variant,target:entry.target}},entry.stops)
   assert.deepEqual(entry.stops.map(t=>situation(truth(r,t))),moments[entry.variant])
  }
 }
 for(let i=0;i<16;i+=4){
  const block=schedules.slice(i,i+4)
  assert.equal(counts(block.flat().map(q=>q.period+q.style)).size,16)
  assert.equal(counts(block.flatMap(order=>order.slice(1).map((q,i)=>order[i].style+q.style))).size,12)
 }
 const pairs=counts(schedules.flat().map(q=>q.style+q.variant))
 assert.equal(pairs.size,16)
 for(const n of pairs.values())assert.equal(n,4)
 assert.deepEqual(schedules[0],allocation(seed,1))
}
for(const opt of [{field:'wider'},{registration:'side'},{confidence:null},{threshold:101},{latency:-1},{latency:1501},{fault:[]},{variant:5},{foo:1}])assert.throws(()=>settings(opt))
// Each kind of road user takes each role once, and each moment takes each position once.
for(const role of ['cued','unmarked','missed','phantom'])assert.equal(new Set(study.slice(1).map(q=>q[role])).size,4)
for(let i=0;i<4;i++)assert.equal(new Set(moments.slice(1).map(m=>m[i])).size,4)
for(const variant of [1,2,3,4]){
 const q=studyDrive(variant),plan=study[variant]
 const at=style=>q.stops.map(t=>truth(makeRecipe({...fresh(),style,items:q.items,opt:{variant,target:q.target}},q.stops),t))
 for(const style of ['none','line','quiet','all']){
  const seen=at(style),shown=id=>seen.flat().find(o=>o.id===id).shown
  assert.deepEqual(seen.map(situation),moments[variant])
  assert.equal(shown(plan.unmarked),'nothing');assert.equal(shown(plan.missed),'nothing')
  const cue={none:'nothing',line:'line',quiet:'marker',all:'marker'}[style]
  assert.equal(shown(plan.cued),cue);assert.equal(shown(plan.phantom),cue)
 }
 // The practice road user stays out of the study.
 assert.ok(!drives[variant].items.lead)
 for(let t=.1;t<=60;t+=.1)assert(drives[variant].distanceAt(t)>=drives[variant].distanceAt(t-.1))
 // Answering "no, certain" every time must not look like perfect judgement.
 const r=makeRecipe({...fresh(),items:q.items,opt:{variant}},q.stops)
 assert.equal(summarize({recipe:r,stops:q.stops.map(t=>({t,said:[],missed:'No',missedSure:100}))}).mse,.25)
}
assert.deepEqual(Object.keys(drives[practiceDrive].items),['lead'])
// Capture from c628f79. The same variant numbers on town-60 and study-60
// must preserve distinct roads, clocks, authority, setup IDs and answers.
for(const [variant,id,owner,z,speed,ambulanceZ,start] of [
 [1,'b5b1f4ab','Driver',20.682,19,-36.6,23.6],
 [2,'7bd61b64','System',9.575,0,-49.6,20.7],
 [3,'e8941df5','Driver',17.618,13,-30.533,22.8]
]){
 const old={...base,answer:'line',stops:[27.2,41.1],opt:{...base.opt,variant,authority:'accepted'}}
 const recipe=fromCode(toCode(old)),setup=setupFrom(recipe)
 assert.equal(recipeID(recipe),id)
 assert.deepEqual(makeRecipe(setup,recipe.stops,recipe.answer),old)
 assert.equal(driveOf(setup).items.cyclist.from,start)
 assert.equal(authorityAt(24,setup).steering,owner)
 assert.equal(+truth(recipe,27.2).find(o=>o.id==='cyclist').z.toFixed(3),z)
 assert.equal(moment(41.1,setup).speed,speed)
 assert.equal(+truth(recipe,50).find(o=>o.id==='ambulance').z.toFixed(3),ambulanceZ)
 const [row]=runRows({recipe,stops:[{t:27.2,said:[]}]})
 assert.deepEqual([row.drive,row.script,row.variant,row.scene_s],[driveOf(setup).name,'town-60','ABCD'[variant],moment(27.2,setup).sceneTime])
 setup.opt.variant=variant
 assert.equal(driveOf(setup),drives[variant])
 assert.equal(makeRecipe(setup,[]).drive,'study-60')
}
bad(r=>r.opt.variant=4);bad(r=>r.drive='study-60')
assert.equal(situation(truth({...base,style:'none'},26)),'All detected')
assert.equal(situation(truth({...base,opt:{...base.opt,threshold:100}},26)),'All detected')
console.log('PASS legacy town links 1–3 preserve clocks and setup IDs, study drives remain independent, suppression preserves detection')
const pilot=(stops,recipe=base)=>({participant:'007',id:'001',session:'S01',condition:'trial',recipe,stops})
const blank=pilot([])
assert.equal(summarize(blank).falseCues,null)
assert.equal(summarize(blank).extra,null)
assert.equal(runRows(blank)[0].result,'No submitted probe')
const empty=pilot([{t:1,said:[],missed:'Unsure',missedSure:null}],makeRecipe(fresh(),[1]))
assert.equal(runRows(empty)[0].result,'No item or report')
assert.equal(summarize(empty).mse,null)
const silent=pilot([{t:39,said:[],missed:'No',missedSure:80}],other)
assert.equal(summarize(silent).mse,.64)
assert.equal(summarize(silent).falseCues,0)
const illusion={...fresh()};illusion.items.person.road=false
const falseAlarm=pilot([{t:39,said:[say('person',.8,'No')],missed:'No',missedSure:100}],makeRecipe(illusion,[39]))
assert.deepEqual([summarize(falseAlarm).falseCues,summarize(falseAlarm).extra,summarize(falseAlarm).mse],[1,1,0])
assert.equal(truth(base,31).find(r=>r.id==='cyclist').viewChannel,'outside or edge')
assert.equal(truth(base,52)[0].viewChannel,'mirror candidate')
assert.equal(truth(base,39)[0].viewChannel,'forward candidate')
console.log('PASS 4 seeds × 16 roster slots, first-order balance, balanced roles and moments, moving roads, empty vs unanswered, calibration, absent targets and render regions')
