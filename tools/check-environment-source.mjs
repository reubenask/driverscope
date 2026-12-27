import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  FPS,FRAMES,maxTraceBytes,preset,syntheticTrace,missingWeatherTrace,
  originalAt,captureAt,editAt,decodeTrace,encodeTrace
} from '../environment-study.js';

const file=readFileSync(new URL('../examples/synthetic-missing-weather.json',import.meta.url),'utf8');
assert.equal(file,encodeTrace(missingWeatherTrace()));
const trace=decodeTrace(file);
const canonical=t=>{
  const bytes=encodeTrace(t);
  const roundTrip=decodeTrace(bytes);
  assert.equal(encodeTrace(roundTrip),bytes);
  assert.deepEqual(roundTrip,t);
  return roundTrip;
};
assert.deepEqual(trace.sourceWeather,[{frame:120,time:4,settings:preset('Day')}]);
assert.equal(trace.eventsRole,'replay appearance');
assert.equal(trace.beforeFirstObservation,'not recorded');
assert.equal(captureAt(trace,120).arrival,4.02);
assert.equal(captureAt(trace,119).arrival,4.1);
for(let frame=FRAMES-1;frame>=0;frame--){
  const {original,event,cabinLux}=captureAt(trace,frame);
  assert.equal(original,frame<120?null:trace.sourceWeather[0]);
  assert.equal(event.settings.period,frame<120?'Night':'Day');
  assert.equal(cabinLux,null);
}

const changed=editAt(editAt(trace,120,preset('Dusk')),120,{rain:72});
assert.equal(changed.events[1].edited,true);
assert.equal(changed.events[1].settings.rain,72);
assert.equal(changed.events[1].settings.period,'Dusk');
assert.equal(changed.sourceWeather,trace.sourceWeather);
assert.equal(originalAt(changed,120).settings.period,'Day');
assert.equal(originalAt(changed,120).settings.rain,0);
assert.equal(originalAt(changed,119),null);
assert.throws(()=>{changed.sourceWeather=[]},TypeError);
assert.throws(()=>{changed.sourceWeather[0].settings.rain=27},TypeError);
assert.throws(()=>{changed.sourceWeather[0].time=0},TypeError);
assert.throws(()=>{changed.sourceWeather.pop()},TypeError);
assert.throws(()=>{changed.arrivals[0].arrival=0},TypeError);
assert.equal(encodeTrace(trace),file);
canonical(changed);

// A constant, explicitly chosen appearance can span any number of changes
// in sparse observations, including gaps and partial weather information.
const held={...trace,events:trace.events.slice(0,1),sourceWeather:[]};
const absent=canonical(held);
for(const f of [0,119,120,1139])assert.equal(originalAt(absent,f),null);
const sparse=canonical({...held,sourceWeather:[
  {frame:119,time:3.966667,settings:{rain:0}},
  {frame:120,time:4,settings:null},
  {frame:121,time:4.033333,settings:{period:'Day',fog:25}}
]});
assert.deepEqual(originalAt(sparse,150).settings,{period:'Day',fog:25});
assert.equal(originalAt(sparse,120),null);
assert.deepEqual(originalAt(sparse,119),{frame:119,time:3.966667,settings:{rain:0}});
assert.equal(originalAt(sparse,118),null);
assert.equal(captureAt(sparse,150).event.settings.period,'Night');

// Round-tripping v1 before edits is byte stable. The first edit snapshots
// every unaltered source row, including the one about to be replaced.
const old=syntheticTrace();
old.source='Synthetic · alternate clock precision';
old.events[1]={...old.events[1],frame:119,time:3.966667,cabinLux:0};
old.arrivals[0].time=3.966667;
const imported=canonical(old);
const migrated=canonical(editAt(editAt(imported,119,preset('Day')),0,{rain:50}));
assert.equal(migrated.schema,'driverscope.environment.v2');
assert.deepEqual(migrated.sourceWeather,old.events.map(({frame,time,settings})=>({frame,time,settings})));
assert.equal(migrated.events[1].time,3.966667);
assert.equal(captureAt(migrated,119).cabinLux,0);
assert.equal(captureAt(migrated,120).cabinLux,null);
for(const key of ['arrivals','source','provenance'])assert.deepEqual(migrated[key],old[key]);
assert.equal(migrated.sourceWeather[0].settings.rain,0);
assert.equal(migrated.events[0].settings.rain,50);
assert.deepEqual(old,imported);

// A pre-v2 edit could have replaced a different observation. Carrying the
// previous value over it or treating the edit as evidence would both mislead.
old.events.splice(1,0,{...old.events[0],frame:30,time:1,settings:preset('Dawn'),edited:true});
const legacy=canonical(decodeTrace(JSON.stringify(old)));
assert.equal(legacy.sourceWeather[1].settings,null);
assert.equal(originalAt(legacy,29).settings.period,'Day');
assert.equal(originalAt(legacy,30),null);
assert.equal(originalAt(legacy,118),null);
assert.equal(originalAt(legacy,119).settings.period,'Night');
assert.equal(captureAt(legacy,30).event.settings.period,'Dawn');

const row=trace.sourceWeather[0];
const invalid=[
  {beforeFirstObservation:'Day'},{eventsRole:'observed'},{sourceWeather:undefined},
  {sourceWeather:[]},{sourceWeather:[row,row]},{sourceWeather:[row,{...row,frame:0,time:0}]},
  {events:[{...trace.events[0],edited:false}]},
  {events:[{...trace.events[0],edited:true}, {...trace.events[1],settings:preset('Night')}]},
  {sourceWeather:[row,{frame:150,time:5,settings:null}]},
  ...[{time:4.01},{settings:{}},{settings:{rain:101}},{settings:{period:'bad'}},{edited:true},
      {frame:0.5},{frame:1140,time:38},{settings:{speed:35}},{settings:{period:'Day'}}]
    .map(patch=>({sourceWeather:[{...row,...patch}]}))
];
for(const patch of invalid){
  assert.throws(()=>decodeTrace(JSON.stringify({...trace,...patch})));
  assert.throws(()=>encodeTrace({...trace,...patch}));
}
assert.throws(()=>decodeTrace(' '.repeat(maxTraceBytes)+file));
assert.throws(()=>editAt(trace,0,{sourceWeather:[]}));

// Two streams at maximum density can exceed the original v1 limit.
const dense=syntheticTrace();
const precise=Object.fromEntries(Object.entries(preset('Day')).map(([k,v])=>
  [k,typeof v==='number'?1.2345678901234567e-102:v]));
dense.events=Array.from({length:FRAMES},(_,frame)=>({
  ...dense.events[0],frame,time:frame/FPS,settings:precise
}));
dense.arrivals=dense.events.map(({frame,time})=>({frame,time,arrival:time+.05}));
const large=editAt(canonical(dense),0,{rain:1});
const size=Buffer.byteLength(encodeTrace(large));
assert.ok(size>1024*1024&&size<=maxTraceBytes);
canonical(large);
console.log('Source weather passed · 1,140 reversed frames, immutable originals, preserved v1 lux and capture times, late and absent observations, legacy gaps, '+invalid.length+' invalid cases and '+size+' byte v2 round trip.');
