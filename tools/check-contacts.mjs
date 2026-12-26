import assert from 'node:assert/strict';
import {duration,pedalsAt,sample} from '../motion.js';

// Seek both ways across each transition, then replay and hold the stop.
for(const [t,state,count,target] of [
 [0,'Accelerator',1],[8,'Accelerator',1],[8.12,'In transit',1,'brake'],
 [8.86,'Brake',2],[9.5,'Brake',2],[10.14,'In transit',2,'gas'],
 [10.9,'Accelerator',3],[20,'In transit',3,'brake'],[20.76,'Brake',4],
 [22.2,'In transit',4,'gas'],[22.93,'Accelerator',5],[30.99,'Accelerator',5],
 [31,'In transit',5,'brake'],[31.979,'In transit',5,'brake'],[31.98,'Brake',6],
 [duration,'Brake',6],[31.5,'In transit',5,'brake'],[30,'Accelerator',5],
 [22.5,'In transit',4,'gas'],[9.5,'Brake',2],[33,'Brake',6],
 [33,'Brake',6],[duration,'Brake',6],[0,'Accelerator',1]
]){
 const expected={left:{state:'Footrest',contacts:0},right:{state,contacts:count},
   acceleratorCount:Math.ceil(count/2),brakeCount:Math.floor(count/2)};
 assert.deepEqual(pedalsAt(t).feet,expected);
 assert.deepEqual(sample(t).feet,expected);
 if(target)assert.equal(pedalsAt(t).pedalTarget,target);
}

let previousSpeed=36,previousThrottle=.28;
for(let frame=0;frame<=duration*60;frame++){
 const s=sample(frame/60);
 if(s.t<30){
  assert.ok(s.speed>=30&&s.speed<=42);
  assert.ok(Math.abs(s.speed-previousSpeed)<.08,'Abrupt cruise speed change at '+s.t);
  if(Math.min(s.throttle,previousThrottle)>=.28)assert.ok(s.speed>=previousSpeed-1e-8);
  if(Math.max(s.throttle,previousThrottle)<=.28)assert.ok(s.speed<=previousSpeed+1e-8);
  if(s.t>=26.28&&s.t<=28.1)assert.equal(s.throttle,.28);
 }else assert.ok(s.speed>=0&&s.speed<=previousSpeed+1e-8);
 previousSpeed=s.speed;
 previousThrottle=s.throttle;
 if(s.throttle>0)assert.equal(s.feet.right.state,'Accelerator');
 if(s.brake>0)assert.equal(s.feet.right.state,'Brake');
 if(s.feet.right.state==='In transit')assert.ok(s.brake===0&&s.throttle===0);
}
assert.equal(sample(0).throttle,.28);
assert.equal(sample(2.23).closedTravel,null);
assert.equal(sample(26.24).closedTravel,null);
const trip=sample(28).closedTravel;
assert.equal(trip.seconds.toFixed(2),'1.58');
assert.equal(trip.metres.toFixed(1),'15.4');
assert.deepEqual(sample(duration).closedTravel,trip);
assert.ok(sample(26.84).closedTravel.metres<trip.metres);
assert.equal(sample(0).closedTravel,null);
assert.equal(sample(0).speed,36);
assert.equal(sample(9.5).brake,.14);
assert.equal(sample(21.75).brake,.11);
assert.equal(sample(30).throttle,.28);
assert.equal(sample(30).speed,36);
assert.ok(sample(31.49).lift>.99);
assert.equal(sample(31.98).brake,0);
assert.ok(sample(32).speed<36&&sample(32).speed>33);
assert.equal(sample(10.95).action,'Coasting');
const slope=t=>(sample(t+.01).speed-sample(t-.01).speed)/.02;
assert.ok(slope(31.5)<0&&Math.abs(slope(8.5)-slope(31.5))<1e-8);
assert.equal(sample(33).brake,.68);
assert.equal(sample(duration).speed,0);
assert.ok(Math.abs(sample(duration).brake-.32)<1e-9);
console.log('Foot contacts, seeking, replay, pedal travel and speed passed');
