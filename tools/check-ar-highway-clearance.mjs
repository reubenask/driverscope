import assert from 'node:assert/strict'
import * as T from 'three'
import {driveOf} from '../ar-drive.js'
import {join,lane} from '../ar-encounters.js'
import {makeInterchange} from '../ar-interchange.js'
import {slipX} from '../ar-slip-path.js'
import {makeSlipRoad} from '../ar-sliproad.js'
import {caseInfo,trafficIds} from '../ar-traffic.js'

// Half-width and half-length in metres, including mirrors but excluding
// shadows. Use the same sedan envelope for the camera car. Keep the moving
// door, queue's second car and taper cones separate from their parent.
const sedan=[1.122,2.45],sizes={
 van:[1.274,2.9],ambulance:[1.27,3.2],motorbike:[.415,1.06],cyclist:[.35,.88],
 person:[.31,.56],debris:[.89,.61],roadworks:[1.5,.5]
}
function footprint(kind,{x=0,z=0,yaw=0,progress=0}={}){
 const [w,l]=sizes[kind]??sedan,h=-yaw,c=Math.cos(h),s=Math.sin(h)
 const parts=[{x,z,h,w,l}]
 function part(u,v,w,l){parts.push({x:x+c*u+s*v,z:z+c*v-s*u,h,w,l})}
 if(kind==='queue')part(0,6,w,l)
 if(kind==='door'&&progress>0)part(-1.51,.4,.62,.7)
 if(kind==='roadworks')for(let i=0;i<6;i++)part(-1.237+i*.494,-1.2-2.35*i,.23,.23)
 return parts
}

// A positive gap on either box's axes separates the two footprints.
function gap(a,b){
 const c=Math.cos(a.h),s=Math.sin(a.h),dx=b.x-a.x,dz=b.z-a.z
 const C=Math.abs(Math.cos(b.h-a.h)),S=Math.abs(Math.sin(b.h-a.h))
 return Math.max(Math.abs(c*dx-s*dz)-a.w-b.w*C-b.l*S,Math.abs(c*dz+s*dx)-a.l-b.l*C-b.w*S)
}
const cases=trafficIds.filter(id=>caseInfo(id).route==='alpine')
const ramps={merge:'lead',exit:'lead','07':'ego','08':'lead','10':'ego'}
let minimum=Infinity
for(const id of [...cases,'merge','exit','stack']){
 const drive=driveOf({scene:cases.includes(id)?{caseId:id}:{event:{kind:id}}})
 const exit=id==='exit'||id==='10'
 // Include both ends of the longest drive, not just the gallery preview.
 for(let i=0;i<=3600;i++){
  const t=i/60,ego=drive.pose?.(t)??{x:lane,s:drive.distanceAt(t),h:0}
  const c=Math.cos(ego.h),s=Math.sin(ego.h),actors=[]
  function place(kind,pose){
   const parts=footprint(kind,pose)
   for(const a of parts){
    for(const b of actors){
     const d=Math.max(gap(a,b),gap(b,a))
     assert.ok(d>.1,`${id} at ${t} s: ${kind} overlaps ${b.kind}`)
     minimum=Math.min(minimum,d)
    }
    a.kind=kind
    // Case 10 changes from the middle lane before joining the exit.
    if(kind===ramps[id]&&(id!=='10'||t>=25)){
     // Invert the seat transform. Each corner must fit inside the ramp
     // paint at its own station, including the split by the crash pad.
     const x=ego.x+c*a.x+s*a.z,z=ego.s-join+c*a.z-s*a.x
     const C=Math.cos(ego.h+a.h),S=Math.sin(ego.h+a.h)
     for(const u of [-a.w,a.w])for(const v of [-a.l,a.l]){
      const err=x+C*u+S*v-slipX(exit,z+C*v-S*u)
      assert.ok(Math.abs(err)<1.8,`${id} at ${t} s: off ramp`)
     }
    }else if(id==='12a'||id==='14a'){
     const edge=Math.abs(ego.x+c*a.x+s*a.z)+Math.abs(Math.cos(ego.h+a.h))*a.w+Math.abs(Math.sin(ego.h+a.h))*a.l
     assert.ok(edge<4.05,`${id} at ${t} s: off two-lane pavement`)
    }else if(kind==='ego'){
     assert.ok(Math.abs(ego.x)+Math.abs(c)*a.w+Math.abs(s)*a.l<11.7,`${id} at ${t} s: off carriageway`)
    }
   }
   actors.push(...parts)
  }
  place('ego')
  for(const [kind,item] of Object.entries(drive.items))if(t>=item.from&&t<=item.to)place(kind,item.at(t))
 }
}

// Test the generated meshes independently of the path code. The outer
// reaches must extend past the front camera and the rear mirror in clear
// weather. Check both sides of the lane from 310 m beyond the furthest
// car camera (359 m before the merge and 319.5 m past the exit).
const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0)
for(const exit of [false,true]){
 const group=makeSlipRoad(exit),road=group.getObjectByName('Slip road asphalt')
 const furniture=group.getObjectByName('Bridge barriers and approach signs').geometry
 const p=furniture.attributes.position
 for(let i=0;i<p.count;i++){
  if(p.getY(i)>1.8)continue
  assert.ok(p.getX(i)>11.7&&Math.abs(p.getX(i)-slipX(exit,-p.getZ(i)))>1.8,'Rail or sign in lane')
 }
 for(let t=exit?-630:-669;t<=35;t+=3){
  const s=exit?-t:t
  for(const side of [-1.8,1.8]){
   const x=slipX(exit,s)+side
   if(x<=11.7)continue // already supported by the main asphalt
   ray.set(new T.Vector3(x,1,-s),down)
   assert.ok(ray.intersectObject(road,false).length,`Missing deck at ${s} m`)
  }
 }
}
const stack=makeInterchange().getObjectByName('Concrete spans and steelwork').geometry
const points=stack.attributes.position
for(let i=0;i<stack.index.count;i+=3){
 const vertices=[0,1,2].map(j=>stack.index.getX(i+j))
 if(vertices.every(k=>points.getY(k)>3.5))continue
 assert.ok([-1,1].some(side=>vertices.every(k=>side*points.getX(k)>11.7)),'Pier or deck in carriageway')
}
console.log(`PASS ${cases.length} traffic cases + merge, exit and stack at 60 Hz · minimum separating gap ${minimum.toFixed(3)} m · deck, rails and piers`)
