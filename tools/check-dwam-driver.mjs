import {strict as assert} from 'node:assert'
import {illustratedPose} from '../wet-dwam-driver.js'
import {makeLiveDrive} from '../wet-dwam-signals.js'

import {supervisedSample,duration} from '../motion.js'
assert.equal(duration,38)
const row=makeLiveDrive(42,'D01','Manual',38)
const supported=makeLiveDrive(42,'D01','NOP',38)
for(const mode of ['Manual','ACC','LKA','NOP']){
 const live=makeLiveDrive(42,'D01',mode,38)
 assert.equal(live.id,'D01')
 assert.equal(live.series.length,38)
 const humanSteering=mode==='Manual'||mode==='ACC'
 const humanPedals=mode==='Manual'||mode==='LKA'
 for(let frame=0;frame<=duration*60;frame++){
  const t=frame/60, p=illustratedPose(live,t), scene=supervisedSample(t)
  assert.equal(p.t,t)
  for(const value of Object.values(p))if(typeof value==='number')assert(Number.isFinite(value))
  assert(p.target.toArray().every(Number.isFinite))
  assert.equal(p.steer,humanSteering?scene.steer:0)
  assert.equal(p.leftRelease,0)
  assert.equal(p.rightRelease,0)
  for(const key of ['throttle','brake','transfer','lift'])assert.equal(p[key],humanPedals?scene[key]:0)
  assert.equal(p.footRest,Number(!humanPedals))
  const k=Math.min(duration*60-1,Math.floor(t*60))
  for(const key of ['yaw','pitch'])assert(Math.abs(p[key]*180/Math.PI-live.poseFrames[key][k])<1e-10)
 }
 assert.equal(live.blinkRanges.length,10)
 for(const [a,b] of live.blinkRanges){
  assert.equal(illustratedPose(live,(a+b)*.5).blink,1)
  assert.equal(illustratedPose(live,b).blink,0)
 }
 assert.deepEqual(illustratedPose(live,NaN),illustratedPose(live,0))
 for(const [time,area] of [[3,'Road ahead'],[5,'Rearview mirror'],[9.4,'Left mirror'],[13.25,'Right mirror'],[17.3,'Instruments']]){
  const scene=supervisedSample(time)
  assert.equal(scene.zone,area)
  assert.deepEqual(illustratedPose(live,time).target,scene.target)
  assert(live.gazeEvents.some(e=>e.area===area))
 }
}
assert(illustratedPose(row,31.5).lift>.95)
assert(illustratedPose(row,33).brake>.6)
assert.equal(illustratedPose(row,36).speed,0)


console.log("PASS single shared 38s pose, 9,124 frames, condition control, blinks, gaze, brake")
