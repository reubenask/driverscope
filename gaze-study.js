import {Vector3,MathUtils} from 'three';
import {sample,duration} from './motion.js';

// These thresholds illustrate a velocity filter on the authored target.
// The reference stays fixed even if the viewer turns either camera.
const hz=100,limit=10,minSamples=10,eye=new Vector3(0,1.115,-.02);

export function createGazeStudy(){
 const frames=Array.from({length:duration*hz},(_,i)=>{
  const s=sample(i/hz),valid=s.eyeState==='Open';
  const area=valid&&s.settled===1&&s.zone!=='Scanning'?s.zone:null;
  // The animation labels the edges of a long closure as "Blinking".
  // Group those edges with the closure so they never add two extra blinks.
  const lids=valid?'open':s.closure>0?'closure':'blink';
  const target=valid?s.target:null;
  return {valid,area,lids,target,direction:target?.clone().sub(eye).normalize(),speed:null};
 });
 for(const [i,f] of frames.entries()){
  // One-sided differences within each uninterrupted open-eye run only.
  const other=frames[i+1]?.direction??frames[i-1]?.direction;
  if(f.valid&&other)f.speed=MathUtils.radToDeg(f.direction.angleTo(other))*hz;
 }
 // Classify once in capture time. Playback speed, frame drops, reverse
 // seeks and camera changes cannot affect intervals or cumulative counts.
 function runs(key,classify,minimum=1){
  const intervals=[];
  for(let i=0;i<frames.length;){
   const tag=classify(frames[i]);
   let j=i+1;
   while(j<frames.length&&classify(frames[j])===tag)j++;
   let event=null;
   if(tag&&j-i>=minimum){
    event={id:intervals.length+1,start:i/hz,end:j/hz};
    if(key==='visit')event.area=tag;
    intervals.push(event);
   }
   for(;i<j;i++){
    frames[i][key]=event;
    frames[i][key+'Count']=intervals.length;
   }
  }
  return intervals;
 }
 const fixations=runs('fixation',f=>f.speed!==null&&f.speed<=limit,minSamples);
 const visits=runs('visit',f=>f.area);
 const blinks=runs('blink',f=>f.lids==='blink');
 const closures=runs('closure',f=>f.lids==='closure');
 const events=[
  [0,'Road ahead'],[2.22,'Blink'],[5.45,'Rearview'],[9.5,'Left mirror'],
  [13.6,'Right mirror'],[17.55,'Instruments'],[26.84,'Eyes closed'],[33.4,'Braking']
 ].map(([time,label])=>({time,label}));
 const bin=t=>MathUtils.clamp(Math.floor(t*hz+1e-9),0,frames.length);
 function at(t){
  // Hold the final bin at the end of playback. Never export an extra bin.
  return frames[Math.min(bin(t),frames.length-1)];
 }
 // Prefix sums are in whole capture bins, so rewind and skipped frames
 // cost the same as a normal playback tick. Each area retains its row.
 const areas=Array.from(new Set(visits.map(v=>v.area)),area=>{
  const starts=new Uint32Array(frames.length+1),fixed=new Uint32Array(frames.length+1);
  for(const [i,f] of frames.entries()){
   const here=f.area===area;
   starts[i+1]=starts[i]+Number(here&&f.visit!==frames[i-1]?.visit);
   fixed[i+1]=fixed[i]+Number(here&&!!f.fixation);
  }
  return {area,starts,fixed};
 });
 function areaTotals(t){
  // Count a visit the instant it starts. Only completed samples can
  // contribute elapsed fixation time, including the final bin at 38 s.
  const i=bin(t),through=Math.min(i+1,frames.length);
  return areas.map(({area,starts,fixed})=>({area,visits:starts[through],fixationSeconds:fixed[i]/hz}));
 }
 function csv(mapped=false){
  const header=['source','scenario','sample_hz','start_s','end_s','gaze_valid','eye_state',
   'target_x_m','target_y_m','target_z_m','reference_eye_x_m','reference_eye_y_m','reference_eye_z_m',
   'target_speed_deg_s','fixation_max_deg_s','fixation_min_ms','fixation_id','blink_id','closure_id',
   'mapping','area','visit_id'];
  const lines=frames.map((f,i)=>['simulation','DriverScope-38s-v1',hz,(i/hz).toFixed(2),((i+1)/hz).toFixed(2),
   f.valid,f.lids,f.target?.x.toFixed(6),f.target?.y.toFixed(6),f.target?.z.toFixed(6),eye.x,eye.y,eye.z,
   f.speed?.toFixed(4),limit,minSamples*1000/hz,f.fixation?.id,f.blink?.id,f.closure?.id,
   mapped?'scripted':'none',mapped?f.area:'',mapped?f.visit?.id:''].join(','));
  return [header.join(','),...lines].join('\r\n')+'\r\n';
 }
 return {at,areaTotals,csv,events,fixations,visits,blinks,closures};
}
