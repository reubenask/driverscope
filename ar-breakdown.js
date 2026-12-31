// Disabled sedan. Local origin is the centre of the rear bumper at road
// height. The vehicle points down -Z, so a car approaching sees +Z first.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {makeCar} from './ar-city-cars.js'

function batch(){
 const parts=[]
 return {
  add(g,color){
   const part=g.index?g.toNonIndexed():g
   if(color!==undefined){
    const c=new T.Color(color),colors=new Float32Array(part.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3)c.toArray(colors,i)
    part.setAttribute('color',new T.BufferAttribute(colors,3))
   }
   parts.push(part)
  },
  mount(parent,material){
   const mesh=new T.Mesh(mergeGeometries(parts),material)
   parent.add(mesh)
   return mesh
  }
 }
}
const finish=()=>new T.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.52})
const profile=(points,depth,bevel=.004)=>new T.ExtrudeGeometry(new T.Shape(points.map(([x,y])=>new T.Vector2(x,y))),{
 depth,bevelSegments:2,bevelSize:bevel,bevelThickness:bevel
})

function openBonnet(car){
 const parts=batch()
 // The dark underside and inset pad face the windscreen. The folded edge
 // follows the shoulder line from the cowl towards the narrower nose.
 const panel=profile([[-.72,0],[-.65,1.08],[-.54,1.18],[0,1.20],[.54,1.18],[.65,1.08],[.72,0]],.035,.012)
 parts.add(panel,0x899097)
 parts.add(profile([[-.64,.08],[-.56,1.06],[-.44,1.11],[.44,1.11],[.56,1.06],[.64,.08]],.02).translate(0,0,.035),0x21272a)
 for(const s of [-1,1]){
  parts.add(new T.BoxGeometry(.034,1.03,.024).rotateZ(s*.069).translate(s*.60,.58,.051),0x596165)
  parts.add(new T.BoxGeometry(.04,.37,.017).rotateZ(s*1.14).translate(s*.43,.21,.062),0x353c3e)
 }
 parts.add(new T.BoxGeometry(.104,.05,.04).translate(0,1.116,.068),0x11151c)
 const lid=parts.mount(car,finish())
 lid.rotation.x=-.66
 lid.position.set(0,.898,-1.11)
}

// Two indicator clusters follow the car's existing wraparound tail lenses.
// Both share a single light state and a low-intensity optical halo.
function indicators(car){
 const turn=batch(),bloom=batch()
 for(const side of [-1,1]){
  for(let i=0;i<9;i++){
   const x=.53+i*.0365,turnAngle=Math.atan(.062*x+2.04*Math.max(0,x-.62))
   const z=2.443-.031*x*x-1.02*Math.max(0,x-.62)**2
   turn.add(new T.BoxGeometry(.033/Math.cos(turnAngle),.043+.001*i,.013)
    .rotateY(side*turnAngle).rotateZ(side*.086).translate(side*x,.856+.0037*i,z),i%2?0xffbe29:0xff9a0a)
  }
  const g=new T.PlaneGeometry(.96,.5,20,14),p=g.attributes.position
  const colors=new Float32Array(p.count*4)
  for(let i=0;i<p.count;i++){
   const r=(p.getX(i)/.185)**2+(p.getY(i)/.085)**2
   const a=Math.exp(-r)
   colors.set([1,.39,.01,.58*a],4*i)
  }
  g.setAttribute('color',new T.BufferAttribute(colors,4))
  bloom.add(g.translate(side*.68,.87,2.451))
 }
 const lenses=turn.mount(car,new T.MeshBasicMaterial({vertexColors:true}))
 const halo=bloom.mount(car,new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
 return on=>{
  lenses.material.color.setHex(on?0xffffff:0x661900)
  halo.visible=on
 }
}

function warningTriangle(){
 const group=new T.Group(),stand=batch(),reflectors=batch()
 group.name='Portable warning triangle'
 // Each contour trims all three corners, leaving the centre fully open.
 function loop(inset){
  const half=.34-inset*Math.sqrt(3),base=.095+inset,top=base+Math.sqrt(3)*half
  const points=[[-half+.036,base],[half-.036,base],[half-.018,base+.031],[.018,top-.031],[-.018,top-.031],[-half+.018,base+.031]]
  return points.map(([x,y])=>new T.Vector2(x,y))
 }
 function ring(outside,inside,z,d,color,parts){
  const shape=new T.Shape(loop(outside))
  shape.holes.push(new T.Path(loop(inside).reverse()))
  const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false})
  parts.add(g.translate(0,0,z),color)
 }
 ring(0,.09,-.012,.024,0x63120d,stand)
 ring(.004,.086,.012,.004,0xff301e,reflectors)
 ring(.009,.044,.016,.004,0xcd0b0c,reflectors)
 ring(.011,.015,.020,.001,0xff7b51,reflectors)
 ring(.047,.079,.016,.003,0xff531e,reflectors)
 const box=(color,x,y,z,w,h,d)=>stand.add(new T.BoxGeometry(w,h,d).translate(x,y,z),color)
 box(0x282f34,0,.098,0,.535,.045,.052)
 for(const s of [-1,1]){
  box(0x818b93,s*.19,.067,0,.043,.08,.037)
  box(0x42494e,s*.19,.036,0,.049,.021,.41)
  for(const z of [-.203,.203])box(0x212227,s*.19,.024,z,.067,.048,.053)
  stand.add(new T.CylinderGeometry(.009,.009,.006,10).rotateX(Math.PI/2).translate(s*.259,.142,.023),0xb3b4ba)
 }
 stand.add(new T.CylinderGeometry(.009,.009,.006,10).rotateX(Math.PI/2).translate(0,.592,.023),0xb3b4ba)
 stand.mount(group,finish())
 reflectors.mount(group,new T.MeshBasicMaterial({vertexColors:true}))
 // The folding feet need contact shadows even in scenes without shadow maps.
 const contact=new T.PlaneGeometry(.96,.76,24,20).rotateX(-Math.PI/2)
 const p=contact.attributes.position,rgba=[]
 for(let i=0;i<p.count;i++){
  const x=Math.abs(p.getX(i)),z=Math.abs(p.getZ(i))
  const foot=((x-.19)/.058)**2+(Math.max(0,z-.2)/.062)**2
  const base=(x/.265)**2+(z/.125)**2
  rgba.push(.012,.014,.017,.58*Math.exp(-foot)+.39*Math.exp(-base))
 }
 contact.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 const shade=new T.Mesh(contact,new T.MeshBasicMaterial({
  vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 }))
 shade.position.y=.008
 group.add(shade)
 return group
}

export function makeBreakdown(){
 const group=new T.Group(),car=makeCar({paint:0x868f96}),triangle=warningTriangle()
 group.name='Stopped car and warning triangle'
 car.position.z=-2.413
 openBonnet(car)
 const flash=indicators(car)
 group.add(car,triangle)
 // Derive the phase directly from the drive clock, including backward seeks.
 group.userData.update=(t,triangleDistanceMetres=12)=>{
  triangle.position.z=triangleDistanceMetres
  flash((t*1.25+.25)%1<.5)
 }
 group.userData.update(0)
 return group
}
