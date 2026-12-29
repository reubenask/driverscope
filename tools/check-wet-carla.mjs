import {test} from 'node:test';
import assert from 'node:assert/strict';
import {carlaSource,carlaFixture,readCarla,replayCarlaFixture} from '../wet-carla.js';
import {prepareSource,snapshot,windows} from '../wet-time.js';
import {writeJSON,readTables} from '../wet-io.js';
import {blankStudy} from '../wet-example.js';

const makeFile=log=>new File([JSON.stringify(log)],'synthetic.json');

test('offline CARLA 0.9.16 export preserves map, actor, spatial frame, metadata and arrival order on reopen',async()=>{
  const study=blankStudy();
  const source=await readCarla(makeFile(carlaFixture()));
  study.sources.push(source);
  const reopened=(await readTables(makeFile(study))).study;
  assert.deepEqual(reopened.sources[0],source);
  assert.equal(writeJSON(reopened),writeJSON(study));
  assert.deepEqual(source.carla,{schema:'driverscope.carla/1',version:'0.9.16',map:'Synthetic route',actor_id:7});
  assert.deepEqual(source.spatial,{frame:'world',axes:'carla',calibrated:true,width:null,height:null});
  assert.equal(source.rows.length,59);
  assert.equal(source.provenance,'SIMULATED');
  assert.deepEqual(source.rows.slice(29,31).map(r=>r[0]),[120,119]);
});

test('late 119 stays day after 120 turns night, 121 missing, 125 applied command unknown',()=>{
  const p=prepareSource(carlaSource(carlaFixture()));
  assert.equal(p.quality.outOfOrder,1);
  assert.equal(p.quality.gaps,1);
  assert.deepEqual(p.quality.errors,[]);
  assert.equal(snapshot(p,1.5).values.weather,'Night');
  const late=snapshot(p,1.45).values;
  assert.equal(late.frame,119);
  assert.equal(late.weather,'Day');
  assert.ok(late.arrival_seconds>snapshot(p,1.5).values.arrival_seconds);
  assert.equal(snapshot(p,1.55).rowIndex,null);
  const unknown=snapshot(p,1.75).values;
  assert.equal(unknown.frame,125);
  assert.equal(unknown.applied_steer,null);
  assert.equal(unknown.applied_throttle,null);
  assert.equal(typeof unknown.machine_steer,'number');
  const [a,b]=windows(p,0,3);
  assert.deepEqual([a.channels.frame.count,b.channels.frame.count],[39,20]);
  assert.equal(a.channels.applied_steer.count,38);
  assert.equal(snapshot(p,3).rowIndex,null);
});

test('normalized commands, explicit requests and authority remain independent; missing clocks never auto-align',()=>{
  const log=carlaFixture();
  const row=log.frames[0];
  Object.assign(row,{human_steer:-.75,machine_steer:.25,applied_steer:-1,applied_brake:.5,applied_throttle:.2,
    lateral_authority:null,longitudinal_authority:'unknown',override:'present'});
  const p=prepareSource(carlaSource(log)), v=snapshot(p,0).values;
  assert.equal(v.lateral_authority,null);
  // Keep the logger's literal token and exclude it from valid observations.
  const axis=p.series.find(c=>c.key==='longitudinal_authority')
  assert.equal(p.source.rows[0][axis.column],'unknown');
  assert.equal(axis.values[0],null);
  assert.equal(v.longitudinal_authority,null);
  assert.equal(v.override,'present');
  assert.equal(v.applied_steer,-1);
  assert.equal(v.machine_steer,.25);
  assert.equal(v.human_steer,-.75);
  assert.equal(v.applied_brake,50);
  assert.equal(v.applied_throttle,20);
  assert.equal(v.speed,43.2);
  assert.equal(v.vehicle_x,50);
  for(const key of ['gaze_x','left_hand','cabin_lux']) assert.equal(key in v,false);
  const unaligned=prepareSource(carlaSource({...log,anchors:[]}));
  assert.equal(unaligned.start,null);
  assert.equal(snapshot(unaligned,0).rowIndex,null);
});

test('wrong versions, metadata, units, duplicate frames, stale applied control and malformed files fail',async()=>{
  for(const change of [
    x=>x.version='0.9.15',x=>x.actor_id='7',x=>x.provenance='LIVE',x=>x.rate_hz=0,x=>x.anchors=null,
    x=>x.frames.push(x.frames[0]),x=>x.frames[0].frame=null,x=>x.frames[0].elapsed_seconds='4.5',
    x=>x.frames[0].elapsed_seconds=-1,x=>x.frames[0].control_frame=88,x=>x.frames[0].applied_steer=45,
    x=>x.frames[0].applied_brake=2,x=>x.frames[0].machine_throttle='1',x=>x.frames[0].gaze_x=.5,
    x=>x.frames[0].lateral_authority='maybe',x=>x.frames[0].sun_altitude_angle=120
  ]){
    const fixture=carlaFixture();
    change(fixture);
    await assert.rejects(readCarla(makeFile(fixture)),String(change));
  }
  await assert.rejects(readCarla(new File(['{'],'malformed.json')),/Invalid export/);
  await assert.rejects(readCarla(new File(['.'],'native.log')),/JSON/);
});

test('offline mock deliveries reproduce the fixture and stop prevents pending deliveries',()=>{
  const queue=new Set();
  const schedule=(fn,ms)=>{assert.ok(ms>=0);queue.add(fn);return fn};
  const cancel=fn=>queue.delete(fn);
  const next=()=>{const fn=[...queue][0];queue.delete(fn);fn()};
  let received=0,exported;
  replayCarlaFixture((_row,n,total)=>{assert.equal(n,++received);assert.equal(total,59)},log=>exported=log,schedule,cancel);
  while(queue.size) next();
  assert.deepEqual(exported,carlaFixture());
  const stop=replayCarlaFixture(()=>received++,()=>assert.fail(),schedule,cancel);
  next();
  stop();
  assert.equal(received,60);
  assert.equal(queue.size,0);
});
