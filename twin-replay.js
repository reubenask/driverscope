import {createDrivePose} from './continuous-pose.js';

// Bound the drawing cost without moving or smoothing peaks in uneven data.
// Retain the endpoints and the actual minima and maxima of each trace in
// each time bucket. The player itself always uses the full-resolution data.
function tracePoints(data){
 const bins=240;
 const {times,duration}=data;
 if(times.length<=bins*8)return times.map(data.sample);
 const out=[];
 let group=-1,first,previous,range;
 const keys=['steer','throttle','brake'];
 function flush(){
  if(!first)return;
  const points=[...new Set([first,previous,...range.flat()])];
  out.push(...points.sort((a,b)=>a.t-b.t));
 }
 for(const t of times){
  const next=Math.min(bins-1,Math.floor(t/duration*bins));
  const s=data.sample(t);
  if(group!==next){
   flush();group=next;first=s;range=keys.map(()=>[s,s]);
  }else{
   keys.forEach((key,i)=>{
    const pair=range[i];
    if(s[key]<pair[0][key])pair[0]=s;
    if(s[key]>pair[1][key])pair[1]=s;
   });
  }
  previous=s;
 }
 flush();return out;
}

// One timebase drives the model, road, readouts and every camera. The CSV
// supplies control positions, not measured joint coordinates or eye poses.
export function createTwinReplay(data){
 const {duration,count,times}=data;
 const pose=createDrivePose(duration);
 function index(t){
  let lo=0,hi=count;
  while(lo<hi){
   const mid=(lo+hi)>>>1;
   if(times[mid]<=t)lo=mid+1;else hi=mid;
  }
  return Math.max(0,lo-1);
 }
 function step(t,direction){
  const i=index(t);
  const target=direction>0?i+1:times[i]<t?i:i-1;
  return times[Math.min(count-1,Math.max(0,target))];
 }
 function sample(t){
  const s=data.sample(t);
  // Only the visual head, eyes and blink channels are animated separately.
  // Never apply grip control, intervention logic or support blending here.
  const systemSteering=s.steeringOwner==='system';
  return {...pose(s.t,s),...s,mode:systemSteering?'Steering Support':'Manual',steeringRest:Number(systemSteering),footRest:0,
   systemSteering,systemPedals:false,vehicleBrake:s.brake,
   replay:true,runDuration:duration,row:index(s.t)};
 }
 return {duration,count,times,sample,step,vehicle:data.sample,trace:tracePoints(data)};
}
