import * as T from 'three'
import {addTrees} from './ar-city-trees.js'
import {intersection,crossScale,continuation} from './ar-turn.js'

// Complete the previously decorative side street. Use the same asphalt,
// weather shader and urban blocks as the approach. The connector starts at
// the avenue curb, with a continuous through lane on the 18 m cross street.
export function crossStreet(block,random,home){
 const branch=new T.Group(),east=new T.Group()
 east.rotation.y=-Math.PI/2
 east.scale.x=crossScale
 branch.add(east)
 const entry=11.7,length=continuation-entry
 const asphalt=block.getObjectByName('Six-lane carriageway')
 const strip=new T.PlaneGeometry(23.4,length)
 const uv=strip.attributes.uv
 // Crop a straight section of the 11-block atlas, including its crosswalk.
 for(let i=0;i<uv.count;i++)uv.setY(i,(uv.getY(i)?65:0)/1210)
 const road=new T.Mesh(strip,asphalt.material)
 road.rotation.x=-Math.PI/2
 road.position.set(0,.005,-entry-length/2)
 road.name='Eastbound junction exit'
 east.add(road)
 const trees=new T.Group()
 addTrees(trees,random,.15,true)
 trees.position.z=-20
 east.add(trees)
 const long=block.clone()
 // The avenue begins at local z=9. Its first pavement edge meets the
 // connector exactly, even when the shared block has already been moved.
 long.position.set(0,0,-continuation-9)
 east.add(long)
 if(!home){
  // The study uses the third junction. Both exits are visible, one in
  // front of the driver and the opposite one in the rear-view mirror.
  const west=east.clone()
  west.rotation.y=Math.PI/2
  west.getObjectByName(road.name).name='Westbound junction exit'
  branch.add(west)
  return {branch,place(x,distance){branch.position.z=distance-312}}
 }
 // Only the continuous home route travels far enough to repeat the avenue.
 const repeat=long.clone()
 east.add(repeat)
 return {branch,place(x,distance){
  branch.position.z=distance-intersection
  const circuit=1210
  const base=continuation+9+circuit*Math.max(0,Math.floor((x-continuation)/circuit))
  long.position.z=-base
  repeat.position.z=-base+(x-base>circuit/2?-circuit:circuit)
  repeat.visible=x>continuation+circuit-480
 }}
}
