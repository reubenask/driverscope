// Study motorbike and seated rider. Metres, +Y up, forward along -Z.
// Batch the rigid parts by finish. Each wheel turns about its own axle.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const V=(...a)=>new T.Vector3(...a),up=V(0,1,0),tau=Math.PI*2
const black=0x14171c,steel=0x777e84,chrome=0xc4cbd0,leather=0x22272c,graphite=0x323d49
const blue=0x1c486e,shell=0xdce1df,reflector=0xb9c7ce,tyre=0x191b1d

function batch(){
 const parts=[]
 function add(g,c){
  const {r,g:green,b}=new T.Color(c),rgb=new Float32Array(g.attributes.position.count*3)
  for(let i=0;i<rgb.length;i+=3){rgb[i]=r;rgb[i+1]=green;rgb[i+2]=b}
  g.setAttribute('color',new T.BufferAttribute(rgb,3))
  parts.push(g)
 }
 function oval(c,x,y,z,rx,ry,rz,pitch=0){
  add(new T.SphereGeometry(1,14,9).scale(rx,ry,rz).rotateX(pitch).translate(x,y,z),c)
 }
 function box(c,x,y,z,w,h,d,pitch=0){
  add(new T.BoxGeometry(w,h,d).rotateX(pitch).translate(x,y,z),c)
 }
 function rod(c,A,B,r,end=r,n=8){
  const a=V(...A),b=V(...B),p=a.clone().lerp(b,.5)
  const g=new T.CylinderGeometry(end,r,a.distanceTo(b),n)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,b.sub(a).normalize()))
  add(g.translate(p.x,p.y,p.z),c)
 }
 // Sections are [height, lateral radius, longitudinal radius, fore/aft offset].
 function loft(c,sections,n=18){
  const xyz=[],index=[]
  for(const [j,[y,w,d,z]] of sections.entries())for(let i=0;i<n;i++){
   const a=tau*i/n,k=j*n+i,l=j*n+(i+1)%n
   xyz.push(Math.cos(a)*w,y,z+Math.sin(a)*d)
   if(j)index.push(k-n,k,l,k-n,l,l-n)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setIndex(index);g.computeVertexNormals();add(g,c)
 }
 function mesh(material){
  for(const p of parts)p.deleteAttribute('uv')
  const m=new T.Mesh(mergeGeometries(parts),material)
  m.castShadow=true
  return m
 }
 return {add,oval,box,rod,loft,mesh}
}

function wheel(material,width){
 const g=batch(),R=.32
 const ring=(x,r,tube,c)=>g.add(new T.TorusGeometry(r,tube,8,40).rotateY(Math.PI/2).translate(x,0,0),c)
 // Rounded shoulder, alternating shallow cuts and a machined lip.
 g.add(new T.TorusGeometry(.267,.053,14,46).rotateY(Math.PI/2).scale(width/.053,1,1),tyre)
 g.rod(steel,[-.096,0,0],[.096,0,0],.044,.044,16)
 for(const side of [-1,1]){
  ring(side*width*.73,.235,.011,graphite)
  ring(side*width*.82,.24,.004,steel)
  ring(side*width*.85,.131,.013,steel)
  for(let i=0;i<6;i++){
   const a=i/6*tau
   g.rod(graphite,[0,0,0],[side*.025,.234*Math.cos(a+.12*side),.234*Math.sin(a+.12*side)],.019,.011,5)
  }
  const cuts=[],index=[]
  for(let i=0;i<25;i++)for(let j=0;j<=4;j++)for(let k=0;k<2;k++){
   const x=.09+.18*j,r=.2672+.053*Math.sqrt(1-x*x)
   const a=tau*(i+(side>0?.5:0))/25+x*x*.105+.022*k
   const p=cuts.length/3
   cuts.push(side*x*width,r*Math.cos(a),r*Math.sin(a))
   if(j&&k)index.push(p-3,p-2,p,p,p-1,p-3)
  }
  const tread=new T.BufferGeometry()
  tread.setAttribute('position',new T.Float32BufferAttribute(cuts,3))
  tread.setIndex(index);tread.computeVertexNormals();g.add(tread,0x0b0d0e)
 }
 const mesh=g.mesh(material)
 mesh.position.y=R
 return mesh
}

function rider(fabric,paint,metal){
 // Hips sit on the saddle and shoulders lean toward the bars.
 const jeans=0x202c3b
 fabric.oval(jeans,0,.857,.202,.171,.112,.166,.14)
 fabric.loft(leather,[[.878,.16,.135,.188],[.939,.167,.136,.154],[1.04,.162,.137,.095],
  [1.207,.191,.132,.029],[1.303,.215,.126,-.012],[1.346,.19,.104,-.021],[1.386,.079,.077,-.036]])
 fabric.loft(graphite,[[1.036,.165,.141,.097],[1.195,.191,.138,.035],[1.31,.209,.132,-.013]])
 fabric.loft(black,[[.911,.17,.143,.171],[.938,.171,.143,.154]])
 fabric.loft(0x485561,[[1.163,.19,.143,.048],[1.174,.191,.143,.044]])
 fabric.loft(reflector,[[1.222,.199,.139,.024],[1.244,.205,.138,.015]])
 fabric.rod(black,[0,1.332,-.028],[0,1.463,-.064],.102,.08)
 for(const s of [-1,1]){
  const hip=[s*.117,.861,.197],knee=[s*.227,.626,-.102],ankle=[s*.23,.392,.191]
  fabric.rod(jeans,hip,knee,.108,.073,12)
  fabric.oval(jeans,...knee,.077,.081,.087)
  fabric.rod(jeans,knee,ankle,.079,.044,12)
  fabric.rod(black,ankle,[s*.231,.469,.095],.056,.065)
  fabric.oval(black,s*.233,.363,.132,.058,.068,.142,-.18)
  fabric.oval(graphite,s*.234,.319,.126,.06,.021,.149,-.1)
  const shoulder=[s*.195,1.292,-.005],elbow=[s*.313,1.067,-.117],grip=[s*.33,1.062,-.4]
  fabric.oval(graphite,...shoulder,.085,.081,.096)
  fabric.rod(graphite,shoulder,elbow,.089,.057,12)
  fabric.rod(reflector,[s*.235,1.215,-.043],[s*.246,1.194,-.054],.085,.082,12)
  fabric.oval(leather,...elbow,.061,.064,.071)
  fabric.rod(leather,elbow,grip,.065,.038,12)
  fabric.rod(black,[s*.326,1.061,-.326],grip,.052,.044)
  fabric.oval(black,...grip,.055,.052,.068)
  fabric.oval(graphite,s*.331,1.095,-.414,.052,.023,.042)
 }
 // Sculpted full-face helmet with inset smoked visor, chin and rear vents.
 paint.loft(shell,[[1.387,0,0,-.076],[1.398,.102,.136,-.092],[1.463,.127,.158,-.081],
  [1.562,.134,.161,-.074],[1.612,.117,.137,-.063],[1.655,.07,.092,-.063],[1.672,0,0,-.063]],24)
 paint.loft(black,[[1.389,.093,.132,-.09],[1.408,.111,.149,-.094]])
 paint.oval(0x152939,0,1.533,-.14,.137,.072,.126,-.08)
 metal.oval(0x59707d,0,1.56,-.174,.122,.021,.09,-.12)
 paint.oval(black,0,1.443,-.231,.045,.014,.016)
 paint.oval(black,0,1.56,.082,.08,.019,.012,.08)
 for(const s of [-1,1]){
  metal.rod(steel,[s*.124,1.519,-.109],[s*.137,1.519,-.109],.022)
  paint.oval(0x2d3e4f,s*.048,1.636,-.148,.015,.013,.047,-.5)
 }
}

function chassis(f,paint,m,light){
 f.oval(black,0,.444,-.049,.183,.222,.253)
 paint.loft(blue,[[.539,.086,.173,-.228],[.699,.221,.309,-.216],[.841,.226,.312,-.163],
  [.936,.19,.21,-.169],[.988,.109,.131,-.167],[.99,0,0,-.167]])
 m.oval(chrome,0,.989,-.167,.052,.007,.053)
 f.oval(black,0,.769,.245,.173,.064,.301,-.18)
 paint.oval(blue,0,.78,.575,.152,.083,.301,-.226)
 f.oval(leather,0,.845,.543,.164,.065,.24,-.143)
 f.rod(black,[0,.77,.74],[0,.682,.934],.034)
 f.box(black,0,.62,.956,.211,.157,.03,-.28)
 m.box(0xeee9d9,0,.625,.976,.198,.136,.009,-.28)
 for(let i=-2;i<=2;i++)m.box(0x35404a,i*.032,.626,.983,.018,.042,.005,-.28)
 paint.oval(0x881429,0,.824,.833,.137,.052,.049)
 light.oval(0xff2914,0,.826,.864,.111,.028,.023)
 f.rod(black,[-.39,1.05,-.401],[.39,1.05,-.401],.016)
 f.rod(black,[0,.786,-.443],[0,1.064,-.419],.062)
 paint.oval(blue,0,.89,-.591,.145,.159,.117,.18)
 m.oval(chrome,0,.878,-.676,.129,.09,.045)
 light.oval(0xfff8da,0,.882,-.694,.112,.076,.038)
 paint.oval(0x1a303e,0,1.025,-.55,.155,.145,.037,.63)
 for(const s of [-1,1]){
  // Front suspension and rake, rear swingarm, frame and engine cooling fins.
  m.rod(chrome,[s*.097,.32,-.716],[s*.097,1.055,-.418],.021)
  m.rod(0xbe995a,[s*.097,.661,-.577],[s*.097,1.04,-.423],.036)
  f.rod(graphite,[s*.097,.32,-.716],[s*.097,.497,-.645],.034)
  f.rod(steel,[s*.116,.321,.716],[s*.126,.42,.089],.036,.06)
  m.rod(steel,[s*.101,.38,.536],[s*.113,.739,.427],.023)
  f.rod(graphite,[s*.153,.759,.401],[s*.176,.432,.065],.029)
  f.rod(graphite,[s*.176,.432,.065],[s*.135,.792,-.4],.037)
  f.rod(graphite,[s*.165,.309,.18],[s*.289,.309,.18],.016)
  m.rod(steel,[s*.134,.433,-.025],[s*.189,.433,-.025],.118,.103,18)
  for(let i=0;i<5;i++)m.box(steel,s*.157,.478+i*.026,-.157,.041,.013,.23)
  m.rod(steel,[s*.202,1.049,-.403],[s*.338,1.2,-.496],.009)
  f.oval(black,s*.34,1.205,-.5,.075,.047,.03)
  m.oval(0x8398a4,s*.34,1.205,-.487,.067,.039,.023)
  f.rod(black,[0,.71,.854],[s*.21,.711,.825],.012)
  paint.oval(0xd77a24,s*.203,.711,.83,.046,.025,.026)
 }
 // Raised muffler with rolled rim and recessed, blackened outlet.
 m.rod(steel,[.119,.235,-.18],[.235,.307,.36],.032)
 m.rod(chrome,[.235,.307,.36],[.243,.504,.855],.052,.086,16)
 f.rod(black,[.243,.504,.855],[.243,.507,.863],.064,.062,16)
 m.rod(steel,[.243,.507,.863],[.244,.511,.874],.047,.048,16)
 f.rod(black,[.244,.511,.874],[.244,.512,.876],.038,.038,16)
 // Chain and sprocket are on the opposite side to the exhaust.
 m.rod(steel,[-.095,.32,.716],[-.103,.32,.716],.104,.104,20)
 for(const side of [-1,1])f.rod(black,[-.103,.32+.1*side,.716],[-.129,.385+.055*side,.06],.012)
 // A close-fitting front fender remains fixed as the wheel turns.
 paint.add(new T.TorusGeometry(.335,.027,6,24,2.38).rotateY(Math.PI/2)
  .scale(2.85,1,1).rotateX(.32).translate(0,.32,-.716),blue)
}

function shadow(){
 const g=new T.PlaneGeometry(1.7,3.2,22,32).rotateX(-Math.PI/2),p=g.attributes.position,rgba=[]
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i)
  const shade=.61*Math.exp(-10*x*x-1.42*z*z)+.61*Math.exp(-69*x*x-65*(Math.abs(z)-.716)**2)
  rgba.push(.003,.005,.008,Math.min(.94,shade))
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 const m=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 m.position.y=.013
 return m
}

export function makeMotorcycle(){
 const bike=new T.Group(),fabric=batch(),paint=batch(),metal=batch(),lights=batch()
 bike.name='Motorcyclist'
 chassis(fabric,paint,metal,lights)
 rider(fabric,paint,metal)
 const surface=(roughness,metalness)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness,side:T.DoubleSide})
 const matte=surface(.75,.075)
 const front=wheel(matte,.064),rear=wheel(matte,.089)
 front.position.z=-.716;rear.position.z=.716
 bike.add(front,rear,fabric.mesh(matte),paint.mesh(surface(.24,.22)),metal.mesh(surface(.31,.61)),
  lights.mesh(new T.MeshBasicMaterial({vertexColors:true})),shadow())
 bike.userData.move=distance=>{
  front.rotation.x=rear.rotation.x=-distance/.32
 }
 return bike
}
