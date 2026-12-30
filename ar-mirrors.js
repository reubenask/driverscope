import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

// A single, horizontally reflected rear camera feeds the three physical
// housings. These are illustrative crops, not calibrated mirror optics.
export function addMirrors(dash){
 const w=1024,h=384
 const capture=new T.WebGLRenderTarget(w,h)
 const camera=new T.PerspectiveCamera(42,w/h,.18,380)
 const warnings=[]
 const rubber=new T.MeshStandardMaterial({color:0x151a21,roughness:.48})
 const trim=new T.MeshStandardMaterial({color:0x3a434c,metalness:.4,roughness:.32})
 function housing(x,y,z,width,height,angle,center,extent,interior=false){
  const mount=new T.Group()
  mount.position.set(x,y,z)
  mount.rotation.set(0,angle,0)
  dash.add(mount)
  const shell=new T.Mesh(new RoundedBoxGeometry(width+.024,height+.021,.054,3,.023),rubber)
  shell.position.z=.026;mount.add(shell)
  const collar=new T.Mesh(new RoundedBoxGeometry(width+.008,height+.008,.013,3,.008),trim)
  collar.position.z=-.004;mount.add(collar)
  const pane=new T.Shape()
  const a=width/2,b=height/2,r=height*.19
  pane.moveTo(-a+r,-b);pane.lineTo(a-r,-b);pane.quadraticCurveTo(a,-b,a,-b+r)
  pane.lineTo(a,b-r);pane.quadraticCurveTo(a,b,a-r,b)
  pane.lineTo(-a+r,b);pane.quadraticCurveTo(-a,b,-a,b-r)
  pane.lineTo(-a,-b+r);pane.quadraticCurveTo(-a,-b,-a+r,-b)
  const geo=new T.ShapeGeometry(pane),{position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
   uv.setXY(i,center-position.getX(i)/width*extent,.437+position.getY(i)/width*extent*w/h)
  }
  const screen=new T.Mesh(geo,new T.MeshBasicMaterial({map:capture.texture,color:0xd9e4ed,side:T.DoubleSide,toneMapped:false}))
  screen.position.z=-.012;mount.add(screen)
  const base=new T.Mesh(new RoundedBoxGeometry(interior?.032:.055,interior?.21:.061,interior?.035:.213,2,.014),rubber)
  base.position.set(0,interior?.14:-b*.77,interior?.038:.103)
  if(!interior){
   const stem=new T.Mesh(new RoundedBoxGeometry(.045,.044,.30,3,.018),rubber)
   const start=new T.Vector3(x,y-.069,z+.036)
   const end=new T.Vector3(x>0?.555:-1.38,.814,.46)
   stem.position.lerpVectors(start,end,.5)
   stem.scale.z=start.distanceTo(end)/.30
   stem.lookAt(end)
   dash.add(stem)
   const symbol=new T.Shape()
   symbol.moveTo(-.013,-.009);symbol.lineTo(.013,-.009);symbol.lineTo(0,.012);symbol.closePath()
   const light=new T.Mesh(new T.ShapeGeometry(symbol),new T.MeshBasicMaterial({color:0xffaf33,side:T.DoubleSide,toneMapped:false}))
   light.position.set(x>0?.075:-.083,.024,-.014)
   mount.add(light)
   warnings.push(light)
   return
  }
  mount.add(base)
 }
 housing(.711,.971,.422,.198,.115,.83,.66,.285)
 housing(-1.555,.967,.472,.236,.13,-.97,.34,.285)
 housing(-.31,1.301,.562,.224,.066,-.24,.5,.381,true)
 return (renderer,city,ego,heading,side)=>{
  warnings[0].visible=side===-1
  warnings[1].visible=side===1
  const prior=renderer.getRenderTarget()
  try{
   camera.position.set(ego,1.26,.1)
   camera.rotation.set(-.018,Math.PI-heading,0,'YXZ')
   renderer.setRenderTarget(capture)
   renderer.clear()
   renderer.render(city,camera)
  }finally{renderer.setRenderTarget(prior)}
 }
}
