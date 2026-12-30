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
assert.equal(verdict(bike,say('bike',bike.x,'Yes')),'Reported it, right about the car')
assert.equal(verdict({...bike,car:false},say('bike',bike.x,'Yes')),'Reported it, but thinks the car noticed it')
assert.equal(verdict(bike,say('bike',bike.x,'No')),'Reported it, but thinks the car missed it')
assert.equal(verdict({...bike,road:false},say('bike',bike.x,'Yes')),'Report without a current road item')
assert.equal(pair([bike],[say('person',bike.x,'Yes')])[0][0],bike);assert.equal(pair([bike],[say('person',.09,'Yes')])[0][0],null)
const rows=runRows({id:'a',participant:'P01',started:'',finished:true,recipe:other,stops:[{t:39,said:[say('person',.65,'Yes')],missed:'No',sure:80,action:'Brake now',seconds:9}]}).filter(r=>r.item==='person')
assert.equal(rows.length,1);assert.equal(rows[0].car_noticed,'no');assert.equal(rows[0].shown_as,'nothing');assert.equal(rows[0].result,'Reported it, but thinks the car noticed it')
assert.equal(toCSV(rows).trim().split('\n').length,2);assert.ok(Object.keys(items).length>=6)
console.log('AR recipes and results pass')

import {allocation,settings} from '../ar-schedule.js'
import {distanceAt,elapsedAt,sceneTime} from '../ar-drive.js'
import {summarize} from '../ar-study.js'
for(const seed of [1,171,87213,2147483647]){
 const schedules=Array.from({length:16},(_,i)=>allocation(seed,i+1))
 const counts=a=>a.reduce((m,k)=>m.set(k,(m.get(k)||0)+1),new Map())
 for(const q of schedules){
  assert.equal(new Set(q.map(x=>x.variant)).size,4)
  assert.equal(new Set(q.map(x=>x.style)).size,4)
  for(const entry of q){
   const r=makeRecipe({...fresh(),style:entry.style,opt:{variant:entry.variant}},entry.stops)
   assert.deepEqual(truth(r,entry.stops[0]).map(o=>o.id),['motorbike','cyclist'])
   assert.deepEqual(truth(r,entry.stops[1]).map(o=>o.id),['person'])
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
for(const opt of [{field:'wider'},{registration:'side'},{confidence:null},{threshold:101},{latency:-1},{latency:1501},{fault:[]},{variant:4},{foo:1}])assert.throws(()=>settings(opt))
for(let variant=0;variant<4;variant++){
 const setup={opt:{variant}}
 for(let i=0;i<=600;i++){
  const t=i/10,u=sceneTime(t,setup)
  assert(Math.abs(elapsedAt(u,setup)-t)<1e-8)
  const d=distanceAt(u)-distanceAt(sceneTime(t-.1,setup))
  if(u<41.9||u>47.2)assert(d>0)
 }
}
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
console.log('PASS 4 seeds × 16 roster slots, first-order balance, matched stops, clock continuity, empty vs unanswered, calibration, absent targets and render regions')
