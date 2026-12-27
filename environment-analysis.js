import {FPS,FRAMES,captureAt} from './environment-study.js';
import {authority} from './interaction-study.js';

// Same fixed drive and vehicle coordinate conventions as Camera coverage.
export const version='sedan-v4-3c1b252/scripted-grip/geometry-v5.1';
const appearance={
  period:'period',azimuth:'sun_azimuth_deg',altitude:'sun_altitude_deg',
  cloud:'cloud_pct',glare:'glare_pct',rain:'rain_pct',fog:'fog_pct',snow:'snow_pct',
  wind:'wind_pct',lamps:'exterior_lamps_on',interior:'interior_pct',dash:'dash_pct',
  shirt:'shirt',visor:'visor_down'
};
const settingsKeys=Object.keys(appearance);
const columns=prefix=>Object.values(appearance).map(key=>prefix+'_'+key);
const settings=row=>settingsKeys.map(key=>row?.settings[key]);
export const header=Object.freeze([
  'frame','time_s','sample_hz','script_version','driver_source','mode','camera_id',
  'position_x_m','position_y_m','position_z_m','target_x_m','target_y_m','target_z_m',
  'quaternion_x','quaternion_y','quaternion_z','quaternion_w','vertical_fov_deg','aspect','near_m','far_m',
  'replay_frame','replay_time_s','replay_edited',...columns('replay'),
  'source_frame','source_time_s',...columns('source'),'arrival_s','measured_cabin_lx',
  'scripted_gaze_zone','scripted_eye_state','scripted_head_yaw_deg','scripted_head_pitch_deg',
  'steering_owner','pedals_owner','steer_deg_right_positive','throttle_pct','brake_pct','speed_kmh'
]);

function geometry({id,meta}){
  const {position,target,quaternion,fov,aspect,near,far}=meta;
  const values=[...position,...target,...quaternion,fov,aspect,near,far];
  if(typeof id!=='string')throw new Error('Invalid camera ID');
  if(position.length!==3||target.length!==3||quaternion.length!==4||!values.every(Number.isFinite)){
    throw new Error('Incomplete camera geometry');
  }
  return [id,...values];
}

function cell(value){
  if(value==null)return 'not recorded';
  // Only identifiers, validated settings and script labels belong here.
  // Reject unexpected text instead of exposing spreadsheet formulas.
  if(typeof value==='string'&&!/^[A-Za-z][A-Za-z0-9 ._/-]*$/.test(value)){
    throw new Error('Invalid scenario label');
  }
  return value;
}

// One row per capture interval [frame / FPS, (frame + 1) / FPS). Free-form
// source, provenance and camera names stay out of the analysis table.
export function scenarioCSV(trace,mode,lens){
  const camera=geometry(lens);
  const rows=[header.join(',')];
  for(let frame=0;frame<FRAMES;frame++){
    const {time,event,original,arrival,cabinLux}=captureAt(trace,frame);
    const {state,human,output}=authority(mode,time);
    rows.push([
      frame,time,FPS,version,'simulation',mode,...camera,
      event.frame,event.time,event.edited,...settings(event),
      original?.frame,original?.time,...settings(original),arrival,cabinLux,
      state.zone,state.eyeState,state.yaw*180/Math.PI,state.pitch*180/Math.PI,
      human.steeringActive?'Human':'Machine',human.pedalsActive?'Human':'Machine',
      output.steer,output.throttle,output.brake,output.speed
    ].map(cell).join(','));
  }
  return rows.join('\r\n')+'\r\n';
}
