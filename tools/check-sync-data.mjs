import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pedalsAt} from '../motion.js';
import {header,limits,parseSignals,syntheticCSV} from '../sync-data.js';

assert.equal(header,'channel,timestamp_s,clock,offset_ms,rate_hz,unit,value,status,source');
const csv=(...rows)=>[header,...rows].join('\n');
const parse=(...rows)=>parseSignals(csv(...rows));
const file=example=>readFileSync(new URL('../examples/synthetic-'+example+'.csv',import.meta.url));
for(const example of ['clean','gaps']){
  const generated=syntheticCSV(example);
  assert.equal(syntheticCSV(example),generated);
  assert.deepEqual(file(example),Buffer.from(generated),'Download differs from '+example+' fixture');
}
assert.throws(()=>syntheticCSV('other'),/Unknown synthetic/);

const clean=parseSignals(syntheticCSV());
const gaps=parseSignals(syntheticCSV('gaps'));
assert.deepEqual(clean.map(c=>c.id),['foot','brake','speed','decel']);
assert.deepEqual(clean.map(c=>c.hz),[20,40,10,20]);
assert.deepEqual(clean.map(c=>c.unit),['%','%','km/h','m/s2']);
assert.deepEqual(gaps.map(c=>c.sourceUnit),['fraction','fraction','m/s','g']);
assert.deepEqual(gaps.map(c=>c.offsetMs),[0,250,0,null]);
assert.deepEqual(gaps.map(c=>c.clock),['scenario','device','scenario','device']);
assert.equal(gaps[1].samples.at(-1).t,38.225,'Preserve raw ticks beyond scenario window');
let count=0,missing=0,unavailable=0;
for(const [i,c] of clean.entries()){
  assert.equal(c.sourceUnit,c.unit);
  assert.equal(c.offsetMs,0);
  assert.equal(c.clock,'scenario');
  assert.equal(c.source,'synthetic');
  assert.equal(c.samples.length,c.hz*8);
  assert.equal(gaps[i].samples.length,c.samples.length);
  assert.equal(gaps[i].unit,c.unit);
  for(const [j,sample] of c.samples.entries()){
    const t=30+j/c.hz;
    const state=pedalsAt(t);
    const expected=[state.transfer*100,state.brake*100,state.speed,
      Math.max(0,(state.speed-pedalsAt(t+.001).speed)/.0036)][i];
    assert.deepEqual(sample,{t,value:expected,status:'ok'});
    const other=gaps[i].samples[j];
    assert.ok(Math.abs(other.t-t-[0,.25,0,.375][i])<1e-12);
    if(i===0&&t>=31.25&&t<31.7){
      assert.equal(other.status,'missing');
      assert.equal(other.value,null);
      missing++;
    }else if(i===2&&t>=33&&t<33.8){
      assert.equal(other.status,'unavailable');
      assert.equal(other.value,null);
      unavailable++;
    }else{
      assert.equal(other.status,'ok');
      assert.ok(Math.abs(other.value-expected)<1e-12,'Mixed unit mismatch at '+c.id+' '+t);
    }
    count++;
  }
}
assert.deepEqual([count,missing,unavailable],[720,9,8]);

// Clocks are independent. Samples can be interleaved and may straddle
// the active window. An unknown device offset must remain distinct from 0.
const [foot,brake,speed,decel]=parse(
  'speed,29.6,device,-400,10,m/s,1e1,ok,user',
  'brake,30.25,device,250,40,fraction,.25,ok,user',
  'foot,30,scenario,0,20,fraction,.5,ok,user',
  'speed,29.7,device,-400,10,m/s,,missing,user',
  'decel,32,device,,5,g,1,ok,user');
assert.deepEqual(foot,{id:'foot',unit:'%',sourceUnit:'fraction',hz:20,clock:'scenario',
  offsetMs:0,source:'user',samples:[{t:30,value:50,status:'ok'}]});
assert.equal(brake.samples[0].value,25);
assert.equal(brake.samples[0].t-brake.offsetMs/1000,30);
assert.equal(speed.samples[0].t-speed.offsetMs/1000,30);
assert.equal(speed.samples[0].value,36);
assert.deepEqual(speed.samples[1],{t:29.7,value:null,status:'missing'});
assert.equal(decel.samples[0].value,9.80665);
assert.equal(decel.offsetMs,null);
const first='foot,30,scenario,0,20,%,0,ok,user';
assert.equal(parse(first).length,1,'Absent channels must not become invented measurements');
assert.deepEqual(parseSignals('\uFEFF'+header+'\r\n'+first.replace('foot','"foot"')+'\r\n'),parse(first));
assert.deepEqual(parse('foot,30,scenario,0,20,%,,unavailable,user')[0].samples,
  [{t:30,value:null,status:'unavailable'}]);

assert.throws(()=>parseSignals(null),/CSV text/);
assert.throws(()=>parseSignals(''),/header/);
assert.throws(()=>parseSignals(header),/no samples/);
assert.throws(()=>parseSignals(header.replace('unit','units')+'\n'+first),/header/);
assert.throws(()=>parse(first,first),/Duplicate/);
assert.throws(()=>parse(first,first.replace(',30,',',29,')),/Out-of-order/);
for(const row of ['foot,31,scenario,0,30,%,0,ok,user','foot,31,scenario,0,20,fraction,0,ok,user',
    'foot,31,scenario,0,20,%,0,ok,synthetic','foot,31,device,0,20,%,0,ok,user']){
  assert.throws(()=>parse(first,row),/Inconsistent metadata/);
}
assert.throws(()=>parse('foot,30,device,,20,%,0,ok,user','foot,31,device,0,20,%,0,ok,user'),/Inconsistent/);
for(const row of [
  first+',extra',first.slice(0,-5),'"'+first,first.replace('foot','constructor'),
  first.replace('foot','__proto__'),first.replace('%','toString'),first.replace('scenario','wall'),
  first.replace('user','=1+1'),first.replace('ok','other'),first.replace('ok','missing'),
  first.replace('ok','unavailable'),first.replace('scenario,0','scenario,1'),
  first.replace('scenario,0','scenario,'),first.replace('scenario,0','device,86400001'),
  first.replace(',30,',',-1,'),first.replace(',30,',',86401,'),first.replace(',20,',',0,'),
  first.replace(',20,',',1001,'),first.replace(',20,',',.01,'),
  'brake,30,device,,20,fraction,1.001,ok,user','decel,30,scenario,0,20,g,-1,ok,user',
  'speed,30,scenario,0,20,m/s,300,ok,user','decel,30,scenario,0,20,m/s2,101,ok,user'
])assert.throws(()=>parse(row),/^Error: Row 2/,row);
for(const bad of ['','NaN','1e400','Infinity','-Infinity','1%','0xff','1 2','-1','101']){
  assert.throws(()=>parse(first.replace('%,0,','%,'+bad+',')),/Row 2/);
}
assert.throws(()=>parseSignals('x'.repeat(limits.bytes+1)),/MiB/);
assert.throws(()=>parseSignals('é'.repeat(limits.bytes/2+1)),/MiB/);
assert.throws(()=>parseSignals(header+'\n'+(first+'\n').repeat(limits.rows+1)),/32,000/);
console.log('Signal imports passed · 720 ticks per example, byte-identical downloads, clock/unit conversion and rejection checks');
