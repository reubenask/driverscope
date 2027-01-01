import {test} from 'node:test'
import assert from 'node:assert/strict'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {demoScales,modes,resources} from '../wet-dwam-model.js'
import {makeLiveDrive} from '../wet-dwam-signals.js'

const signal=signals()
const series=Object.fromEntries(Object.keys(modes).map(k=>[k,makeLiveDrive(42,'D01',k).series]))
const manual=t=>({t,mode:'manual',playback:'scripted'})
function drive(t,plan=preset()){
 const session=drivingSession(plan,signal)
 t.after(()=>session.dispose())
 return session
}

// Independent reference from two known source seconds, without using
// the live rolling estimator, which can hold an old motion endpoint.
function checkPair(bin,mode,offset){
 assert.equal(bin.proxy,mode)
 for(const k of resources){
  const indicators=Object.fromEntries(Object.entries(series).map(([name,row])=>{
   const a=row[offset],b=row[offset+1]
   const scores=k==='V'?[(a.fixation+b.fixation)/2,(a.visits+b.visits)/2,
    (a.pupil*a.pupilBins+b.pupil*b.pupilBins)/(a.pupilBins+b.pupilBins),30*(a.blinkEnds+b.blinkEnds)]
    :a.motion[k].map((v,i)=>Math.log1p((v+b.motion[k][i])/2))
   return [name,scores]
  }))
  const expected=indicators[mode].reduce((sum,x,i)=>{
   const center=Object.values(indicators).reduce((v,r)=>v+r[i]/4,0)
   const orientation=k==='V'&&(i===1||i===3)?-1:1
   return sum+orientation*(x-center)/demoScales[k][i]
  },0)/indicators[mode].length
  assert.ok(Math.abs(bin[k]-expected)<1e-10,k+' at '+bin.start+' s')
 }
}

test('The same road gives one, two and three complete request bins for 2 s, 5 s and no response',t=>{
 const d=drive(t)
 for(const [response,starts] of [[17,[15]],[20,[15,17]],[null,[15,17,19]]]){
  const branch=d.fork(response?[manual(response)]:[])
  const fixed=branch.report(branch.limit())
  const aligned=branch.report(branch.limit(),'request')
  assert.equal(aligned.blockGrid,'request')
  assert.equal('blockGrid' in fixed,false)
  assert.deepEqual(aligned.events,fixed.events)
  assert.deepEqual(aligned.samples,fixed.samples)
  assert.deepEqual(aligned.blocks.filter(b=>b.end<=15),fixed.blocks.filter(b=>b.end<=15))
  assert.ok(aligned.blocks.every((b,i)=>!i||aligned.blocks[i-1].end<=b.start))
  assert.ok(aligned.blocks.every(b=>b.start>=15||b.end<=15))
  const during=aligned.blocks.filter(b=>b.start>=15&&b.start<(response??21))
  assert.deepEqual(during.map(b=>b.start),starts)
  during.forEach(b=>checkPair(b,'NOP',b.start-10))
  if(response){
   const after=blocks=>blocks.filter(b=>b.start>=response)
   assert.deepEqual(after(aligned.blocks),after(fixed.blocks))
   checkPair(after(aligned.blocks)[0],'Manual',0)
  }else assert.equal(aligned.blocks.at(-1).end,21)
  assert.deepEqual(branch.report(branch.limit()),fixed)
 }
})

test('Fractional request times round forward for complete seconds and do not pad a short wait',t=>{
 const p=preset()
 p.config.lead=6.7
 const d=drive(t,p)
 const waiting=track=>track.report(track.limit(),'request').blocks.filter(b=>b.start>=14.3&&b.proxy==='NOP')
 assert.equal(d.at(15).state.requestAt,14.3)
 assert.deepEqual(waiting(d).map(b=>b.start),[15,17])
 assert.deepEqual(waiting(d.fork([manual(16.3)])),[])
 assert.deepEqual(waiting(d.fork([manual(17)])).map(b=>b.start),[15])
 assert.ok(!d.report(16.99,'request').blocks.some(b=>b.end>14.3))
})

test('The same grid respects a change of actuator owner, mode epoch and a fractional response',t=>{
 const d=drive(t)
 for(const tSwitch of [12,12.8]){
  const branch=d.fork([{t:tSwitch,mode:'steering'},manual(17.4)])
  const r=branch.report(30,'request')
  const matching=r.blocks.filter(b=>b.start>=10&&b.start<=18)
  assert.deepEqual(matching.map(b=>b.start),[10,Math.ceil(tSwitch),15,18])
  checkPair(matching[2],'LKA',15-Math.ceil(tSwitch))
  checkPair(matching[3],'Manual',0)
 }
})

test('Request alignment never bridges template repetitions, braking or standstill',()=>{
 const state={modeSince:0,phase:'request',requestAt:35,steering:'System',pedals:'System'}
 checkPair(signal.block(state,35,'request'),'NOP',35)
 assert.equal(signal.block(state,35),null)
 assert.equal(signal.block(state,37,'request'),null)
 assert.equal(signal.block(state,38,'request'),null)
 assert.equal(signal.block({...state,requestAt:null},35,'request'),null)
 checkPair(signal.block(state,39,'request'),'NOP',1)
 for(const phase of ['braking','stopped'])assert.equal(signal.block({...state,phase},40,'request'),null)
})
