// Fixed study props, in metres. Traffic faces -Z. The replay clock supplies
// normalised event progress, so a seek always reproduces the same state.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {makeCar} from './ar-city-cars.js'

const black=0x171b20,dark=0x30353a,metal=0xa3aaad,white=0xe6e5dc,red=0xb2130c,amber=0xf49514
const V=(...a)=>new T.Vector3(...a),pi=Math.PI
const finish=(roughness=.61,metalness=.1)=>new T.MeshStandardMaterial({roughness,metalness,vertexColors:true})

// One mesh per finish. Parts retain bevels, normals and flat paint colours.
class Batch{
 position=[];normal=[];rgb=[];index=[]
 add(color,g){
  const n=this.position.length/3,c=new T.Color(color)
  const {position,normal}=g.attributes
  this.position.push(...position.array);this.normal.push(...normal.array)
  for(let i=0;i<position.count;i++){
   this.rgb.push(c.r,c.g,c.b)
   if(!g.index)this.index.push(i+n)
  }
  if(g.index)for(const i of g.index.array)this.index.push(i+n)
 }
 box(c,x,y,z,w,h,d,r=0,tilt=0){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
  this.add(c,g.rotateZ(tilt).translate(x,y,z))
 }
 rod(c,a,b,r,end=r,sides=12){
  const axis=V(...b).sub(V(...a))
  const g=new T.CylinderGeometry(end,r,axis.length(),sides)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),axis.normalize()))
  this.add(c,g.translate(...a.map((v,i)=>(v+b[i])/2)))
 }
 // A side profile uses longitudinal, vertical points. Front uses X and Y.
 panel(c,x,y,z,points,d,side=false,bevel=0){
  const shape=new T.Shape(points.map(([u,v])=>new T.Vector2(side?-u:u,v)))
  const g=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:bevel>0,bevelSegments:2,bevelThickness:bevel,bevelSize:bevel})
  g.translate(0,0,-d/2)
  if(side)g.rotateY(pi/2)
  this.add(c,g.translate(x,y,z))
 }
 mount(group,material=finish()){
  const g=new T.BufferGeometry()
  for(const [key,a] of [['position',this.position],['normal',this.normal],['color',this.rgb]])g.setAttribute(key,new T.Float32BufferAttribute(a,3))
  g.setIndex(this.index)
  const mesh=new T.Mesh(g,material)
  mesh.castShadow=mesh.receiveShadow=material.isMeshStandardMaterial===true
  group.add(mesh)
  return mesh
 }
}

function contact(parent,x,z,w,d){
 const g=new T.PlaneGeometry(1,1,10,12).rotateX(-pi/2),p=g.attributes.position
 const rgba=[]
 for(let i=0;i<p.count;i++){
  const a=Math.max(0,Math.abs(p.getX(i))-.245),b=Math.max(0,Math.abs(p.getZ(i))-.314)
  rgba.push(.012,.017,.024,.81*Math.exp(-86*a*a-151*b*b))
 }
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 const patch=new T.Mesh(g,new T.MeshBasicMaterial({transparent:true,vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 patch.scale.set(w,1,d);patch.position.set(x,.012,z);parent.add(patch)
}

// Separate the actual left front door, its glass, handle and mirror along
// existing mesh seams. Never change the shared geometry of other sedans.
function hingedDoor(group){
 const sedan=makeCar({paint:0x858d91}),hinge=new T.Group(),panel=new T.Group()
 hinge.name='Driver door hinge'
 hinge.position.set(-.904,0,-1.06)
 panel.position.copy(hinge.position).negate()
 hinge.add(panel);sedan.add(hinge);group.add(sedan)
 for(const mesh of sedan.children.slice(0,4)){
  const g=mesh.geometry,p=g.attributes.position,indices=g.index.array
  const keep=[],move=[]
  const inDoor=i=>p.getX(i)<-.634&&p.getZ(i)>=-1.0601&&p.getZ(i)<=.2201&&p.getY(i)>.164
  const underGlass=i=>p.getX(i)<-.45&&p.getZ(i)>=-1.121&&p.getZ(i)<=.2201&&p.getY(i)>.9&&p.getY(i)<1.001
  for(let j=0;j<indices.length;j+=3){
   const a=indices[j],b=indices[j+1],c=indices[j+2]
   // The original opaque shell closes the cabin at belt height.
   if(mesh===sedan.children[0]&&underGlass(a)&&underGlass(b)&&underGlass(c)&&Math.abs(g.attributes.normal.getY(a))>.87)continue
   const to=inDoor(a)&&inDoor(b)&&inDoor(c)?move:keep
   to.push(a,b,c)
  }
  const split=index=>{
   // Compact each part so rater tools see the door's real swept bounds.
   const geo=new T.BufferGeometry(),unique=[...new Set(index)]
   const remap=new Map(unique.map((i,k)=>[i,k]))
   for(const [key,attr] of Object.entries(g.attributes)){
    const data=new Float32Array(unique.length*attr.itemSize)
    unique.forEach((v,k)=>{
     const from=v*attr.itemSize
     data.set(attr.array.subarray(from,from+attr.itemSize),k*attr.itemSize)
    })
    geo.setAttribute(key,new T.BufferAttribute(data,attr.itemSize))
   }
   geo.setIndex(index.map(i=>remap.get(i)))
   return geo
  }
  mesh.geometry=split(keep)
  const part=new T.Mesh(split(move),mesh.material)
  part.castShadow=mesh.castShadow;panel.add(part)
 }
 const lining=new Batch(),well=new Batch()
 lining.box(0x282e33,-.828,.578,-.42,.085,.659,1.20,.029)
 lining.box(0x454947,-.78,.739,-.42,.038,.168,1.105,.016)
 lining.box(black,-.741,.606,-.355,.086,.061,.793,.02)
 lining.box(metal,-.754,.764,-.638,.025,.036,.185)
 lining.box(black,-.762,.363,-.41,.054,.098,.91,.022)
 lining.box(red,-.827,.333,.193,.067,.051,.016)
 const glazing=new T.Shape([[-.965,.967],[-.926,1.043],[-.552,1.268],[-.324,1.353],[-.163,1.39],[.14,1.409],[.176,.981]].map(a=>new T.Vector2(...a)))
 const pane=new T.ShapeGeometry(glazing),verts=pane.attributes.position
 for(let i=0;i<verts.count;i++){
  const y=verts.getY(i),z=verts.getX(i)
  verts.setXYZ(i,-.836+.47*(y-.95),y,z)
 }
 pane.computeVertexNormals()
 const window=new T.Mesh(pane,new T.MeshStandardMaterial({color:0x263645,side:T.DoubleSide,metalness:.4,roughness:.2}))
 panel.add(window)
 lining.rod(black,[-.858,.94,.198],[-.677,1.44,.162],.032)
 lining.rod(metal,[-.774,.965,-.945],[-.684,1.39,-.33],.016)
 lining.mount(panel)
 well.panel(0x12161a,-.659,0,0,[[-1.08,.18],[-1.08,1.004],[-.58,1.313],[-.346,1.39],[-.18,1.433],[.197,1.448],[.23,.18]],.019,true)
 well.box(0x393e40,-.707,.47,-.194,.126,.139,.624,.047)
 well.box(0x292f33,-.709,.838,.077,.123,.635,.21,.043)
 well.box(0x31343a,-.696,1.256,.07,.07,.18,.18,.027)
 well.box(dark,-.736,.827,-.88,.153,.236,.34,.036)
 well.add(0x272d33,new T.TorusGeometry(.157,.021,6,24).rotateX(-.24).scale(.47,1,1).translate(-.754,.846,-.601))
 well.box(black,-.747,.841,-.592,.129,.054,.052,.016)
 well.rod(dark,[-.751,.84,-.59],[-.751,.693,-.565],.019)
 well.box(black,-.748,.216,-.421,.187,.055,1.272)
 well.mount(sedan)
 group.userData.at=p=>{hinge.rotation.y=-1.24*T.MathUtils.smoothstep(p,0,1)}
}

function brakeCar(group){
 const car=makeCar({paint:0x355979})
 group.add(car)
 const leds=new Batch()
 // Supplement the existing tail-lamp shader with a high stop light and
 // bright wraparound brake elements, lit from the same state.
 leds.box(0xff3527,0,1.126,1.799,.421,.047,.03)
 for(const side of [-1,1])for(let i=0;i<15;i++){
  const x=.313+i*.036
  const angle=Math.atan(.062*x+2.04*Math.max(0,x-.62))
  const z=2.443-.031*x*x-1.02*Math.max(0,x-.62)**2
  leds.add(0xff2414,new T.BoxGeometry(.035/Math.cos(angle),.036+.001*i,.013)
   .rotateY(side*angle).translate(x*side,.828+.0038*i,z))
 }
 const light=leds.mount(car,new T.MeshBasicMaterial({vertexColors:true}))
 group.userData.at=p=>{
  const active=p>.5
  car.userData.move(0,active)
  light.material.color.setHex(active?0xffffff:0x580900)
 }
}

function debris(group){
 const crate=new T.Group(),slats=new Batch(),rubber=new Batch()
 crate.rotation.y=.31;crate.position.set(-.35,0,-.08);group.add(crate)
 const wood=[0x9f653a,0xb47c47,0xcd985c,0xa77246]
 // Open box on its side. A broken slat sits loose beside it.
 for(const s of [-1,1]){
  for(let k=0;k<4;k++){
   slats.box(wood[k],0,.31+s*.284,-.263+.167*k,.90,.048,.155)
   slats.box(wood[3-k],s*.431,.103+.14*k,-.007,.043,.125,.647)
  }
  for(const z of [-.297,.263])slats.box(wood[0],s*.38,.307,z,.057,.558,.073)
  for(let j=0;j<4;j++)slats.rod(0x62584d,[s*.388,.093+.14*j,.308],[s*.388,.093+.14*j,.316],.009)
 }
 for(let i=0;i<4;i++)slats.box(wood[i],0,.103+i*.14,-.348,.89,.131,.03)
 slats.box(wood[2],0,.313,-.385,.855,.066,.042,0,.446)
 slats.add(wood[1],new T.BoxGeometry(.61,.033,.091).rotateY(-.55).translate(-.122,.017,.55))
 slats.mount(crate,finish(.85,.02))
 contact(crate,0,0,1.37,.99)
 const tyreX=.477,tyreZ=.238
 const cross=[[.198,.214],[.225,.222],[.283,.226],[.332,.218],[.354,.192],[.36,.16],[.36,.055],[.351,.026],[.326,.007],[.262,.004],[.198,.014],[.198,.214]]
 const tyre=new T.LatheGeometry(cross.map(([r,y])=>new T.Vector2(r,y)),36)
 rubber.add(0x212327,tyre.translate(tyreX,0,tyreZ))
 for(const h of [.066,.107,.148])rubber.add(0x0d1113,new T.TorusGeometry(.36,.006,5,36).rotateX(pi/2).translate(tyreX,h,tyreZ))
 for(let i=0;i<32;i++){
  const a=i*pi/16
  rubber.add(0x2d3034,new T.BoxGeometry(.009,.17,.041).rotateX(.085).translate(.359,.108,0).rotateY(a).translate(tyreX,0,tyreZ))
 }
 rubber.mount(group,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.79,vertexColors:true}))
 contact(group,tyreX,tyreZ,1.035,1.008)
}

// A neutral high-roof panel van. The solid cargo compartment deliberately
// obscures objects on the far side. No transparent paint or rear glazing.
function van(group){
 const b=new Batch(),trim=new Batch(),paint=0xc4c7c3,glass=0x20303d
 const front=-1.783,rear=1.805
 const profile=[[-2.713,.406],[-2.686,1.083],[-2.564,1.151],[-2.214,1.244],[-1.558,2.32],[-1.192,2.521],[-.885,2.568],[2.537,2.568],[2.68,2.446],[2.699,.399]]
 for(const axle of [rear,front]){
  for(let i=0;i<=16;i++)profile.push([axle+.474*Math.cos(i*pi/16),.396+.486*Math.sin(i*pi/16)])
 }
 b.panel(paint,0,0,0,profile,1.855,true,.072)
 b.box(black,0,.364,.044,1.498,.231,5.067)
 for(const axle of [front,rear])b.box(black,0,.676,axle,1.442,.60,1.03)
 b.box(dark,0,.471,2.717,2.028,.268,.238,.052)
 b.box(black,0,.346,2.816,1.12,.112,.155,.018)
 b.box(dark,0,.477,-2.711,2.032,.294,.206,.037)
 b.box(black,0,.874,-2.763,1.015,.423,.088,.027)
 for(let i=0;i<5;i++)trim.box(0x656c71,0,.726+.068*i,-2.821,.947,.013,.012)
 const windshield=new T.BoxGeometry(1.794,1.127,.059).rotateX(.548).translate(0,1.798,-1.977)
 trim.add(glass,windshield)
 b.box(red,0,2.424,2.778,.402,.067,.024)
 for(const s of [-1,1]){
  // Recessed split doors, hinges, lock and rear lamp towers.
  b.box(0x656e73,s*.419,1.518,2.773,.835,1.757,.024)
  b.box(paint,s*.419,1.517,2.789,.811,1.731,.024)
  b.box(0xbabbba,s*.419,1.865,2.804,.683,.87,.018)
  b.box(0xd0d1cb,s*.419,1.865,2.817,.654,.843,.014)
  b.box(0x71777c,s*.867,1.002,2.763,.184,.753,.068)
  trim.box(red,s*.883,1.004,2.803,.132,.687,.042)
  trim.box(white,s*.883,.858,2.827,.114,.11,.015)
  trim.box(0xe88724,s*.883,1.211,2.827,.114,.099,.015)
  b.box(0x9a1106,s*.843,.443,2.838,.143,.05,.024)
  for(const h of [.861,2.104])b.box(0x757b7c,s*.798,h,2.812,.134,.061,.041)
  // Cab glazing, mirror, door pillars, runners and side protection trim.
  trim.panel(glass,s*1.003,0,0,[[-2.113,1.255],[-1.515,2.229],[-.621,2.221],[-.619,1.275]],.017,true)
  b.box(0x454947,s*1.003,1.455,-.552,.019,1.851,.017)
  b.box(0x838786,s*1.006,1.495,1.519,.021,1.827,.015)
  b.box(0x888a88,s*1.006,1.632,.459,.018,1.244,1.815)
  b.box(paint,s*1.024,1.633,.459,.024,1.216,1.781)
  b.box(0x525a5c,s*1.014,1.291,2.069,.023,.042,1.02)
  for(const zz of [-.769,-.298])b.box(black,s*1.021,1.108,zz,.043,.049,.166)
  b.box(black,s*1.011,.651,.014,.049,.139,2.484)
  b.box(black,s*1.084,1.398,-1.885,.237,.056,.075)
  b.box(dark,s*1.193,1.537,-1.875,.161,.412,.188,.053)
  trim.box(0x65727c,s*1.193,1.548,-1.779,.12,.343,.023)
  trim.box(0xefeee0,s*.724,.926,-2.775,.372,.16,.054,.021)
  trim.box(amber,s*.884,1.039,-2.762,.067,.041,.046)
  for(const axle of [front,rear]){
   const disc=(color,a,bx,r)=>b.rod(color,[s*a,.381,axle],[s*bx,.381,axle],r,r,28)
   disc(black,.732,.975,.38)
   disc(0x242628,.975,.994,.346)
   disc(metal,.994,.998,.254)
   disc(0x57595b,.998,1.001,.218)
   disc(metal,1.001,1.004,.151)
   disc(0x67696b,1.004,1.01,.066)
   for(let i=0;i<8;i++){
    const a=pi*i/4
    b.rod(black,[s*1.001,.381+.186*Math.cos(a),axle+.186*Math.sin(a)],[s*1.005,.381+.186*Math.cos(a),axle+.186*Math.sin(a)],.023)
   }
  }
 }
 b.box(black,.149,1.27,2.822,.189,.071,.032,.011)
 b.box(black,-.403,.953,2.821,.594,.192,.042)
 b.box(white,-.403,.953,2.849,.546,.152,.025)
 for(let i=0;i<7;i++)b.box(0x46515a,-.551+.048*i,.958,2.867,.027,.077,.012)
 b.mount(group,finish(.487,.202))
 trim.mount(group,finish(.195,.411))
 contact(group,0,0,3.319,7.88)
}

function roadworks(group){
 const body=new Batch(),lamps=new Batch(),orange=0xe55013
 for(let j=0;j<6;j++){
  const x=-1.237+j*.494,z=1.2+2.35*j
  body.box(black,x,.039,z,.458,.078,.458,.021)
  const rings=[[.075,.184,black],[.115,.177,orange],[.292,.136,orange],[.391,.113,white],[.515,.084,orange],[.603,.064,white],[.676,.049,orange],[.714,.053,orange],[.715,.036,black]]
  for(let k=1;k<rings.length;k++){
   const [h,r,c]=rings[k],[y,q]=rings[k-1]
   body.rod(c,[x,y,z],[x,h,z],q,r,14)
  }
 }
 for(const s of [-1,1]){
  const x=1.151*s
  body.box(black,x,.059,0,.314,.118,.982,.033)
  body.box(metal,x,.71,-.046,.086,1.283,.067)
  body.box(black,x,1.381,-.045,.139,.108,.122)
  body.rod(black,[x,1.516,-.098],[x,1.516,.03],.119,.119,18)
  lamps.rod(amber,[x,1.516,.029],[x,1.516,.083],.10,.084,18)
  lamps.rod(0xffda65,[x,1.516,.084],[x,1.516,.088],.049)
 }
 for(const y of [.544,.99]){
  body.box(white,0,y,.031,3,.306,.077,.013)
  for(let i=-4;i<=4;i++)body.panel(orange,i*.32,y,.074,[[-.156,-.142],[.004,-.142],[.156,.142],[-.004,.142]],.006)
  for(const s of [-1,1])body.rod(dark,[s*1.151,y,.079],[s*1.151,y,.093],.02)
 }
 body.mount(group)
 lamps.mount(group,new T.MeshBasicMaterial({vertexColors:true}))
 contact(group,0,0,3.36,1.28)
}

function signal(group){
 const b=new Batch()
 b.rod(0x626666,[0,0,0],[0,.598,0],.145,.123)
 b.rod(0x878e90,[0,.592,0],[0,4.031,0],.088,.062)
 b.rod(dark,[0,4.031,0],[0,4.078,0],.084,.062)
 b.box(0x242929,0,3.158,.213,.604,1.547,.236,.047)
 b.box(0xd8d7c8,0,3.158,.318,.571,1.51,.059,.022)
 b.box(0x101415,0,3.158,.349,.525,1.466,.044,.02)
 const lens=[]
 for(let i=0;i<3;i++){
  const y=3.595-.438*i
  b.rod(0x32383a,[0,y,.369],[0,y,.422],.194,.196,28)
  const hood=new T.CylinderGeometry(.206,.195,.213,22,1,true,-pi*.52,pi*1.04)
  hood.rotateX(pi*.5).rotateZ(pi).translate(0,y,.52)
  b.add(black,hood)
  const bulb=new T.Mesh(new T.SphereGeometry(.168,22,12),new T.MeshBasicMaterial())
  bulb.scale.z=.207;bulb.position.set(0,y,.423)
  group.add(bulb);lens.push(bulb)
 }
 b.mount(group,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.52,metalness:.27,vertexColors:true}))
 group.userData.at=p=>{
  const stop=p>.5
  lens[0].material.color.setHex(stop?0xff2914:0x421919)
  lens[1].material.color.setHex(0x352510)
  lens[2].material.color.setHex(stop?0x112921:0x20ff99)
 }
}

export function makeTrafficProp(kind){
 const group=new T.Group()
 group.name=kind
 group.userData.at=()=>{}
 switch(kind){
  case 'door':hingedDoor(group);break
  case 'debris':debris(group);break
  case 'queue':{
   const first=makeCar({paint:0x623936}),next=makeCar({paint:0x818b93,suv:true})
   next.position.z=-6
   group.add(first,next)
   break
  }
  case 'parked':group.add(makeCar({paint:0x354455}));break
  case 'van':van(group);break
  case 'brake':brakeCar(group);break
  case 'roadworks':roadworks(group);break
  case 'signal':signal(group);break
  default:throw new Error('Unsupported traffic prop '+kind)
 }
 group.userData.at(0)
 return group
}
