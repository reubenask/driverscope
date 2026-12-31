import assert from 'node:assert/strict'
import {driveOf,fresh,plan} from '../ar-drive.js'
import {readLabs,policyState,parallax} from '../ar-policies.js'
import {relayExample} from '../ar-policy-panel.js'
import {policyLog} from '../ar-policy-log.js'
import {presentation,width} from '../ar-presentation.js'
import {readRecipe,makeRecipe,setupFrom,recipeID,toCode,fromCode} from '../ar-recipe.js'
import {arWorkbench} from '../ar-workbench.js'
import {runRows} from '../ar-study.js'

const old=makeRecipe(fresh(),[26,39]),demo=relayExample()
assert.equal(recipeID(old),'0959279a')
assert.ok(!Object.hasOwn(old.opt,'labs'))
for(const r of [demo,old]){
 assert.deepEqual(readRecipe(r),r)
 assert.deepEqual(fromCode(toCode(r)),r)
 assert.deepEqual(makeRecipe(setupFrom(r),r.stops),r)
}
for(const labs of [null,false,[],{version:2},{policy:'gaze'},{relay:'live'},{ttlMs:0},{eyeY:null},{yaw:NaN},{depth:0},{quality:101},{lagMs:-1},{unregistered:1}]){
 assert.throws(()=>readRecipe({...demo,opt:{...demo.opt,labs}}))
}
console.log('PASS unchanged legacy ID, experiment round trips and 12 malformed configurations rejected')

const setup=setupFrom(demo),steps=plan(setup)
const act=(t,labs={},opt={})=>presentation(t,{...setup,opt:{...setup.opt,...opt,labs:{...setup.opt.labs,...labs}}},steps)
const rider=(...args)=>act(...args).list.find(o=>o.id==='cyclist')
const hidden=rider(15),d=hidden.decision
assert.deepEqual([hidden.road,hidden.vanBlocked,hidden.car,hidden.driver,hidden.shown],[true,true,false,false,'marker'])
assert.deepEqual([d.source,d.fusion,d.messageDetectedAt,d.receivedAt,d.expiresAt,d.messageAgeMs,d.messageConfidence],['external','confirmed',14.8,14.9,15.4,200,.9])
assert.equal(d.messageId,'R1-cyclist-74')
assert.equal(rider(14.8999).decision.messageDetectedAt,14.6)
assert.equal(rider(14.9).decision.messageDetectedAt,14.8)
assert.equal(rider(17).decision.fusion,'corroborated')
assert.equal(rider(17).decision.source,'fused')
assert.equal(rider(17,{relay:'conflict'}).decision.source,'local')
assert.equal(rider(15,{relay:'conflict'}).decision.objectId,'other-cyclist')
assert.equal(rider(15,{relay:'uncertain'}).decision.fusion,'uncertain')
assert.match(rider(15,{relayConfidence:55}).cueText,/Possible/)
assert.equal(rider(15,{relay:'missing'}).decision.messageId,null)
assert.equal(rider(15,{relay:'gap'}).decision.fusion,'stale')
assert.equal(rider(15,{relay:'gap'}).decision.messageDetectedAt,13.8)
assert.equal(rider(15,{ttlMs:200}).decision.fusion,'stale')
assert.equal(rider(15,{ttlMs:201}).decision.fusion,'confirmed')
assert.equal(rider(15,{lagMs:700}).decision.fusion,'stale')
for(const change of [{relay:'off'},{relay:'missing'},{relay:'conflict'},{relay:'gap'},{relay:'uncertain',relayCue:'confirmed'},{relayCue:'off'}]){
 const q=rider(15,change)
 assert.deepEqual([q.road,q.car,q.shown,q.decision.action],[true,false,'nothing','suppress'])
}
assert.equal(rider(15,{}, {threshold:91}).shown,'nothing')
const delayed=rider(15.7,{}, {latency:700})
assert.ok(delayed.stale&&delayed.decision.staleAtDisplay)
assert.equal(delayed.decision.messageAgeMs,900)
assert.equal(delayed.cueX,hidden.cueX)
assert.deepEqual(rider(15),hidden)
console.log('PASS hidden cyclist, 5 Hz receipt and expiry boundaries, relay coverage, conflict, missing, uncertainty, delayed expiry and backward seek')

const state=(t,o={})=>policyState(readLabs({policy:'adaptive',zone:'cycle',...o}),t)
assert.equal(state(8.749).heldZone,'forward')
assert.equal(state(8.75).heldZone,'away')
assert.equal(state(12.749).heldZone,'away')
assert.equal(state(12.75).heldZone,'forward')
assert.equal(state(11,{quality:80}).effective,'priority')
assert.equal(state(11,{quality:79}).effective,'always')
assert.ok(state(11,{zone:'unknown'}).fallback)
assert.equal(state(11,{zone:'unknown'}).quality,null)
for(const [caseId,t] of [['14',14.2],['14a',14],['cycleout',15.8]]){
 const pilot={...fresh(),scene:{...setup.scene,caseId}}
 for(const id in driveOf(pilot).items)pilot.items[id]={road:true,car:true,driver:true}
 const view=(labs,style='all')=>presentation(t,{...pilot,style,opt:{target:'cyclist',labs}})
 const current=(labs,style)=>view(labs,style).list.map(o=>o.shown)
 assert.deepEqual(current({policy:'priority'}),['marker','nothing'])
 assert.deepEqual(current({policy:'always'},'quiet'),['marker','line'])
 assert.deepEqual(current({policy:'always'},'none'),['nothing','nothing'])
 assert.deepEqual(current({policy:'adaptive',zone:'away'}),current({policy:'priority'}))
 assert.deepEqual(current({policy:'adaptive',zone:'unknown'}),current({policy:'always'}))
 assert.deepEqual(current({policy:'adaptive',zone:'away',quality:45}),current({policy:'always'}))
}
console.log('PASS zone stability, missing and low quality fallback, three distinct assignments in all matched clips')

const positions=['cluster','hud','band','spatial'].map(cockpit=>rider(15,{cockpit}))
assert.deepEqual(positions.map(o=>o.marker.y).slice(0,3),[94,52,75])
assert.ok(positions[3].marker.registered)
assert.ok(positions.every(o=>o.shown==='marker'&&o.cueText===null&&o.marker.fixed))
assert.equal(rider(15,{cockpit:'cluster',eyeX:80,yaw:4},{field:'outside'}).cueX,positions[0].cueX)
assert.equal(rider(15,{cockpit:'hud'},{field:'outside'}).shown,'nothing')
assert.equal(rider(15,{cockpit:'spatial'},{field:'narrow'}).shown,'nothing')
assert.equal(act(15,{background:'bright',opacity:80}).contrast,.44)
const p={x:width/2+6,y:53}
assert.deepEqual(parallax(p,8,width,readLabs({eyeX:100,eyeY:20,seat:45,depth:8})),{offsetX:0,offsetY:0})
const offset=parallax(p,Infinity,width,readLabs({eyeX:100,eyeY:50,depth:10}))
assert.ok(Math.abs(offset.offsetX+1.431111)<1e-6&&Math.abs(offset.offsetY-.715556)<1e-6)
assert.ok(parallax(p,20,width,readLabs({seat:100})).offsetX>0)
const physical=frame=>[frame.distance,frame.speed,frame.ego,frame.authority,frame.list.map(o=>[o.id,o.x,o.z,o.road,o.car,o.driver])]
let samples=0
for(let i=0;i<=300;i++){
 const t=i/10,match=physical(act(t,{relay:'off'}))
 for(const cockpit of ['cluster','hud','band','spatial']){
  const s=act(t,{policy:'adaptive',zone:'cycle',cockpit,eyeX:100,eyeY:85,yaw:-1,depth:8,seat:-70})
  assert.deepEqual(physical(s),match)
  for(const o of s.told)assert.ok(o.cueX>0&&o.cueX<1&&o.cueY>0&&o.cueY<1)
  samples++
 }
}
console.log('PASS 4 locations, geometry, field, opacity and '+samples+' invariant camera, world, command and detector samples')
const logs=policyLog(setup,17)
assert.deepEqual(logs,policyLog(setup,17))
assert.ok(logs.every(r=>r.time<=17))
assert.ok(logs.some(r=>r.action==='show'&&r.source==='external'&&r.messageId==='R1-cyclist-74'))
assert.ok(logs.some(r=>r.action==='suppress'))
assert.deepEqual(policyLog(setup,null),[])
assert.deepEqual(policyLog(setupFrom(old),15),[])
const run={recipe:demo,shownTime:17,elapsed:17,id:'TEST1',participant:'P01',condition:'FIXTURE',session:'S01',started:'2026-01-01',finished:false,synthetic:true,reason:'stopped',phase:'drive',stops:[{t:15,shownTime:15,said:[]},{t:17,shownTime:17,said:[]}]}
const evidence=runRows(run).filter(r=>r.item==='cyclist')
assert.deepEqual(evidence.map(r=>[r.exposure_eligible,r.evidence_source,r.car_noticed,r.fusion]),[['no','external','no','confirmed'],['yes','fused','yes','corroborated']])
const exchange=arWorkbench(run)
assert.deepEqual(exchange.ar.policyDecisions,logs)
assert.deepEqual(exchange.ar.probeEvidence.filter(r=>r.item==='cyclist'),evidence)
console.log('PASS trace regeneration, no fabricated legacy trace, Workbench round trip and exposure-specific local versus remote evidence')
