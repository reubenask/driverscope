// Original low-distance street actors. Metres, facing -X, +Y up, +Z left.
// One rigidly skinned draw for all articulated parts, plus a soft ground patch.
import * as T from 'three'
const tau=2*Math.PI,V=(...a)=>new T.Vector3(...a),{clamp,smoothstep}=T.MathUtils
const ink=0x141b22,sole=0xafafa7,rubber=0x0f1318,silver=0x8c9295,denim=0x263244
function rig(name){
 const root=new T.Group(),bones=[],verts=[],indices=[],rgb=[],skin=[],weights=[]
 root.name=name
 let current
 function joint(){
  current=new T.Bone()
  bones.push(current)
  return current
 }
 function patch(nx,ny,col,vertex){
  const first=verts.length/3,colour=new T.Color(col)
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   verts.push(...vertex(i/nx,j/ny));rgb.push(colour.r,colour.g,colour.b)
   skin.push(bones.length-1,0,0,0);weights.push(1,0,0,0)
   if(i*j){
    const d=first+j*(nx+1)+i,a=d-nx-1
    indices.push(a-1,a,d,d,d-1,a-1)
   }
  }
 }
 // Elliptical sections [height, fore/aft radius, lateral radius, x shift, z shift].
 function loft(c,sections,n=10){
  patch(n,sections.length-1,c,(u,v)=>{
   const [y,rx,rz,x=0,z=0]=sections[Math.round(v*(sections.length-1))]
   return [x+rx*Math.cos(u*tau),y,z+rz*Math.sin(u*tau)]
  })
 }
 function oval(c,x,y,z,w,h,d,angle=0){
  patch(10,6,c,(u,v)=>{
   const a=tau*u,b=Math.PI*(v-.5),X=w*Math.cos(b)*Math.cos(a),Y=h*Math.sin(b)
   return [x+X*Math.cos(angle)-Y*Math.sin(angle),y+X*Math.sin(angle)+Y*Math.cos(angle),z+d*Math.sin(a)*Math.cos(b)]
  })
 }
 function rod(c,A,B,r,r1=r,n=8){
  const p=V(...A),q=V(...B),axis=q.clone().sub(p).normalize(),side=V(0,0,1)
  if(Math.abs(axis.z)>.96)side.set(0,1,0)
  side.cross(axis).normalize()
  const across=axis.clone().cross(side)
  patch(n,1,c,(u,v)=>{
   const a=u*tau,R=v?r1:r
   return (v?q:p).clone().addScaledVector(side,R*Math.cos(a)).addScaledVector(across,R*Math.sin(a)).toArray()
  })
 }
 function ring(c,x,y,z,R,r,n=32){
  patch(n,7,c,(u,v)=>{
   const a=u*tau,b=v*tau,k=R+r*Math.cos(b)
   return [x+Math.cos(a)*k,y+Math.sin(a)*k,z+r*Math.sin(b)]
  })
 }
 function finish(cycle){
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geometry.setIndex(indices);geometry.computeVertexNormals()
  const surface=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.79,envMapIntensity:.35})
  const m=new T.SkinnedMesh(geometry,surface)
  root.add(m);m.add(...bones)
  m.bind(new T.Skeleton(bones))
  m.boundingSphere=new T.Sphere(V(0,.88,0),1.39)
  m.castShadow=true
  const g=new T.PlaneGeometry(cycle?3:2,1.3,18,10).rotateX(-Math.PI/2),p=g.attributes.position,rgba=[]
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i)
   const pad=cycle?.57*Math.exp(-2*x*x-24*z*z)+.33*Math.exp(-75*(Math.abs(x)-.525)**2-120*z*z):.74*Math.exp(-5*x*x-18*z*z)
   rgba.push(.003,.005,.009,pad)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  const shade=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  shade.position.y=.016;root.add(shade)
  return root
 }
 return {joint,rod,loft,ring,oval,finish}
}

function bicycle({joint,rod,oval,ring}){
 const frame=0x405964,rim=0x47535d
 joint()
 for(const s of [-1,1]){
  const front=[-.525,.342,s*.039],back=[.525,.342,s*.055]
  rod(frame,front,[-.421,.735,0],.014,.021)
  rod(frame,back,[.01,.313,0],.013)
  rod(frame,back,[.134,.785,0],.011)
 }
 rod(frame,[.01,.313,0],[.164,.861,0],.024)
 rod(frame,[.01,.313,0],[-.421,.718,0],.036,.027)
 rod(frame,[.134,.785,0],[-.403,.802,0],.02,.024)
 rod(frame,[-.427,.702,0],[-.387,.888,0],.028)
 rod(ink,[.164,.861,0],[.183,.924,0],.016)
 oval(ink,.16,.918,0,.131,.025,.076,.027)
 rod(ink,[-.387,.888,0],[-.367,.984,0],.019)
 rod(ink,[-.367,.984,0],[-.502,1.008,0],.017)
 rod(ink,[-.502,1.008,-.301],[-.502,1.008,.301],.015)
 for(const s of [-1,1]){
  rod(rubber,[-.502,1.008,s*.193],[-.502,1.008,s*.307],.022)
  rod(silver,[-.51,1.005,s*.194],[-.555,.982,s*.281],.006)
 }
 oval(0xd3261a,.213,.873,0,.019,.027,.039)
 rod(ink,[-.484,.956,0],[-.484,1.008,0],.014)
 oval(0xfaf0c6,-.484,.956,0,.018,.021,.025)
 ring(ink,.01,.313,.067,.079,.011,24)
 ring(silver,.525,.342,.067,.039,.008,18)
 rod(ink,[.525,.382,.067],[.01,.392,.067],.005)
 rod(ink,[.525,.302,.067],[.01,.234,.067],.005)
 const wheels=[-1,1].map(s=>{
  const hub=joint()
  ring(rubber,0,0,0,.321,.021,44)
  ring(rim,0,0,0,.292,.012,44)
  ring(silver,0,0,0,.307,.003,44)
  rod(rim,[0,0,-.061],[0,0,.061],.027)
  ring(silver,0,0,-.044,.076,.006,18)
  for(let i=0;i<18;i++){
   const a=i/18*tau
   rod(0x5b6369,[0,0,i%2?.025:-.025],[.291*Math.cos(a),.291*Math.sin(a),0],.002,.002,4)
  }
  return hub
 })
 const crank=joint()
 for(const s of [-1,1]){
  rod(rim,[0,0,s*.081],[s*.17,0,s*.081],.013)
  rod(ink,[s*.17,0,s*.079],[s*.17,0,s*.157],.016)
 }
 return (d,phase)=>{
  wheels.forEach((m,i)=>{
   m.position.set(i?.525:-.525,.342,0)
   m.rotation.z=d/.342
  })
  crank.position.set(.01,.313,0)
  crank.rotation.z=phase
 }
}

function subject(cycle,coat){
 const r=rig(cycle?'Crossing cyclist':'Crossing pedestrian')
 const {joint,loft,rod,oval}=r,roll=cycle?bicycle(r):null
 const skin=cycle?0xaf704d:0x956041,hair=0x291e1a
 const jacket=coat??(cycle?0x128191:0x856445),trim=cycle?0x0d525e:0x56493a
 const torso=joint()
 oval(cycle?ink:denim,0,.029,0,.123,.123,.168)
 loft(jacket,[[-.024,0,0],[-.019,.138,.179],[.045,.139,.18],[.102,.122,.167],[.24,.123,.155],[.369,.142,.197,-.012],[.483,.117,.222],[.522,.089,.177],[.57,.076,.092],[.576,0,0]],14)
 loft(trim,[[.529,.103,.119],[.598,.096,.102],[.606,0,0]])
 rod(skin,[0,.562,0],[-.026,.701,0],.072,.061)
 if(cycle){
  loft(0x92bcb5,[[.352,.143,.198,-.013],[.391,.143,.205,-.013]])
 }else{
  oval(trim,.09,.516,0,.093,.092,.177)
  oval(ink,.171,.282,0,.095,.23,.153,-.016)
  oval(0x283745,.232,.237,0,.063,.149,.134)
  for(const s of [-1,1]){
   rod(ink,[.173,.413,s*.078],[.022,.523,s*.154],.03)
   rod(ink,[.022,.523,s*.154],[-.121,.454,s*.107],.029)
   rod(ink,[-.12,.46,s*.107],[-.143,.35,s*.082],.026)
   rod(ink,[-.143,.35,s*.082],[-.103,.288,s*.129],.024)
   rod(ink,[-.103,.288,s*.129],[.12,.166,s*.156],.025)
  }
 }
 const head=joint()
 loft(skin,[[-.117,.012,.014,-.055],[-.104,.061,.049,-.037],[-.054,.088,.071,-.014],[.017,.1,.079],[.096,.082,.069],[.119,0,0]])
 oval(skin,-.097,-.026,0,.018,.029,.015,-.12)
 oval(hair,.011,.05,0,.109,.093,.089,-.19)
 oval(hair,.078,.008,0,.038,.077,.071)
 for(const s of [-1,1]){
  oval(skin,.017,-.017,.077*s,.017,.029,.01)
  oval(ink,-.086,.002,s*.041,.006,.005,.009)
 }
 if(cycle){
  oval(ink,-.089,.001,0,.029,.028,.083)
  oval(0xb7bdbe,.012,.093,0,.154,.072,.113)
  for(const s of [-1,1]){
   rod(ink,[.042,.105,s*.086],[-.045,-.108,s*.053],.008)
   oval(ink,.002,.112,s*.093,.087,.015,.013,.047)
  }
 }
 const limbs=[-1,1].map(s=>{
  const upper=joint()
  loft(cycle?ink:denim,[[.066,0,0],[.023,.098,.091],[-.094,.104,.09],[-.268,.079,.074],[-.393,.066,.059],[-.447,.05,.05],[-.474,0,0]])
  if(cycle)loft(skin,[[-.297,.078,.072],[-.412,.067,.063],[-.451,.054,.054],[-.479,0,0]])
  const lower=joint()
  loft(cycle?skin:denim,[[.049,0,0],[.009,.063,.06],[-.113,.069,.059,.011],[-.274,.046,.039],[-.414,.043,.039],[-.432,0,0]])
  if(cycle)loft(sole,[[-.271,.047,.044],[-.404,.045,.043]])
  const foot=joint()
  loft(ink,[[-.074,.136,.054,-.057],[-.033,.135,.054,-.059],[.008,.076,.052,-.014],[.024,.052,.043],[.028,0,0]])
  loft(sole,[[-.093,0,0],[-.092,.137,.054,-.057],[-.069,.138,.055,-.057]])
  const arm=joint()
  loft(jacket,[[.065,0,0],[.052,.049,.043],[.021,.073,.064],[-.056,.082,.073],[-.192,.063,.062],[-.31,.054,.053],[-.346,0,0]])
  if(cycle)loft(skin,[[-.185,.065,.064],[-.307,.056,.055],[-.342,0,0]])
  const forearm=joint()
  loft(cycle?skin:jacket,[[.04,0,0],[.013,.051,.054],[-.063,.055,.051],[-.182,.041,.039],[-.241,.035,.034],[-.247,0,0]])
  oval(cycle?ink:skin,0,-.286,0,.042,.071,.032)
  oval(skin,-.025,-.267,.022*s,.017,.035,.015)
  return {s,upper,lower,foot,arm,forearm}
 })
 const root=r.finish(cycle)
 // Solve the knee or elbow angle in the plane of travel. The stance foot
 // stays fixed on the road and each cycling ankle tracks its own crank.
 function chain(a,b,x,y,z,tx,ty,len1,len2,bend){
  const dx=tx-x,dy=ty-y,d=Math.hypot(dx,dy)
  const angle=Math.atan2(dx,-dy)+bend*Math.acos(clamp((len1*len1+d*d-len2*len2)/(2*len1*d),-1,1))
  a.position.set(x,y,z);a.rotation.z=angle
  b.position.set(x+len1*Math.sin(angle),y-len1*Math.cos(angle),z)
  b.rotation.z=Math.atan2(tx-b.position.x,b.position.y-ty)
 }
 root.userData.move=(t,d=t*(cycle?4.7:1.35))=>{
  const phase=d*tau/(cycle?4.3:1.312),lean=cycle?.676:.049
  const px=cycle?.17:0,py=cycle?.994+.006*Math.sin(2*phase):.906-.028*Math.cos(2*(phase-.192))
  torso.position.set(px,py,0)
  torso.rotation.z=lean
  head.position.set(px-.687*Math.sin(lean)-.034,py+.696*Math.cos(lean),0)
  head.rotation.set(0,.09*Math.sin(t*1.76),cycle?.168:.042)
  if(cycle)roll(d,phase)
  for(const {s,upper,lower,foot,arm,forearm} of limbs){
   const f=phase/tau+(s===1?0:.5),p=f-Math.floor(f)
   const recovery=clamp((p-.552)/.448,0,1),lift=Math.sin(Math.PI*recovery)
   const x=cycle?.103+s*.17*Math.cos(phase):1.312*(p-.276-smoothstep(recovery,0,1))
   const y=cycle?.419+s*.17*Math.sin(phase):.093+.125*lift
   const z=s*(cycle?.119:.095)
   chain(upper,lower,px,py,z,x,y,.428,.415,-1)
   foot.position.set(x,y,z)
   foot.rotation.z=cycle?-.038+.068*s*Math.sin(phase):.266*lift*Math.cos(recovery*Math.PI)
   const sx=px-.483*Math.sin(lean),sy=py+.483*Math.cos(lean),sz=s*(cycle?.221:.216)
   if(cycle)chain(arm,forearm,sx,sy,sz,-.502,1.008,.309,.287,1)
   else{
    const swing=.386*Math.cos((p-.025)*tau)
    arm.position.set(sx,sy,sz);arm.rotation.z=.139+swing
    forearm.position.set(sx+.31*Math.sin(arm.rotation.z),sy-.31*Math.cos(arm.rotation.z),sz)
    forearm.rotation.z=swing-.199
   }
  }
 }
 root.userData.move(0)
 return root
}

export function makePedestrian(coat){return subject(false,coat)}
export function makeCyclist(){return subject(true)}
