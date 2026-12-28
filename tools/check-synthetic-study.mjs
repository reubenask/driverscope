import assert from 'node:assert/strict';
import {sample} from '../motion.js';
import {study,signalCSV,gaze,measures,profiles,validSeed} from '../synthetic-study.js';

// Independent oracles use the published CSV contract and explicit, generated
// fixtures. No browser, source recordings, random inputs or network required.
const hz=30,count=38*hz,cue=30*hz;
assert.deepEqual(profiles,['Original','Attentive','Distracted','Drowsy']);
for(const bad of [0,-1,1000000,1.5,NaN,Infinity,'42',null]){
  assert.equal(validSeed(bad),false);
  assert.throws(()=>study('Attentive',bad),RangeError);
}
assert.throws(()=>study('Unknown',1),RangeError);

// The first pressure pulse straddles the cue at frame 3. Only the second
// edge at frame 7 counts. A blink breaks the glance and counts toward lid
// closure, while the sustained-closure measure counts only the held episode.
const reading=(zone='Road ahead',extra={})=>({
  zone,eyeState:'Open',blink:0,closure:0,leftRelease:0,rightRelease:0,brake:0,...extra
});
const fixture=[
  reading(),reading('Left mirror',{leftRelease:.12}),
  reading('Left mirror',{brake:.1,leftRelease:1}),
  reading('Scanning',{brake:.1,leftRelease:1,rightRelease:1}),
  reading('Phone',{brake:.1,rightRelease:1}),reading('Phone'),reading('Phone'),
  reading('Phone',{eyeState:'Blinking',blink:.8,brake:.01}),
  reading('Unavailable',{eyeState:'Closed',blink:1,closure:1}),
  reading('Road ahead',{eyeState:'Blinking',blink:.65}),reading(),reading()
];
assert.deepEqual(fixture.map(gaze),[
  'Forward','Mirror','Mirror','Unclassified','Down','Down','Down',
  'Unclassified','Unclassified','Unclassified','Forward','Forward'
]);
assert.deepEqual(measures(fixture,3),{
  away:5/hz,longest:3/hz,mirror:2/hz,unknown:4/hz,closedPct:200/12,
  sustained:1/hz,off:3/hz,both:1/hz,onset:7,latency:4/hz
});
assert.equal(measures(fixture,7).latency,0);
assert.equal(measures(fixture,8).latency,null);
assert.equal(measures(fixture,null).onset,null);
assert.equal(measures(fixture.slice(0,5),3).onset,null);

// Every leaf of the motion sample should have its own correctly named
// signal, including nested Vector3, optional travel and individual contacts.
const signals={
  t:'time_s',chapter:'chapter_index',speed:'speed_kmh',action:'action',steer:'steer_rad',
  throttle:'throttle_fraction',brake:'brake_fraction',pedalTarget:'pedal_target',
  transfer:'transfer_fraction',lift:'lift_fraction',
  'feet.left.state':'left_foot','feet.right.state':'right_foot',
  'feet.left.contacts':'left_contacts','feet.right.contacts':'right_contacts',
  'feet.acceleratorCount':'accelerator_contacts','feet.brakeCount':'brake_contacts',
  leftRelease:'left_release',rightRelease:'right_release',yaw:'head_yaw_rad',pitch:'head_pitch_rad',
  'target.x':'target_x_m','target.y':'target_y_m','target.z':'target_z_m',
  zone:'target_zone',settled:'settled',eyeState:'eye_state',blink:'lid_fraction',
  closure:'held_closure','closedTravel.seconds':'closed_travel_s','closedTravel.metres':'closed_travel_m',
  jaw:'jaw',brow:'brow'
};
const extra=['schema','source','profile','seed','frame','sample_hz','duration_s','cue_time_s',
  'lead_brake_lights','brake_onset','cue_to_brake_s','distance_m','left_off','right_off','gaze_class'];
const fields=Object.entries(signals).map(([path,name])=>[path.split('.'),name]);
function leaves(s,prefix=''){
  return Object.entries(s).flatMap(([k,v])=>v&&typeof v==='object'?leaves(v,prefix+k+'.'):[prefix+k]);
}
assert.deepEqual(leaves(sample(27)).sort(),Object.keys(signals).sort());

function checkCSV(run){
  const {rows,profile,seed,summary}=run,original=profile==='Original';
  const csv=signalCSV(run);
  assert.equal(csv,signalCSV(study(profile,seed??1)));
  assert.ok(csv.endsWith('\r\n'));
  const [header,...lines]=csv.trimEnd().split('\r\n'),names=header.split(',');
  assert.deepEqual([...names].sort(),[...Object.values(signals),...extra].sort());
  assert.equal(lines.length,count);
  assert.equal(rows.length,count);
  const onset=original?null:rows.findIndex((s,i)=>i>=cue&&s.brake>0);
  assert.equal(summary.onset,onset);
  assert.equal(summary.latency,original?null:(onset-cue)/hz);
  let metres=0;
  for(const [i,s] of rows.entries()){
    const cells=lines[i].split(',');
    assert.equal(cells.length,names.length);
    const row=Object.fromEntries(names.map((key,j)=>[key,cells[j]]));
    const check=(key,value)=>{
      const message=profile+' '+i+' '+key;
      if(typeof value==='number'&&!Number.isInteger(value)){
        assert.ok(Math.abs(+row[key]-value)<=Math.abs(value)*5.01e-11,message);
      }else assert.equal(row[key],value==null?'NA':String(value),message);
    };
    for(const [path,key] of fields)check(key,path.reduce((node,name)=>node?.[name],s));
    assert.equal(s.t,i/hz);
    if(original)assert.deepEqual(s,sample(i/hz));
    if(i)metres+=(s.speed+rows[i-1].speed)/2/3.6*(s.t-rows[i-1].t);
    check('distance_m',metres);
    check('schema','driverscope.synthetic.v1');check('source','simulated');
    check('profile',profile);check('seed',seed);check('frame',i);
    check('sample_hz',hz);check('duration_s',38);
    check('left_off',s.leftRelease>.12);check('right_off',s.rightRelease>.12);
    check('gaze_class',gaze(s));check('cue_time_s',original?null:30);
    check('lead_brake_lights',original?null:i>=cue);
    check('brake_onset',original?null:i===onset);
    check('cue_to_brake_s',original||i<onset?null:(onset-cue)/hz);
  }
  console.log(profile,lines.length,'frames,',names.length,'columns, cue to pressure',summary.latency??'NA');
}

for(const profile of profiles)checkCSV(study(profile,42));
assert.equal(study('Original').seed,null);
assert.equal(study('Original').cue,null);
for(const profile of profiles.slice(1)){
  const ref=study(profile,42);
  for(const seed of [1,2,42,7531,202026,999999]){
    const run=study(profile,seed),{rows,summary}=run;
    assert.equal(run.seed,seed);assert.equal(run.cue,cue);
    assert.deepEqual(rows,study(profile,seed).rows);
    if(seed!==42){
      for(const field of ['steer','blink','pitch'])assert.ok(rows.some((s,i)=>s[field]!==ref.rows[i][field]),field);
    }
    const phone=rows.filter(s=>s.zone==='Phone');
    assert.equal(phone.length>0,profile==='Distracted');
    assert.ok(phone.every(s=>s.eyeState==='Open'));
    assert.equal(summary.sustained>0,profile==='Drowsy');
    assert.equal(summary.longest>2,profile==='Distracted');
    assert.ok(summary.onset>cue&&summary.onset<count);
    const delay=profile==='Attentive'?[.88,.95]:[1.14,1.18];
    assert.ok(summary.latency>=delay[0]&&summary.latency<=delay[1]+1/hz);
    assert.equal(rows[summary.onset-1].brake,0);
    assert.ok(rows[summary.onset].brake>0);
    for(const [i,s] of rows.entries()){
      assert.ok(s.speed>=0&&Number.isFinite(s.speed));
      if(i>cue)assert.ok(s.speed<=rows[i-1].speed);
      if(s.brake>0)assert.equal(s.feet.right.state,'Brake');
      if(s.throttle>0)assert.equal(s.feet.right.state,'Accelerator');
      if(s.action==='Pressing brake')assert.ok(s.brake>0);
    }
    assert.equal(rows.at(-1).speed,0);
  }
}
console.log('Synthetic drivers passed. Independent fixture, script parity, CSV, seed and pedal checks.');
