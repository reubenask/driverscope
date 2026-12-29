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
// Reconstruct each running total from the mapped export. Count unique
// visit IDs separately from the time covered by fixation samples.
const final=[
 {area:'Road ahead',visits:16,fixations:18,fixationSeconds:26.94},
 {area:'Rearview mirror',visits:1,fixations:1,fixationSeconds:1.22},
 {area:'Left mirror',visits:1,fixations:1,fixationSeconds:.90},
 {area:'Right mirror',visits:1,fixations:1,fixationSeconds:1.01},
 {area:'Instruments',visits:1,fixations:1,fixationSeconds:.91}
];
const totals=new Map(final.map(({area})=>[area,{ids:new Set(),fixes:new Set(),fixed:0}]));
const history=new Map();
const expectedHistory=currentId=>Array.from(history,([id,row])=>({
 id,area:row.area,start:row.start,durationSeconds:row.samples/100,
 fixations:row.fixes.size,fixationSeconds:row.fixed/100,active:id===currentId
}));
// Build the overlap of each visit/fixation pair from the CSV as it
// arrives. Angle tolerance accommodates the exported six-decimal targets.
const samples=[],overlaps=new Map();
function checkDetails(i){
 for(const [visitId,parts] of overlaps){
  const rows=study.visitFixations(visitId,i/100);
  assert.equal(rows.length,parts.size);
  let j=0;
  for(const [id,part] of parts){
   const row=rows[j++],active=part.at(-1)===i;
   const elapsed=part.length-Number(active);
   const mid=part[Math.floor(elapsed/2)],{x,y,z}=samples[mid];
   assert.equal(row.id,id);
   assert.equal(row.start,part[0]/100);
   assert.equal(row.end,(part[0]+elapsed)/100);
   assert.equal(row.durationSeconds,elapsed/100);
   assert.equal(row.active,active);
   assert.equal(row.sampleTime,mid/100);
   assert.ok(Math.abs(row.horizontalDeg-Math.atan2(x,z)*180/Math.PI)<.0001);
   assert.ok(Math.abs(row.verticalDeg-Math.atan2(y,Math.hypot(x,z))*180/Math.PI)<.0001);
  }
 }
}
let outside=0;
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
 const area=cell('area'),id=Number(cell('visit_id')),fix=cell('fixation_id');
 const bucket=totals.get(area);
 if(bucket){
  bucket.ids.add(id);
  if(!history.has(id))history.set(id,{area,start:Number(cell('start_s')),samples:0,fixes:new Set(),fixed:0});
  if(fix){
   bucket.fixes.add(fix);
   history.get(id).fixes.add(fix);
   if(!overlaps.has(id))overlaps.set(id,new Map());
   const parts=overlaps.get(id);
   if(!parts.has(+fix))parts.set(+fix,[]);
   parts.get(+fix).push(i);
   const delta=axis=>cell('target_'+axis+'_m')-cell('reference_eye_'+axis+'_m');
   samples[i]={x:delta('x'),y:delta('y'),z:delta('z')};
  }
 }
 checkDetails(i);
 const live=study.areaTotals(i/100);
 assert.deepEqual(live,Array.from(totals,([area,row])=>({
  area,visits:row.ids.size,fixations:row.fixes.size,fixationSeconds:row.fixed/100
 })));
 assert.equal(live.reduce((n,row)=>n+row.visits,0),f.visitCount);
 assert.deepEqual(study.visitHistory(i/100),expectedHistory(id));
 if(bucket){
  const row=history.get(id);
  row.samples++;
  if(fix){row.fixed++;bucket.fixed++}
 }else if(fix)outside++;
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
checkDetails(3800);
assert.equal(outside,9,'Fixation bins without an area must stay unassigned');
assert.deepEqual(study.areaTotals(38),final);
assert.deepEqual(study.areaTotals(39),final);
assert.equal(study.areaTotals(37.999)[0].fixationSeconds,26.93);
assert.deepEqual(study.areaTotals(26.15),study.areaTotals(27.93));
assert.deepEqual(study.areaTotals(5.45)[1],{area:'Rearview mirror',visits:1,fixations:1,fixationSeconds:.97});
assert.equal(study.areaTotals(4.48)[1].fixationSeconds,0);
assert.equal(study.areaTotals(4.48)[1].visits,1);
assert.equal(study.areaTotals(4.4799)[1].visits,0);
assert.deepEqual(study.areaTotals(2.15),study.areaTotals(2.3099));
assert.equal(study.areaTotals(2.31)[0].visits,2);
assert.equal(study.areaTotals(0)[0].visits,1);
assert.ok(study.areaTotals(0).every(row=>row.fixationSeconds===0));
assert.deepEqual(study.areaTotals(38),final);
assert.deepEqual(study.visitHistory(38),expectedHistory(null));
assert.deepEqual(study.visitHistory(39),expectedHistory(null));
assert.equal(study.visitHistory(37.999).at(-1).active,true);
assert.deepEqual(study.visitHistory(2.15),[
 {id:1,area:'Road ahead',start:0,durationSeconds:2.15,fixations:3,fixationSeconds:1.87,active:false}
]);
assert.deepEqual(study.visitHistory(1.21),[
 {id:1,area:'Road ahead',start:0,durationSeconds:1.21,fixations:2,fixationSeconds:1.07,active:true}
]);
assert.equal(study.visitHistory(1.2099)[0].fixations,1);
assert.deepEqual(study.visitHistory(0),[
 {id:1,area:'Road ahead',start:0,durationSeconds:0,fixations:1,fixationSeconds:0,active:true}
]);
assert.deepEqual(study.visitHistory(4.48).at(-1),
 {id:3,area:'Rearview mirror',start:4.48,durationSeconds:0,fixations:1,fixationSeconds:0,active:true});
assert.deepEqual(study.visitHistory(38),expectedHistory(null));
const parts=(id,t)=>study.visitFixations(id,t).map(f=>[f.id,f.start,f.end,f.durationSeconds,f.sampleTime,f.active]);
assert.deepEqual(parts(0,38),[]);
assert.deepEqual(parts(21,38),[]);
assert.deepEqual(parts(3,4.4799),[]);
assert.deepEqual(parts(20,38),[[22,36.9,38,1.10,37.45,false]]);
assert.deepEqual(parts(1,2.15),[
 [1,0,1.07,1.07,.53,false],[2,1.21,1.88,.67,1.54,false],[3,2.02,2.15,.13,2.08,false]
]);
assert.deepEqual(parts(1,1.21).at(-1),[2,1.21,1.21,0,1.21,true]);
assert.deepEqual(parts(1,1.2099),[[1,0,1.07,1.07,.53,false]]);
assert.deepEqual(parts(1,0),[[1,0,0,0,0,true]]);
// Fixation 5 begins at 4.47 s, one sample before the rearview visit.
assert.deepEqual(parts(3,5.45),[[5,4.48,5.45,.97,4.96,true]]);
assert.deepEqual(parts(3,5.71),[[5,4.48,5.70,1.22,5.09,false]]);
assert.deepEqual(parts(1,38),parts(1,2.15));
console.log('Simulated gaze passed · 3,800 bins, 22 fixations, 20 visits, 10 blinks and one held closure. Verified area totals, visit history, fixation times and angles against CSV, gaps, boundaries and reverse seeks.');
