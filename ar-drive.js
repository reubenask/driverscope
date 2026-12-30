// One drive with everything in it. No drawing here, so every rule can be checked.
// Each item has three separate switches: in the road, noticed by the car, shown to the driver.
export const length=60
const mix=(a,b,t,t0,t1)=>a+(b-a)*Math.max(0,Math.min(1,(t-t0)/(t1-t0)))
const path=(t,points)=>{for(let i=1;i<points.length;i++)if(t<=points[i][0])return mix(points[i-1][1],points[i][1],t,points[i-1][0],points[i][0]);return points.at(-1)[1]}
export const speedAt=t=>path(t,[[0,50],[18,50],[21,30],[38,30],[42,0],[47,0],[50,30],[60,30]])
const table=[0];for(let i=1;i<=length*20;i++)table[i]=table[i-1]+speedAt((i-.5)/20)/3.6/20
export function distanceAt(t){
 if(t<0)return t*speedAt(0)/3.6
 if(t>length)return table.at(-1)+(t-length)*speedAt(length)/3.6
 const q=t*20,i=Math.min(Math.floor(q),length*20-1)
 return table[i]+(table[i+1]-table[i])*(q-i)
}
// z is metres ahead. A negative z is behind the car.
export const items={
 lead:{name:'Car ahead',icon:'car',from:2,to:17,w:1.8,weight:2,at:t=>({x:0,z:path(t,[[2,45],[9,20],[12,22],[17,60]])}),
  judge:(p,v)=>{const gap=p.z/(v/3.6);return gap<2?[2,'Gap '+gap.toFixed(1)+' s']:[1]}},
 limit:{name:'Speed limit ahead',icon:'limit',from:14,to:21,w:.9,weight:1,at:t=>({x:4.6,z:distanceAt(21)-distanceAt(t)}),
  judge:p=>p.z<62?[2,'Limit 30 ahead']:[1]},
 motorbike:{name:'Motorbike from behind',icon:'moto',from:12,to:30,w:.8,weight:3,at:t=>({x:-3.4,z:path(t,[[12,-40],[22,-8],[30,30]])}),
  judge:p=>p.z>-20&&p.z<6?[2,'Motorbike on left']:[1]},
 cyclist:{name:'Cyclist on the right',icon:'bike',from:22,to:36,w:.7,weight:4,at:t=>({x:2.7,z:(31-t)*3.83}),
  judge:p=>p.z<26&&p.z>-4?[2,'Cyclist · leave room']:[1]},
 person:{name:'Person crossing',icon:'person',from:36,to:48,w:.65,weight:6,at:t=>({x:5.5-Math.max(0,t-37)*1.1,z:distanceAt(42)+9-distanceAt(t)}),
  judge:(p,v)=>p.x<-2.4?[1]:v<3?[2,'Wait']:p.x<4.8?[3,'Brake · person right']:[2,'Person on right']},
 ambulance:{name:'Ambulance from behind',icon:'siren',from:48,to:59,w:2,weight:5,at:t=>({x:-3.4,z:path(t,[[48,-60],[54,-8],[59,35]])}),
  judge:p=>p.z<8?[2,'Ambulance · give way']:[1]}
}
export const styles={none:'No AR',line:'Line only',quiet:'Line and one marker',all:'Mark everything'}
export const fresh=()=>({style:'quiet',focus:null,rest:'gone',items:Object.fromEntries(Object.keys(items).map(id=>[id,{road:true,car:true,driver:true}]))})
// What the driver can be told depends on what the car noticed.
export function switches(id,setup){
 const s=setup.items[id],out=setup.focus&&setup.focus!==id
 if(out)return setup.rest==='gone'?{road:false,car:false,driver:false}:{road:s.road,car:s.car&&s.road,driver:false}
 return {road:s.road,car:s.car,driver:s.car&&s.driver}
}
export const outcome=s=>s.road?(!s.car?'Car misses it':!s.driver?'Car knows, driver is not told':'Works'):s.car?(s.driver?'False alarm':'Hidden false alarm'):'Not in this drive'
export function around(t,setup){
 t=sceneTime(t,setup)
 const v=speedAt(t)
 return Object.entries(items).filter(([,o])=>t>=o.from&&t<=o.to).map(([id,o])=>{const p=o.at(t),[level,words]=o.judge(p,v);return {id,...p,level,words,w:o.w,icon:o.icon,weight:o.weight,...switches(id,setup)}}).filter(o=>o.road||o.car)
}
// One thing gets the marker and the words. A tie does not make it flicker: it holds for 1.5 seconds.
export const hold=1.5
export function plan(setup){
 const steps=[];let now=null,since=0
 for(let i=0;i<=length*10;i++){
  const t=i/10,told=around(t,setup).filter(o=>o.driver&&o.level>1).sort((a,b)=>b.level-a.level||b.weight-a.weight),best=told[0],kept=told.find(o=>o.id===now)
  if(!kept||best.level>kept.level||(best.id!==now&&t-since>=hold)){if((best?.id??null)!==now){now=best?.id??null;since=t}}
  steps[i]=now
 }
 return steps
}
export function moment(t,setup,steps=plan(setup)){
 const list=around(t,setup),told=list.filter(o=>o.driver),main=told.find(o=>o.id===steps[Math.min(length*10,Math.floor(t*10+1e-6))])??null
 // The limit beside the speed is always on. Testing another item alone must not make it wrong.
 const limit=setup.items.limit,sign=limit.road?limit.car&&limit.driver:false
 return {t,speed:Math.round(speedAt(sceneTime(t,setup))),list,told,main,limit:sceneTime(t,setup)>=21&&sign?30:50}
}

// Shift the approach and departure independently. Join only at standstill
// (42..47 s), so changing timing never speeds up a moving car.
export const variants=[[0,0],[1.6,-.7],[-1.3,.8],[.8,-1.4]]
export function sceneTime(t,setup){
 const [a,b]=variants[setup.opt?.variant??0]
 return t<=42+a?t-a:t>=47+b?t-b:mix(42,47,t,42+a,47+b)
}
export function elapsedAt(clock,setup){
 const [a,b]=variants[setup.opt?.variant??0]
 return clock<=42?clock+a:clock>=47?clock+b:mix(42+a,47+b,clock,42,47)
}
// These are scenario roles. No pedal, wheel, or human control was measured.
export const controlCases={manual:'Driver on both axes',steering:'Steering support',pedal:'Pedal support',combined:'Combined support',accepted:'Assist accepted at 24 s',declined:'Assist declined at 24 s'}
export function authorityAt(t,setup){
 const mode=setup.opt?.authority??'manual',clock=sceneTime(t,setup)
 const request=mode==='accepted'||mode==='declined'
 const on=mode==='accepted'&&clock>=24
 return {steering:mode==='steering'||mode==='combined'||on?'System':'Driver',
  pedals:mode==='pedal'||mode==='combined'||on?'System':'Driver',
  message:request&&clock>=23&&clock<28?(clock<24?'Assist requested':on?'Assist active':'Assist unavailable · no change'):''}
}
