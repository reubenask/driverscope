import assert from 'node:assert/strict';
import {initialEnvironment,pairAt,difference} from '../environment-clock.js';
import {editAt,encodeTrace,captureAt,FRAMES,missingWeatherTrace} from '../environment-study.js';
import {conditionPatch} from '../environment-weather.js';

const single=initialEnvironment();
assert.equal(single.comparing,false);
for(const frame of [0,119,120,FRAMES-1]){
 const capture=captureAt(single.trace,frame);
 assert.equal(capture.event.settings.period,'Day');
 assert.equal(capture.event.settings.cloud,0);
 assert.equal(capture.arrival,null);
}
const data=initialEnvironment({demo:true});
assert.equal(data.baseline,null);
assert.equal(data.link,'independent');
const originals=data.traces.map(encodeTrace);
for(let frame=0;frame<FRAMES;frame++){
 data.frame=frame;
 const pair=pairAt(data);
 assert.deepEqual(pair.map(s=>s.period),frame<120?['Day','Night']:['Night','Day']);
 for(const baseline of [null,0,1]){
  data.baseline=baseline;
  assert.deepEqual(pairAt(data),pair);
  assert.equal(difference('rain',pair,baseline),baseline==null?'':'0 pp');
  assert.equal(difference('period',pair,baseline),baseline==null?'':'Changed');
 }
}
data.active=1;
data.frame=119;
data.trace=editAt(data.trace,119,{...conditionPatch('Rain'),visor:true});
assert.equal(encodeTrace(data.traces[0]),originals[0]);
assert.equal(captureAt(data.trace,119).original.settings.rain,0);
assert.equal(captureAt(data.trace,119).arrival,4.1);
const edited=data.traces.map(encodeTrace);
const pair=pairAt(data);
assert.equal(difference('rain',pair,0),'+80 pp');
assert.equal(difference('rain',pair,1),'−80 pp');
assert.equal(difference('rain',pair,null),'');
assert.equal(difference('visor',pair,0),'Changed');
for(const [a,b,delta] of [[359,2,'+3°'],[2,359,'−3°'],[0,360,'0°'],[270,90,'−180°'],[90,270,'+180°']]){
 assert.equal(difference('azimuth',[{azimuth:a},{azimuth:b}],0),delta);
}
assert.equal(difference('altitude',[{altitude:5},{altitude:3.23}],1),'+1.77°');
assert.equal(difference('interior',[{},{interior:0}],0),'Unknown');
for(const [value,rounded] of [[.125,.13],[.003,.003]]){
 const readings=[{rain:0},{rain:value}];
 assert.equal(difference('rain',readings,0),'+'+rounded+' pp');
 assert.equal(difference('rain',readings,1),'−'+rounded+' pp');
}
for(const active of [1,0]){
 data.active=active;
 data.link='match';
 assert.deepEqual(pairAt(data),[pair[active],pair[active]]);
 data.link='auto';
 assert.equal(pairAt(data)[1-active].period,pair[1-active].period);
 assert.equal(pairAt(data)[1-active].rain,pair[active].rain);
 data.link='Snow';
 assert.equal(pairAt(data)[1-active].period,pair[active].period);
 assert.equal(pairAt(data)[1-active].snow,82);
 data.link='independent';
 assert.deepEqual(pairAt(data),pair);
}
for(const frame of [120,118,119,1139,119]){
 data.frame=frame;
 assert.equal(pairAt(data)[1].rain,frame===119?80:0);
}
assert.deepEqual(data.traces.map(encodeTrace),edited);
data.active=1;
data.trace=missingWeatherTrace();
data.baseline=0;
assert.equal(captureAt(data.trace,119).original,null);
assert.equal(pairAt(data)[1].period,'Night');
assert.equal(encodeTrace(data.traces[0]),originals[0]);
Object.assign(data,initialEnvironment({demo:true}));
assert.deepEqual(data.traces.map(encodeTrace),originals);
assert.equal(data.trace,data.traces[0]);
console.log('Paired scenarios passed. All 1,140 frames in three roles, independent edits, ±80 pp, wraparound, missing source, preview links, reset and reverse seek.');
