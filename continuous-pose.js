import {MathUtils} from 'three';
import {states} from './motion.js';

// Use the same physical mirror and instrument targets as the short study.
// Timing, steering and blinks are sampled on the full elapsed clock.
const road=states[0][1];
const destinations=['Rearview mirror','Left mirror','Right mirror','Instruments'].map((zone,i)=>{
 const [,target,yaw,pitch]=states.find(s=>s[4]===zone);
 return {zone,target,yaw,pitch,chapter:i+1};
});
const rad=Math.PI/180;
const ease=MathUtils.smootherstep;
const pulse=(t,a,b,c,d)=>ease(t,a,b)-ease(t,c,d);

// Reproducible authoring variations. Separate streams keep the first minute
// identical regardless of how much longer the selected run will continue.
function generator(seed){
 return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
function upperBound(rows,t){
 let lo=0,hi=rows.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(rows[mid].start<=t)lo=mid+1;
  else hi=mid;
 }
 return lo;
}
const latest=(rows,t)=>rows[upperBound(rows,t)-1];
function planLooks(duration){
 const rng=generator(72952);
 const looks=[];
 let last=-1;
 for(let time=5.2;time<=duration+2;time+=5.9+rng()*6.1){
  let i;
  do i=[0,0,0,1,1,2,3,3][Math.floor(rng()*8)];while(i===last);
  last=i;
  const aim=destinations[i];
  const turn=.38+.008*Math.abs(aim.yaw)+rng()*.055;
  const hold=.32+.23*rng();
  looks.push({...aim,time,start:time-hold/2-turn-.12,end:time+hold/2+turn+.12,hold,turn});
 }
 return looks;
}
function planBlinks(duration,looks){
 const rng=generator(941347),blinks=[];
 for(let start=2.15;start<=duration;start+=2.35+4.13*rng()){
  const length=.17+.063*rng(),look=latest(looks,start+length);
  if(look&&look.end>start)start=look.end+.11;
  blinks.push({start,length});
 }
 return blinks;
}
function corrections(duration){
 const rng=generator(1698753),keys=[{start:0,angle:0}];
 let sign=1;
 for(let start=1.3;start<=duration+3;start+=1.2+rng()*1.75){
  keys.push({start,angle:sign*(1.15+3.9*rng())});
  if(rng()<.81)sign*=-1;
 }
 return keys;
}

export function createDrivePose(duration=600){
 const looks=planLooks(duration);
 const blinks=planBlinks(duration,looks);
 const keys=corrections(duration);
 function pose(t,vehicle){
  const response=MathUtils.clamp(vehicle.response??0,0,1);
  const i=upperBound(keys,t),a=keys[i-1],to=keys[i];
  const turn=MathUtils.lerp(a.angle,to.angle,ease(t,a.start,to.start));
  const steer=(turn+.39*Math.sin(3.08*t)+.17*Math.sin(5.23*t))*(1-.28*response);
  // Positive wheel angle turns right. The head's positive yaw points left.
  const roadYaw=-.24*steer+.45*Math.sin(1.7*t)+.18*Math.sin(3.1*t);
  const load=MathUtils.clamp(vehicle.acceleration??0,-1,1);
  const roadPitch=.33*Math.sin(1.29*t)+.13*Math.sin(2.73*t)+.48*load;
  const target=road.clone();
  target.x+=(-.007*steer+.017*Math.sin(1.8*t)+.008*Math.sin(2.66*t))*(1-.21*response);
  target.y+=.006*Math.sin(1.62*t);
  let yaw=roadYaw,pitch=roadPitch,zone='Road ahead',settled=1,chapter=0,brow=.018;
  const look=latest(looks,t);
  if(look&&t<look.end){
   // Keep the centre of each glance anchored for matched comparisons.
   // Shorter holds leave more time looking ahead as the response grows.
   const half=look.hold*(1-.55*response)/2;
   const enter=look.time-half,leave=look.time+half;
   const head=pulse(t,enter-look.turn,enter,leave,leave+look.turn);
   const gaze=pulse(t,enter-look.turn-.065,enter-.06,leave-.04,leave+look.turn-.055);
   if(gaze===1)target.copy(look.target);else target.lerp(look.target,gaze);
   yaw=MathUtils.lerp(roadYaw,look.yaw,head);
   pitch=MathUtils.lerp(roadPitch,look.pitch,head);
   brow+=head*.058;
   if(gaze>.06){zone=gaze>.94?look.zone:'Scanning';chapter=look.chapter}
   settled=1-pulse(gaze,.002,.06,.94,.998);
  }
  const event=latest(blinks,t);
  const blink=event?pulse((t-event.start)/event.length,0,.38,.49,1):0;
  return {...vehicle,t,target,yaw:yaw*rad,pitch:pitch*rad,steer:steer*rad,zone,settled,chapter,
   blink,eyeState:blink>.2?'Blinking':'Open',brow,jaw:0,leftRelease:0,rightRelease:0,
   closure:0,closedTravel:null};
 }
 pose.glances=looks.filter(({time})=>time<=duration).map(({time,zone,chapter})=>({time,zone,chapter}));
 return pose;
}
