import assert from 'node:assert/strict'
import {items,driveOf,fresh,plan,moment,around,length,hold,distanceAt} from '../ar-drive.js'
import {catalogue} from '../ar-catalogue.js'
import {newEvent,encounters} from '../ar-encounters.js'
import {caseInfo} from '../ar-traffic.js'
import {newScene,newWorks} from '../ar-scene-config.js'
// The registry now includes gallery-only actors. Use the active script to
// enumerate its switches and prove that every registered item gets tested.
const ids=Object.keys(driveOf(fresh()).items);let n=0
assert.deepEqual(ids,Object.keys(fresh().items))
assert.equal(ids.length,6)
// Every setting of the three switches, for each item alone and inside the full drive.
for(const id of ids)for(const focus of [null,id])for(const rest of ['gone','unshown'])for(let bits=0;bits<8;bits++){
 const s=fresh();s.focus=focus;s.rest=rest;Object.assign(s.items[id],{road:!!(bits&1),car:!!(bits&2),driver:!!(bits&4)});const steps=plan(s)
 for(let t=0;t<=length;t+=.5){const m=moment(t,s,steps);n++
  for(const o of m.told)assert(o.car,'told about something the car did not notice')
  if(m.main){assert(m.told.includes(m.main));assert(m.main.words.split(' ').length<=4)}
  if(m.main)assert(!m.told.some(o=>o.level>m.main.level),'a more urgent item lost')
  if(focus)assert(m.told.every(o=>o.id===focus),'another item leaked into a single test')
  if(focus&&rest==='gone')assert(m.list.every(o=>o.id===focus))}
}
const s=fresh(),steps=plan(s);let run=0
for(let i=1;i<steps.length;i++){run++;if(steps[i]!==steps[i-1]){const t=i/10,a=around(t,s),old=a.find(o=>o.id===steps[i-1]),now=a.find(o=>o.id===steps[i]);if(old?.level>1&&now&&now.level===old.level)assert(run/10>=hold-1e-9,'message flickers at '+t);run=0}}
for(const id of ids)assert(steps.includes(id),id+' never gets the main message')
const most=Math.max(...steps.map((_,i)=>around(i/10,s).length));assert(most>=2)
s.items.limit.car=false;assert.equal(moment(30,s).limit,50);assert.equal(moment(30,fresh()).limit,30)
for(const id of ids)for(const rest of ['gone','unshown'])assert.equal(moment(30,{...fresh(),focus:id,rest}).limit,30,'wrong limit when testing '+id)
for(let t=0;t<length;t+=.1)assert(distanceAt(t+.1)>=distanceAt(t))
console.log(n+' moments pass. Most items at once: '+most)
console.log(steps.reduce((a,x,i)=>{if(!a.length||a.at(-1)[1]!==x)a.push([i/10,x]);return a},[]).map(x=>x.join(' ')).join(' | '))
const covered=new Set(ids)
let cases=0
for(const {id,caseId} of catalogue){
 const scene={...newScene(),seconds:30}
 if(caseId)Object.assign(scene,{caseId,route:caseInfo(caseId).route})
 else if(id==='construction')scene.works=newWorks()
 else Object.assign(scene,{route:encounters[id].city?'city':'alpine',event:newEvent(id)})
 const script=driveOf({scene}),members=Object.keys(script.items)
 for(const focus of members){
  const {from,to}=script.items[focus]
  const setup={...fresh(),scene,focus}
  for(const key of members)setup.items[key]={road:true,car:true,driver:true}
  for(const rest of ['gone','unshown'])for(let bits=0;bits<8;bits++){
   setup.rest=rest
   const flags=setup.items[focus]={road:!!(bits&1),car:!!(bits&2),driver:!!(bits&4)}
   for(const t of [from,(from+to)/2,to]){
    const result=around(t,setup)
    if(rest==='gone')assert.ok(result.every(a=>a.id===focus))
    assert.ok(result.every(a=>!a.driver||a.id===focus&&a.car))
    const selected=result.find(a=>a.id===focus)
    assert.equal(!!selected?.road,flags.road,id+' '+focus+' world state')
    if(!selected?.vanBlocked){
     assert.equal(!!selected?.car,flags.car)
     assert.equal(!!selected?.driver,flags.car&&flags.driver)
    }
    cases++
   }
  }
  covered.add(focus)
 }
}
assert.deepEqual(covered,new Set(Object.keys(items)))
console.log('PASS',cases,'gallery switch combinations at entry, midpoint and exit for all',catalogue.length,'cases')
