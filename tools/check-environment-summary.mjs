import assert from 'node:assert/strict';
import {scenarioCSV,header} from '../environment-analysis.js';
import {summarizeCSV,maxAnalysisBytes} from '../environment-summary.js';
import {syntheticTrace,missingWeatherTrace,editAt,decodeTrace} from '../environment-study.js';
import {conditionPatch} from '../environment-weather.js';

const lens={id:'B2',meta:{position:[0,.7,.8],target:[0,.7,.3],quaternion:[0,0,0,1],
  fov:65,aspect:16/9,near:.015,far:8}};
const example=syntheticTrace();
const standard=scenarioCSV(example,'Manual',lens);
const initial=summarizeCSV(standard);
assert.equal(initial.period,'Varies');
assert.equal(initial.condition,'Fair');
assert.equal(initial.rainSeconds,0);
assert.equal(initial.peakBrake,68);
assert.deepEqual(summarizeCSV('\uFEFF'+standard.replaceAll('\r\n','\n').trimEnd()),initial);

for(const [mode,steeringOwner,pedalsOwner] of [
  ['Manual','Human','Human'],['Steering Support','Machine','Human'],
  ['Pedal Support','Human','Machine'],['Combined Support','Machine','Machine']
]){
  const trace=editAt(missingWeatherTrace(),120,{...conditionPatch('Rain')});
  const run=summarizeCSV(scenarioCSV(trace,mode,{...lens,id:'Viewer1'}));
  assert.deepEqual(run,{...initial,mode,steeringOwner,pedalsOwner,cameraId:'Viewer1',condition:'Varies',rainSeconds:34});
}

// Partial source weather, a gap, and out-of-order arrivals do not disturb
// the replay clock. Some imported source timestamps are rounded to µs.
const absent=missingWeatherTrace();
const sparse=decodeTrace(JSON.stringify({...absent,events:[{...absent.events[0],cabinLux:0}],sourceWeather:[
  {frame:119,time:3.966667,settings:{rain:0}},{frame:120,time:4,settings:null}
]}));
const night=summarizeCSV(scenarioCSV(sparse,'Manual',lens));
assert.deepEqual(night,{...initial,period:'Night'});

// A synthetic comparison table with hand-computable aggregates. Use data
// in the CSV, never regenerated signals from the viewer. Rain lasts [1,3).
const steady={...example,events:example.events.slice(0,1)};
const rainy=editAt(editAt(steady,30,conditionPatch('Rain')),90,conditionPatch('Clear'));
const lines=scenarioCSV(rainy,'Pedal Support',lens).trimEnd().split('\r\n');
function patch(line,fields){
  const cells=line.split(',');
  for(const [name,value] of Object.entries(fields)){
    const index=header.indexOf(name);
    assert.ok(index>=0);
    cells[index]=value;
  }
  return cells.join(',');
}
for(let i=0;i<1140;i++){
  lines[i+1]=patch(lines[i+1],{
    speed_kmh:i<570?10:30,
    brake_pct:i<30?.001:i>=90&&i<150?75:i===1139?80:0,
    scripted_gaze_zone:i<900?'Road ahead':i<930?'Unavailable':'Instruments',
    scripted_eye_state:i<900?'Open':i<930?'Closed':i<990?'Blinking':'Open',
    steer_deg_right_positive:i<30?4:i<1139?-3:2
  });
}
const fixture=lines.join('\n');
const summary=summarizeCSV(fixture);
assert.deepEqual(summary,{
  mode:'Pedal Support',cameraId:'B2',period:'Day',condition:'Varies',
  steeringOwner:'Human',pedalsOwner:'Machine',meanSpeed:20,peakBrake:80,
  brakeSeconds:91/30,roadSeconds:30,closedSeconds:1,steeringTravel:12,rainSeconds:2
});
assert.deepEqual(summarizeCSV(fixture),summary);

const invalid=[
  null,'','a'.repeat(maxAnalysisBytes+1),'é'.repeat(maxAnalysisBytes/2+1),
  'frame,time_s\n0,0',fixture.replace('frame,','FRAME,'),fixture.replace('sample_hz','frame'),
  lines.filter((_,i)=>i!==3).join('\n'),lines.concat(lines.at(-1)).join('\n'),
  [lines[0],lines[2],...lines.slice(2)].join('\n'),
  [lines[0],lines[1]+',',...lines.slice(2)].join('\n')
];
for(const data of invalid)assert.throws(()=>summarizeCSV(data));
const errors=[
  {frame:1},{time_s:.01},{sample_hz:10},{driver_source:'observed'},{script_version:'other'},
  {mode:'Unknown'},{steering_owner:'Machine'},{pedals_owner:'Both'},{camera_id:'=BAD()'},
  {aspect:'NaN'},{position_x_m:'0x10'},{far_m:0},{vertical_fov_deg:180},
  {speed_kmh:-1},{speed_kmh:' '},{speed_kmh:'1e999'},{speed_kmh:'0x3'},{brake_pct:-1},
  {brake_pct:101},{throttle_pct:101},{steer_deg_right_positive:'NaN'},{scripted_head_pitch_deg:180},
  {replay_period:'Twilight'},{replay_edited:'yes'},{replay_rain_pct:'not recorded'},
  {replay_cloud_pct:'23px'},{replay_sun_azimuth_deg:361},{replay_visor_down:'unknown'},
  {replay_shirt:'Black'},{replay_frame:1},{replay_time_s:1},{source_snow_pct:-2},
  {source_time_s:'not recorded'},{source_frame:'not recorded',source_time_s:'not recorded'},
  {scripted_eye_state:'Closed?'},{scripted_gaze_zone:'Other'},{arrival_s:-1},
  {measured_cabin_lx:-.5},{speed_kmh:''}
];
for(const fields of errors){
  const bad=[lines[0],patch(lines[1],fields),...lines.slice(2)];
  assert.throws(()=>summarizeCSV(bad.join('\n')),JSON.stringify(fields));
}
for(const fields of [{mode:'Manual',pedals_owner:'Human'},{camera_id:'B1'},{near_m:.1}]){
  const bad=lines.slice();
  bad[2]=patch(lines[2],fields);
  assert.throws(()=>summarizeCSV(bad.join('\n')));
}
console.log('Analysis summary passed. Four modes, partial and missing observations, 1,140 intervals, 91 brake bins, 1 s closed, 12° steering travel, 2 s rain and '+(invalid.length+errors.length+3)+' rejected inputs.');
