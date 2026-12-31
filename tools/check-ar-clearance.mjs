// Exercise the same indexed rail meshes and site solids that are sent to
// WebGL. Only the offscreen texture painter is stubbed for this Node check.
import assert from 'node:assert/strict'
import {Box3,Group,Raycaster,Vector3} from 'three'
import {addAlpine} from '../ar-alpine.js'
import {makeWorksite} from '../ar-worksite.js'
import {makeInterchange} from '../ar-interchange.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {driveOf,fresh,around} from '../ar-drive.js'
import {sequenceDrive,crossingStations,curvePosition} from '../ar-sequence.js'
import {crossing,lane} from '../ar-encounters.js'

const brush={beginPath(){},moveTo(){},lineTo(){},stroke(){},fillRect(){}}
function landscape(turn){
 const block=new Group()
 let seed=407
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 globalThis.document={createElement:()=>({getContext:()=>brush})}
 let horizon
 try{horizon=addAlpine(block,random,{turn})}finally{delete globalThis.document}
 const rail=block.children.filter(o=>o.name==='Banks and safety rail')
 assert.equal(rail.length,11)
 const original=rail.map(o=>o.geometry.index.array.slice())
 function verify(stations,open=true){
  for(const station of stations)for(const side of [-1,1])for(const offset of [-1,0,1]){
   const s=turn?station+160:((station+9)%1210)-9
   const ray=new Raycaster(new Vector3(0,.53,-s-offset),new Vector3(side,0,0),0,13)
   assert.equal(ray.intersectObjects(rail,false).length===0,open,
    'Guardrail at '+[turn||'straight',station,side,offset].join(' / '))
  }
 }
 return {set:horizon.userData.setOpenings,verify,restore(){
  horizon.userData.setOpenings([])
  for(const [i,o] of rail.entries())assert.deepEqual(o.geometry.index.array,original[i])
 }}
}
const event=(kind,gap,side='right')=>({kind,side,gap})
let paths=0
for(const approach of [null,'left','right']){
 const road=landscape(approach)
 for(const sequence of [
  [event('deer',54,'left'),event('pedestrian',5),event('bicycle',77,'left')],
  [event('dog',120),event('works',15),event('deer',35,'left')],
  [event('pedestrian',120),event('stack',5),event('dog',5)],
  ...(!approach?[[event('works',54),event('pedestrian',28,'left')]]:[])
 ]){
  const scene={sequence,approach},drive=sequenceDrive(sequence)
  const stations=crossingStations(scene,drive.events)
  const expected=drive.events.filter(e=>e.start===e.end)
   .map(e=>e.start+(approach?449-sequence[0].gap:0))
  assert.deepEqual(stations,expected)
  road.verify(expected,false)
  road.set(stations)
  road.verify(expected)
  for(const item of Object.values(drive.items)){
   const end=item.at(item.to)
   if(!end.crossing)continue
   assert(Math.abs(end.offset+lane)<=12.65+1e-8,'Crossing beyond opposite shoulder')
   const d=drive.distanceAt(item.to)
   const station=approach?curvePosition(scene,d).station:d
   assert(stations.some(s=>Math.abs(s-(station+end.z))<1e-8))
   paths++
  }
  road.set([])
  road.verify(expected,false)
 }
 const successive=approach?[[crossing],[crossing+65]]:[[312,642,972],[1302,1632,1962]]
 road.set(successive[0])
 road.verify(successive[0])
 road.set(successive[1])
 road.verify(successive[1])
 road.verify(successive[0],false)
 road.restore()
}
console.log('PASS',paths,'custom crossings through both rails, straight, left and right bends, home repeats and cached road restoration')

// A pier outside the straight carriageway can still be in the way of the
// approach bend. Bound each low face separately in interchange coordinates.
const bridge=makeInterchange().getObjectByName('Concrete spans and steelwork').geometry
const faces=[],point=new Vector3()
for(let i=0;i<bridge.index.count;i+=3){
 const box=new Box3()
 for(let k=0;k<3;k++)box.expandByPoint(point.fromBufferAttribute(bridge.attributes.position,bridge.index.getX(i+k)))
 if(box.min.y<=2.5&&box.max.y>=0){
  box.min.y=box.max.y=0
  faces.push(box)
 }
}
let closest=Infinity
for(const approach of ['left','right']){
 const scene={approach,sequence:[event('dog',200)]}
 for(let distance=0;distance<=200;distance+=.5){
  const p=curvePosition(scene,distance).place(-lane,200-distance)
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  for(let gap=5;gap<=200;gap++){
   point.set(-c*p.x-s*p.z,0,-s*p.x+c*p.z+gap)
   for(const box of faces)closest=Math.min(closest,box.distanceToPoint(point))
  }
 }
}
assert(Number.isFinite(closest)&&closest>3,'Bridge support intrudes into the approach bend')
console.log('PASS both interchange bends, minimum horizontal distance to a low face bound',closest.toFixed(2),'m')

let solids=0,configs=0
for(const length of [25,35,45,90])for(const equipment of ['none','truck','excavator'])for(const barrier of ['cones','concrete']){
 const site=makeWorksite({length,equipment,barrier})
 const bounds=new Box3()
 for(const mesh of site.children)if(!mesh.material.transparent)bounds.expandByObject(mesh,true)
 // Mirroring a right closure around the ego lane gives a left closure.
 assert(bounds.min.x>1.8&&bounds.max.x+lane<11.7,'Lane or verge incursion')
 assert(bounds.max.z<.3&&Math.abs(-bounds.min.z-(15+length))<.25,'Wrong closure extent')
 site.traverse(m=>{m.geometry?.dispose();m.material?.dispose()})
 solids++
}
for(const start of [40,120,420])for(const seconds of [15,30,60])for(const side of ['left','right'])for(let length=25;length<=90;length++){
 const scene={...newScene(),works:{...newWorks(),start,length,side},seconds}
 const setup={...fresh(),scene}
 setup.items.roadworks={road:true,car:true,driver:true}
 const drive=driveOf(setup)
 const t=(start+15+length)*3.6/50-drive.offset
 assert(drive.items.roadworks.to>=Math.min(seconds,t+1),'Closure vanishes before clearing the rear bumper')
 assert.equal(around(drive.preview,setup)[0].level,2)
 for(const elapsed of [drive.preview,Math.min(t,seconds)]){
  const [board]=around(elapsed,setup)
  assert(board?.site&&board.road)
  assert.equal(board.x,side==='left'?-3.6:3.6)
  assert(Math.abs(board.z+drive.distanceAt(elapsed)-(start+15))<1e-8)
 }
 configs++
}
console.log('PASS',solids,'3D worksite combinations and',configs,'single-site timelines, 25–90 m closures, both sides and all clip lengths')
