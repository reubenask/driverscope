import assert from 'node:assert/strict'
import {driveOf,durationOf,fresh,plan,styles,authorityAt} from '../ar-drive.js'
import {catalogue} from '../ar-catalogue.js'
import {encounters,newEvent} from '../ar-encounters.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {presentation,lineX,width} from '../ar-presentation.js'

const base=fresh()
const at=(t,opt={},style='quiet')=>presentation(t,{...base,style,opt:{...base.opt,...opt}})
const cue=(t,id,opt={},style='quiet')=>at(t,opt,style).list.find(o=>o.id===id)
const coord=o=>[o.cueX,o.cueY]
const compareScene=s=>[s.speed,s.limit,s.authority,s.distance,s.list.filter(o=>o.road||o.car).map(o=>[o.id,o.x,o.z,o.car,o.road])]
const normal=cue(26,'cyclist')
assert.equal(normal.shown,'marker')
assert.ok(lineX(normal)>.54&&lineX(normal)<.865)
assert.equal(lineX(normal),lineX(normal,width)/width)
assert.equal(lineX(cue(7,'lead')),.5)
assert.ok(lineX(cue(14,'motorbike'))<.135)
assert.equal(normal.confidence,.95)
assert.equal(normal.cueTime,26)
assert.equal(normal.stale,false)
assert.equal(cue(26,'motorbike').shown,'line')
assert.equal(cue(26,'cyclist',{},'line').shown,'line')
assert.equal(cue(26,'cyclist',{},'none').shown,'nothing')
assert.ok(at(26,{},'none').told.length===0)
assert.equal(at(26,{},'all').told.filter(o=>o.shown==='marker').length,2)
assert.equal(cue(26,'cyclist',{confidence:82,threshold:82}).shown,'marker')
const below=cue(26,'cyclist',{confidence:82,threshold:83})
assert.deepEqual([below.shown,below.confidence,below.car,below.reason],['nothing',.82,true,'Below threshold'])
const miss=fresh();miss.items.person.car=false
const missed=presentation(39,miss).list.find(o=>o.id==='person')
assert.deepEqual([missed.shown,missed.confidence,missed.road],['nothing',null,true])
const wrong=fresh();wrong.items.person.road=false
const alarm=presentation(39,wrong).list.find(o=>o.id==='person')
assert.deepEqual([alarm.shown,alarm.car,alarm.road],['marker',true,false])
console.log('PASS AR road, detection, confidence threshold, display and false alarms separated')

const stale=cue(27,'cyclist',{latency:1000})
assert.deepEqual(coord(stale),coord(normal))
assert.notEqual(stale.z,normal.z)
assert.equal(stale.cueTime,26)
assert.equal(stale.stale,true)
assert.equal(cue(2.999,'lead',{latency:1000}).shown,'nothing')
assert.equal(cue(3,'lead',{latency:1000}).shown,'line')
const ghost=cue(17.5,'lead',{latency:1000})
assert.deepEqual([ghost.road,ghost.car,ghost.confidence,ghost.cueConfidence,ghost.stale,ghost.shown],[false,false,null,.95,true,'line'])
assert.equal(cue(18.001,'lead',{latency:1000}),undefined)
assert.equal(cue(17.5,'lead',{latency:1000},'none'),undefined)
assert.deepEqual(at(26),at(26))
console.log('PASS delayed onsets, stale cues after exit, backward seeking')

const fixed={registration:'fixed'}
assert.notDeepEqual(coord(cue(27,'cyclist')),coord(normal))
assert.deepEqual(coord(cue(26,'cyclist',fixed)),coord(cue(27,'cyclist',fixed)))
assert.equal(cue(26,'cyclist',{field:'outside'}).shown,'line')
assert.equal(cue(26,'cyclist',{field:'narrow'}).shown,'line')
assert.equal(cue(26,'cyclist',{field:'narrow',...fixed}).shown,'marker')
assert.equal(cue(7,'lead',{field:'narrow'}).shown,'marker')
assert.equal(cue(9,'lead',{field:'narrow'}).shown,'line')
const swap=cue(26,'cyclist',{fault:'wrong'})
assert.equal(swap.lockedTo,'motorbike')
assert.deepEqual(coord(swap),coord(cue(26,'motorbike',{},'all')))
assert.match(cue(39,'person',{fault:'wrong'}).reason,/no second object/)
assert.match(cue(26,'cyclist',{fault:'wrong',...fixed}).reason,/no object lock/)
assert.ok(cue(26,'cyclist',{fault:'drift'}).cueX>normal.cueX)
assert.ok(cue(26,'cyclist',{fault:'double'}).marker.echo)
assert.ok(at(26,{fault:'glare'}).contrast<1)
console.log('PASS fixed vs road, field clipping, lost eye box, wrong association vs fallback, drift, double image, contrast')

function checkSlots(id,scene,variant=0){
 const setup={...fresh(),scene,style:'all',opt:{...fixed,variant}}
 for(const key of Object.keys(driveOf(setup).items))setup.items[key]={road:true,car:true,driver:true}
 const assigned=new Map(),steps=plan(setup),end=durationOf(setup)*10
 let peak=0
 for(let i=0;i<=end;i++){
  for(const registration of ['fixed','world']){
   setup.opt.registration=registration
   const positions=[],rows=[]
   for(const {id:key,marker,captionY} of presentation(i/10,setup,steps).told){
    if(!marker)continue
    assert.ok(captionY>=21&&captionY<=35&&rows.every(y=>Math.abs(captionY-y)>=7),id+' caption overlap at '+i/10)
    rows.push(captionY)
    if(!marker.fixed)continue
    const {x}=marker
    assert.ok(positions.every(p=>Math.abs(x-p)>=7),id+' has overlapping symbols at '+i/10)
    if(assigned.has(key))assert.equal(x,assigned.get(key),id+' moved a fixed marker')
    assigned.set(key,x)
    positions.push(x)
   }
   peak=Math.max(peak,positions.length)
  }
 }
 if(id==='doors'||id==='carla-09')assert.equal(peak,3,id+' must show all three symbols')
}
for(const {id,caseId} of catalogue){
 const scene={...newScene(),seconds:30}
 if(caseId)scene.caseId=caseId
 else if(id==='construction')scene.works=newWorks()
 else Object.assign(scene,{route:encounters[id].city?'city':'alpine',event:newEvent(id)})
 checkSlots(id,scene)
}
for(let variant=0;variant<=5;variant++)checkSlots('original '+variant,undefined,variant)
checkSlots('sequence',{...newScene(),route:'alpine',sequence:['works','door','breakdown'].map(kind=>({kind,side:'right',gap:30}))})
assert.equal(cue(26,'cyclist',fixed,'all').marker.x,width/2+8)
assert.equal(cue(26,'motorbike',fixed,'all').marker.x,width/2-8)
console.log('PASS stable fixed symbols and separate caption rows across the gallery, custom sequence and original drives')

let count=0
for(const style of Object.keys(styles))for(const opt of [
 {},{latency:1500,fault:'wrong'},{registration:'fixed',field:'narrow',fault:'double'},
 {fault:'drift',latency:352},{field:'outside'},{threshold:100}
]){
 const setup={...base,style,opt:{...base.opt,...opt}},steps=plan(setup),cleanSteps=plan(base)
 for(let bin=0;bin<=600;bin++){
  const t=bin/10,s=presentation(t,setup,steps)
  assert.deepEqual(compareScene(s),compareScene(presentation(t,base,cleanSteps)))
  assert.deepEqual(s.authority,authorityAt(t,base))
  for(const o of s.list){
   if(o.shown==='nothing')assert.deepEqual([o.cueX,o.cueY,o.cueText,o.cueTime],[null,null,null,null])
   else {
    assert.ok(o.cueX>=0&&o.cueX<=1&&o.cueY>=0&&o.cueY<=1)
    assert.ok(o.cueTime<=s.t)
    assert.ok(s.told.includes(o))
    assert.ok(o.car||o.stale)
   }
  }
  if(style==='quiet')assert.ok(s.told.filter(o=>o.marker).length<=1)
  count++
 }
}
console.log('PASS '+count+' presentation frames hold physical scene, clocks and both command axes constant')

const start=24
for(const variant of [0,1,2,3,4]){
 for(const style of Object.keys(styles)){
  const request=(authority,t)=>at(t,{variant,authority,latency:1500,fault:'glare'},style).authority
  const prior=request('accepted',start-.001)
  assert.deepEqual([prior.steering,prior.pedals,prior.message],['Driver','Driver','Assist requested'])
  const yes=request('accepted',start),no=request('declined',start)
  assert.deepEqual([yes.steering,yes.pedals,yes.message],['System','System','Assist active'])
  assert.deepEqual([no.steering,no.pedals,no.message],['Driver','Driver','Assist unavailable · no change'])
  for(const [mode,steering,pedals] of [['manual','Driver','Driver'],['steering','System','Driver'],['pedal','Driver','System'],['combined','System','System']]){
   const state=request(mode,start)
   assert.deepEqual([state.steering,state.pedals],[steering,pedals])
  }
 }
}
console.log('PASS 5 drives × 4 display types × 6 authority timelines, including request boundary under 1500 ms AR lag')
