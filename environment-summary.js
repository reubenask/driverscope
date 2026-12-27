import {header,version} from './environment-analysis.js';
import {FPS,FRAMES} from './environment-study.js';
import {conditionLabel} from './environment-weather.js';
import {authority,modes} from './interaction-study.js';

export const maxAnalysisBytes=2*1024*1024;
const missing='not recorded';
const cameras=['A1','A2','B1','B2','Viewer1','Viewer2'];
const zones=['Road ahead','Rearview mirror','Left mirror','Right mirror','Instruments','Scanning','Unavailable'];
const eyes=['Open','Blinking','Closed'];
const cameraFields=header.slice(header.indexOf('position_x_m'),header.indexOf('replay_frame'));
const sourceFields=header.filter(key=>key.startsWith('source_')&&!['source_frame','source_time_s'].includes(key));
const periods=['Day','Dawn','Dusk','Night'];
const shirts=['Rust','Slate','Ivory'];
const flags=['true','false'];
const levels=['cloud','glare','rain','fog','snow','wind','interior','dash'];

function check(valid,message='Invalid analysis value'){
  if(!valid)throw new Error(message);
}
function number(text,min=-Infinity,max=Infinity){
  const n=Number(text);
  check(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)&&
    Number.isFinite(n)&&n>=min&&n<=max,'Invalid number or units');
  return n;
}

// Source observations can be partial or absent. Replay appearance is always
// complete. These times belong to the most recent event, not its arrival.
function appearance(row,prefix,frame){
  const source=prefix==='source_';
  if(source){
    const absent=row.source_frame===missing;
    check(absent===(row.source_time_s===missing)&&absent===sourceFields.every(key=>row[key]===missing),
      'Incomplete source frame or time');
    if(absent)return;
  }
  const at=number(row[prefix+'frame'],0,frame),time=number(row[prefix+'time_s'],0);
  check(Number.isInteger(at)&&Math.abs(time-at/FPS)<=5e-7,'Invalid appearance timestamp');
  const supplied=key=>!source||row[prefix+key]!==missing;
  for(const [key,values] of [['period',periods],['shirt',shirts],['exterior_lamps_on',flags],['visor_down',flags]]){
    if(supplied(key))check(values.includes(row[prefix+key]),'Unknown appearance setting');
  }
  if(supplied('sun_azimuth_deg'))number(row[prefix+'sun_azimuth_deg'],0,360);
  if(supplied('sun_altitude_deg'))number(row[prefix+'sun_altitude_deg'],-90,90);
  const weather={};
  for(const level of levels){
    const key=level+'_pct';
    if(supplied(key))weather[level]=number(row[prefix+key],0,100);
  }
  return weather;
}

function setup(row){
  check(modes.includes(row.mode)&&cameras.includes(row.camera_id),'Unknown mode or camera');
  for(const key of cameraFields)number(row[key]);
  check(+row.vertical_fov_deg>0&&+row.vertical_fov_deg<180&&+row.aspect>0&&
    +row.near_m>0&&+row.far_m>+row.near_m,'Invalid camera geometry');
  const {human}=authority(row.mode,0);
  const owner=active=>active?'Human':'Machine';
  return {mode:row.mode,cameraId:row.camera_id,period:row.replay_period,
    steeringOwner:owner(human.steeringActive),pedalsOwner:owner(human.pedalsActive)};
}

// Parse only the unquoted, fixed-schema table emitted by scenarioCSV.
// This checks the declared simulation format, not file authenticity.
export function summarizeCSV(text){
  check(typeof text==='string'&&text.length<=maxAnalysisBytes&&new TextEncoder().encode(text).length<=maxAnalysisBytes,
    'Expected an analysis CSV up to 2 MiB');
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/,FRAMES+3);
  if(lines.at(-1)==='')lines.pop();
  check(lines[0]===header.join(','),'Expected a DriverScope analysis CSV header');
  check(lines.length===FRAMES+1,'Expected all 1,140 capture frames');

  let first,summary,previousSteer;
  let speedSum=0,peakBrake=0,braking=0,road=0,closed=0,rain=0,steeringTravel=0;
  for(let frame=0;frame<FRAMES;frame++){
    const cells=lines[frame+1].split(',',header.length+1);
    check(cells.length===header.length&&cells.every(Boolean),'Missing or extra CSV fields');
    const row=Object.fromEntries(header.map((key,i)=>[key,cells[i]]));
    check(row.frame===String(frame)&&row.sample_hz===String(FPS)&&number(row.time_s)===frame/FPS,
      'Expected consecutive 30 Hz frames from zero');
    check(row.script_version===version&&row.driver_source==='simulation','Incompatible script or data source');
    if(!frame){
      first=row;
      summary=setup(row);
    }
    check(row.mode===summary.mode&&row.steering_owner===summary.steeringOwner&&row.pedals_owner===summary.pedalsOwner,
      'Inconsistent command authority');
    check(row.camera_id===summary.cameraId&&cameraFields.every(key=>row[key]===first[key]),'Camera changes within run');
    check(flags.includes(row.replay_edited)&&zones.includes(row.scripted_gaze_zone)&&eyes.includes(row.scripted_eye_state),
      'Unknown replay or driver state');
    const weather=appearance(row,'replay_',frame);
    appearance(row,'source_',frame);
    if(row.arrival_s!==missing)number(row.arrival_s,frame/FPS-5e-7,86400);
    if(row.measured_cabin_lx!==missing)number(row.measured_cabin_lx,0,1e6);
    number(row.scripted_head_yaw_deg,-180,180);
    number(row.scripted_head_pitch_deg,-90,90);
    number(row.throttle_pct,0,100);
    const brake=number(row.brake_pct,0,100),steer=number(row.steer_deg_right_positive);
    speedSum+=number(row.speed_kmh,0);
    const condition=conditionLabel(weather);
    if(!frame)summary.condition=condition;
    if(summary.condition!==condition)summary.condition='Varies';
    if(summary.period!==row.replay_period)summary.period='Varies';
    peakBrake=Math.max(peakBrake,brake);
    if(brake>0)braking++;
    if(row.scripted_gaze_zone==='Road ahead')road++;
    if(row.scripted_eye_state==='Closed')closed++;
    if(weather.rain>0)rain++;
    if(frame)steeringTravel+=Math.abs(steer-previousSteer);
    previousSteer=steer;
  }
  check(Number.isFinite(speedSum)&&Number.isFinite(steeringTravel),'Analysis totals out of range');
  return {...summary,meanSpeed:speedSum/FRAMES,peakBrake,brakeSeconds:braking/FPS,
    roadSeconds:road/FPS,closedSeconds:closed/FPS,steeringTravel,rainSeconds:rain/FPS};
}
