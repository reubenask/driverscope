import assert from 'node:assert/strict';
import {driveJournal} from '../orbit-run.js';
import {gripId} from '../grip.js';
import {modes,systemControls} from '../interaction-study.js';
import {sample} from '../motion.js';

const start=mode=>{
 const r=driveJournal();
 r.reset({mode,timing:[3,5,10]});
 return r;
};
const check=(frame,id)=>{
 assert.equal(gripId(frame.signals),id);
 assert.equal(gripId(frame.physical),id);
 assert.ok(!frame.warning);
};
const row=(text,t)=>{
 const [head,...rows]=text.trim().split('\r\n').map(line=>line.split(','));
 const data=rows.find(c=>+c[3]===t);
 return Object.fromEntries(head.map((k,i)=>[k,data[i]]));
};
for(const mode of modes){
 const r=start(mode);
 const assisted=systemControls(mode).steeringActive;
 r.command(.33,'grip','left',false);
 check(r.read(1.62),'left');
 check(r.read(6.37),'left');
 r.command(7,'grip','right',false);
 for(let i=0;i<75;i++){
  const f=r.read(7+i/100);
  assert.notEqual(gripId(f.signals),'both','Hand swap manufactured a loss of contact');
  assert.ok(!f.warning);
 }
 check(r.read(14),'right');
 r.command(15,'grip','on',false);
 r.command(16,'grip','left',false);
 check(r.read(24),'left');
 assert.equal(r.current.signals.systemSteering,assisted);
 assert.equal(r.current.signals.lane.baseSteer,sample(24).steer);
 assert.equal(r.current.signals.steer,sample(24).steer+r.current.signals.lane.trim);
 const csv=r.csv(),left=row(csv,2),right=row(csv,14);
 assert.deepEqual([left.left_on_wheel,left.right_on_wheel,left.left_release_pct,left.right_release_pct],['false','true','100','0']);
 assert.deepEqual([right.left_on_wheel,right.right_on_wheel,right.left_release_pct,right.right_release_pct],['true','false','0','100']);
 assert.equal(right.warning_trigger,'');
 assert.equal(right.steering_owner,assisted?'system':'driver');
 check(r.read(2),'left');check(r.read(14),'right');check(r.read(24),'left');
 assert.equal(r.csv(),csv);
 if(!assisted){
  r.command(1,'grip','both',true);
  check(r.read(24),'both');continue;
 }
 // Two independent paths to the same contact state. The previous single
 // release cannot contribute any time towards a hands-off reminder.
 for(const [type,value] of [['grip','both'],['hands',true]]){
  const q=start(mode);
  q.command(0,'grip','left',true);
  q.command(6,type,value,true);
  assert.equal(q.read(8.99).warning.phase,'monitor');
  assert.equal(q.read(9).warning.phase,'request');
  assert.equal(q.current.signals.steer,sample(9).steer);
  q.command(9.2,'grip','right',true);
  check(q.read(10),'right');
  q.command(11,'grip','both',true);
  assert.equal(q.read(11).warning.elapsed,0);
  q.command(15,'respond',false,false);
  check(q.read(16),'on');
  assert.equal(q.read(9).warning.phase,'request');
  check(q.read(10),'right');
  const full=start(mode);
  full.command(0,type,value,false);
  const stop=full.read(32).stop;
  assert.ok(stop.start>15&&stop.start<15.3,'Skipped a contact transition while seeking');
  assert.equal(full.read(4).warning.phase,'request');
  full.command(11,'grip','left',true);
  assert.equal(full.read(12).warning.phase,'direct','Touching the rim transferred control');
 }
 const overlap=start(mode);
 overlap.command(0,'grip','left',true);
 overlap.command(1,'gaze',true,true);
 assert.equal(overlap.read(4).warning.trigger,'gaze');
 overlap.command(4,'grip','on',true);
 assert.equal(overlap.read(5).warning.trigger,'gaze');
 const restore=start(mode);
 restore.command(20,'grip','left',true);
 restore.command(21,'grip','timeline',false);
 check(restore.read(22),'on');
}
console.log('Wheel contact passed in all four modes. Swaps, repeated releases, independent gaze, timer recovery, takeover, stop, reverse seek and CSV checked.');
