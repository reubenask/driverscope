// Scripted city encounters, in metres and seconds. Positive S is forward,
// positive X is right. Heading is clockwise from +S. All poses are centres.
// These are illustrative paths, independent of AR and detector settings.
const halfPi=Math.PI/2
const cases={
 '02':{lane:2.15,turn:-1,leave:30.3,actor:t=>({kind:'lead',x:-5.75,s:314-11.2*t,h:Math.PI})},
 '03':{lane:9.35,turn:1,leave:30,actor:t=>({kind:'lead',x:7+9.5*t,s:308,h:halfPi})},
 '04':{lane:5.75,turn:0,leave:29.8,actor:t=>({kind:'lead',x:8+8*t,s:308,h:halfPi})},
 '05':{lane:5.75,turn:0,leave:30.6,urgent:true,actor:t=>({kind:'lead',x:11-15.2*t,s:316,h:-halfPi})},
 '06':{lane:9.35,turn:1,leave:30.5,actor:t=>({kind:'cyclist',x:10.9-3.8*t,s:300.5,h:-halfPi,walked:3.8*(28+t)})}
}

// Blend into and out of the corner. Integrating a unit tangent by arc length
// keeps the apparent speed constant even while the steering angle changes.
// Curvature rises over the first fifth, holds, then falls to zero.
const heading=u=>halfPi*(u<.2?u*u/.4:u>.8?.8-(1-u)**2/.4:u-.1)/.8
const n=512,across=[0],ahead=[0]
for(let i=0;i<n;i++){
 const h=heading((i+.5)/n)
 across.push(across[i]+Math.sin(h)/n)
 ahead.push(ahead[i]+Math.cos(h)/n)
}
const stop=294.5 // Nose short of the painted stop line at S=297.4.
function path({lane,turn}){
 if(!turn)return {pose:d=>({x:lane,s:stop+d,h:0}),end:Infinity,cruise:12.5,ramp:7}
 const left=turn<0,street=left?316:308,radius=left?14:7.5
 const {pose,exit}=cornerPath(lane,turn,street,radius,stop)
 // Leave space for the car and sightline at the end of the modelled street.
 return {pose,end:exit+56-turn*lane-radius,cruise:left?5.3:3.75,ramp:left?4.2:3.2}
}
export function cornerPath(lane,turn,street,radius,origin){
 const start=street-radius-origin,arc=radius/across[n],exit=start+arc
 const pose=d=>{
  if(d<=start)return {x:lane,s:origin+d,h:0}
  if(d>=exit)return {x:lane+turn*(radius+d-exit),s:street,h:turn*halfPi}
  const u=(d-start)/arc,i=Math.min(n-1,Math.floor(u*n))
  const at=samples=>arc*(samples[i]+(u*n-i)*(samples[i+1]-samples[i]))
  return {x:lane+turn*at(across),s:origin+start+at(ahead),h:turn*heading(u)}
 }
 return {pose,start,exit}
}
const paths=Object.fromEntries(Object.entries(cases).map(([id,c])=>[id,path(c)]))

// Cubic speed change and its integral. Sample from absolute time, including
// a full stop before each manoeuvre, so reverse seeks replay the same scene.
const blend=u=>u*u*(3-2*u)
const area=u=>u**3*(1-u*.5)
export function junction(id,t){
 if(!Object.hasOwn(cases,id)||!Number.isFinite(t))throw Error('Unknown junction or invalid time.')
 const {urgent,leave,actor}=cases[id],{pose,end,cruise,ramp}=paths[id]
 const arrival=urgent?28:27.7,braking=urgent?2.85:7.5
 const approach=stop/(arrival-braking/2)
 let d=0,v=0
 if(t<arrival){
  const u=(arrival-t)/braking
  d=u<1?-approach*braking*area(u):t*approach-stop
  v=u<1?approach*blend(u):approach
 }else if(t>leave){
  const elapsed=t-leave,remaining=end/cruise+ramp-elapsed
  if(elapsed<ramp){
   d=cruise*ramp*area(elapsed/ramp)
   v=cruise*blend(elapsed/ramp)
  }else if(remaining<ramp){
   const u=Math.max(0,remaining/ramp)
   d=end-cruise*ramp*area(u)
   v=cruise*blend(u)
  }else{
   d=cruise*(elapsed-ramp/2)
   v=cruise
  }
 }
 return {ego:pose(d),actors:[actor(t-28)],speed:v*3.6}
}
