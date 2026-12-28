import assert from 'node:assert/strict';
import {createGazeStudy} from '../gaze-study.js';
import {sample} from '../motion.js';

const study=createGazeStudy(),{at,events,visits,blinks,closures,fixations}=study;
assert.equal(blinks.length,10);
assert.equal(closures.length,1);
assert.equal(visits.length,20);
assert.equal(fixations.length,22);
assert.equal(events.length,8);
for(const [time,area] of [[0,'Road ahead'],[5.45,'Rearview mirror'],[9.5,'Left mirror'],
  [13.6,'Right mirror'],[17.55,'Instruments'],[33.4,'Road ahead']]){
 const f=at(time);
 assert.ok(f.valid&&f.fixation);
 assert.equal(f.visit.area,area);
 assert.equal(f.area,area);
 assert.ok(events.some(e=>e.time===time));
}
// One visit can contain more than one fixation. The eyes shift within
// the same road region even though the head continues facing forward.
assert.equal(at(.65).visit,at(1.5).visit);
assert.notEqual(at(.65).fixation,at(1.5).fixation);
assert.equal(at(1.14).fixation,null);
assert.equal(at(4.21).valid,true);
assert.equal(at(4.21).area,null);
assert.equal(at(4.21).visit,null);
assert.equal(at(4.21).fixation,null);
assert.equal(at(2.1499).blink,null);
assert.equal(at(2.15).blink,blinks[0]);
assert.equal(at(2.3099).blink,blinks[0]);
assert.equal(at(2.31).blink,null);
assert.equal(at(2.31).visit,visits[1]);
assert.equal(at(26.84).closure,closures[0]);
assert.equal(at(26.84).blinkCount,at(28.08).blinkCount);
assert.equal(at(38).blinkCount,10);
assert.equal(at(2.22).blinkCount,1);
assert.equal(at(.5).blinkCount,0);
assert.equal(at(38),at(37.99));

const mapped=study.csv(true),free=study.csv(false);
assert.equal(mapped,createGazeStudy().csv(true));
assert.equal(free,study.csv());
assert.doesNotMatch(free,/Rearview mirror|Instruments|Road ahead|Left mirror|Right mirror/i);
const [header,...lines]=mapped.trim().split('\r\n'),names=header.split(',');
const freeLines=free.trim().split('\r\n').slice(1);
assert.equal(lines.length,3800);
assert.equal(freeLines.length,3800);
assert.doesNotMatch(header,/pupil/i);
for(const [i,line] of lines.entries()){
 const values=line.split(','),cell=name=>values[names.indexOf(name)];
 const f=at(i/100),s=sample(i/100);
 assert.equal(values.length,names.length);
 assert.equal(cell('source'),'simulation');
 assert.equal(cell('sample_hz'),'100');
 assert.equal(Number(cell('start_s')),i/100);
 assert.equal(Number(cell('end_s')),(i+1)/100);
 assert.equal(cell('mapping'),'scripted');
 assert.equal(cell('area'),f.area??'');
 assert.equal(cell('visit_id'),String(f.visit?.id??''));
 assert.equal(freeLines[i],[...values.slice(0,-3),'none','',''].join(','));
 assert.equal(f.valid,s.eyeState==='Open');
 if(!f.valid){
  assert.ok(!f.area&&!f.visit&&!f.fixation);
  assert.ok(Boolean(f.blink)!==Boolean(f.closure));
  for(const name of ['target_x_m','target_y_m','target_z_m','target_speed_deg_s','fixation_id'])
   assert.equal(cell(name),'');
 }else{
  assert.ok(!f.blink&&!f.closure);
  assert.equal(f.area,s.settled===1?s.zone:null);
  assert.ok(f.target.equals(s.target));
 }
 if(f.fixation){
  assert.ok(f.speed<=10);
  assert.ok(Math.round((f.fixation.end-f.fixation.start)*100)>=10);
 }
 for(const key of ['blink','closure','visit','fixation']){
  const active=f[key];
  if(active)assert.ok(active.start<=i/100&&i/100<active.end);
  assert.equal(f[key+'Count'],study[key+'s'].filter(e=>e.start<=i/100).length);
 }
}
console.log('Simulated gaze passed · 3,800 bins, 22 fixations, 20 visits, 10 blinks and one held closure. Verified free and mapped CSV, gaps, boundaries and reverse seeks.');
