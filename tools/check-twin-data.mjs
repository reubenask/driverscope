import {createTwinReplay} from '../twin-replay.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TWIN_HEADER,TWIN_LIMITS,exampleTwinCSV,parseTwinCSV} from '../twin-data.js';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected);
const csv=readFileSync(new URL('../examples/synthetic-drive.csv',import.meta.url),'utf8');
assert.equal(csv,exampleTwinCSV());
assert.equal(TWIN_HEADER,'time_s,steering_deg,left_release_pct,right_release_pct,accelerator_pct,brake_pct,foot_to_brake_pct,speed_kmh');
const {sample,count,duration,times}=parseTwinCSV(csv);
assert.equal(count,481);
assert.equal(duration,24);
assert.deepEqual(times,Array.from({length:481},(_,i)=>i/20));
assert.ok(Object.isFrozen(times));
near(sample(2).steer,Math.PI/20);
near(sample(5).steer,-Math.PI/20);
assert.equal(sample(7).rightRelease,1);
assert.equal(sample(14.5).leftRelease,1);
assert.equal(sample(14.5).throttle,.5);
assert.equal(sample(10.5).brake,.24);
assert.equal(sample(21).brake,.56);
for(const [t,target] of [[9,'brake'],[12,'gas'],[19.5,'brake']]){
 const s=sample(t);
 assert.equal(s.pedalTarget,target);
 assert.equal(s.feet.right.state,'In transit');
 assert.equal(s.transfer,.5);
 near(s.lift,1);
}
for(const [t,contacts] of [[0,1],[9.4999,1],[9.5,2],[10.5,2],[12.4999,2],[12.5,3],[19.999,3],[20,4],[24,4]]){
 assert.equal(sample(t).feet.right.contacts,contacts);
}
assert.equal(sample(24).feet.acceleratorCount,2);
assert.equal(sample(24).feet.brakeCount,2);
assert.equal(sample(24).speed,0);
assert.equal(sample(24).brake,.32);
assert.equal(Math.round(sample(24).distance*100),19627);
assert.equal(sample(24).distance,sample(23).distance);
assert.deepEqual(sample(-1),sample(0));
assert.deepEqual(sample(9999),sample(duration));
assert.throws(()=>sample(NaN),/finite/);
const frame=sample(9.017);
sample(23.9).feet.left.state='changed';
assert.deepEqual(sample(9.017),frame);
assert.deepEqual(sample(23.9).feet.left,{state:'Footrest',contacts:0});

// Exercise interpolation over a clock unrelated to the 20 Hz demo.
// The first two intervals describe v(t) = 10 + 2t m/s, d(t) = 10t + t².
const run=(...rows)=>[TWIN_HEADER,...rows].join('\n');
const first='0,0,0,0,20,0,0,36';
const custom=run(first,'.125,5,0,10,30,0,0,36.9','.375,-5,0,20,0,0,0,38.7',
 '.625,0,0,0,0,0,100,38.7','.8,0,0,0,0,55,100,37','1,0,75,75,0,55,100,35');
const replay=parseTwinCSV(custom);
const s=replay.sample(.25);
near(s.speed,37.8);
near(s.distance,2.5625);
near(s.acceleration,2);
near(s.steer,0);
near(s.rightRelease,.15);
near(s.throttle,.15);
assert.equal(replay.sample(.5).feet.right.state,'In transit');
assert.equal(replay.sample(.625).feet.right.contacts,2);
assert.equal(replay.sample(.625).lift,0);
assert.equal(replay.sample(.75).feet.right.contacts,2);
assert.equal(replay.sample(1).leftRelease,.75);
assert.equal(replay.sample(1).rightRelease,.75);
assert.equal(replay.sample(1).steer,0);
const quoted='\uFEFF'+custom.split('\n').map(line=>line.split(',').map(s=>'"'+s+'"').join(',')).join('\r\n')+'\r\n';
assert.deepEqual(parseTwinCSV(quoted).sample(.25),s);

// Reject malformed samples before any drive state is replaced.
const rejects=(source,error)=>assert.throws(()=>parseTwinCSV(source),error);
rejects(null,/CSV text/);
rejects('',/eight columns/);
rejects('\uFEFF',/eight columns/);
rejects('x'.repeat(TWIN_LIMITS.bytes+1),/4 MiB/);
rejects(TWIN_HEADER+'\n'+(first+'\n').repeat(TWIN_LIMITS.rows+1),/50,000/);
rejects(custom.replace('steering_deg','steering_rad'),/eight columns/);
rejects(run(first),/at least two/);
rejects(run('.01,0,0,0,0,0,0,36',first),/at zero/);
rejects(run(first,first),/increase/);
rejects(run(first,'.1,0,0,0,20,0,0,36','.09,0,0,0,20,0,0,36'),/increase/);
rejects(run(first,'.2501,0,0,0,20,0,0,36'),/Gap/);
rejects(run(first,'1801,0,0,0,20,0,0,36'),/time_s/);
rejects(run(first,'.01,0,0,0,0,0,36'),/eight columns/);
for(const token of ['','NaN','-Infinity','1e999','0x1','1a','=A1','+1-1','"2']){
 rejects(run(first,'.1,'+token+',0,0,0,0,0,36'),/Row 3.*steering_deg/);
}
for(const [k,n] of [[1,-10.01],[1,11],[2,101],[3,-.1],[4,101],[5,-.001],[6,101],[7,-1],[7,301]]){
 const row=['.1',0,0,0,0,0,0,36];row[k]=n;
 rejects(run(first,row.join(',')),/must be between/);
}
rejects(run(first,'.1,0,0,0,30,12,0,36'),/before applying/);
rejects(run(first,'.1,0,0,0,0,12,0,36'),/pressed pedal/);
rejects(run(first,'.1,0,0,0,12,0,50,36'),/pressed pedal/);
rejects(run(first,'.1,0,0,0,0,0,50,36'),/transfer step/);
rejects(run(first,'.1,0,0,0,0,50,100,36'),/transfer step/);
rejects(run('0,0,0,0,0,0,50,36','.25,0,0,0,0,50,100,36'),/transfer step/);
rejects(run(first,'.1,2,100,100,0,0,0,36'),/both hands/);
// Neither sample has two free hands, but the interpolated midpoint would.
rejects(run('0,1,25,0,0,0,0,36','.2,1,0,25,0,0,0,36'),/both hands/);
const assistedCSV=readFileSync(new URL('../examples/synthetic-one-hand.csv',import.meta.url),'utf8');
assert.equal(assistedCSV,exampleTwinCSV('one-hand'));
const assisted=createTwinReplay(parseTwinCSV(assistedCSV));
assert.equal(assisted.count,481);assert.equal(assisted.duration,24);
let lifts=0,released=false;
for(const t of assisted.times){
 const s=assisted.sample(t);
 assert.equal(s.leftRelease,0);
 assert.equal(s.steeringRest,1);
 assert.equal(s.systemSteering,true);
 assert.equal(s.systemPedals,false);
 assert.equal(s.mode,'Steering Support');
 assert.equal(s.steer,sample(t).steer);
 assert.equal(s.speed,sample(t).speed);
 if(!released&&s.rightRelease>.12)lifts++;
 released=s.rightRelease>.12;
}
assert.equal(lifts,3);assert.equal(released,false);
const owner=(...rows)=>[TWIN_HEADER+',steering_owner',...rows].join('\n');
const free='2,100,100,0,0,0,36';
const both=owner('0,'+free+',system','.1,'+free+',system');
assert.equal(parseTwinCSV(both).sample(.05).steeringOwner,'system');
rejects(both.replace(',system\n',',driver\n'),/both hands/);
rejects(both.replace(/system$/,'driver'),/both hands/);
rejects(both.replace(/system$/,'unknown'),/steering_owner/);
rejects(both.replace(/,system$/,''),/nine columns/);
rejects(both+',extra',/nine columns/);
rejects(owner('0,1,25,0,0,0,0,36,driver','.2,1,0,25,0,0,0,36,system'),/both hands/);
const switching=createTwinReplay(parseTwinCSV(owner(first+',driver','.1,2,0,0,0,0,0,36,system','.2,2,0,0,0,0,0,36,driver')));
for(const [t,expected] of [[.099,false],[.1,true],[.199,true],[.2,false],[.15,true],[0,false]]){
 assert.equal(switching.sample(t).systemSteering,expected);
}
console.log('System steering replay passed · three right-hand releases, continuous left contact, unchanged wheel path and timestamped ownership.');
console.log('Synthetic drive data passed · 481 captures, interpolation, contact boundaries, distances, seek, file validation and impossible transitions.');

// A 10 ms spike in nonuniform input must keep its actual amplitude and time.
const spike=run('0,0,0,0,0,0,100,36','.01,2,0,0,0,100,100,36','.20,1,0,0,0,0,100,36');
const events=createTwinReplay(parseTwinCSV(spike));
assert.equal(events.step(0,1),.01);assert.equal(events.step(.2,-1),.01);
assert.equal(events.step(.1,1),.2);assert.equal(events.step(.1,-1),.01);
assert.deepEqual(events.trace.map(s=>[s.t,s.brake]),[[0,0],[.01,1],[.2,0]]);
const dense=run(...Array.from({length:5000},(_,i)=>[i/1000,i===111?10:0,0,0,0,i===131?100:0,100,32].join(',')));
const longReplay=createTwinReplay(parseTwinCSV(dense));
assert.ok(longReplay.trace.length<=240*8);
assert.ok(longReplay.trace.some(s=>s.t===.131&&s.brake===1));
assert.ok(longReplay.trace.some(s=>s.t===.111&&s.steer>.17));
assert.equal(longReplay.trace.at(-1).t,4.999);
