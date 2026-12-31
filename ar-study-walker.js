// Older adult, using the existing pedestrian's skeleton, limbs and contact
// shadow. Coordinates are in metres, with -X forward and +Y up.
import * as T from 'three'
import {makePedestrian} from './ar-city-people.js'

const {sin,cos,hypot,PI}=Math,tau=2*PI
const coat=0x8c3541,edge=0x612632,lining=0x4c2631,scarf=0xe6b273
const skin=0x956041,hair=0xd6d2c8,grey=0x969493,frame=0x43332a
const scale=.936,stride=1.04

// Refit the coat and head in bind space. Retain one skinned draw and the
// existing leg and arm joint origins, without the demo pedestrian's backpack.
function refit(mesh){
 const source=mesh.geometry,attrs=source.attributes,points=[],rgb=[],joint=[],weight=[],tri=[]
 const keep=new Map(),paint=new T.Color()
 function vertex(bone,p,c){
  points.push(...p);rgb.push(...c)
  joint.push(bone,0,0,0);weight.push(1,0,0,0)
 }
 for(const i of source.index.array){
  const bone=attrs.skinIndex.getX(i)
  if(bone<2)continue
  if(!keep.has(i)){
   const k=i*3
   keep.set(i,points.length/3)
   const p=attrs.position.array.slice(k,k+3)
   if(bone===4||bone===9)p[0]*=.915
   if(bone===5||bone===10){
    p[2]*=.93
    if(p[1]>0)p[1]*=.83
   }
   if((bone===2||bone===7)&&p[1]>-.10)p[0]*=.85
   vertex(bone,p,attrs.color.array.subarray(k,k+3))
  }
  tri.push(keep.get(i))
 }
 // Horizontal rings from top to bottom. Wrap the seam before computing normals.
 function surface(bone,colour,n,rows,point){
  const start=points.length/3
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
   const a=tau*i/n,c=cos(a),s=sin(a)
   paint.set(typeof colour==='function'?colour(c,s,j,i):colour)
   vertex(bone,point(j,c,s),paint.toArray())
   if(!j)continue
   const u=start+(j-1)*n+i,v=start+(j-1)*n+(i+1)%n
   tri.push(u,v,v+n,u,v+n,u+n)
  }
 }
 function profile(bone,colour,rows,n=20){
  surface(bone,colour,n,rows.length,(j,c,s)=>{
   const [y,rx,rz,x=0,z=0]=rows[j]
   return [x+c*rx,y,z+s*rz]
  })
 }
 function oval(bone,colour,x,y,z,rx,ry,rz,r=0,n=12){
  surface(bone,colour,n,9,(j,c,s)=>{
   const a=PI*j/8,u=rx*c*sin(a),v=ry*cos(a)
   return [x+cos(r)*u-sin(r)*v,y+sin(r)*u+cos(r)*v,z+rz*s*sin(a)]
  })
 }
 function line(bone,colour,a,b,r){
  const p=new T.Vector3(...a),q=new T.Vector3(...b)
  const axis=q.clone().sub(p).normalize()
  const u=new T.Vector3(0,0,1)
  if(Math.abs(axis.z)>.92)u.set(1,0,0)
  u.cross(axis).normalize()
  const v=axis.clone().cross(u)
  surface(bone,colour,6,2,(j,c,s)=>(j?q:p).clone().addScaledVector(u,r*c).addScaledVector(v,r*s).toArray())
 }

 // Tailored, flared walking coat with a darker placket, cuffs and pockets.
 const panels=[
  [.557,.057,.086,-.012],[.542,.099,.149,-.005],[.501,.118,.197],
  [.456,.125,.203],[.385,.145,.198,-.016],[.31,.143,.184,-.011],
  [.239,.135,.17],[.151,.132,.179],[.081,.148,.194],
  [.009,.162,.209],[-.086,.195,.227,-.012],[-.175,.231,.237,-.019],[-.181,.231,.237,-.019],
  [-.18,.179,.20],[-.173,0,0]]
 profile(0,(c,s,j)=>j>=13?lining:j===12||c<-.99?edge:coat,panels,32)
 for(const i of [4,5,6,7,8,9,10]){
  const [y,rx,,x=0]=panels[i]
  oval(0,0xc49563,x-rx-.002,y,0,.005,.009,.009)
 }
 for(const side of [-1,1]){
  line(0,edge,[-.115,.12,side*.114],[-.08,.009,side*.183],.009)
 }
 for(const elbow of [5,10])oval(elbow,coat,0,-.294,0,.053,.055,.051)
 for(const arm of [6,11])profile(arm,edge,[[-.199,.041,.039],[-.219,.04,.038],[-.24,.037,.036]])
 profile(0,skin,[[.68,.06,.058,-.024],[.548,.067,.067]])
 // Folded scarf, one end tucked into the button line.
 profile(0,(x,z,j)=>j===2||j===6?0xbe814a:scarf,[
  [.621,.069,.076,-.023],[.613,.095,.105,-.023],[.599,.099,.11,-.023],
  [.576,.107,.116,-.02],[.562,.103,.119,-.017],[.543,.117,.127,-.014],
  [.515,.117,.116,-.013],[.498,.097,.083,-.032]])
 profile(0,(x,z,j)=>j===4?0xcb894d:scarf,[
  [.538,.035,.064,-.107,-.048],[.48,.022,.054,-.127,-.038],
  [.40,.018,.052,-.154,-.02],[.351,.016,.051,-.163,-.009],
  [.328,.015,.05,-.161,-.005],[.308,.014,.049,-.158,-.003],[.307,0,0,-.157,-.003]])

 // Head, neck and low swept-back silver bun. The wire frames sit outside the
 // eye sockets so the temples still read from the side of the road.
 profile(1,skin,[[.113,.016,.016],[.093,.079,.065],[.067,.095,.075],
  [.034,.099,.077],[.005,.096,.076],[-.021,.096,.074],
  [-.047,.088,.071,-.009],[-.08,.069,.056,-.024],
  [-.102,.045,.04,-.045],[-.111,.012,.014,-.063],[-.11,0,0,-.063]],24)
 profile(1,skin,[[.022,.005,.009,-.092],[-.024,.012,.012,-.101],
  [-.032,.013,.017,-.103],[-.04,.008,.012,-.097]])
 oval(1,0x794139,-.095,-.063,0,.004,.004,.019)
 surface(1,(c,s,j,i)=>j>6?grey:i%5===1?0xc1bdb7:hair,32,10,(j,c,s)=>{
  const theta=(1.87+c*.75)*j/9
  return [.01+.116*sin(theta)*c,.029+.112*cos(theta),.089*sin(theta)*s]
 })
 oval(1,0xb2b0ac,.097,-.012,0,.039,.065,.067)
 oval(1,hair,.129,-.018,0,.051,.056,.055,.23,18)
 for(const side of [-1,1]){
  oval(1,0xc6c2be,.014,.041,side*.071,.068,.035,.019,.54)
  oval(1,skin,.008,-.021,side*.076,.017,.026,.011)
  oval(1,0xe3bd7e,.006,-.043,side*.082,.005,.006,.005)
  oval(1,frame,-.088,.002,side*.034,.005,.004,.01)
  oval(1,0x62544b,-.089,.019,side*.037,.005,.004,.018)
  for(let i=0;i<16;i++){
   const rim=a=>[-.105+.004*cos(a),.002+.016*sin(a),side*(.037+.027*cos(a))]
   line(1,frame,rim(i*tau/16),rim((i+1)*tau/16),.0019)
  }
  line(1,frame,[-.101,.006,.064*side],[.013,.014,.085*side],.0024)
 }
 line(1,frame,[-.109,.006,.012],[-.109,.006,-.012],.002)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joint,4))
 geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4))
 geo.setIndex(tri);geo.computeVertexNormals()
 mesh.geometry=geo
 source.dispose()
}

export function makeWalker(){
 const root=makePedestrian(coat),mesh=root.children[0]
 root.name='Older pedestrian'
 const bones=mesh.skeleton.bones,[torso,head]=bones
 refit(mesh)
 mesh.scale.setScalar(scale)
 root.userData.move=(time,walked=time*.9)=>{
  const phase=walked/stride,a=phase*tau
  const py=.888-.026*cos(2*a-.51),sway=.014*sin(a-.16),lean=.043+.009*sin(2*a)
  torso.position.set(0,py,sway)
  torso.rotation.set(.013*sin(a),.037*cos(a),lean)
  head.position.set(-.694*sin(lean)-.034,py+.693*cos(lean),sway-.009*sin(a))
  head.rotation.set(0,.12*sin(time*1.6)+.047*cos(a),.028+.013*cos(2*a))
  for(let i=0;i<2;i++){
   const [upper,lower,foot,arm,forearm]=bones.slice(2+5*i,7+5*i)
   const p=(phase+(i?.5:0))%1,side=i?-1:1
   const q=T.MathUtils.clamp((p-.58)/.42,0,1)
   const lift=sin(PI*q)**2
   // The stance foot cancels the exact world-space travel. Walked is the
   // distance along the crossing, independent of the direction of the bend.
   const x=stride/scale*(p-.29-q*q*(3-2*q)),y=.093+.081*lift,z=side*.09
   const length=hypot(x,py-y)
   const hip=Math.atan2(x,py-y)-Math.acos(T.MathUtils.clamp((.428**2+length**2-.415**2)/(.856*length),-1,1))
   upper.position.set(0,py,z+sway)
   upper.rotation.set(Math.atan2(sway,.84),0,hip)
   lower.position.set(.428*sin(hip),py-.428*cos(hip),z+sway*.5)
   lower.rotation.set(Math.atan2(sway,.84),0,Math.atan2(x-lower.position.x,lower.position.y-y))
   foot.position.set(x,y,z);foot.rotation.z=.19*lift*(1-2*q)
   const swing=.258*cos(tau*(p-.045))
   const sx=-.482*sin(lean)+side*.008*cos(a),sy=py+.467*cos(lean),sz=.204*side+sway
   arm.position.set(sx,sy,sz);arm.rotation.set(-side*.108,0,.137+swing)
   forearm.position.set(sx+.31*sin(arm.rotation.z),sy-.31*cos(arm.rotation.z),sz+.032*side)
   forearm.rotation.z=swing-.224
  }
 }
 root.userData.move(0)
 return root
}
