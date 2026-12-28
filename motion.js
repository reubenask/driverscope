import {Vector3,MathUtils} from 'three';
const V=(...xyz)=>new Vector3(...xyz),rad=Math.PI/180;
// The passenger mirror target is across the cabin, outside the driver's cutaway.
// Sightline through the opening in the rim to the physical cluster centre.
export const clusterCenter=[0,.792,.619];
const forward=V(0,1.114,1.064),left=V(.554,.97,.592),rear=V(-.32,1.205,.50),right=V(-1.254,.97,.592),dash=V(...clusterCenter);
export const duration=38;
export const chapters=[
 ['Road ahead',0,'road',0],['Mirror check',4,'mirror',5.45],['Look left',8,'left',9.5],
 ['Look right',12,'right',13.6],['Look down',16,'down',17.55],
 ['Hand off',20,'hand',21.75],['Eyes closed',25,'closed',26.84],['Braking',30,'brake',30]
];
export const states=[
 [0,forward,0,0,'Road ahead'],[3.95,forward,0,0,'Road ahead'],
 [4.66,rear,-10,4,'Rearview mirror'],[5.68,rear,-10,4,'Rearview mirror'],[6.21,forward,0,0,'Road ahead'],
 [8.38,forward,0,0,'Road ahead'],[8.96,left,27,-6,'Left mirror'],[9.67,left,27,-6,'Left mirror'],[10.24,forward,0,0,'Road ahead'],
 [12.16,forward,0,0,'Road ahead'],[12.97,right,-44,-4,'Right mirror'],[13.76,right,-44,-4,'Right mirror'],[14.48,forward,0,0,'Road ahead'],
 [16.57,forward,0,0,'Road ahead'],[17.06,dash,0,-14,'Instruments'],[17.77,dash,0,-14,'Instruments'],[18.35,forward,0,0,'Road ahead'],
 [24.8,forward,0,0,'Road ahead'],[26.96,forward,0,-7,'Road ahead'],[27.9,forward,0,-7,'Road ahead'],[28.78,forward,0,0,'Road ahead'],[38,forward,0,0,'Road ahead']
];
const ramp=(t,a,b)=>MathUtils.smootherstep(t,a,b);
const pulse=(t,a,b,c,d)=>ramp(t,a,b)-ramp(t,c,d);
// Small corrections with a softer return and occasional countersteer.
// Local +Z points forward, so positive rotation turns the wheel to the right.
const steeringKeys=[
 [0,0],[1.62,6.5],[3.41,-1.1],[4.64,.6],[6.37,-5.7],[7.9,1.3],
 [9.34,-.9],[11.24,6.1],[12.83,-.7],[14.21,.9],[15.92,-6.8],
 [17.65,1.2],[19.25,-1.6],[21.86,5.5],[23.52,-.8],[24.91,2.6],
 [26.02,.4],[28.05,.4],[29.89,-5.2],[31.6,1.4],[33.45,-1.7],[35.22,0]
];
function steeringAt(t){
 const i=steeringKeys.findIndex(([at])=>at>t);
 if(i<1)return 0;
 const [a,from]=steeringKeys[i-1],[b,to]=steeringKeys[i];
 return MathUtils.lerp(from,to,ramp(t,a,b))*rad;
}
// Integral of the quintic ease. Speed and contacts are sampled from time
// rather than accumulated frame by frame, so seeking and replay agree.
function area(t,a,b){
 const v=MathUtils.clamp((t-a)/(b-a),0,1);
 return (b-a)*v**4*(2.5-3*v+v*v)+Math.max(0,t-b);
}
const brakingArea=t=>.68*area(t,32,32.72)-.36*area(t,34.76,35.6);
// Leave the previous pad, land on the next. Releasing pressure without
// lifting the shoe off the pad does not register a new contact.
const transfers=[
 [8.12,8.86,'brake'],[10.14,10.90,'gas'],
 [20,20.76,'brake'],[22.20,22.93,'gas'],
 [31,31.98,'brake']
];
function footAt(t,steps=transfers){
 let acceleratorCount=1,brakeCount=0,transfer=0,pedalTarget='gas',state='Accelerator';
 for(const [leave,land,target] of steps){
  if(t<leave)break;
  pedalTarget=target;
  if(t<land){
   state='In transit';
   const progress=ramp(t,leave,land);
   transfer=target==='brake'?progress:1-progress;
   break;
  }
  if(target==='brake'){brakeCount++;state='Brake';transfer=1}
  else{acceleratorCount++;state='Accelerator';transfer=0}
 }
 const feet={left:{state:'Footrest',contacts:0},right:{state,contacts:acceleratorCount+brakeCount},acceleratorCount,brakeCount};
 return {feet,pedalTarget,transfer,lift:Math.sin(Math.PI*transfer)};
}
// Time and fractional pedal travel. Each crossover has a short interval
// with both pedals unloaded, followed by a gentle press after landing.
const gasTrack=[
 [0,.28],[.4,.28],[1.31,.46],[2.73,.41],[4.21,.27],[5.78,.46],[6.83,.42],[7.31,.34],[7.96,0],
 [11.02,0],[11.84,.53],[13.4,.50],[15,.38],[16.18,.46],[17.36,.48],[18.56,.35],[19.24,.30],[19.86,0],
 [23.05,0],[24,.53],[25.02,.51],[26.28,.28],[28.1,.28],[28.95,.49],[29.84,.28],[30,.28]
];
const brakeTrack=[
 [0,0],[8.92,0],[9.35,.14],[9.63,.14],[10.06,0],
 [20.85,0],[21.31,.11],[21.76,.11],[22.11,0],[30,0]
];
function travelAt(track,t){
 let value=track[0][1],integral=0;
 for(let i=1;i<track.length;i++){
  const [a,from]=track[i-1],[b,to]=track[i];
  const end=Math.min(t,b);
  integral+=from*(end-a)+(to-from)*area(end,a,b);
  if(t<=b){value=from+(to-from)*ramp(t,a,b);break}
 }
 return {value,integral};
}
// In this scripted cruise, 28% throttle balances drag. Calibrate the
// throttle response to rejoin the original 36 km/h final approach.
const coastRatio=travelAt(brakeTrack,30).integral/(travelAt(gasTrack,30).integral-.28*30);
// Retain the same drag during all three pedal transfers. Recalibrate the
// scripted gains so the speed is still 36 at 30 s and zero at 35.6 s.
const brakeGain=36/(brakingArea(35.6)+.28*coastRatio*area(35.6,30.6,31));
const gasGain=brakeGain*coastRatio;
export function pedalsAt(t){
 const foot=footAt(t);
 if(t<30){
  const {value:throttle,integral:gasArea}=travelAt(gasTrack,t);
  const {value:brake,integral:brakeArea}=travelAt(brakeTrack,t);
  const speed=36+gasGain*(gasArea-.28*t)-brakeGain*brakeArea;
  const action=foot.feet.right.state==='In transit'?(foot.pedalTarget==='brake'?'Moving to brake':'Back to gas'):
    brake>=.005?'Light braking':throttle<.005?'Coasting':
    throttle<.275?'Easing off':throttle>.285?'Accelerating':'Cruising';
  return {...foot,brake,throttle,speed,action};
 }
 const [leaveAccelerator,reachBrake]=transfers.at(-1);
 const throttle=.28*(1-ramp(t,30.6,leaveAccelerator));
 const brake=.68*ramp(t,32,32.72)-.36*ramp(t,34.76,35.6);
 const speed=t>=35.6?0:36-.28*gasGain*area(t,30.6,leaveAccelerator)-brakeGain*brakingArea(t);
 const action=t<30.6?'Cruising':t<leaveAccelerator?'Lifting off':t<reachBrake?'Moving to brake':t<32.72?'Pressing brake':t<35.6?'Slowing down':'Stopped';
 return {...foot,brake,throttle,speed,action};
}
// Use the same lid threshold for the illustration and its readout. Solve
// the eased crossing times once so scrubbing backwards needs no history.
const held=[26,26.43,27.66,28.07],closedThreshold=.65;
function crossed(a,b){
 let lo=a,hi=b;
 for(let i=0;i<30;i++){
  const mid=(lo+hi)/2;
  if(ramp(mid,a,b)<closedThreshold)lo=mid;else hi=mid;
 }
 return hi;
}
// Integrate the scripted speed only over the sustained closure. The
// integral is indexed by time so it is independent of playback rate.
function travelFor(window){
 if(!window)return ()=>null;
 const [a,b,c,d]=window,shut=crossed(a,b),open=c+d-crossed(c,d);
 const rate=240,travel=[0];
 for(let i=1;i<=Math.ceil((open-shut)*rate);i++){
  travel.push(travel[i-1]+pedalsAt(shut+(i-.5)/rate).speed/(rate*3.6));
 }
 return t=>{
  if(t<shut)return null;
  const seconds=Math.min(t,open)-shut,at=seconds*rate,i=Math.floor(at);
  return {seconds,metres:MathUtils.lerp(travel[i],travel[i+1]??travel[i],at-i)};
 };
}
export const closedTravel=travelFor(held);
const originalBlinks=[2.12,6.97,11.25,15.4,19.45,22.63,25.08,29.28,33.58,36.69]
 .map((x,i)=>{
  // Keep the eyelid descent faster than the return. The small variations
  // are authored, so repeated seeks reproduce exactly the same motion.
  const span=.221+.022*Math.sin(2.31*i);
  return [x,x+.369*span,x+.51*span,x+span];
 });

// The optional lab keeps the same pedal travel curves and wheel geometry.
// Shorten the foot crossing only after the cue, then shift the stop and
// head nod together. Reintegrate the changed coast time for the speed.
export function scriptedVariation({path,blinks,hold,steering,delay}){
 const travel=travelFor(hold),shift=delay-2,leave=30+delay*.4,release=30+delay*.18;
 const steps=[...transfers.slice(0,-1),[leave,32+shift-.02,'brake']];
 const gain=(36-.28*gasGain*area(35.6+shift,release,leave))/brakingArea(35.6);
 return t=>{
  const stopTime=t>=30?t-shift:t;
  const s=poseAt(t,path,blinks,hold,travel,stopTime);
  s.steer=steeringAt(t-shift*ramp(t,30,32))*steering;
  if(t>=30){
   const stop=pedalsAt(stopTime);
   const throttle=.28*(1-ramp(t,release,leave));
   const speed=stopTime>=35.6?0:36-.28*gasGain*area(t,release,leave)-gain*brakingArea(stopTime);
   Object.assign(s,footAt(t,steps),{speed,throttle,brake:stop.brake,
    action:t<release?'Cruising':t<leave?'Lifting off':stop.action==='Pressing brake'&&!stop.brake?'Brake contact':stop.action});
  }
  return s;
 };
}
export function sample(t){return poseAt(t,states,originalBlinks,held,closedTravel,t)}
// In the Interaction lab, keep the same attentive scan in all four modes.
// Replace the extended closure and nod with another rearview check. The
// original script, including its drowsiness exercise, stays available elsewhere.
const monitorPath=[
 ...states.filter(([t])=>t<=24.8),
 [25.84,forward,0,0,'Road ahead'],[26.46,rear,-10,4,'Rearview mirror'],
 [27.16,rear,-10,4,'Rearview mirror'],[27.82,forward,0,0,'Road ahead'],states.at(-1)
];
const noTravel=()=>null;
export function supervisedSample(t){
 return poseAt(t,monitorPath,originalBlinks,null,noTravel,t);
}
function poseAt(t,path,blinks,hold,travel,stopTime){
 const i=Math.max(1,path.findIndex(f=>f[0]>=t)),a=path[i-1],b=path[i],k=ramp(t,a[0],b[0]);
 const progress=a[1]===b[1]?k:ramp(t,a[0],b[0]-.15);
 const target=a[1].clone().lerp(b[1],progress);
 // A small independent eye movement while keeping the head forward.
 const glance=pulse(t,1.05,1.23,1.86,2.04);
 target.x+=.105*glance;target.y-=.025*glance;
 // Tiny changes of fixation between glances. Fade out when acquiring an
 // authored target, preserving exact mirror and instrument sightlines.
 const road=(a[1]===forward?1-progress:0)+(b[1]===forward?progress:0);
 target.x+=road*(.005*Math.sin(2.21*t)+.002*Math.sin(4.93*t));
 target.y+=road*.003*Math.sin(1.47*t);
 // Slight head settling on the approach and a small nod as braking builds.
 const yaw=(MathUtils.lerp(a[2],b[2],k)+.31*Math.sin(2.65*t)+.14*Math.sin(t*4.83))*rad;
 const pitch=(MathUtils.lerp(a[3],b[3],k)+.37*Math.sin(1.84*t)-1.65*pulse(stopTime,32.1,32.66,32.7,33.64)-1.2*pulse(stopTime,35.28,35.72,35.78,36.48))*rad;
 const leftRelease=0,rightRelease=pulse(t,20.04,21.26,23.15,24.48);
 const closure=hold?pulse(t,...hold):0;
 let blink=closure;
 for(const event of blinks)blink=Math.max(blink,pulse(t,...event));
 const jaw=hold ? .22*pulse(t,25.42,26.74,27.29,28.52) : 0,brow=.018+.14*pulse(t,4,4.53,5.88,6.4)+jaw*.45;
 const chapter=chapters.findLastIndex(c=>c[1]<=t);
 const eyeState=closure>closedThreshold?'Closed':blink>.20?'Blinking':'Open';
 const changing=a[1]!==b[1],settled=changing?1-pulse(progress,.002,.06,.94,.998):1;
 const zone=closure>closedThreshold?'Unavailable':changing&&progress>.06&&progress<.94?'Scanning':progress<.5?a[4]:b[4];
 return {...pedalsAt(t),steer:steeringAt(t),yaw,pitch,target,blink,closure,eyeState,settled,leftRelease,rightRelease,jaw,brow,chapter,zone,t,closedTravel:travel(t)};
}
