// A red-and-white sheepdog. Local +Y is up, -X is forward. Each step is
// indexed by metres travelled, so seeking to a frame also restores the paws.
import * as T from 'three'

const tau=2*Math.PI, {sin,cos,hypot}=Math
const {lerp,clamp,smoothstep}=T.MathUtils
const russet=0x99512e,ochre=0xc1834e,red=0x773b22,sable=0x482d24,cream=0xf1e3cc,flax=0xe0c091
const nose=0x201c1a,dark=0x281813,eye=0x462e19,teal=0x087d82

function coatMesh(){
 const verts=[],colors=[],indices=[],joints=[],weights=[],bones=[]
 const colour=new T.Color()
 function bone(){
  const b=new T.Bone()
  bones.push(b)
  return b
 }
 // No duplicated seam vertices: diffuse light wraps all the way around.
 function rings(n,rows,point,tint){
  const first=verts.length/3
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
   const a=tau*i/n,y=cos(a),z=sin(a)
   const pos=point(j,y,z)
   verts.push(...pos)
   colour.set(typeof tint==='function'?tint(j,y,z):tint)
   const k=1+.075*sin(i*35.2+j*13.4)
   colors.push(colour.r*k,colour.g*k,colour.b*k)
   joints.push(bones.length-1,0,0,0);weights.push(1,0,0,0)
   if(j===0)continue
   const x=first+(j-1)*n+i,b=first+(j-1)*n+(i+1)%n
   indices.push(x,b,b+n,x,b+n,x+n)
  }
 }
 // Along the spine or a limb. Each station is [length, offset, depth,
 // half-height, half-width]. Limb lengths run down the local negative Y axis.
 function loft(tint,rows,leg=false,n=16){
  rings(n,rows.length,(j,v,w)=>{
   const [x,y,z,h,d]=rows[j]
   return leg?[y+h*v,-x,z+d*w]:[x,y+h*v,z+d*w]
  },tint)
 }
 function oval(tint,x,y,z,w,h,d,r=0,n=12){
  const c=cos(r),s=sin(r)
  rings(n,9,(j,v,u)=>{
   const a=Math.PI*(j/8-.5),X=w*sin(a),Y=h*cos(a)*v
   return [x+c*X-s*Y,y+c*Y+s*X,z+d*cos(a)*u]
  },tint)
 }
 function bind(root){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  g.setIndex(indices);g.computeVertexNormals()
  const m=new T.SkinnedMesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.89,envMapIntensity:.35}))
  m.name='Sable coat and articulated trot'
  root.add(m);m.add(...bones);m.bind(new T.Skeleton(bones))
  m.boundingSphere=new T.Sphere(new T.Vector3(0,.41,0),1.01)
  m.castShadow=true
 }
 return {bone,loft,oval,bind}
}

function face({bone,oval,loft}){
 const head=bone()
 // Skull, bridge of the nose and muzzle. The origin is at the jaw hinge.
 loft((j,y)=>j<4?y<.15?cream:red:y<-.52?flax:y>.65?red:russet,[
  [-.193,-.025,0,.006,.008],[-.181,-.024,0,.028,.034],[-.143,-.019,0,.035,.045],
  [-.106,-.009,0,.043,.052],[-.084,.005,0,.061,.067],[-.066,.012,0,.079,.077],
  [-.032,.014,0,.09,.09],[.006,.015,0,.089,.092],[.047,.015,0,.079,.077],
  [.085,.009,0,.054,.052],[.106,.005,0,.004,.004]],false,22)
 oval(nose,-.184,-.011,0,.025,.019,.032,-.18)
 oval(0x5e4d44,-.194,-.001,0,.012,.006,.018)
 oval(dark,-.113,-.054,0,.063,.016,.042,.08)
 oval(cream,-.106,-.069,0,.062,.015,.037,.06)
 oval(0xa25351,-.115,-.069,0,.019,.016,.026)
 oval(cream,-.065,.078,0,.057,.007,.015,.43)
 for(const s of [-1,1]){
  oval(sable,-.054,.031,.067*s,.045,.025,.013,-.1)
  oval(dark,-.071,.028,.076*s,.015,.011,.007,.21)
  oval(eye,-.075,.026,.079*s,.010,.008,.005)
  oval(nose,-.078,.026,.081*s,.006,.007,.004)
  oval(0xfff3d9,-.08,.029,.085*s,.0018,.0018,.0015)
  oval(ochre,-.065,.05,.074*s,.023,.007,.009,-.15)
  oval(cream,-.127,-.034,.03*s,.051,.022,.019,.05)
  // Half-pricked triangular ears with a soft forward fold.
  loft((j,y)=>j>3?sable:y<-.42?red:russet,[
   [-.037,.066,.059*s,.013,.013],[-.021,.096,.071*s,.043,.035],
   [.005,.102,.076*s,.061,.041],[.031,.109,.078*s,.066,.037],
   [.054,.118,.089*s,.053,.027],[.064,.148,.098*s,.019,.011],
   [.067,.161,.102*s,.002,.001]])
  oval(0x794136,-.012,.107,.079*s,.017,.041,.026,-.35)
  oval(sable,-.026,.117,.089*s,.029,.017,.024,.72)
  oval(russet,.014,-.011,.065*s,.055,.036,.028,.14)
 }
 return head
}

function limb({bone,oval,loft},front,side){
 const upper=bone()
 loft((j,x)=>x>.75?red:j>3?ochre:russet,[
  [-.101,0,0,.004,.004],[-.085,0,0,.042,.024],[-.052,.001,0,.072,.044],[.015,0,0,front?.074:.1,.063],
  [.083,-.003,0,front?.054:.082,.053],[.157,.002,0,.048,.045],
  [.204,0,0,.037,.035],[.239,0,0,.003,.004]],true)
 const lower=bone()
 loft((j,x)=>j>3?j>4?cream:flax:x>.4?russet:ochre,[
  [-.034,0,0,.005,.005],[0,0,0,.04,.034],[.053,-.002,0,front?.032:.043,.03],
  [.103,.004,0,.027,.024],[.151,.002,0,.02,.018],[.191,0,0,.025,.023],[.212,0,0,.004,.004]],true)
 const ankle=bone()
 loft(cream,[[-.019,0,0,.004,.003],[0,0,0,.023,.022],[.044,0,0,.018,.017],
  [.086,-.002,0,.017,.016],[.115,0,0,.021,.018],[.125,0,0,.005,.003]],true)
 const paw=bone()
 oval(cream,-.006,.028,0,.041,.027,.029,.22)
 for(const z of [-.018,0,.018])oval(flax,-.032,.016,z,.022,.016,.014)
 return {front,side,upper,lower,ankle,paw}
}

function step(leg,cycle,bounce,pitch){
 const {front,side,upper,lower,ankle,paw}=leg
 // Diagonal paws touch together. During stance local X increases exactly
 // as world X decreases. The return arc eases both ends of a stride.
 const p=cycle+(front=== (side>0)?0:.5),phase=p-Math.floor(p)
 const stance=.36,swing=clamp((phase-stance)/(1-stance),0,1)
 const lift=sin(swing*Math.PI)**2
 const dx=1.18*(phase-stance/2-smoothstep(swing,0,1))
 const baseX=front?-.224:.224,x=baseX+.10*dx,z=side*(front?.076:.088)
 const y=(front?.459:.469)+bounce+x*pitch
 const px=baseX+dx+(front?-.024:-.053),py=.029+lift*(front?.136:.111)
 const roll=(front?.17:.51)-dx*1.15+lift*(front?-.86:.05)
 const wx=px+.115*sin(roll),wy=py+.115*cos(roll)
 // Two-link elbow / stifle solution. The hock and wrist have their own
 // rotation and the paw stays flat while it bears weight.
 const reach=hypot(wx-x,wy-y),a=.212,b=.191
 const hip=Math.atan2(wx-x,y-wy)+(front?1:-1)*Math.acos(clamp((a*a+reach*reach-b*b)/(2*a*reach),-1,1))
 const kx=x+a*sin(hip),ky=y-a*cos(hip)
 upper.position.set(x,y,z);upper.rotation.z=hip
 lower.position.set(kx,ky,z);lower.rotation.z=Math.atan2(wx-kx,ky-wy)
 lower.scale.y=hypot(wx-kx,ky-wy)/b
 ankle.position.set(wx,wy,z);ankle.rotation.z=-roll
 paw.position.set(px,py-.029,z);paw.rotation.z=lift*(.38-swing*.6)
}

export function makeDog(){
 const root=new T.Group(),r=coatMesh(),{bone,loft,oval}=r
 root.name='Crossing sheepdog'
 const trunk=bone()
 loft((j,y,z)=>j<4&&y<.54?cream:y<-.62?flax:y>.73||j>6&&y>.33?sable:y>.32+.09*z?red:russet,[
  [-.349,.472,0,.012,.013],[-.324,.458,0,.078,.068],[-.289,.46,0,.126,.099],
  [-.235,.458,0,.146,.114],[-.149,.456,0,.14,.12],[-.056,.462,0,.125,.11],
  [.048,.475,0,.103,.089],[.131,.486,0,.091,.081],[.201,.481,0,.112,.102],
  [.256,.474,0,.11,.099],[.312,.473,0,.084,.084],[.344,.498,0,.032,.027],
  [.348,.501,0,.002,.001]],false,24)
 oval(cream,-.292,.513,0,.105,.183,.105,.62,18)
 oval((j,y)=>y<.3?cream:ochre,-.333,.575,0,.091,.168,.093,.82,18)
 oval(teal,-.366,.614,0,.103,.015,.102,.73,22)
 oval(0xdcaa48,-.423,.53,.003,.018,.022,.013)
 const head=face(r)
 const tail=bone()
 loft((j,y)=>j>=7?cream:y<-.42?flax:y>.68?red:ochre,[
  [0,0,0,.02,.026],[.047,.012,0,.033,.031],[.102,.015,0,.037,.033],
  [.157,.006,0,.048,.036],[.226,-.016,0,.056,.043],[.292,-.043,0,.057,.04],
  [.351,-.061,0,.047,.032],[.393,-.064,0,.04,.026],[.442,-.054,0,.03,.02],
  [.486,-.033,0,.014,.01],[.503,-.015,0,.001,.001]])
 const limbs=[limb(r,true,-1),limb(r,true,1),limb(r,false,1),limb(r,false,-1)]
 r.bind(root)
 const patch=new T.PlaneGeometry(1.7,.74,24,12).rotateX(-Math.PI/2),p=patch.attributes.position,rgba=[]
 for(let i=0;i<p.count;i++)rgba.push(.002,.003,.005,.54*Math.exp(-5.3*p.getX(i)**2-38*p.getZ(i)**2))
 patch.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 const shade=new T.Mesh(patch,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 shade.position.y=.013;root.add(shade)
 root.userData.move=(time,distance=time*2.7)=>{
  const cycle=distance/1.18,a=tau*cycle
  const bounce=.017*cos(2*a+.68),pitch=.022*sin(2*a-.2)
  trunk.position.y=bounce;trunk.rotation.z=pitch
  head.position.set(-.439-.655*pitch,.656+bounce-.439*pitch,.01*sin(a))
  head.rotation.set(.027*sin(a),.067*sin(time*2.1),-.033+.053*sin(2*a+.4))
  tail.position.set(.298-.534*pitch,.534+bounce+.298*pitch,0)
  tail.rotation.set(0,.24*sin(a+.36),.12+.14*cos(a*2-.6))
  for(const leg of limbs)step(leg,cycle,bounce,pitch)
  shade.material.opacity=.88-bounce
 }
 root.userData.move(0)
 return root
}
