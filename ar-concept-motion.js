// Longitudinal stations (m) and clock (s) are independent of the HUD.
// Anchor every path at the middle of the clip so shorter study windows
// observe the same incident without speeding it up or looping it.
export const left=2.15,centre=5.75,right=9.35
const clamp=u=>Math.max(0,Math.min(1,u))
const ease=u=>u*u*(3-2*u)
const distance=(t,a,b)=>{
 if(t<=a)return 0
 if(t>=b)return t-(a+b)*.5
 const u=(t-a)/(b-a)
 return (b-a)*u**3*(1-u*.5)
}

// Each change is [start, end, new m/s]. Integrate the velocity curve
// analytically, including full stops and changes of walking speed.
export function along(station,initial,...changes){
 return t=>{
  let value=station+initial*(t-30),speed=initial,previous=initial
  for(const [a,b,target] of changes){
   value+=(target-previous)*(distance(t,a,b)-distance(30,a,b))
   speed+=(target-previous)*ease(clamp((t-a)/(b-a)))
   previous=target
  }
  return {value,speed}
 }
}
export function lateral(initial,...changes){
 return t=>{
  let value=initial,speed=0,previous=initial
  for(const [a,b,target] of changes){
   const u=clamp((t-a)/(b-a))
   value+=(target-previous)*u**3*(10+u*(6*u-15))
   speed+=(target-previous)*30*u*u*(1-u)**2/(b-a)
   previous=target
  }
  return {value,speed}
 }
}
export function track(lane,station){
 return t=>{
  const {value:s,speed:ds}=station(t)
  const {value:x,speed:dx}=typeof lane==='number'?{value:lane,speed:0}:lane(t,s,ds)
  return {x,s,h:Math.atan2(dx,ds),speed:3.6*Math.hypot(ds,dx)}
 }
}
export const fixed=(x,s)=>()=>({x,s,h:0})

// Walkers start and finish on the pavement. The partial step up is
// calculated in world coordinates, before converting to camera space.
export function crossing(xAt30,velocity,s=300.5,scale=1){
 const direction=Math.sign(velocity)
 return t=>{
  const x=Math.max(-13.2,Math.min(13.2,xAt30+velocity*(t-30)))
  return {x,s,h:direction*Math.PI/2,walked:13.2+direction*x,
   elevation:.15*clamp((Math.abs(x)-11.25)/.85),scale}
 }
}
