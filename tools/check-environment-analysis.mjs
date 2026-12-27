import assert from 'node:assert/strict';
import {scenarioCSV} from '../environment-analysis.js';
import {decodeTrace,editAt,encodeTrace,missingWeatherTrace,preset,syntheticTrace} from '../environment-study.js';
import {authority} from '../interaction-study.js';

const lens={id:'Viewer2',name:'=privateLabel()',meta:{
  position:[-.125,.6,.9],target:[-.125,.6,.23],quaternion:[0,0,0,1],
  fov:61.5,aspect:16/9,near:.015,far:8
}};
function parse(csv){
  assert.ok(csv.endsWith('\r\n'));
  const [first,...lines]=csv.trimEnd().split('\r\n');
  const header=first.split(',');
  assert.equal(new Set(header).size,header.length);
  assert.equal(lines.length,1140);
  return lines.map((line,i)=>{
    const values=line.split(',');
    assert.equal(values.length,header.length);
    assert.ok(values.every(Boolean));
    const row=Object.fromEntries(header.map((key,j)=>[key,values[j]]));
    assert.equal(+row.frame,i);
    assert.equal(+row.time_s,i/30);
    assert.equal(row.sample_hz,'30');
    assert.equal(row.driver_source,'simulation');
    return row;
  });
}

const trace=syntheticTrace();
trace.source='  +privateName()';
trace.provenance='@privateProvenance()';
trace.events[0].cabinLux=0;
trace.events[1].cabinLux=3.75;
const edited=editAt(editAt(decodeTrace(JSON.stringify(trace)),119,{rain:85}),120,{
  ...preset('Dusk'),rain:10,interior:25.5,dash:0,visor:true,shirt:'Ivory'
});
const original=encodeTrace(edited);
const csv=scenarioCSV(edited,'Steering Support',lens);
assert.equal(csv,scenarioCSV(decodeTrace(original),'Steering Support',lens));
assert.equal(encodeTrace(edited),original);
assert.ok(!csv.includes('private'));
const rows=parse(csv);
const first=rows[0],last=rows.at(-1);
assert.equal(first.script_version,'sedan-v4-3c1b252/scripted-grip/geometry-v5.1');
assert.equal(first.camera_id,'Viewer2');
assert.equal(first.mode,'Steering Support');
assert.deepEqual([
  first.position_x_m,first.position_y_m,first.position_z_m,
  first.target_x_m,first.target_y_m,first.target_z_m,
  first.quaternion_x,first.quaternion_y,first.quaternion_z,first.quaternion_w,
  first.vertical_fov_deg,first.aspect,first.near_m,first.far_m
].map(Number),[-.125,.6,.9,-.125,.6,.23,0,0,0,1,61.5,16/9,.015,8]);
assert.equal(last.frame,'1139');
assert.ok(+last.time_s<38);
assert.equal(last.speed_kmh,'0');
assert.equal(rows[810].scripted_eye_state,'Closed');
assert.equal(rows[810].scripted_gaze_zone,'Unavailable');

const missing='not recorded';
assert.deepEqual([first,rows[1],rows[120],rows[121]].map(r=>r.measured_cabin_lx),['0',missing,'3.75',missing]);
assert.deepEqual(rows.slice(118,122).map(r=>[
  r.arrival_s,r.source_frame,r.source_period,r.source_rain_pct,r.replay_frame,
  r.replay_period,r.replay_rain_pct,r.replay_edited
]),[
  [missing,'0','Day','0','0','Day','0','false'],
  ['4.1','0','Day','0','119','Day','85','true'],
  ['4.02','120','Night','0','120','Dusk','10','true'],
  [missing,'120','Night','0','120','Dusk','10','true']
]);
assert.equal(last.source_sun_altitude_deg,'-34');
assert.equal(last.replay_sun_altitude_deg,'3');
assert.equal(last.replay_interior_pct,'25.5');
assert.equal(last.replay_dash_pct,'0');
assert.equal(last.replay_shirt,'Ivory');
assert.equal(last.replay_visor_down,'true');
assert.equal(last.source_visor_down,'false');

const absent=missingWeatherTrace();
const gap=parse(scenarioCSV(absent,'Manual',lens));
assert.equal(gap[119].source_frame,missing);
assert.equal(gap[119].source_period,missing);
assert.equal(gap[119].replay_period,'Night');
assert.equal(gap[120].source_period,'Day');
const sparse=decodeTrace(JSON.stringify({...absent,events:[absent.events[0]],sourceWeather:[
  {frame:119,time:3.966667,settings:{rain:0}},
  {frame:121,time:4.033333,settings:null}
]}));
const partial=parse(scenarioCSV(sparse,'Pedal Support',lens));
assert.equal(partial[120].source_time_s,'3.966667');
assert.equal(partial[120].source_period,missing);
assert.equal(partial[120].source_rain_pct,'0');
assert.equal(partial[121].source_rain_pct,missing);

for(const [mode,steering,pedals,data] of [
  ['Manual','Human','Human',gap],['Steering Support','Machine','Human',rows],
  ['Pedal Support','Human','Machine',partial],
  ['Combined Support','Machine','Machine',parse(scenarioCSV(trace,'Combined Support',lens))]
]){
  data.forEach((r,i)=>{
    const {state,output}=authority(mode,i/30);
    assert.equal(r.mode,mode);
    assert.equal(r.steering_owner,steering);
    assert.equal(r.pedals_owner,pedals);
    assert.equal(+r.steer_deg_right_positive,output.steer);
    assert.equal(+r.throttle_pct,output.throttle);
    assert.equal(+r.brake_pct,output.brake);
    assert.equal(+r.speed_kmh,output.speed);
    assert.equal(+r.scripted_head_yaw_deg,state.yaw*180/Math.PI);
    assert.equal(+r.scripted_head_pitch_deg,state.pitch*180/Math.PI);
  });
}
for(const id of ['=bad()',' +bad','@bad','-bad','A,=bad','B\n=bad']){
  assert.throws(()=>scenarioCSV(trace,'Manual',{...lens,id}),/Invalid scenario label/);
}
assert.throws(()=>scenarioCSV(trace,'Manual',{...lens,meta:{...lens.meta,fov:NaN}}),/camera geometry/);
assert.throws(()=>scenarioCSV(trace,'Unknown',lens),/Unknown interaction mode/);
console.log('Scenario CSV passed. 1,140 capture intervals × 4 modes, exact lens geometry, late arrivals, source gaps, replay edits, lux, deterministic bytes and safe labels.');
