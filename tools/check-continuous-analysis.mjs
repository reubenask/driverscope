import assert from 'node:assert/strict';
import {analyzeDrive,driveHeader,summarizeDriveCSV,speedComparisonCSV} from '../continuous-analysis.js';
import {createContinuousRun,driveJSON,parseDrive,driveFromQuery} from '../continuous-run.js';
import {preset} from '../environment-study.js';
import {conditionPatch} from '../environment-weather.js';
import {maxAnalysisBytes} from '../environment-summary.js';

const rig={id:'Viewer2',name:'=privateLabel()',meta:{
 position:[-.125,.6,.9],target:[-.125,.6,.23],quaternion:[0,0,0,1],
 fov:61.5,aspect:16/9,near:.015,far:8
}};
const options={duration:600,target:'Rain',start:300,response:'modeled',seed:1,settings:preset('Day')};
const drive=(other={})=>createContinuousRun({...options,...other});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' vs '+expected);
const analyze=(run,dry=false,mode='Manual')=>analyzeDrive(run,mode,rig,{dry,csv:true});
function check(run,dry=false,mode='Manual'){
 const {summary,csv}=analyze(run,dry,mode);
 assert.ok(Buffer.byteLength(csv)<=maxAnalysisBytes);
 assert.ok(csv.endsWith('\r\n')&&!csv.includes('privateLabel'));
 assert.deepEqual(summarizeDriveCSV(csv),summary);
 assert.equal(summary.mode,mode);
 assert.equal(summary.dry,dry);
 assert.equal(summary.kind,'continuous');
 assert.equal(summary.hz,5);
 assert.equal(summary.duration,run.config.duration);
 assert.equal(summary.speeds.length,summary.duration*5);
 assert.equal(summary.rain.length,summary.speeds.length);
 assert.equal(summary.peakBrake,0);
 assert.equal(summary.brakeSeconds,0);
 return {summary,csv};
}

const run=drive();
const setup=JSON.parse(driveJSON(run,312,'Manual'));
const restored=parseDrive(setup);
assert.equal(driveJSON(restored.run,restored.elapsed,restored.mode),driveJSON(run,312,'Manual'));
for(const patch of [{source:'recorded'},{elapsed:-1},{elapsed:601},{timeUnit:'ms'},{mode:'Unknown'},
 {schema:'v2'},{config:{}},{config:null}]){
 assert.throws(()=>parseDrive({...setup,...patch}));
}
for(const patch of [{duration:61},{start:599},{seed:-1},{response:'unknown'},{target:'Unknown'},{settings:{}}]){
 assert.throws(()=>parseDrive({...setup,config:{...setup.config,...patch}}));
}
const invalidQuery=driveFromQuery(new URLSearchParams('minutes=1&after=99&elapsed=-1&event=nil'));
assert.equal(invalidQuery.elapsed,0);
assert.deepEqual(invalidQuery.run.events,[{name:'Rain',start:15,end:60}]);
const {summary:test,csv}=check(run);
const {summary:base}=check(run,true);
const pair=speedComparisonCSV(base,test).trimEnd().split('\r\n');
assert.equal(pair.length,3001);
for(let i=0;i<3000;i++){
 const [t,hz,a,b,d,clear,wet,baseline,response,source]=pair[i+1].split(',');
 assert.deepEqual([+t,+hz,+a,+b,+d,+clear,+wet],[i/5,5,base.speeds[i],test.speeds[i],test.speeds[i]-base.speeds[i],0,test.rain[i]]);
 assert.deepEqual([baseline,response,source],['dry','modeled','simulation']);
}
assert.deepEqual(analyzeDrive(run,'Manual',rig),{summary:test});
assert.equal(analyze(run).csv,csv);
assert.deepEqual(summarizeDriveCSV('\uFEFF'+csv.replaceAll('\r\n','\n').trimEnd()),test);
assert.equal(test.target,'Rain');
assert.equal(test.start,300);
assert.equal(test.response,'modeled');
assert.equal(test.speeds.length,3000);
assert.equal(base.rainSeconds,0);
// The rain appearance fades from 0% at 300 s to 80% at 304 s and back
// to 0% at 345 s. Only 224 of 225 scheduled samples have positive rain.
assert.equal(test.rainSeconds,44.8);
assert.equal(base.meanSpeed.toFixed(2),'48.51');
assert.equal(test.meanSpeed.toFixed(2),'47.76');
near(test.meanSpeed-base.meanSpeed,-.75);
const delta=test.speeds.map((speed,i)=>speed-base.speeds[i]);
near(Math.min(...delta),-10);
assert.equal(delta.findIndex(d=>d<-10+1e-9)/5,311.6);
assert.equal((delta.findLastIndex(d=>d<0)+1)/5,356.6);
for(let i=0;i<delta.length;i++){
 const t=i/5;
 if(t<=301.1||t>=356.5)assert.equal(delta[i],0);
 else if(t>=311.5&&t<=346.1)near(delta[i],-10);
 else assert.ok(delta[i]<0&&delta[i]>-10);
 assert.equal(test.rain[i]>0,t>300&&t<345);
 if(t>=304&&t<=341)assert.equal(test.rain[i],80);
}
const fixed=check(drive({response:'fixed'})).summary;
assert.deepEqual(fixed.rain,test.rain);
for(const key of ['speeds','meanSpeed','meanThrottle','roadSeconds','closedSeconds','steeringTravel']){
 assert.deepEqual(fixed[key],base[key]);
}
assert.ok(test.meanThrottle<fixed.meanThrottle);
assert.ok(test.roadSeconds>fixed.roadSeconds);
assert.ok(test.steeringTravel<fixed.steeringTravel);

const lines=csv.trimEnd().split('\r\n');
const index=name=>driveHeader.indexOf(name);
const row=i=>Object.fromEntries(lines[i+1].split(',').map((value,j)=>[driveHeader[j],value]));
assert.equal(lines[0],driveHeader.join(','));
assert.equal(lines.length,3001);
assert.equal(row(2999).time_s,'599.8');
assert.equal(row(1500).scheduled_event,'Rain');
assert.equal(row(1500).event_start_s,'300');
assert.equal(row(1500).event_end_s,'345');
assert.equal(row(1725).scheduled_event,'none');
assert.equal(row(0).driver_source,'simulation');
assert.equal(row(0).camera_id,rig.id);
assert.equal(+row(0).vertical_fov_deg,61.5);
assert.equal(+row(0).position_x_m,-.125);
assert.equal(row(0).base_period,'Day');
assert.equal(row(0).base_shirt,'Rust');
let throttle=0;
for(let i=0;i<3000;i++){
 const {state,output}=run.sample(i/5,false,'Manual');
 const fields=lines[i+1].split(',');
 assert.equal(fields.length,driveHeader.length);
 assert.equal(+fields[index('speed_kmh')],output.speed);
 assert.equal(+fields[index('throttle_pct')],output.throttle);
 assert.equal(+fields[index('steer_deg_right_positive')],output.steer);
 assert.equal(+fields[index('brake_pct')],0);
 assert.equal(fields[index('scripted_gaze_zone')],state.zone);
 assert.equal(fields[index('scripted_eye_state')],state.eyeState);
 throttle+=output.throttle;
}
assert.equal(test.meanThrottle,throttle/3000);

let largest=0;
for(const [duration,target,mode,steering,pedals] of [
 [60,'Rain','Manual','Human','Human'],
 [180,'Fog','Pedal Support','Human','Machine'],
 [420,'Snow','Steering Support','Machine','Human'],
 [1020,'Windy','Combined Support','Machine','Machine'],
 [1560,'Cloudy','Manual','Human','Human'],
 [1800,'Surprise','Combined Support','Machine','Machine'],
 [1800,'Steady','Combined Support','Machine','Machine']
]){
 const settings={...preset('Night'),...conditionPatch('Rain'),rain:78.12345678901234};
 const current=drive({target,duration,start:duration-45,seed:4294967295,settings});
 const {summary,csv}=check(current,false,mode);
 largest=Math.max(largest,Buffer.byteLength(csv));
 assert.equal(summary.steeringOwner,steering);
 assert.equal(summary.pedalsOwner,pedals);
 assert.equal(summary.period,'Night');
 assert.equal(summary.start,current.events[0]?.start??null);
 if(target==='Steady'){
  assert.equal(summary.rainSeconds,duration);
  const control=check(current,true,mode).summary;
  assert.equal(control.rainSeconds,0);
  near(control.meanSpeed-summary.meanSpeed,settings.rain*.125);
 }
}
// A long fractional intensity takes up more space than an integer preset,
// especially with the longest camera and authority labels on every row.
const precision=drive({target:'Steady',duration:1800,settings:{...preset('Day'),rain:.000016782126349854162}});
const full=check(precision,false,'Combined Support');
largest=Math.max(largest,Buffer.byteLength(full.csv));
assert.equal(full.summary.rain[8999],precision.config.settings.rain);

function patch(i,key,value){
 assert.ok(index(key)>=0);
 const changed=lines.slice(),fields=changed[i+1].split(',');
 fields[index(key)]=value;
 changed[i+1]=fields.join(',');
 return changed.join('\n');
}
// Summaries use the imported simulation readings, not a resampled profile.
const edited=summarizeDriveCSV(patch(42,'speed_kmh','25'));
assert.equal(edited.speeds[42],25);
near(edited.meanSpeed-test.meanSpeed,(25-test.speeds[42])/3000);
const invalid=[
 null,'','é'.repeat(maxAnalysisBytes/2+1),csv.replace('speed_kmh','speed_mph'),
 lines.slice(0,-1).join('\n'),lines.concat(lines.at(-1)).join('\n'),
 lines.slice(0,4).concat(lines[3],lines.slice(5)).join('\n')
];
for(const text of invalid)assert.throws(()=>summarizeDriveCSV(text));
const mutations=[
 [0,'target','Hail'],[0,'start_s',590],[0,'duration_s',1810],[0,'seed','-1'],
 [0,'steering_owner','Machine'],[0,'vertical_fov_deg',181],[0,'base_period','Morning'],
 [0,'base_wind_pct',-1],[0,'base_cloud_pct',64],[0,'base_visor_down','missing'],[0,'camera_id','=BAD()'],
 [1,'time_s',.3],[1,'driver_source','recorded'],[1,'sample_hz',30],[1,'script_version','other'],
 [1,'speed_kmh','0x12'],[1,'speed_kmh',''],[1,'throttle_pct',101],[1,'brake_pct',-2],
 [1,'steer_deg_right_positive','NaN'],[1,'scripted_eye_state','unknown'],[1,'scripted_gaze_zone','@private'],
 [1,'mode','Combined Support'],[1,'dry','true'],[1,'camera_id','A1'],[1,'response','fixed'],
 [1,'duration_s',600],[1500,'event_start_s',301],[1520,'rain_pct',0]
];
for(const args of mutations)assert.throws(()=>summarizeDriveCSV(patch(...args)),args.join(' '));
assert.throws(()=>analyzeDrive(run,'Manual',{...rig,id:'=private()'},{csv:true}));
console.log('Continuous analysis passed. 3,000 × 5 Hz bins, exposure 44.8 s, mean −0.75 km/h, plateau −10 km/h at 311.6 s, recovered at 356.6 s. Weather-only speed change zero. 60–1800 s, four modes, seven targets, largest CSV',largest,'bytes,',invalid.length+mutations.length,'rejections.');
