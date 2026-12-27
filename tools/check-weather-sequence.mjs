import assert from 'node:assert/strict';
import {preset} from '../environment-study.js';
import {conditionPatch} from '../environment-weather.js';
import {sessionDuration,weatherSequence,weatherAt,windTravel} from '../weather-sequence.js';

assert.equal(sessionDuration,600);
const kinds=['Rain','Windy','Snow','Cloudy','Fog'];
const base=Object.freeze({...preset('Day'),shirt:'Slate',visor:true,interior:33,
 dash:62,cabinLux:null,source:'synthetic test',frame:119});
const scheduled=weatherSequence({target:'Rain'});
assert.deepEqual(scheduled,[{name:'Rain',start:300,end:345}]);
const rainAt=t=>weatherAt(base,scheduled,t);
for(const t of [0,299.99,300,345,345.01,600])assert.equal(rainAt(t),base);
assert.equal(rainAt(301).rain,12.5);
assert.equal(rainAt(302).rain,40);
assert.deepEqual(rainAt(302),rainAt(343));
assert.deepEqual(rainAt(304),{...base,cloud:88,rain:80,fog:12,wind:38});
assert.deepEqual(rainAt(341),rainAt(304));
assert.ok(rainAt(300.01).rain>0&&rainAt(344.99).rain>0);
for(const target of kinds){
 for(const start of [0,300,540]){
  const events=weatherSequence({target,start});
  assert.deepEqual(events,[{name:target,start,end:start+45}]);
  for(const period of ['Day','Night','Dawn','Dusk']){
   const s=Object.freeze({...preset(period),wind:81,fog:26,snow:17});
   assert.deepEqual(weatherAt(s,events,start+20),{...s,...conditionPatch(target)});
   assert.equal(weatherAt(s,events,start+45),s);
  }
 }
}
for(const start of [-1,1.5,556,'300',NaN])assert.throws(()=>weatherSequence({target:'Rain',start}),RangeError);
for(const duration of [59,60.5,1801,NaN])assert.throws(()=>weatherSequence({duration}),RangeError);
for(const duration of [60,120,300,420,600,900,1800]){
 assert.deepEqual(weatherSequence({target:'Steady',duration}),[]);
 const events=weatherSequence({duration,seed:7});
 assert.ok(events.length&&events.every(e=>e.end<=duration&&e.start<e.end));
 assert.equal(weatherSequence({target:'Rain',duration,start:duration-45})[0].end,duration);
 assert.throws(()=>weatherSequence({target:'Rain',duration,start:duration-44}),RangeError);
}
assert.throws(()=>weatherSequence({target:'Unknown'}),RangeError);
assert.throws(()=>weatherSequence({seed:Infinity}),RangeError);

const sequence=weatherSequence();
assert.deepEqual(sequence[0],{name:'Rain',start:12,end:31});
assert.deepEqual(sequence,weatherSequence({target:'Surprise',seed:1}));
assert.notDeepEqual(sequence,weatherSequence({seed:2}));
for(const seed of [...Array(256).keys(),4294967295]){
 const events=weatherSequence({seed});
 assert.deepEqual(events,weatherSequence({seed}));
 assert.ok(events[0].start>=7&&events[0].start<=14);
 assert.ok(['Rain','Snow','Windy'].includes(events[0].name));
 assert.deepEqual(new Set(events.slice(0,5).map(e=>e.name)),new Set(kinds));
 assert.ok(events.at(-1).end>540);
 for(const [i,{name,start,end}] of events.entries()){
  assert.ok(Number.isInteger(start)&&Number.isInteger(end));
  assert.ok(end-start>=16&&end<=sessionDuration);
  if(i){
   assert.ok(start>events[i-1].end);
   assert.notEqual(name,events[i-1].name);
  }
  assert.equal(weatherAt(base,events,end),base);
 }
}

// Exact integral in percent-seconds, independent of display frame rate.
const windy=Object.freeze({...base,wind:90});
const gust=weatherSequence({target:'Windy'});
for(const t of [0,299.99,300,301.5,304,341,345,600]){
 assert.equal(windTravel(windy,[],t),90*t);
 assert.equal(windTravel(windy,gust,t),90*t);
}
for(const [t,area] of [[300,0],[302,.375],[304,2],[341,39],[343,40.625],[345,41],[600,41]]){
 assert.equal(windTravel(base,scheduled,t),38*area);
}
const breeze=Object.freeze({...base,wind:23});
for(const t of [299.999,300,300.001,302,304,330,341,343,345,345.001]){
 const d=.0001;
 const slope=(windTravel(breeze,scheduled,t+d)-windTravel(breeze,scheduled,t-d))/(2*d);
 assert.ok(Math.abs(slope-weatherAt(breeze,scheduled,t).wind)<1e-6);
}

// Seek backward through a ten-minute replay. Rendering must never depend
// on which events were previously sampled or how many loops the driver ran.
const frames=sessionDuration*30;
const snapshot=t=>[weatherAt(breeze,sequence,t),windTravel(breeze,sequence,t)];
const forward=Array.from({length:frames+1},(_,i)=>snapshot(i/30));
for(let i=frames;i>=0;i--){
 const [s,travel]=snapshot(i/30);
 assert.deepEqual([s,travel],forward[i]);
 if(i)assert.ok(travel>=forward[i-1][1]);
 for(const key of Object.keys(breeze)){
  if(!['wind','fog','rain','snow','cloud'].includes(key))assert.equal(s[key],breeze[key]);
 }
}
console.log('Weather sequence passed. Five scheduled conditions, 257 seeds, 18,001 replay samples, smooth wind travel and unchanged non-weather fields.');
