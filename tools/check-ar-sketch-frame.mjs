import assert from 'node:assert/strict'
import {scenes,view,sizes,faults} from '../ar-design.js'
import {conceptAt,exitGuide,sketchFrame} from '../ar-sketch-frame.js'
import {lane,join} from '../ar-encounters.js'
import {slipX} from '../ar-slip-path.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)
let count=0
for(const [id,scene] of Object.entries(scenes)){
 const old=structuredClone(scene.make(scene.at)),zero=sketchFrame(id,0)
 for(let i=0;i<=300;i++){
  const u=i/300,{frame,scene:road}=sketchFrame(id,u)
  const state=conceptAt(id,u)
  assert.equal(road.cockpit,'driver')
  assert.equal(frame.authority.pedals,null)
  assert.equal(frame.authority.steering,state.steer==='car'?'System':state.steer==='handover'?'Take over':'Driver')
  close(frame.t,i/60)
  assert.ok(Math.abs(frame.distance-zero.frame.distance-frame.speed*frame.t/3.6)<.7,id+' approach speed')
  assert.equal(new Set(frame.list.map(o=>o.id)).size,frame.list.length)
  for(const o of frame.list){
   assert.ok([o.x,o.z,o.yaw,o.metres,o.scale].every(Number.isFinite))
   if(['person','otherWalker','van','roadworks','limit','overhead'].includes(o.id)){
    const start=zero.frame.list.find(p=>p.id===o.id)
    close(frame.distance+o.z,zero.frame.distance+start.z)
   }
  }
  if(id==='several'){
   assert.deepEqual(frame.list.map(o=>o.id),['cyclist','otherWalker','person'])
   assert.equal(frame.speed,25)
   for(const [key,p] of [['person',state.hazard],['cyclist',state.bike],['otherWalker',state.unmarked]]){
    const actor=frame.list.find(o=>o.id===key)
    close(actor.x,p.x);close(actor.z,p.z)
   }
  }
  if(id==='limit')assert.ok(frame.speed>frame.limit)
  if(id==='siren')assert.equal(frame.speed,0)
  if(id==='redlight'){
   const head=frame.list.find(o=>o.id==='overhead')
   assert.ok(frame.distance+state.stop<303)
   assert.ok(frame.distance+head.z>321&&road.cameraX+head.x+8.1>11.7)
  }
  if(id==='exit'){
   close(frame.distance+state.exit,join-32)
   for(const [x,z] of exitGuide(state.exit)){
    const at=frame.distance+z-join,wx=road.cameraX+x
    if(at>=0){
     close(wx,slipX(true,at))
     assert.ok(wx-.62>11.7,'Path crosses the main carriageway edge after the split')
    }
    assert.ok(at<26,'Approach arrow must end before the impact cushion')
   }
  }
  if(id==='drift')close(road.cameraX-lane,state.offset)
  if(i%60===0){
   for(const f of Object.keys(faults))for(const field of Object.keys(sizes)){
    const step=view(id,u,field,f,state)
    if(f==='off')assert.equal(step.main,null)
    if(f==='missed')assert.ok(!step.main?.hazard)
   }
   assert.deepEqual(sketchFrame(id,u),{frame,scene:road})
  }
  count++
 }
 assert.deepEqual(scene.make(scene.at),old)
}
assert.equal(count,8428)
console.log('PASS 28 independent five-second concepts at 60 Hz, 8428 frames, 4 display fields and 6 faults, stationary landmarks, speed, ramp alignment, actor and control provenance')
