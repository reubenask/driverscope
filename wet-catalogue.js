// Reviewed hints for flat tables only. A matching label says nothing about
// the clock alignment, calibration, participant, authority or provenance.
const guide={
  mand:['manD 1.0','Dictionary required','Separate environment, vehicle and sensor tables. Check units and codes in DataInfoSheet.xlsx.','Keep Rodrigues rotations separate from quaternions. A mode label alone cannot identify who steered.','https://doi.org/10.1038/s41597-024-03137-y'],
  dcpt:['DCPT · Tobii Excel','Column hints','Choose one recording clock in milliseconds. Review each eye’s validity separately.','Keep scene gaze, filtered fixation points and mapped snapshot coordinates separate. Check direction units before any projection.','https://zenodo.org/records/17354775'],
  expert:['ExpertDriverDataset','Column hints','Map CAN and eye exports as separate sources. Check their time bases.','Steering percentage, wheel angle and torque have distinct meanings. CAN values alone cannot identify the operator.','https://doi.org/10.1038/s41597-026-07223-1'],
  driveact:['Drive&Act','Convert first','Provide one row per frame, with separate joint components, length units and a documented reference frame.','Keep activity intervals separate. Record the provenance of estimated or interpolated pose samples.','https://driveandact.com/'],
  advitam:['AdVitam','Summary route','Use summary measurements for period or window statistics. Retain the experiment, condition and duration.','Use timestamped data separately. Summary values cannot reconstruct a trajectory.','https://doi.org/10.5281/zenodo.7319612'],
  nads:['AAA Foundation · NADS','Summary route','Retain each question, response code, scoring key and condition. Use summary measurements for numeric item scores.','Review the instrument before scoring. A questionnaire response cannot substitute for measured control or gaze.','https://aaafoundation.org/wp-content/uploads/2020/06/AAAFTS-SaferSim_Iowa_Yr1_Report-FINAL.pdf'],
  mdad:['3MDAD','Video route','Attach a permitted front or side clip to its corresponding source. Check view, recording conditions and frame timing.','Video alone supplies no mapped joints or gaze. Convert depth data and labels separately.','https://sites.google.com/view/ihsen-alouani/datasets'],
  drivermvt:['DriverMVT','Column hints','Use frame metadata and the recording timestamp in Unix milliseconds. Check the release’s synchronization category.','Keep the trip start separate. Split packed head angles before using individual components.','https://www.mdpi.com/2306-5729/7/5/62']
};
export const families=Object.freeze(Object.fromEntries(Object.entries(guide).map(([k,[name]])=>[k,name])));

export function catalogue(){
  return `<details class="panel wc-catalogue">
    <summary>Dataset compatibility <span>8 families</span></summary>
    <p>Start with an authorized local export. Review every proposed column, unit and clock. These are preparation guides. Native dataset archives and participant files have not been tested.</p>
    <table><thead><tr><th>Family</th><th>Preparation</th><th>Check before review</th></tr></thead>
      <tbody>${Object.entries(guide).map(([k,[name,route,steps,limit,url]])=>
        '<tr data-family="'+k+'"><th scope="row"><a href="'+url+'" target="_blank" rel="noopener noreferrer" title="Open project documentation">'+name.replaceAll('&','&amp;')+'</a><small>'+route+'</small></th><td>'+steps+'</td><td>'+limit+'</td></tr>').join('')}</tbody>
    </table>
    <p class="hint">Only “Column hints” includes source-specific names. For other families, prepare and verify an explicit mapping. Family links open external documentation.</p>
  </details>`;
}

const hint=(key,unit,type='scalar')=>({key,unit,type});
const variable=(key,unit)=>hint(key,unit,'vector');
const label=key=>hint(key,'label','categorical');
const tobii=new Map([
  ['recording_timestamp',hint('recording_timestamp','ms')],
  ['sensor',label('sensor')],['recording_fixation_filter_name',label('fixation_filter')],
  ['event',hint('event','label','event')],
  ['eye_movement_type',label('eye_movement_type')],
  ['eye_movement_type_index',hint('movement_index','id','categorical')],
  ['gaze_event_duration',hint('gaze_event_duration','ms')]
]);
for(const eye of ['left','right']){
  tobii.set('validity_'+eye,label('validity_'+eye));
  tobii.set('pupil_diameter_'+eye,hint('pupil_'+eye,'mm'));
  for(const a of 'xyz'){
    // DCPT's description of direction units is ambiguous. Keep the
    // independent components raw, never project them as a unit ray.
    tobii.set('gaze_direction_'+eye+'_'+a,variable('gaze_direction_'+eye+'_'+a,''));
    tobii.set('pupil_position_'+eye+'_'+a,variable('pupil_position_'+eye+'_'+a,'mm'));
  }
}
for(const a of 'xyz'){
  tobii.set('gaze_point_3d_'+a,variable('gaze_point_3d_'+a,''));
  tobii.set('gyroscope_'+a,variable('gyroscope_'+a,'deg/s'));
  tobii.set('accelerometer_'+a,variable('accelerometer_'+a,'m/s²'));
  if(a==='z')continue;
  tobii.set('gaze_point_'+a,variable('gaze_'+a,'px'));
  tobii.set('fixation_point_'+a,variable('fixation_point_'+a,'px'));
  tobii.set('mapped_fixation_'+a,variable('mapped_fixation_'+a,'px'));
}
const expert=new Map([
  ['speed_mps',hint('speed','m/s')],['steering_torque_nm',hint('steering_torque','N·m')],
  ...['steering','throttle','brake'].map(k=>[k+'_percentage',hint('can_'+k,'%')])
]);
const mvt=new Map([
  ['framenumber',hint('frame','frame')],['datetime',hint('datetime','ms')],['datetimestart',hint('trip_start','ms')],
  ['speed',hint('speed','km/h')],['lightlevel',hint('light_level','lx')],['illuminance',label('illuminance_class')],
  ['head_pose',hint('head_pose','deg','pose')],['face_mouth',hint('mouth_openness','normalized')],
  ['heart_rate',hint('heart_rate','bpm')],['dangerousstate',hint('source_event','label','event')],
  ['accelerometer_data',variable('accelerometer_data','m/s²')],['gyroscope_data',variable('gyroscope_data','deg/s')],
  ['magnetometer_data',variable('magnetometer_data','T')]
]);

// These patterns match an explicitly converted Workbench export only.
// They are not claims about headers inside either native archive.
function converted(family,key) {
  const match=key.match(/^((?:head|neck|chest|pelvis|(?:left|right)_(?:shoulder|elbow|wrist|hand|hip|knee|ankle|heel|toe)))_(x|y|z|qx|qy|qz|qw)_(m|mm|cm|unitless)$/);
  if(match){
    const [,joint,axis,unit]=match;
    if(axis.startsWith('q')!==(unit==='unitless'))return null;
    return hint(joint+'_'+axis,unit,'pose');
  }
  if(family!=='mand')return null;
  const rotation=key.match(/^(head|eye|left_eye|right_eye)_rodrigues_([xyz])_(deg|rad)$/);
  if(rotation)return variable(rotation[1]+'_rodrigues_'+rotation[2],rotation[3]);
  const eye=key.match(/^((?:left_|right_)?eye)_q([xyzw])_unitless$/);
  if(eye)return hint(eye[1]+'_q'+eye[2],'unitless','pose');
  return null;
}
export function suggestFamily(family,header){
  if(typeof header!=='string'||!Object.hasOwn(families,family))return null;
  const key=header.trim().toLowerCase().replace(/[\s_]+/g,'_');
  if(family==='mand'||family==='driveact')return converted(family,key);
  const fields={dcpt:tobii,expert,drivermvt:mvt}[family];
  const found=fields?.get(key);
  return found?{...found}:null;
}
