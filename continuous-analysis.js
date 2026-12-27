import {driveTargets} from './continuous-run.js';
import {header as scenarioHeader} from './environment-analysis.js';
import {validateSettings} from './environment-study.js';
import {maxAnalysisBytes} from './environment-summary.js';
import {conditionLabel,conditionName} from './environment-weather.js';
import {authority} from './interaction-study.js';
import {maxDuration,weatherAt,weatherSequence} from './weather-sequence.js';

// Each bin describes [sample / hz, (sample + 1) / hz). Record the planned
// event separately from rain intensity, which is zero at the start of a fade.
const hz=5,version='drive-v1';
const samples=[
 'sample','time_s','speed_kmh','steer_deg_right_positive','throttle_pct','brake_pct',
 'scripted_gaze_zone','scripted_eye_state','rain_pct','scheduled_event','event_start_s',
 'event_end_s','phase','sample_hz','script_version','driver_source','dry','response','mode','camera_id'
];
const geometry=scenarioHeader.slice(scenarioHeader.indexOf('position_x_m'),scenarioHeader.indexOf('replay_frame'));
const appearance={
 period:'period',azimuth:'sun_azimuth_deg',altitude:'sun_altitude_deg',lamps:'exterior_lamps_on',
 cloud:'cloud_pct',glare:'glare_pct',rain:'rain_pct',fog:'fog_pct',snow:'snow_pct',wind:'wind_pct',
 interior:'interior_pct',dash:'dash_pct',shirt:'shirt',visor:'visor_down'
};
// Only row zero contains the invariant settings and exact lens transform.
// The resulting rectangular table fits 30 minutes at full numeric precision.
const setup=['duration_s','target','start_s','seed','steering_owner','pedals_owner',
 ...Object.values(appearance).map(k=>'base_'+k),...geometry];
export const driveHeader=Object.freeze([...samples,...setup]);
const zones=['Road ahead','Rearview mirror','Left mirror','Right mirror','Instruments','Scanning','Unavailable'];
const eyes=['Open','Blinking','Closed'];
const phases=['Cruising','Holding speed','Easing off','Slowing down','Resuming'];
const owner=active=>active?'Human':'Machine';

function check(test,message='Invalid continuous drive data'){
 if(!test)throw Error(message);
}
function number(text,min,max){
 const n=Number(text);
 check(Number.isFinite(n)&&String(n)===text&&n>=min&&n<=max,'Invalid drive value or units');
 return n;
}
function flag(text){
 check(text==='true'||text==='false','Expected true or false');
 return text==='true';
}
function lens(values){
 check(values.length===geometry.length&&values.every(Number.isFinite)&&
  values[10]>0&&values[10]<180&&values[11]>0&&values[12]>0&&values[13]>values[12],
  'Invalid camera geometry');
 return values;
}

function description({duration,response,target,seed},events,mode,cameraId,dry){
 check(Number.isInteger(duration)&&duration%60===0&&duration>=60&&duration<=maxDuration,'Invalid duration');
 check(Number.isInteger(seed)&&seed>=0&&seed<=4294967295&&driveTargets.includes(target),'Invalid weather program');
 check(['modeled','fixed'].includes(response)&&typeof dry==='boolean','Unknown response');
 check(['A1','A2','B1','B2','Viewer1','Viewer2'].includes(cameraId),'Unknown camera');
 const {human}=authority(mode,0);
 return {kind:'continuous',duration,hz,mode,cameraId,dry,response,target,seed,start:events[0]?.start??null,
  steeringOwner:owner(human.steeringActive),pedalsOwner:owner(human.pedalsActive)};
}

// Consume the same numeric samples for live analysis and CSV read-back.
// Imported speeds and commands come from the file, never a re-run.
function summarize(info,read){
 const n=info.duration*hz,speeds=[],rain=[];
 let base,condition,last,travel=0,speedSum=0,throttleSum=0,peakBrake=0,braking=0,road=0,closed=0,wet=0;
 for(let i=0;i<n;i++){
  const {output,state,settings}=read(i,i/hz);
  const {speed,steer,throttle,brake}=output;
  if(i===0){base=settings;condition=conditionLabel(base)}
  else{
   travel+=Math.abs(steer-last);
   if(settings!==base&&condition!=='Varies'&&condition!==conditionLabel(settings))condition='Varies';
  }
  speeds.push(speed);rain.push(settings.rain);
  speedSum+=speed;throttleSum+=throttle;
  last=steer;peakBrake=Math.max(peakBrake,brake);
  if(brake>0)braking++;
  if(state.zone==='Road ahead')road++;
  if(state.eyeState==='Closed')closed++;
  if(settings.rain>0)wet++;
 }
 return {...info,period:base.period,condition,speeds,rain,meanSpeed:speedSum/n,meanThrottle:throttleSum/n,
  peakBrake,brakeSeconds:braking/hz,roadSeconds:road/hz,closedSeconds:closed/hz,
  steeringTravel:travel,rainSeconds:wet/hz};
}

function setupValues(info,settings,{position,target,quaternion,fov,aspect,near,far}){
 check(position.length===3&&target.length===3&&quaternion.length===4,'Incomplete camera geometry');
 const base=validateSettings(settings);
 return [info.duration,info.target,info.start??'none',info.seed,info.steeringOwner,info.pedalsOwner,
  ...Object.keys(appearance).map(key=>base[key]),...lens([...position,...target,...quaternion,fov,aspect,near,far])];
}
function eventValues(events,t){
 const e=events.find(event=>t>=event.start&&t<event.end);
 return e?[e.name,e.start,e.end]:['none','',''];
}

export function analyzeDrive(run,mode,rig,{dry=false,csv=false}={}){
 const info=description(run.config,run.events,mode,rig.id,dry);
 const rows=csv?[driveHeader.join(',')]:null;
 const padding=','.repeat(setup.length);
 const summary=summarize(info,(i,t)=>{
  const sample=run.sample(t,dry,mode);
  if(csv){
   const {output,state,settings}=sample;
   const row=[i,t,output.speed,output.steer,output.throttle,output.brake,state.zone,state.eyeState,
    settings.rain,...eventValues(run.events,t),state.phase,hz,version,'simulation',dry,info.response,mode,rig.id];
   if(i===0)row.push(...setupValues(info,settings,rig.meta));
   rows.push(row.join(',')+(i?padding:''));
  }
  return sample;
 });
 if(!csv)return {summary};
 const text=rows.join('\r\n')+'\r\n';
 check(text.length<=maxAnalysisBytes,'Drive CSV exceeds 2 MiB');
 return {summary,csv:text};
}

// Use the two actual chart series, including imported values. This export
// is for offline analysis and is separate from the single-drive interchange.
export function speedComparisonCSV(base,test){
 check(base.duration===test.duration&&base.hz===hz&&test.hz===hz,'Use matching drive samples');
 const rows=['time_s,sample_hz,baseline_speed_kmh,test_speed_kmh,test_minus_baseline_kmh,baseline_rain_pct,test_rain_pct,baseline_response,test_response,source'];
 const label=s=>s.dry?'dry':s.response;
 for(let i=0;i<test.duration*hz;i++){
  const a=base.speeds[i],b=test.speeds[i];
  rows.push([i/hz,hz,a,b,b-a,base.rain[i],test.rain[i],label(base),label(test),'simulation'].join(','));
 }
 return rows.join('\r\n')+'\r\n';
}

function readSetup(row){
 const duration=number(row.duration_s,60,maxDuration),seed=number(row.seed,0,4294967295);
 const target=row.target,start=row.start_s==='none'?null:number(row.start_s,0,duration);
 const config={duration,seed,target,start,response:row.response};
 const events=weatherSequence(config);
 const info=description(config,events,row.mode,row.camera_id,flag(row.dry));
 check(info.start===start&&row.steering_owner===info.steeringOwner&&row.pedals_owner===info.pedalsOwner,
  'Unexpected onset or command authority');
 lens(geometry.map(key=>number(row[key],-1e6,1e6)));
 const base={};
 for(const [key,column] of Object.entries(appearance)){
  const value=row['base_'+column];
  if(key==='period'||key==='shirt')base[key]=value;
  else if(key==='lamps'||key==='visor')base[key]=flag(value);
  else base[key]=number(value,-90,360);
 }
 validateSettings(base);
 if(info.dry||target!=='Steady')check(conditionName(base)==='Clear','Expected clear baseline');
 return {info,events,base};
}

export function summarizeDriveCSV(text){
 check(typeof text==='string'&&text.length<=maxAnalysisBytes&&new TextEncoder().encode(text).length<=maxAnalysisBytes,
  'Expected a continuous drive CSV up to 2 MiB');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/,maxDuration*hz+3);
 if(lines.at(-1)==='')lines.pop();
 check(lines[0]===driveHeader.join(',')&&lines.length>1,'Expected a DriverScope continuous drive CSV');
 const first=lines[1].split(',',driveHeader.length+1);
 const {info,events,base}=readSetup(Object.fromEntries(driveHeader.map((name,i)=>[name,first[i]])));
 check(lines.length===info.duration*hz+1,'Expected all 5 Hz drive samples');
 return summarize(info,(i,t)=>{
  const cells=lines[i+1].split(',',driveHeader.length+1);
  check(cells.length===driveHeader.length&&(!i||cells.slice(samples.length).every(s=>s==='')),
   'Invalid drive row or unexpected setup fields');
  const [index,time,speed,steer,throttle,brake,zone,eyeState,rain,event,start,end,phase,rate,script,
   source,dry,response,mode,camera]=cells;
  check(index===String(i)&&time===String(t)&&rate===String(hz),'Expected consecutive 5 Hz samples from zero');
  check(script===version&&source==='simulation'&&dry===String(info.dry)&&response===info.response&&
   mode===info.mode&&camera===info.cameraId,'Inconsistent drive or data source');
  check(zones.includes(zone)&&eyes.includes(eyeState)&&phases.includes(phase),'Unknown scripted driver state');
  check([event,start,end].join(',')===eventValues(events,t).join(','),'Inconsistent weather schedule');
  const settings=info.dry?base:weatherAt(base,events,t);
  check(number(rain,0,100)===settings.rain,'Inconsistent rain intensity');
  return {settings,state:{zone,eyeState},output:{
   speed:number(speed,0,500),steer:number(steer,-1080,1080),throttle:number(throttle,0,100),brake:number(brake,0,100)
  }};
 });
}
