// Distance and speed for the optional journey designer. This is an authored
// traffic pace, independent of detector state, AR, weather and driver input.
// The simulated forward and braking limits are illustrative, in m/s².
const acceleration=2.1,braking=3.1,hz=10
const pace={light:1,normal:.94,heavy:.65}
const environments=['suburb','city','highway','country','tunnel']
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
function target(row){
 if(!row||!environments.includes(row.road)||!Number.isInteger(row.speed)||row.speed<20||row.speed>120||
    !Object.hasOwn(pace,row.traffic))throw RangeError('Choose a road, traffic pace and 20–120 km/h for each journey section.')
 return row.speed*pace[row.traffic]/3.6
}

// Given two endpoint velocities, form the fastest and slowest profiles on
// the same grid. Both satisfy the speed cap and acceleration limits. Their
// linear interpolation can meet the exact odometer target between ticks.
function interval(from,to,ceiling,append){
 const a=from.v,b=to.v,metres=to.s-from.s
 const peak=Math.min(ceiling,Math.sqrt((2*metres+a*a/acceleration+b*b/braking)/(1/acceleration+1/braking)))
 const minTime=(peak-a)/acceleration+(peak-b)/braking+
  Math.max(0,metres-(peak*peak-a*a)/(2*acceleration)-(peak*peak-b*b)/(2*braking))/peak
 const ticks=Math.ceil(minTime*hz)
 for(let n=ticks;n<=ticks+2;n++){
  const hi=i=>Math.min(ceiling,a+i*acceleration/hz,b+(n-i)*braking/hz)
  const lo=i=>Math.max(0,a-i*braking/hz,b-(n-i)*acceleration/hz)
  let high=(a+b)/2,low=high
  for(let i=1;i<n;i++){high+=hi(i);low+=lo(i)}
  if(high<metres*hz-1e-8||low>metres*hz+1e-8)continue
  const blend=clamp((metres*hz-low)/(high-low),0,1)
  for(let i=1;i<n;i++)append(lo(i)+(hi(i)-lo(i))*blend)
  append(b,to.s)
  return
 }
 throw RangeError('Unable to fit journey speed to the selected distance.')
}

export function itineraryClock(legs,rows){
 if(!Array.isArray(rows)||rows.length!==legs.length||rows.length<2||rows.length>10)
  throw RangeError('Choose 2–10 journey sections.')
 const targets=rows.map(target)
 const knots=[{s:0,v:Math.min(targets[0],8)}]
 for(const [i,leg] of legs.entries()){
  const {station:s,event}=leg,cap=targets[i]
  const gap=i?s-legs[i-1].station:s
  if(!Number.isFinite(s)||(i?gap<100||gap>1200:s!==60))throw RangeError('Journey gaps must be 100–1200 m.')
  if(i)knots.push({s:s-gap/2,v:Math.min(cap,targets[i-1]),cap:targets[i-1]})
  // The gallery models a near-field conflict, 12 m ahead at its trigger.
  // Stop for crossings and doors. Slow near stationary obstacles and give
  // moving targets time to remain in view before passing the station.
  const approach=event.kind==='works'||['breakdown','mist','hiddenqueue','carla-17'].includes(leg.id)?8:14
  knots.push({s,v:event.dwell?0:Math.min(cap,approach),cap,leg})
 }
 knots.push({s:legs.at(-1).station+54,v:0,cap:targets.at(-1)})
 // Reserve a 20% acceleration margin for rounding each boundary to the 100 ms grid.
 for(let i=1;i<knots.length;i++){
  const p=knots[i-1],q=knots[i]
  q.v=Math.min(q.v,Math.sqrt(p.v*p.v+1.6*acceleration*(q.s-p.s)))
 }
 for(let i=knots.length-1;i>0;i--){
  const p=knots[i-1],q=knots[i]
  p.v=Math.min(p.v,Math.sqrt(q.v*q.v+1.6*braking*(q.s-p.s)))
 }
 const speeds=[knots[0].v],distances=[0]
 function append(v,s){
  distances.push(s??distances.at(-1)+(v+speeds.at(-1))/(2*hz))
  speeds.push(v)
 }
 for(let i=1;i<knots.length;i++){
  const q=knots[i]
  interval(knots[i-1],q,q.cap,append)
  if(q.leg){
   q.leg.trigger=(speeds.length-1)/hz
   for(let j=Math.round(q.leg.event.dwell*hz);j>0;j--)append(0,q.s)
  }
 }
 const duration=(speeds.length-1)/hz
 function sample(t){
  const tick=clamp(t,0,duration)*hz,i=Math.floor(tick),u=tick-i
  const v=speeds[i],w=u?v+(speeds[i+1]-v)*u:v
  return {speed:w*3.6,distance:distances[i]+u*(v+w)/(2*hz)}
 }
 // First arrival at a station. Choose the nearest time tick, including
 // for a station shared by several seconds of stationary exposure.
 function at(s){
  let a=0,b=distances.length-1
  while(a<b){
   const m=(a+b)>>1
   if(distances[m]<s)a=m+1
   else b=m
  }
  return (a&&sample((a-.5)/hz).distance>=s?a-1:a)/hz
 }
 return {duration,sample,at}
}
