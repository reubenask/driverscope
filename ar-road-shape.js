// Arc length along the driver's lane is the study odometer. Each short
// bend finishes at its own crossing plane. With gaps >= 30 m, no arcs
// intersect in station space. Positive heading turns to the right.
const cache=new WeakMap()
export function roadShape(events){
 if(!events)return null
 if(cache.has(events))return cache.get(events)
 const arcs=[]
 let x=0,z=0,h=0,s=0
 for(const e of events){
  if(!e.turn)continue
  const start=e.station-22,r=e.turn==='left'?-110:110
  x+=Math.sin(h)*(start-s)
  z+=Math.cos(h)*(start-s)
  arcs.push({x,z,h,r,start})
  const next=h+22/r
  x+=r*(Math.cos(h)-Math.cos(next))
  z+=r*(Math.sin(next)-Math.sin(h))
  h=next;s=e.station
 }
 function point(station,lateral=0){
  let x=0,z=station,h=0
  for(let i=arcs.length-1;i>=0;i--){
   const a=arcs[i]
   if(station<a.start)continue
   const span=Math.min(22,station-a.start),after=station-a.start-span
   h=a.h+span/a.r
   x=a.x+a.r*(Math.cos(a.h)-Math.cos(h))+Math.sin(h)*after
   z=a.z+a.r*(Math.sin(h)-Math.sin(a.h))+Math.cos(h)*after
   break
  }
  return {x:x+Math.cos(h)*lateral,z:z-Math.sin(h)*lateral,h}
 }
 function relative(distance,x,z){
  const eye=point(distance),o=point(distance+z,x)
  const dx=o.x-eye.x,dz=o.z-eye.z,c=Math.cos(eye.h),sn=Math.sin(eye.h)
  return {x:c*dx-sn*dz,z:sn*dx+c*dz,yaw:eye.h-o.h}
 }
 const result=arcs.length?{key:JSON.stringify(arcs.map(a=>[a.start,a.r])),point,relative}:null
 cache.set(events,result)
 return result
}
