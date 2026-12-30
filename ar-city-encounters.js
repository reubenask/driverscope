// Road subjects use local metres with -Z ahead and Y=0 at the tyres or hooves.
// All motion is a pure function of the replay clock and distance travelled.
import * as T from 'three'

const V=(x,y,z)=>new T.Vector3(x,y,z),tau=Math.PI*2
const {lerp,clamp,smoothstep}=T.MathUtils
// Merge small coloured surfaces into a single draw per material.
class Batch{
 constructor(){this.xyz=[];this.rgb=[];this.index=[]}
 patch(nx,ny,c,fn){
  const first=this.xyz.length/3,colour=typeof c==='function'?null:new T.Color(c)
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny,col=colour||new T.Color(c(u,v))
   this.xyz.push(...fn(u,v));this.rgb.push(col.r,col.g,col.b)
   if(i*j){
    const d=first+j*(nx+1)+i,a=d-nx-1
    this.index.push(a-1,a,d,d,d-1,a-1)
   }
  }
 }
 box(c,x,y,z,w,h,d){
  const a=[x-w/2,y-h/2,z-d/2],s=[w,h,d]
  for(let k=0;k<3;k++)for(const n of [0,1]){
   const vertex=(u,v)=>a.map((p,i)=>p+s[i]*[n,u,v][(i+3-k)%3])
   const colour=typeof c==='function'?(u,v)=>c([n,u,v][(4-k)%3]):c
   this.patch(1,1,colour,vertex)
  }
 }
 oval(c,x,y,z,w,h,d,rx=0,rz=0){
  const rot=new T.Euler(rx,0,rz)
  this.patch(14,9,c,(u,v)=>{
   const a=tau*u,b=Math.PI*(v-.5)
   const p=V(w*Math.cos(a)*Math.cos(b),h*Math.sin(b),d*Math.sin(a)*Math.cos(b)).applyEuler(rot)
   return [x+p.x,y+p.y,z+p.z]
  })
 }
 rod(c,A,B,r,r2=r,n=8){
  const start=V(...A),end=V(...B),axis=end.clone().sub(start).normalize()
  const t=V(1,0,0)
  if(Math.abs(axis.x)>.95)t.set(0,0,1)
  t.cross(axis).normalize()
  const b=axis.clone().cross(t)
  this.patch(n,1,c,(u,v)=>{
   const radius=v?r2:r
   return (v?end:start).clone().addScaledVector(t,radius*Math.cos(tau*u)).addScaledVector(b,radius*Math.sin(tau*u)).toArray()
  })
 }
 mesh(parent,options={}){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
  geo.setIndex(this.index);geo.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.48,metalness:.12,vertexColors:true,...options})
  const m=new T.Mesh(geo,mat)
  parent.add(m);return m
 }
}

function shade(parent,w,d,vehicle=false){
 const g=new T.PlaneGeometry(w,d,20,40)
 g.rotateX(-Math.PI/2)
 const p=g.attributes.position,rgba=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)/w,z=p.getZ(i)/d
  // Dense beneath the axles, falling away just beyond the wheel contacts.
  const shadow=vehicle?Math.exp(-103*(x**4+z**4)):Math.exp(-16*(x*x+z*z))
  rgba.push(.004,.006,.009,.93*shadow)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 const m=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 m.position.y=.018;parent.add(m);return m
}

function tyres(parent){
 const wheels=[],rubber=new Batch(),rim=0x576473,ss=0xa7aeb1
 // Cross section through sidewall and recessed wheel rim.
 const profile=[[0,-.12],[.32,-.12],[.385,-.09],[.389,.075],[.35,.124],[.285,.132],[.269,.127],[.25,.126],[.22,.076],[0,.076]]
 const shades=[0x0b0c0e,0x101112,0x17191a,0x111214,0x17191b,0x101114,ss,rim,0x242a2d,0x0f1011]
 rubber.patch(32,profile.length-1,(_,v)=>shades[Math.round(v*(profile.length-1))],(u,v)=>{
  const [r,x]=profile[Math.round(v*(profile.length-1))]
  return [x,r*Math.sin(tau*u),r*Math.cos(tau*u)]
 })
 rubber.oval(rim,.091,0,0,.048,.101,.101)
 rubber.oval(ss,.129,0,0,.016,.045,.045)
 for(let i=0;i<8;i++){
  const a=tau*i/8
  const p=r=>[.102,r*Math.sin(a),r*Math.cos(a)]
  rubber.rod(ss,p(.063),p(.232),.023,.018)
 }
 const first=rubber.mesh(parent,{roughness:.67,metalness:.09,envMapIntensity:.22})
 for(const s of [-1,1])for(const z of [-2.04,1.76]){
  const m=wheels.length?first.clone():first
  if(wheels.length)parent.add(m)
  m.position.set(s*(z<0?.837:.946),.389,z)
  wheels.push(m)
 }
 const flip=new T.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI),right=V(1,0,0)
 return d=>wheels.forEach(m=>{
  m.quaternion.setFromAxisAngle(right,-d/.389)
  if(m.position.x<0)m.quaternion.multiply(flip)
 })
}

// A plain fictional rescue livery using geometric strokes for distance legibility.
function livery(b,s){
 const marine=0x003665,white=0xcad3d6,x=1.135*s
 // [X,Y] stroke end points in a ten-unit cell, bottom left to top right.
 const glyph={
  A:'005959902474',M:'0009095454999990',B:'0009097979949404048484808000',
  U:'090000909099',L:'09000090',N:'000909909099',C:'990909000090',E:'9909090000900484'
 }
 for(const [i,letter] of [...'AMBULANCE'].entries()){
  const z=1.43-s*(i-4.34)*.291
  const line=glyph[letter]
  for(let k=0;k+3<line.length;k+=4){
   const point=j=>[x,1.963+Number(line[k+j+1])*.035,z-s*Number(line[k+j])*.022]
   b.rod(marine,point(0),point(2),.023)
  }
 }
 // Six-point ambulance star with white staff.
 for(let i=0;i<3;i++){
  const a=Math.PI*i/3
  b.patch(1,1,marine,(u,v)=>[x,1.585+(u-.5)*.535*Math.cos(a)-(v-.5)*.154*Math.sin(a),.011+(u-.5)*.535*Math.sin(a)+(v-.5)*.154*Math.cos(a)])
 }
 b.rod(white,[x*1.003,1.39,.011],[x*1.003,1.785,.011],.014)
 for(let i=0;i<12;i++){
  const pt=j=>[x*1.006,1.447+j*.025,.011+.042*Math.sin(j*Math.PI/3)]
  b.rod(white,pt(i),pt(i+1),.01)
 }
}

export function makeAmbulance(){
 const root=new T.Group()
 root.name='Crossing ambulance'
 const b=new Batch(),glass=new Batch(),lights=[new Batch(),new Batch()],lit=new Batch()
 const white=0xb3b9bb,red=0xb31e12,graphite=0x15191e,tint=0x173047,chrome=0x949ca1
 b.box(graphite,0,.4,.01,1.74,.34,5.97)
 // Raised box with recessed front transition and wraparound valance.
 b.box(height=>height?0xc1c7cb:0x9ba5ab,0,1.794,1.333,2.246,1.841,3.535)
 b.box(0x919ca3,0,2.737,1.333,2.219,.053,3.49)
 b.box(white,0,2.781,.675,1.32,.132,1.32)
 b.box(graphite,0,.315,2.966,2.143,.142,.4)
 b.box(red,0,1.152,1.324,2.255,.281,3.566)
 // Front cab with sloped bonnet and windscreen, rounded shoulders.
 const decks=[[-3.123,.733,.989],[-3.06,.899,1.121],[-2.81,.942,1.27],[-2.273,.961,1.399],[-1.535,.942,2.287],[-1.388,.951,2.349],[-.64,.976,2.36],[-.406,1.01,2.418]]
 for(let j=1;j<decks.length;j++){
  const windshield=j===4
  const surface=(u,v)=>{
   const [z,w,h]=decks[j-1+v],a=u*2-1
   return [a*(w-.094),h+.037*(1-a*a),z]
  }
  ;(windshield?glass:b).patch(10,1,windshield?tint:white,surface)
  for(const s of [-1,1]){
   b.patch(1,1,white,(u,v)=>{
    const [z,w,h]=decks[j-1+v]
    return [s*(w-.094*u),h-.178*(1-u),z]
   })
   b.patch(1,1,white,(u,v)=>{
    const [z,w,h]=decks[j-1+v]
    return [s*w,lerp(.884,h-.178,u),z]
   })
  }
 }
 const skirt=(s,z1,z2,x,axle)=>{
  b.patch(52,1,(u,v)=>v?0xa9b1b5:0x78838b,(u,v)=>{
   const z=lerp(z1,z2,u),d=Math.abs(z-axle)
   return [s*x,v?.911:d<.47?.388+Math.sqrt(.47*.47-d*d):.295,z]
  })
  b.patch(24,1,graphite,(u,v)=>[s*(x+.004),.388+(.468+.042*v)*Math.sin(Math.PI*u),axle+(.468+.042*v)*Math.cos(Math.PI*u)])
  b.patch(24,1,0x090c0e,(u,v)=>[s*(x-.262),.388+v*.48*Math.sin(Math.PI*u),axle+.48*Math.cos(Math.PI*u)])
 }
 for(const s of [-1,1]){
  skirt(s,-3.04,-.42,.97,-2.04)
  skirt(s,-.42,3.093,1.122,1.76)
  // Windows, side mirrors and seals.
  const window=(u,v,offset)=>[s*(.979-.013*v+offset),1.31+v*.85,lerp(-2.212+.69*v,-.659,u)]
  b.patch(1,1,graphite,(u,v)=>window(u,v,.003))
  glass.patch(1,1,tint,(u,v)=>window(.039+.912*u,.045+.913*v,.007))
  b.box(red,s*.988,1.152,-1.329,.029,.28,1.79)
  b.box(graphite,s*.986,1.217,-.81,.047,.05,.197)
  b.rod(graphite,[s*.93,1.379,-2.031],[s*1.162,1.454,-1.877],.037)
  b.oval(graphite,s*1.162,1.586,-1.882,.108,.174,.071)
  b.box(graphite,s*.949,.32,-1.007,.139,.108,.868)
  // Seams, lockers and reflective stripes on the box.
  b.box(0xbbc5c6,s*1.125,2.531,1.32,.018,.091,3.5)
  b.box(red,s*1.133,2.479,1.32,.013,.055,3.5)
  b.box(0x003868,s*1.126,.942,1.32,.015,.068,3.49)
  b.box(0x78848c,s*1.127,1.561,-.414,.021,2.289,.032)
  b.box(0x78848c,s*1.127,1.561,3.064,.021,2.289,.032)
  b.box(0x57616c,s*.982,.906,-1.296,.013,.044,1.712)
  b.box(0x505c65,s*.989,.676,-.632,.011,.605,.013)
  for(const z of [-.346,.435,1.183,2.352,3.011]){
   b.box(0x495159,s*1.129,.649,z,.01,.552,.016)
   b.box(graphite,s*1.132,.737,z+.069,.013,.07,.113)
  }
  for(const z of [-.199,2.853]){
   b.box(graphite,s*1.132,2.619,z,.024,.143,.362)
   lights[Number(z>0)].box(0xffffff,s*1.152,2.619,z,.029,.105,.306)
  }
  b.box(graphite,s*.573,1.569,3.108,.981,1.704,.032)
  b.box(white,s*.573,1.569,3.137,.942,1.679,.041)
  glass.box(tint,s*.567,1.957,3.172,.721,.551,.026)
  b.box(red,s*.573,1.152,3.172,.942,.28,.021)
  lit.box(0xdd0a00,s*1.045,.675,3.118,.114,.392,.052)
  // Twinned headlamp units and light bar.
  lit.box(0xfff6df,s*.692,.958,-3.129,.337,.118,.043)
  lights[Number(s>0)].box(0xffffff,s*.41,2.475,-1.145,.753,.122,.231)
  lights[Number(s<0)].box(0xffffff,s*.314,.87,-3.169,.151,.078,.042)
  lights[Number(s>0)].box(0xffffff,s*.711,2.615,3.108,.395,.101,.038)
  livery(b,s)
 }
 b.box(white,0,.732,-3.051,1.85,.669,.139)
 b.box(graphite,0,.421,-3.072,1.875,.2,.202)
 b.box(graphite,0,.872,-3.128,1.038,.39,.032)
 for(let k=0;k<4;k++)b.box(chrome,0,.72+.091*k,-3.152,.95,.012,.014)
 b.box(white,0,.535,-3.187,.529,.117,.017)
 b.box(graphite,0,2.388,-1.143,1.642,.065,.258)
 b.mesh(root,{roughness:.43,metalness:.12,envMapIntensity:.33}).castShadow=true
 glass.mesh(root,{roughness:.15,metalness:.44})
 const beams=lights.map((f,i)=>f.mesh(root,{color:i?0x0d51ce:0x155edf,emissive:i?0x007dff:0x0071ff,roughness:.18}).material)
 lit.mesh(root,{emissive:0x99978c,emissiveIntensity:.3})
 const roll=tyres(root)
 shade(root,4.4,11.3,true)
 root.userData.move=(t,d=t*9)=>{
  roll(d)
  const pulse=.5+.5*Math.sin(t*tau*1.55)
  beams[0].emissiveIntensity=.08+3.1*pulse
  beams[1].emissiveIntensity=.08+3.1*(1-pulse)
 }
 root.userData.move(0)
 return root
}

// Graceful roe deer. Two pairs of articulated legs use a planted interval,
// then a raised recovery phase. The hocks and carpi bend in opposite directions.
export function makeDeer(){
 const root=new T.Group(),body=new T.Group(),b=new Batch(),neck=new Batch()
 root.name='Crossing doe'
 root.add(body)
 const coat=0x754125,warm=0x8c512c,ivory=0xd2b688,umber=0x512d1b,ink=0x190f0a
 // Tapered cross sections from the chest to the white rump.
 const ribs=[[-.574,.841,.041,.09],[-.512,.82,.133,.188],[-.421,.822,.168,.233],[-.228,.819,.179,.221],[.058,.825,.19,.207],[.242,.856,.157,.18],[.408,.885,.177,.212],[.568,.881,.143,.174],[.645,.869,.034,.093]]
 b.patch(20,ribs.length-1,(u,v)=>{
  const y=Math.sin(tau*u)
  return y<-.63?ivory:v>.95?0xc5946d:y>.88?0x542a18:y>.4?0x71391e:0x814824
 },(u,v)=>{
  const [z,y,w,h]=ribs[Math.round(v*(ribs.length-1))]
  return [w*Math.cos(tau*u),y+h*Math.sin(tau*u),z]
 })
 b.oval(ivory,0,.898,.577,.116,.134,.072,-.13)
 b.oval(umber,0,.977,.65,.056,.117,.045,-.8)
 b.oval(ivory,0,.971,.666,.045,.086,.041,-.82)
 for(const s of [-1,1]){
  b.oval(warm,s*.111,.809,.412,.101,.208,.151,.22)
  b.oval(coat,s*.112,.806,-.41,.077,.19,.124,.28)
 }
 b.mesh(body,{roughness:.89,metalness:0}).castShadow=true
 // Neck pivot relative to shoulder. Fine details keep eyes and ears
 // distinct from the muzzle even in a three-quarter view.
 neck.oval(coat,0,.177,-.138,.118,.332,.125,-.575)
 neck.oval(0xac784d,0,.176,-.229,.077,.236,.057,-.586)
 neck.oval(warm,0,.361,-.295,.111,.137,.151,.37)
 neck.oval(0x743e20,0,.302,-.427,.075,.082,.135,-.477)
 neck.oval(ivory,0,.246,-.423,.066,.044,.108,-.381)
 neck.oval(ink,0,.249,-.535,.058,.048,.045,-.4)
 for(const s of [-1,1]){
  neck.oval(0x73402b,s*.109,.503,-.236,.05,.151,.046,.314,-s*.596)
  neck.oval(0xe4b894,s*.112,.51,-.253,.034,.121,.032,.314,-s*.596)
  neck.oval(ivory,s*.093,.346,-.36,.018,.036,.034,-.4)
  neck.oval(0x1e1612,s*.102,.358,-.363,.017,.024,.022)
  neck.oval(0xe2cbae,s*.115,.363,-.372,.004,.005,.006)
 }
 const head=neck.mesh(body,{roughness:.84,metalness:0})
 head.position.set(0,.874,-.402)
 const limbs=[]
 for(const front of [true,false])for(const s of [-1,1]){
  const segments=[]
  for(let i=0;i<3;i++){
   const part=new Batch()
   const r=[front?.086:.108,.043,.026,.022]
   const fur=[coat,warm,0x87542d][i]
   part.rod(fur,[0,0,0],[0,-1,0],r[i],r[i+1],10)
   part.oval(fur,0,-.96,0,r[i+1]*1.18,.134,r[i+1]*1.18)
   if(i===2)part.oval(ink,0,-1,-.013,.028,.113,.051)
   segments.push(part.mesh(root,{roughness:.92,metalness:0,color:s<0?0xffffff:0xb4a8a1}))
  }
  limbs.push({front,s,segments})
 }
 const contact=shade(root,2.1,3.95)
 root.userData.move=(t,d=t*5.45)=>{
  const stride=2.74,cycle=d/stride
  const bounce=.049*Math.sin(cycle*tau-.3)
  body.position.y=bounce
  body.rotation.x=.066*Math.cos(cycle*tau+.4)
  head.rotation.x=.081*Math.cos(cycle*tau+.94)
  head.rotation.y=.076*Math.sin(d*.389)
  for(const {front,s,segments} of limbs){
   const f=front?-1:1
   const z=f*.411
   const a=cycle+(front?.44:0)+s*.077,p=a-Math.floor(a)
   const stance=.304,recovery=clamp((p-stance)/(1-stance),0,1)
   const lift=Math.sin(recovery*Math.PI)
   const toeZ=z+stride*(p-.5*stance-smoothstep(recovery,0,1))
   const toeY=.047+.268*lift*lift
   const topY=.808+bounce-z*body.rotation.x
   const strideZ=toeZ-z
   const joints=[[topY,z],[lerp(topY,toeY,.325),z+.335*strideZ-f*(.094+lift*.098)],
    [lerp(topY,toeY,.64),toeZ-.264*strideZ+f*(.041+lift*.094)],[toeY,toeZ]]
   for(let i=0;i<3;i++){
    const [y0,z0]=joints[i],[y1,z1]=joints[i+1],mesh=segments[i]
    mesh.position.set(s*(front?.105:.124),y0,z0)
    mesh.scale.y=Math.hypot(y0-y1,z0-z1)
    mesh.rotation.x=Math.atan2(z0-z1,y0-y1)
   }
  }
  contact.material.opacity=.89-bounce
 }
 root.userData.move(0)
 return root
}
