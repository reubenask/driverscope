import assert from 'node:assert/strict';
import {compare,keys,reportCSV,stats,union} from '../coverage-study.js';

const V='visible',O='outside',B='blocked',X='invalid',U='unknown';
const camA=[V,V,B,B],camB=[O,V,V,B];
const records=status=>keys.map(key=>({key,status,reason:status===B?'Steering wheel':undefined}));
const bins=camA.map((a,i)=>({A:[records(a)],B:[records(a),records(camB[i])]}));
const comparison=compare(bins,1);
for(const key of keys){
  const a=comparison.A[key],b=comparison.B[key],second=b.cameras[1];
  assert.equal(a.pct,50);
  assert.equal(a.longest,2);
  assert.equal(a.first,2);
  assert.equal(a.reason,'Steering wheel');
  assert.deepEqual([a.start,a.end],[2,4]);
  assert.equal(second.pct,50);
  assert.equal(second.longest,1);
  assert.equal(second.first,0);
  assert.deepEqual([second.start,second.end],[0,1]);
  assert.deepEqual([second.visible,second.outside,second.blocked],[2,1,1]);
  assert.equal(b.pct,75);
  assert.equal(b.longest,1);
  assert.deepEqual([b.start,b.end],[3,4]);
  assert.equal(b.gain,25);
  assert.equal(b.delta,25);
  assert.equal(b.base.pct,50);
  assert.deepEqual(b.series.map(o=>o.status),[V,V,V,B]);
}
assert.equal(stats(['out-of-frame',V,V,'occluded'],1).longest,1);
const identical=compare(bins.map(({A})=>({A,B:[...A,...A]})),1);
assert.equal(identical.B.leftEye.gain,0);
assert.equal(identical.B.leftEye.delta,0);
const identicalPairs=compare(bins.map(({B})=>({A:B,B})),1);
assert.equal(identicalPairs.B.leftEye.delta,0);
assert.equal(identicalPairs.B.leftEye.gain,25);
const invalid=stats([V,B,O,X,O,U,B],2);
assert.deepEqual([invalid.visible,invalid.blocked,invalid.outside,invalid.invalid,invalid.unknown],[.5,1,1,.5,.5]);
assert.equal(invalid.pct,100/7);
assert.equal(invalid.longest,1);
assert.deepEqual([invalid.first,invalid.start,invalid.end],[.5,.5,1.5]);
assert.equal(stats([V,V],1).first,null);
assert.equal(stats([X,U],1).pct,null);
assert.equal(stats([X,U],1).longest,0);
assert.equal(stats([],1).pct,null);
assert.throws(()=>stats([V],0),RangeError);
assert.deepEqual(union([{status:B,reason:'Arm'},{status:B,reason:'Seat'}]),{status:B,reason:'Arm + Seat'});
assert.equal(union([U,O]).status,U);
assert.equal(union([B,X]).status,X);
assert.equal(union([B,O]).status,B);
assert.equal(union([X,U,V]).status,V);
assert.equal(union([]).status,U);
assert.equal(union([null,{}]).status,U);
const partial=compare([
  {A:[records(B).slice(1)],B:[records(O),records(B).reverse()]},
  {A:[records(V)],B:[records(O)]},
  {A:[records(X)],B:[records(V),records(U)]}
],1);
assert.equal(partial.A.leftEye.unknown,1);
assert.equal(partial.A.leftEye.invalid,1);
assert.equal(partial.A.rightEye.unknown,0);
assert.equal(partial.B.leftEye.unknown,1);
assert.equal(partial.B.leftEye.series[0].status,B);
assert.equal(partial.B.leftEye.gain,null);
assert.equal(partial.B.leftEye.delta,null);

// Exactly 380 samples cover [0,38). The last 100 ms must appear once.
const full=Array.from({length:380},(_,i)=>i===379?B:V);
const clip=stats(full,10);
assert.deepEqual([clip.visible,clip.blocked,clip.longest,clip.start,clip.end],[37.9,.1,.1,37.9,38]);
assert.equal(stats(full.map(()=>B),10).longest,38);
const camera={position:[-.015,1.1,.715],target:[0,.88,.22],quaternion:[0,.0123456789101112,0,1],
  fov:78,aspect:16/9,near:.015,far:8};
const setups={A:{cameras:[camera],required:['leftEye']},B:{cameras:[camera,camera],required:keys}};
const missing=compare([{A:[records(O)],B:[records(B)]}],1,setups);
assert.equal(missing.B.leftEye.series[0].status,U);
const input={setups,frames:bins,hz:1,version:'fixture-v1'};
const csv=reportCSV(input);
assert.equal(reportCSV(input),csv);
assert.ok(csv.includes('fixture-v1'));
assert.ok(csv.includes('sample_hz,1\r\n'));
assert.ok(csv.includes('-.015')||csv.includes('-0.015'));
assert.ok(csv.includes('0.0123456789101112'));
const rows=csv.trimEnd().split('\r\n');
const header=rows[0].split(',');
const parse=row=>Object.fromEntries(row.split(',').map((v,i)=>[header[i],v]));
const summary=rows.filter(r=>r.startsWith('summary,')).map(parse);
assert.equal(summary.length,30);
const test=summary.find(r=>r.setup==='B'&&r.landmark==='leftEye'&&r.camera==='union');
assert.equal(test.gain_over_camera_1_pp,'25');
assert.equal(test.change_from_A_union_pp,'25');
assert.equal(test.first_failure_cause,'Steering wheel');
assert.equal(test.first_failure_s,'3');
assert.equal(test.required,'true');
assert.equal(summary.find(r=>r.setup==='A'&&r.landmark==='rightEye').required,'false');
const samples=rows.filter(r=>r.startsWith('sample,')).map(parse);
assert.equal(samples.length,30*4);
assert.equal(samples.at(-1).bin_start_s,'3');
assert.equal(samples.at(-1).bin_end_s,'4');
const escaped=reportCSV({...input,version:'sample, "quoted"'});
assert.ok(escaped.includes('"sample, ""quoted"""'));
console.log('Coverage comparison passed. A 50% / 2 s, B 50% / 1 s, union 75% / 1 s, +25 pp. Missing data, identity, half-open bins and CSV checks passed.');
