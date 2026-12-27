import {conditionPatch} from './environment-weather.js';

// Illustrative longitudinal motion. These coefficients are authored for the
// animation, not estimates of a driver's behaviour or recommended speeds.
// Amplitudes in km/h, angular frequencies in rad/s, phases in radians.
// Superposing slow cruise variation and smaller corrections avoids a short
// repeat, and gives an analytic derivative and distance for arbitrary seeks.
const cruise=[
 [1.47,.063,.6],[.98,.127,.83],[.66,.238,2.03],[.26,.586,3.4],[.125,.993,2.1]
];
const delay=1.1,transition=10.4,maxDrop=13.2;

// Use one dominant visual cue. A rainy preset also includes wind and mist,
// so adding separate slowdowns for each would count the same event twice.
function reduction({rain=0,snow=0,fog=0,wind=0}={}){
 return Math.min(maxDrop,Math.max(0,rain*.125,snow*.16,(fog-10)*.17,(wind-20)*.07));
}

// Quintic step, its derivative and its integral in seconds. Applying the
// same delayed step to onset and release also handles brief weather spells.
const step=x=>x*x*x*(10+x*(-15+6*x));
const slope=x=>30*x*x*(1-x)*(1-x)/transition;
const area=(t,x)=>transition*x**4*(2.5+x*(-3+x))+Math.max(0,t-transition);

export function createSpeedProfile(events,adaptive=true,duration=600,baseWeather){
 const initial=adaptive?reduction(baseWeather):0;
 const changes=adaptive?events.map(({start,end,name})=>({
  start:start+delay,end:end+delay,amount:reduction(conditionPatch(name))-initial
 })).filter(e=>e.amount!==0):[];

 return elapsed=>{
  const t=Math.max(0,Math.min(duration,elapsed));
  let speed=48.5,rate=0,travel=speed*t;
  for(const [amplitude,w,phase] of cruise){
   const angle=w*t+phase;
   speed+=amplitude*Math.sin(angle);
   rate+=amplitude*w*Math.cos(angle);
   travel+=amplitude*(Math.cos(phase)-Math.cos(angle))/w;
  }
  let drop=initial,dropRate=0,loss=initial*t;
  let phase=initial?'Holding speed':'Cruising';
  for(const event of changes){
   const a=t-event.start,b=t-event.end;
   if(a<=0)break;
   if(t>=event.end+transition){
    loss+=event.amount*(event.end-event.start);
    continue;
   }
   const x=t>=event.start+transition?1:Math.min(1,a/transition),y=Math.max(0,Math.min(1,b/transition));
   const derivative=event.amount*(slope(x)-slope(y));
   drop+=event.amount*(step(x)-step(y));
   dropRate+=derivative;
   loss+=event.amount*(area(a,x)-area(b,y));
   phase=derivative<0?'Resuming':derivative===0?'Holding speed':x<.45?'Easing off':'Slowing down';
  }
  speed-=drop;
  const acceleration=(rate-dropRate)/3.6,distance=(travel-loss)/3.6;
  // Invert a simple drive-force model (all terms in m/s²). The changing
  // pedal position balances the rolling/engine drag and quadratic resistance
  // at cruise. All reductions fit within the available lift-off deceleration.
  const throttle=(acceleration+.75+.00146*(speed/3.6)**2)/3.2;
  return {
   speed,distance,acceleration,throttle,brake:0,
   phase,action:phase,response:Math.max(0,Math.min(1,drop/maxDrop)),
   pedalTarget:'gas',transfer:0,lift:0,
   feet:{
    left:{state:'Footrest',contacts:0},right:{state:'Accelerator',contacts:1},
    acceleratorCount:1,brakeCount:0
   }
  };
 };
}
