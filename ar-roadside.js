import * as T from 'three'
import {fromSeat,intersection} from './ar-turn.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Static details are baked into a single draw per set. No source photography.
function fixture(name,build){
 const items=[]
 function add(geo,x,y,z,tint,angle=0){
  geo.rotateZ(angle);geo.translate(x,y,z)
  const c=new T.Color(tint),n=geo.attributes.position.count
  const colors=new Float32Array(n*3)
  for(let i=0;i<n;i++)c.toArray(colors,3*i)
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  items.push(geo)
 }
 build((x,y,z,w,h,d,c,a)=>add(new T.BoxGeometry(w,h,d),x,y,z,c,a),
  (x,y,z,r,R,h,c)=>add(new T.CylinderGeometry(r,R,h,16),x,y,z,c))
 const mesh=new T.Mesh(mergeGeometries(items),new T.MeshStandardMaterial({vertexColors:true,roughness:.82}))
 mesh.name=name
 return mesh
}
export function installations(scene){
 const works=fixture('Lane closure',(box,cylinder)=>{
  for(let i=0;i<13;i++){
   const x=Math.max(8.18,10.82-i*.46),z=18-i*3
   box(x,.043,z,.47,.085,.47,0x243038)
   cylinder(x,.392,z,.045,.18,.64,0xff5507)
   cylinder(x,.46,z,.086,.117,.123,0xf8f8ee)
   cylinder(x,.261,z,.129,.15,.07,0xf8f8ee)
  }
  for(const z of [0,-9,-18]){
   for(const x of [8.44,10.46]){
    box(x,.56,z,.055,1.12,.07,0x9ca5a6)
    box(x,.09,z,.35,.18,.79,0x303434)
    cylinder(x,1.2,z,.085,.11,.14,0xff9f10)
   }
   for(const y of [.53,.94]){
    box(9.45,y,z,2.52,.244,.09,0xfffdf5)
    for(let i=-2;i<=2;i++)box(9.45+i*.484,y,z+.046,.19,.272,.013,0xe6421b,.49)
   }
  }
 })
 const bridge=fixture('Flyover',(b)=>{
  for(const side of [-1,1]){
   // Span the whole intersection on beams, with paired supports set
   // back from both carriageways on the two sidewalk corners.
   const x=13.45*side
   for(const z of [-16,16]){
    b(x,3.8,z,1.22,7.6,1.68,0x818582)
    b(x,7.51,z,1.72,.60,2.2,0x727674)
   }
   b(x,7.78,0,1.37,.52,34,0x687075)
  }
  for(let i=0;i<8;i++){
   b(0,8.35,i-3.5,35,.7,.41,0x46525b)
   b(0,8.03,i-3.5,35,.1,.79,0x697077)
  }
  b(0,8.99,0,38,.68,8.57,0xa0a4a0)
  b(0,9.76,4,38,.88,.33,0x959a98)
  for(let i=-18;i<19;i++)b(i,10.55,4,.059,.8,.059,0x586165)
  b(0,10.95,4,38,.079,.09,0x79878a)
  b(0,9.31,4.3,38,.068,.07,0x5a5d5e)
 })
 const shade=new T.Mesh(new T.PlaneGeometry(24,9.1),new T.MeshBasicMaterial({transparent:true,opacity:.37,color:0x101d28,depthWrite:false}))
 shade.rotation.x=-Math.PI/2;shade.position.set(1,.01,-2);bridge.add(shade)
 scene.add(works,bridge)
 return event=>{
  works.visible=event.works!==null
  if(works.visible)works.position.z=-event.works
  bridge.visible=!!event.route&&event.route.pose.x<350
  if(bridge.visible){
   const {pose}=event.route,p=fromSeat(pose,0,intersection)
   bridge.rotation.y=pose.h
   bridge.position.set(p.x,0,p.z)
  }
 }
}
