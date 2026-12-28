import {sample,scriptedVariation,states,duration} from './motion.js';
import {handOff} from './grip.js';
import {FPS} from './environment-study.js';

export const profiles=['Original','Attentive','Distracted','Drowsy'];
export const frames=FPS*duration, cueFrame=30*FPS;
export const version='driverscope.synthetic.v1';
export function validSeed(n){return Number.isInteger(n)&&n>=1&&n<=999999}

// Draw a complete program before sampling it. No mutable RNG in playback,
// rendering, or export. Equal seeds pair the timing jitter across profiles.
function program(profile,seed){
 let next=seed;
 const unit=()=>{
  next=(Math.imul(1664525,next)+1013904223)>>>0;
  return next/4294967296;
 };
 const phone=profile==='Distracted',slow=profile==='Drowsy';
 const range=(lo,hi)=>lo+(hi-lo)*unit();
 const start=range(16.2,16.75),holdTime=phone?range(2,2.4):range(.69,.93);
 const end=start+.5+holdTime;
 const road=states[0][1],dash=states.find(s=>s[4]==='Instruments')[1];
 const destination=phone?dash.clone().set(-.20,.69,.53):dash;
 const glance=t=>[t,destination,phone?-13:0,phone?-20:-14,phone?'Phone':'Instruments'];
 const forward=t=>[t,road,0,0,'Road ahead'];
 const onset=range(25.78,26.05),length=range(1,1.9);
 const hold=slow?[onset,onset+.32,onset+.32+length,onset+.68+length]:null;
 const path=[...states.filter(s=>s[0]<16),forward(start),glance(start+.5),glance(end),
  forward(end+.52),forward(24.8)];
 if(hold)path.push([hold[1],road,0,-6,'Road ahead'],[hold[2],road,0,-7,'Road ahead']);
 path.push(forward(29),forward(duration));
 const blinks=[2,6.9,11.3,15.4,20.36,22.64,24.9,29.3,33.6,36.69].map(t=>{
  const at=t+range(-.16,.16),width=range(.15,.19)*(slow?1.8:phone?1.04:1);
  return [at,at+width*.39,at+width*.54,at+width];
 });
 // Published group means are anchors only. The interpolations, assignment
 // to profiles and steering multipliers are design choices (V5-AUDIT.md).
 const steering=range(.94,1.06)*(slow ? .78 : phone ? 1.12 : 1);
 const delay=profile==='Attentive'?range(.88,.95):range(1.14,1.18);
 return scriptedVariation({path,blinks,hold,steering,delay});
}

export function gaze(s){
 if(s.eyeState!=='Open'||s.zone==='Scanning'||s.zone==='Unavailable')return 'Unclassified';
 if(s.zone==='Road ahead')return 'Forward';
 return s.zone.endsWith('mirror')?'Mirror':'Down';
}
export function measures(rows,cue){
 let away=0,mirror=0,longest=0,run=0,unknown=0,shut=0,sustained=0,off=0,both=0,onset=null;
 for(const [i,s] of rows.entries()){
  const category=gaze(s);
  if(category==='Mirror')mirror++;
  if(category==='Unclassified')unknown++;
  if(category==='Mirror'||category==='Down'){
   away++;longest=Math.max(longest,++run);
  }else run=0;
  if(s.blink>.65)shut++;
  if(s.closure>.65)sustained++;
  const left=handOff(s,'left'),right=handOff(s,'right');
  if(left||right)off++;
  if(left&&right)both++;
  // Count a new positive edge only. Never count a brake held across a cue.
  if(cue!=null&&i>=cue&&onset==null&&s.brake>0&&rows[i-1]?.brake===0)onset=i;
 }
 return {away:away/FPS,longest:longest/FPS,mirror:mirror/FPS,unknown:unknown/FPS,
  closedPct:shut*100/rows.length,sustained:sustained/FPS,off:off/FPS,both:both/FPS,
  onset,latency:onset==null?null:(onset-cue)/FPS};
}

export function study(profile='Original',seed=42){
 if(!profiles.includes(profile)||!validSeed(seed))throw RangeError('Check the driver profile and seed.');
 const base=profile==='Original',read=base?sample:program(profile,seed),cue=base?null:cueFrame;
 const rows=Array.from({length:frames},(_,i)=>read(i/FPS));
 const distance=[0];
 for(let i=1;i<frames;i++)distance.push(distance[i-1]+(rows[i-1].speed+rows[i].speed)/(7.2*FPS));
 const summary=measures(rows,cue);
 return {rows,profile,seed:base?null:seed,cue,distance,summary};
}

// Flat, stable column order. All strings come from fixed labels. Null is
// intentionally distinct from a measured zero or a negative flag.
function record(run,i){
 const s=run.rows[i];
 return {
  schema:version,source:'simulated',profile:run.profile,seed:run.seed,frame:i,
  sample_hz:FPS,duration_s:duration,time_s:s.t,chapter_index:s.chapter,
  cue_time_s:run.cue==null?null:run.cue/FPS,lead_brake_lights:run.cue==null?null:i>=run.cue,
  brake_onset:run.cue==null?null:i===run.summary.onset,
  cue_to_brake_s:run.summary.onset!=null&&i>=run.summary.onset?run.summary.latency:null,
  speed_kmh:s.speed,distance_m:run.distance[i],action:s.action,steer_rad:s.steer,
  throttle_fraction:s.throttle,brake_fraction:s.brake,pedal_target:s.pedalTarget,
  transfer_fraction:s.transfer,lift_fraction:s.lift,left_foot:s.feet.left.state,right_foot:s.feet.right.state,
  left_contacts:s.feet.left.contacts,right_contacts:s.feet.right.contacts,
  accelerator_contacts:s.feet.acceleratorCount,brake_contacts:s.feet.brakeCount,
  left_release:s.leftRelease,right_release:s.rightRelease,left_off:handOff(s,'left'),right_off:handOff(s,'right'),
  head_yaw_rad:s.yaw,head_pitch_rad:s.pitch,target_x_m:s.target.x,target_y_m:s.target.y,target_z_m:s.target.z,
  target_zone:s.zone,gaze_class:gaze(s),settled:s.settled,eye_state:s.eyeState,
  lid_fraction:s.blink,held_closure:s.closure,closed_travel_s:s.closedTravel?.seconds,closed_travel_m:s.closedTravel?.metres,
  jaw:s.jaw,brow:s.brow
 };
}
function cell(value){
 if(value==null)return 'NA';
 if(typeof value==='number'){
  if(!Number.isFinite(value))throw Error('Non-finite signal');
  // Avoid engine-dependent last bits of trigonometry. Relative precision
  // keeps tiny positive pedal edges distinct from an unloaded pedal.
  return String(Number(value.toPrecision(11)));
 }
 if(typeof value==='string'&&!/^[a-zA-Z][a-zA-Z0-9 ._-]*$/.test(value))throw Error('Unexpected signal label');
 return String(value);
}
export function signalCSV(run){
 const header=Object.keys(record(run,0)).join(',');
 return [header,...run.rows.map((_,i)=>Object.values(record(run,i)).map(cell).join(','))].join('\r\n')+'\r\n';
}
