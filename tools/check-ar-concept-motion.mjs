// The 30 s gallery interval is [15,45] on each continuous source clock.
// Also exercise 15 s, 60 s and arbitrary seeks. Dimensions are conservative
// horizontal envelopes, not an assessment of real vehicle safety.
import assert from 'node:assert/strict'
import {conceptDrive,conceptRoute} from '../ar-concept-drive.js'
import {driveOf,items,fresh,around,plan} from '../ar-drive.js'
import {scenes} from '../ar-design.js'
import {slipX} from '../ar-slip-path.js'
import {exposureFrame} from '../ar-exposure.js'
import {conceptIds,defaultConcept} from '../ar-concepts.js'
import {caseInfo} from '../ar-traffic.js'
import {presentation} from '../ar-presentation.js'

const egoSize=[1.122,2.45]
const dimensions={
 van:[1.274,2.9],ambulance:[1.27,3.2],cyclist:[.35,.88],person:[.31,.56],otherWalker:[.31,.56],
 roadworks:[1.5,.5],limit:[.07,.07],overhead:[.095,.095]
}
function bounds(id,{x=0,z=0,yaw=0}={}){
 const c=Math.cos(yaw),s=Math.sin(yaw)
 const add=(u,v,[w,l])=>({id,x:x+c*u-s*v,z:z+c*v+s*u,w,l,c,s})
 const parts=[add(id==='overhead'?8.1:0,0,dimensions[id]??egoSize)]
 if(id==='roadworks')for(let i=0;i<6;i++)parts.push(add(-1.237+i*.494,-1.2-2.35*i,[.23,.23]))
 return parts
}
function gap(a,b){
 const x=b.x-a.x,z=b.z-a.z
 const c=Math.abs(a.c*b.c+a.s*b.s),s=Math.abs(a.s*b.c-a.c*b.s)
 return Math.max(Math.abs(a.c*x+a.s*z)-a.w-b.w*c-b.l*s,Math.abs(a.c*z-a.s*x)-a.l-b.l*c-b.w*s)
}
function setup(id,seconds){
 const base=fresh(),scene={caseId:'concept-'+id,route:conceptRoute(id),cockpit:'driver',seconds}
 const opt={authority:'manual'}
 for(const name of Object.keys(driveOf({scene}).items))base.items[name]={road:true,car:true,driver:true}
 const value={...base,scene,opt}
 defaultConcept(value,id)
 return value
}
const source=id=>conceptDrive(id,items)
let count=0,minimum=Infinity
const paths=new Set()
assert.deepEqual(conceptIds,Object.keys(scenes).map(id=>'concept-'+id))
assert.equal(conceptIds.length,28)
for(const id of Object.keys(scenes)){
 const d=source(id),keys=Object.keys(d.items)
 assert.equal(caseInfo('concept-'+id).preview,30)
 assert.ok(keys.length>=1&&keys.length<=3)
 const sample=t=>[d.pose(t),...keys.map(k=>d.items[k].at(t))]
 paths.add(JSON.stringify([sample(25),sample(30),sample(37)]))
 assert.ok(d.pose(0).s>=0,id+' before road start')
 assert.ok(d.distanceAt(25)-d.distanceAt(15)>35,id+' approach')
 const preview=sample(30)
 let previous
 for(let i=0;i<=3600;i++){
  const t=i/60,q=d.pose(t),speed=d.speedAt(t)
  assert.ok([q.x,q.h,q.s,speed].every(Number.isFinite)&&speed>=0&&speed<=55,id+' speed at '+t)
  assert.equal(q.s,d.distanceAt(t))
  if(previous){
   assert.ok(q.s+1e-8>=previous.s,id+' reversal at '+t)
   const measured=216*Math.hypot(q.x-previous.x,q.s-previous.s)
   assert.ok(Math.abs(measured-(speed+previous.speed)/2)<.025,id+' pose and speed diverge at '+t)
   assert.ok(Math.abs(q.h-previous.h)<.025,id+' discontinuous steering at '+t)
  }
  previous={...q,speed}
  if(id==='exit'){
   const c=Math.cos(q.h),s=Math.sin(q.h)
   for(const x of [-1.122,1.122])for(const z of [-2.45,2.45]){
    const error=q.x+c*x+s*z-slipX(true,q.s+c*z-s*x-431)
    assert.ok(Math.abs(error)<1.8,'Exit footprint crosses the ramp paint at '+t)
   }
  }else if(!['left','right','redlight'].includes(id)){
   const edge=Math.abs(q.x)+Math.abs(Math.cos(q.h))*1.122+Math.abs(Math.sin(q.h))*2.45
   assert.ok(edge<11.7,id+' pavement edge at '+t)
  }
  const solids=bounds('ego')
  for(const [key,item] of Object.entries(d.items)){
   if(t<item.from||t>item.to)continue
   const p=item.at(t)
   assert.ok([p.x,p.z,p.yaw,p.elevation,p.scale].every(Number.isFinite),id+' invalid actor '+key)
   for(const part of bounds(key,p))for(const solid of solids){
    const space=Math.max(gap(part,solid),gap(solid,part))
    assert.ok(space>.1,id+' overlap '+key+' vs '+solid.id+' at '+t+' ('+space+' m)')
    minimum=Math.min(minimum,space)
   }
   solids.push(...bounds(key,p))
  }
  count++
 }
 assert.deepEqual(sample(30),preview,id+' changed after seeking')
 for(const seconds of [15,30,60]){
  const s=setup(id,seconds),drive=driveOf(s),mid=seconds/2,steps=plan(s)
  assert.equal(drive.duration,seconds)
  assert.deepEqual(drive.pose(mid),preview[0])
  assert.equal(around(mid,s).length,keys.length,id+' preview objects')
  const main=presentation(mid,s,steps).main
  assert.equal(main?.id,keys[0],id+' focus')
  assert.ok(main.level>=2,id+' missing primary cue')
  assert.deepEqual(around(mid,s).map(o=>[o.x,o.z]),preview.slice(1).map(o=>[o.x,o.z]))
 }
}
assert.equal(paths.size,28)
console.log('PASS all 28 distinct continuous approaches, '+count+' samples at 60 Hz, 84 duration/preview matches and minimum modeled footprint clearance '+minimum.toFixed(2)+' m')

for(const [key,sign] of [['left',-1],['right',1],['redlight',-1]]){
 assert.equal(source(key).speedAt(30),0)
 assert.equal(source(key).pose(45).h,sign*Math.PI/2)
}
const signal=source('redlight')
assert.equal(signal.items.overhead.at(31.99).progress,0)
assert.equal(signal.items.overhead.at(32).progress,1)
assert.equal(signal.speedAt(32),0)
assert.equal(source('limit').items.limit.at(source('limit').sign).z,0)
assert.ok(Math.abs(source('limit').speedAt(40)-30)<1e-9)
assert.equal(source('takeover').items.roadworks.judge(source('takeover').items.roadworks.at(25))[1],'Roadworks ahead')
assert.equal(presentation(10,setup('takeover',30)).authority.message,'Take over · 7 s')
assert.equal(source('parking').speedAt(45),0)
assert.equal(source('parking').pose(45).x,9.35)
assert.ok(source('drift').pose(30).x>6.65&&source('drift').pose(36).x===5.75)
assert.ok(source('change').pose(38).x<2.2&&source('ghost').pose(38).x<2.2)
assert.equal(source('cruise').items.lead.at(30).z,43)
assert.equal(source('follow').items.brake.at(30).progress,1)
assert.ok(source('follow').items.brake.at(38).z>source('follow').items.brake.at(32).z)
const follow=setup('follow',30)
assert.deepEqual([8,15,16.5,24].map(t=>around(t,follow)[0].level),[1,2,3,1])
const change=setup('change',30)
assert.equal(presentation(12,change).main.id,'van')
assert.equal(presentation(15,change).main.id,'lead')
change.items.van.car=false
assert.equal(presentation(12,change).main,null)
assert.equal(presentation(15,change).main.id,'lead')
for(const [id,key] of [['several','otherWalker'],['siren','responseCar']]){
 const s=setup(id,30),p=presentation(15,s).list.find(o=>o.id===key)
 assert.ok(p.road&&p.car&&!p.driver&&p.shown==='nothing')
}
const hidden=setup('hidden',30)
assert.equal(exposureFrame(presentation(15,hidden),'person').centerBlocked,true)
assert.equal(exposureFrame(presentation(18,hidden),'person').centerBlocked,false)
assert.throws(()=>source('missing'))
console.log('PASS completed turns, light, takeover, speed sign, parking, lane changes, gap recovery, unmarked actors and van occlusion')
