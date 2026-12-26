import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eventCSV,events} from '../sync-events.js';
import {parseSignals,syntheticCSV} from '../sync-data.js';
import {sync,windowFor} from '../sync-study.js';

const file=readFileSync(new URL('../examples/synthetic-events.csv',import.meta.url));
assert.deepEqual(file,Buffer.from(eventCSV()));
for(const at of [NaN,Infinity,1,86400])assert.throws(()=>eventCSV(at),RangeError);
const defaults={selected:'foot',delayMs:0,factor:1,loss:'none',start:0,end:8};
const study=(channels,settings)=>sync(channels,{...defaults,...settings});
const read=(channels,settings)=>events(study(channels,settings));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' differs from '+b);

for(const at of [2,32]){
  const channels=parseSignals(eventCSV(at));
  const [camera,pedal]=channels;
  assert.deepEqual(channels.map(c=>[c.id,c.hz,c.sourceUnit,c.unit,c.offsetMs,c.samples.length]),[
    ['foot',30,'fraction','%',250,240],['brake',100,'%','%',0,800]
  ]);
  const {start,end}=windowFor(channels);
  assert.deepEqual([start,end],[at-2,at+6]);
  const run=study(channels,{start,end});
  const result=events(run);
  assert.deepEqual(result,{
    raw:{foot:at+.25,brake:at+.1,deltaMs:150},
    aligned:{foot:at,brake:at+.1,deltaMs:-100}
  });
  const first=camera.samples.findIndex(s=>s.value===100);
  const onset=pedal.samples.find(s=>s.value>0);
  assert.equal(first,60);
  assert.equal(onset.t,at+.1);
  // Four frame labels (60,61,62,63) span three elapsed intervals.
  near((result.aligned.brake-result.aligned.foot)*camera.hz,3);
  near(camera.samples[first+3].t-camera.offsetMs/1000,onset.t);
  assert.equal(camera.samples.filter(s=>s.status==='missing').length,1);
  const missing={status:'missing',value:null,sampleTime:at+.75};
  assert.deepEqual(run.rows[0].raw[55],missing);
  assert.deepEqual(run.rows[0].aligned[50],missing);
  assert.equal(run.rows[0].aligned.filter(r=>r.status==='missing').length,1);

  // Independent transport trial. The device is synchronized, so the only
  // time shift now comes from the selected camera's simulated latency.
  const syncedCamera={...camera,clock:'scenario',offsetMs:0,
    samples:camera.samples.map(s=>({...s,t:s.t-.25}))};
  const noLatency=read([syncedCamera,pedal],{start,end});
  assert.deepEqual(noLatency.raw,noLatency.aligned);
  assert.equal(noLatency.raw.deltaMs,-100);
  const transport=study([syncedCamera,pedal],{start,end,delayMs:250});
  assert.deepEqual(events(transport),result);
  const missingCapture={...missing,sampleTime:at+.5};
  assert.deepEqual(transport.rows[0].raw[55],missingCapture);
  assert.deepEqual(transport.rows[0].aligned[50],missingCapture);
  assert.equal(transport.rows[0].aligned.filter(r=>r.status==='missing').length,1);
  assert.deepEqual(transport.rows[1].raw,transport.rows[1].aligned);

  // Events come from native retained observations, independent of plotted
  // points. Neither a non-grid delay nor decimation may force a 50 ms snap.
  const delayed=read(channels,{start,end,delayMs:17});
  near(delayed.raw.foot,at+.267);
  assert.equal(delayed.raw.deltaMs,167);
  assert.deepEqual(delayed.aligned,result.aligned);
  const reduced=read(channels,{start,end,selected:'brake',factor:4});
  near(reduced.raw.brake,at+.12);
  assert.equal(reduced.raw.deltaMs,130);
  assert.equal(reduced.aligned.deltaMs,-120);
  for(const selected of ['foot','brake'])for(const loss of ['gap','channel']){
    const lost=read(channels,{start,end,selected,loss});
    for(const mode of ['raw','aligned']){
      assert.equal(lost[mode][selected],null);
      assert.equal(lost[mode].deltaMs,null);
    }
  }
}

const channels=parseSignals(eventCSV());
const clean=read(channels);
const unknown=read([{...channels[0],offsetMs:null},channels[1]]);
assert.deepEqual(unknown.raw,clean.raw);
assert.deepEqual(unknown.aligned,{foot:null,brake:2.1,deltaMs:null});
assert.equal(read([channels[0]]).raw.brake,null);
const shifted=read(parseSignals(eventCSV(2.013)));
near(shifted.aligned.foot,2.013);
near(shifted.aligned.brake,2.113);
assert.equal(shifted.aligned.deltaMs,-100);

// A right boundary is exclusive. With no preceding baseline in the window,
// a positive first observation cannot timestamp an onset at its left edge.
assert.equal(read(channels,{end:2}).aligned.foot,null);
assert.equal(read(channels,{end:2.1}).aligned.brake,null);
assert.equal(read(channels,{end:2.25}).raw.foot,null);
assert.equal(read(channels,{start:2}).aligned.foot,null);
assert.equal(read(channels,{start:2.1}).raw.brake,null);
const clipped=read(channels,{delayMs:500,end:2.5});
assert.equal(clipped.raw.deltaMs,null);
assert.deepEqual(clipped.aligned,clean.aligned);

// A missing onset cannot become a later event just because the next
// recorded value is still high. Absences on skipped ticks also matter.
for(const kind of ['missing','unavailable','omitted']){
  const copy=structuredClone(channels);
  const {samples}=copy[0];
  if(kind==='omitted')samples.splice(60,1);
  else samples[60]={t:2.25,value:null,status:kind};
  assert.equal(read(copy).raw.foot,null);
  assert.equal(read(copy).aligned.deltaMs,null);
}
const interrupted=structuredClone(channels);
Object.assign(interrupted[0].samples[59],{value:null,status:'missing'});
assert.equal(read(interrupted,{factor:2}).aligned.foot,null);

// Native 40 Hz brake onset in Twin Signals occurs between plot ticks.
const twin=read(parseSignals(syntheticCSV()),{start:30,end:38});
assert.deepEqual(twin.aligned,{foot:32,brake:32.025,deltaMs:-25});
console.log('Native events passed · both origins +150 ms raw / −100 ms aligned, three elapsed camera intervals, window and loss checks');
