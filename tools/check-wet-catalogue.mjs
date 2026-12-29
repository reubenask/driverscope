import assert from 'node:assert/strict';
import {catalogue,families,suggestFamily} from '../wet-catalogue.js';
import {prepareSource,snapshot} from '../wet-time.js';

assert.deepEqual(Object.keys(families),['mand','dcpt','expert','driveact','advitam','nads','mdad','drivermvt']);
const html=catalogue();
assert.ok(html.includes('<details') && !html.includes('<details open'));
assert.equal((html.match(/<tr data-family=/g)||[]).length,8);
assert.equal((html.match(/rel="noopener noreferrer"/g)||[]).length,8);
for (const family of [...Object.keys(families),'not-a-family','__proto__','constructor']) {
  for(const name of ['','not_a_header','constructor','__proto__',null,42])assert.equal(suggestFamily(family,name),null);
}
function expect(family,name,key,unit,type='scalar'){
  assert.deepEqual(suggestFamily(family,name),{key,unit,type});
}
expect('dcpt','Recording timestamp','recording_timestamp','ms');
expect('dcpt','  Gaze   point X ','gaze_x','px','vector');
expect('dcpt','Mapped fixation X','mapped_fixation_x','px','vector');
expect('dcpt','Fixation point X','fixation_point_x','px','vector');
expect('dcpt','Gaze direction left X','gaze_direction_left_x','','vector');
expect('dcpt','Pupil position right Z','pupil_position_right_z','mm','vector');
expect('dcpt','Pupil diameter right','pupil_right','mm');
expect('dcpt','Validity left','validity_left','label','categorical');
expect('dcpt','Eye movement type index','movement_index','id','categorical');
expect('dcpt','Gaze event duration','gaze_event_duration','ms');
expect('dcpt','Gyroscope Z','gyroscope_z','deg/s','vector');
expect('dcpt','Accelerometer X','accelerometer_x','m/s²','vector');
assert.equal(suggestFamily('dcpt','Gaze point X (deg)'),null);
assert.equal(suggestFamily('dcpt','throttle_percentage'),null);
assert.equal(suggestFamily('expert','Gaze point X'),null);
assert.equal(suggestFamily('expert','steering_percentage_cmd'),null);
expect('expert','speed_mps','speed','m/s');
expect('expert','steering_torque_nm','steering_torque','N·m');
for (const k of ['steering','throttle','brake'])expect('expert',k+'_percentage','can_'+k,'%');
expect('drivermvt','framenumber','frame','frame');
expect('drivermvt','datetime','datetime','ms');
expect('drivermvt','datetimestart','trip_start','ms');
expect('drivermvt','head_pose','head_pose','deg','pose');
expect('drivermvt','speed','speed','km/h');
expect('drivermvt','illuminance','illuminance_class','label','categorical');
expect('mand','left_eye_rodrigues_x_rad','left_eye_rodrigues_x','rad','vector');
expect('mand','left_eye_qw_unitless','left_eye_qw','unitless','pose');
expect('driveact','left_wrist_x_mm','left_wrist_x','mm','pose');
for(const k of ['left_wrist_qx_mm','left_wrist_x_unitless','steering_percentage','eye_rotation_x','eye_rodrigues_w_rad'])assert.equal(suggestFamily('mand',k),null);
for(const k of ['advitam','nads','mdad'])assert.equal(suggestFamily(k,'speed'),null);

const headers=['time','speed_mps','steering_percentage','steering_torque_nm','brake_percentage','throttle_percentage'];
const source={headers,rows:[[0,10,-70,2,20,10]],timeIndex:0,timeUnit:'s',rateHz:30,provenance:'SIMULATED',anchors:[{local:0,study:0}],
 channels:headers.slice(1).map((header,i)=>({...suggestFamily('expert',header),column:i+1}))};
const current=snapshot(prepareSource(source),0).values;
assert.deepEqual(current,{speed:36,can_steering:-70,steering_torque:2,can_brake:20,can_throttle:10});
assert.equal(current.wheel_angle,undefined);
assert.equal(current.lateral_authority,undefined);
assert.equal(current.applied_steer,undefined);
console.log('PASS 8 dataset guidance routes, separated Tobii/CAN/IMU fields, conservative pose suggestions, rejected mismatches, fictional conversion and unknown authority');
