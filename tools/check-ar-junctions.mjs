import {strict as assert} from 'node:assert'
import * as T from 'three'
import {landscape} from '../ar-street.js'
import {junction} from '../ar-junction.js'
import {studyRoadLayout} from '../ar-study-world.js'
import {fromSeat,rightTurn} from '../ar-turn.js'

// Test the actual road meshes without a GPU. Skip only the texture paint.
const paint=new Proxy({createImageData:()=>({data:[]}),getImageData:()=>({data:[]})},
 {get:(ctx,key)=>ctx[key]??(()=>({addColorStop(){}}))})
globalThis.document={createElement:()=>({getContext:()=>paint})}

const down=new T.Vector3(0,-1,0),ray=new T.Raycaster()
function streets(home){
 const city=new T.Scene(),{showRoad}=landscape(city,home)
 return (layout,count)=>{
  const {pose}=layout
  showRoad(false,pose?.s??0,layout)
  city.updateMatrixWorld()
  const paved=[]
  city.traverseVisible(o=>{
   if(o.name==='Six-lane carriageway'||o.name.endsWith('junction exit'))paved.push(o)
  })
  assert.equal(paved.filter(o=>o.name.endsWith('junction exit')).length,count)
  return (x,s)=>{
   const p=fromSeat(pose,x,s)
   ray.set(new T.Vector3(p.x,1,p.z),down)
   const hit=ray.intersectObjects(paved,false)[0]
   assert.ok(hit&&Math.abs(hit.distance-1)<.01,'No textured road at '+[x,s])
  }
 }
}

const gallery=streets(false)
for(const id of ['02','03','06']){
 // Check the connector, its seam and both distant streets through the
 // windscreen and rear mirror, including the end of a 30 s trial and seeks.
 for(const t of [28,35,38,43,60,35,28]){
  const {ego}=junction(id,t),check=gallery(studyRoadLayout(id,ego),2)
  for(const dir of [-1,1])for(const d of [12,41,89.99,90.01,150,260]){
   for(const ds of [-1,0,1])check(dir*d,312-dir*4+ds)
  }
 }
 // Straight routes reuse the same cached signalled or unsignalled city.
 const straight=id==='03'?'04':'05'
 gallery(studyRoadLayout(straight,junction(straight,28).ego),0)
 gallery(studyRoadLayout(undefined),0)
}

const home=streets(true)
for(const d of [65,110,230,1250,1500,65]){
 const {pose}=rightTurn(d)
 const check=home({east:true,pose},1)
 for(const ahead of [0,20,100,260])check(Math.max(12,pose.x)+ahead,87.58)
 home({},0)
}
console.log('PASS gallery 02/03/06 continuous cross streets, reverse seeks, cached straight routes and home turn')
