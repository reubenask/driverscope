// Actors unique to the concept loops. Only instantiated on first use.
import * as T from 'three'
import {makePedestrian} from './ar-city-people.js'
import {makeCar} from './ar-city-cars.js'

function box(parent,color,x,y,z,w,h,d,lit=false){
 const material=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.58})
 const part=new T.Mesh(new T.BoxGeometry(w,h,d),material)
 part.position.set(x,y,z)
 parent.add(part)
 return part
}
function responseCar(){
 const car=makeCar({paint:0xe5e9ee}),roll=car.userData.move
 for(const sign of [-1,1])box(car,0x17508e,sign*.941,.738,0,.027,.147,3.4)
 const lights=[-1,1].map(side=>box(car,0x449aff,side*.255,1.538,0,.48,.105,.238,true))
 car.userData.move=(d,t)=>{
  roll(d)
  for(const [i,o] of lights.entries())o.material.color.setHex(Math.floor(t*5)%2===i?0x93e8ff:0x1036aa)
 }
 return car
}
function overhead(reach=8.1){
 const frame=new T.Group(),metal=0x818889
 // Cantilever from the pavement. The support never occupies a driving lane.
 box(frame,metal,reach,3.13,0,.17,6.26,.17)
 box(frame,metal,(reach-.1)/2,6.18,0,reach+.2,.14,.14)
 if(reach>8.1)box(frame,0x8b8b83,reach,-1.65,0,.84,4.1,.84)
 box(frame,metal,0,5.85,0,.075,.72,.075)
 box(frame,0x202328,0,4.95,0,.56,1.48,.32)
 const lamps=[]
 for(let i=0;i<3;i++){
  const lamp=new T.Mesh(new T.CircleGeometry(.158,24),new T.MeshBasicMaterial({color:i?0x343431:0xff2914}))
  lamp.position.set(0,5.398-.448*i,.165);frame.add(lamp);lamps.push(lamp)
 }
 frame.userData.at=green=>{
  lamps[0].material.color.setHex(green?0x343431:0xff2914)
  lamps[2].material.color.setHex(green?0x2aff97:0x343431)
 }
 return frame
}
export const sketchActors={otherWalker:()=>makePedestrian(0x48607b),responseCar,overhead}
