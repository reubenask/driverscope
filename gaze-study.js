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
 // An area or visit counts each fixation ID on its first overlapping
 // sample. Only elapsed bins inside the interval contribute seconds.
 function fixationStats(area,first=0,end=frames.length){
  const count=new Uint32Array(end-first+1),fixed=new Uint32Array(end-first+1);
  const seen=new Set();
  for(let i=first;i<end;i++){
   const f=frames[i],here=f.area===area&&!!f.fixation;
   if(here)seen.add(f.fixation.id);
   count[i-first+1]=seen.size;
   fixed[i-first+1]=fixed[i-first]+Number(here);
  }
  return i=>({
   fixations:count[Math.min(i+1,end)-first],
   fixationSeconds:fixed[Math.min(i,end)-first]/hz
  });
 }
 // Prefix sums in whole capture bins keep rewind and skipped frames
 // equivalent to a normal playback tick.
 const areas=Array.from(new Set(visits.map(v=>v.area)),area=>{
  const starts=new Uint32Array(frames.length+1);
  for(const [i,f] of frames.entries()){
   starts[i+1]=starts[i]+Number(f.area===area&&f.visit!==frames[i-1]?.visit);
  }
  return {area,starts,stats:fixationStats(area)};
 });
 function areaTotals(t){
  const i=bin(t),through=Math.min(i+1,frames.length);
  return areas.map(({area,starts,stats})=>({area,visits:starts[through],...stats(i)}));
 }
 const history=visits.map(({id,area,start,end})=>{
  const first=bin(start),stop=bin(end);
  return {id,area,start,first,stop,stats:fixationStats(area,first,stop)};
 });
 function visitHistory(t){
  const i=bin(t),rows=[];
  for(const {id,area,start,first,stop,stats} of history){
   if(i<first)break;
   rows.push({id,area,start,durationSeconds:(Math.min(i,stop)-first)/hz,...stats(i),active:i<stop});
  }
  return rows;
 }
 // Match the history row at the inspection time. Retain the global
 // fixation ID but use only its overlap with this visit so far.
 function visitFixations(visitId,t){
  const visit=history.find(v=>v.id===visitId);
  if(!visit||!Number.isFinite(t)||t<0)return [];
  const i=bin(t),rows=[];
  for(const f of fixations){
   const first=Math.max(visit.first,bin(f.start));
   if(first>i||first>=visit.stop)break;
   const stop=Math.min(visit.stop,bin(f.end));
   if(stop<=first)continue;
   // Use an actual 100 Hz sample, including the onset when no bin has
   // elapsed. The scene and angle readouts must use the same target.
   const end=Math.min(i,stop),mid=Math.floor((first+end)/2);
   const {x,y,z}=frames[mid].direction;
   rows.push({id:f.id,start:first/hz,end:end/hz,durationSeconds:(end-first)/hz,
    sampleTime:mid/hz,horizontalDeg:MathUtils.radToDeg(Math.atan2(x,z)),
    verticalDeg:MathUtils.radToDeg(Math.asin(y)),active:i<stop});
  }
  return rows;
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
 return {at,areaTotals,visitHistory,visitFixations,csv,events,fixations,visits,blinks,closures};
}
