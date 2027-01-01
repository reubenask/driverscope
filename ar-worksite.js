// Temporary lane closure, in metres relative to the start of the taper.
// Positive X is the closed lane, -Z is forward. Reflect the group for the other side.
// All finishes, including contact shade, are batched. No scene-graph per bolt or cone.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const V=(...p)=>new T.Vector3(...p),pi=Math.PI
const tyre=0x17181a,iron=0x313336,zinc=0x919a9b,white=0xe6e5d8,black=0x12171a
const orange=0xf05210,yellow=0xe69d18,ochre=0xb2760e,windowTint=0x1d3440

// Primitives retain their factory normals, including the bevels and the seam
// between a cylinder and its end caps. Material groups are fixed across all lengths.
class Finish{
 xyz=[];normal=[];rgb=[];index=[]
 add(g,c,x,y,z,rot){
  const n=this.xyz.length/3,col=new T.Color(c)
  if(rot)g.applyQuaternion(rot)
  g.translate(x,y,z)
  const {position,normal}=g.attributes
  this.xyz.push(...position.array);this.normal.push(...normal.array)
  for(let i=0;i<position.count;i++)this.rgb.push(col.r,col.g,col.b)
  if(g.index)for(const k of g.index.array)this.index.push(n+k)
  else for(let i=0;i<position.count;i++)this.index.push(n+i)
 }
 box(c,x,y,z,w,h,d,r=0,tilt=0){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
  this.add(g,c,x,y,z,tilt?new T.Quaternion().setFromAxisAngle(V(0,0,1),tilt):null)
 }
 rod(c,a,b,r,end=r,sides=10){
  const dir=V(...b).sub(V(...a)),g=new T.CylinderGeometry(end,r,dir.length(),sides)
  this.add(g,c,...a.map((p,i)=>(p+b[i])*.5),new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()))
 }
 // Profile as [horizontal, vertical] perimeter, with extrusion centred on Z or X.
 plate(c,x,y,z,profile,thickness,side=false,bevel=0){
  const shape=new T.Shape(profile.map(([u,v])=>new T.Vector2(side?-u:u,v)))
  const g=new T.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:!!bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1})
  g.translate(0,0,-thickness/2)
  if(side)g.rotateY(pi/2)
  this.add(g,c,x,y,z)
 }
 mount(group,material){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,this.normal.length?3:4))
  if(this.normal.length)g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3))
  g.setIndex(this.index)
  const mesh=new T.Mesh(g,material)
  group.add(mesh)
  return mesh
 }
}
// Soft rectangular contact patch with falloff towards all four edges.
function shade(layer,x,z,w,d,opacity=.8){
 const start=layer.xyz.length/3,fade=[0,.85,1,.85,0]
 for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
  layer.xyz.push(T.MathUtils.clamp(x+w*(i-2)/4,1.86,5.4),.011,z+d*(j-2)/4)
  layer.rgb.push(.008,.01,.012,fade[i]*fade[j]*opacity)
  const k=start+j*5+i
  if(i&&j)layer.index.push(k-6,k-1,k,k,k-5,k-6)
 }
}
function cone({body:b,shadow},x,z,i){
 const tone=[orange,0xe6490c,0xfe5d0e,0xe65412][i%4]
 shade(shadow,x+.04,z-.03,.74,.72)
 b.box(tyre,x,.031,z,.46,.062,.46)
 const rings=[[.058,.197,tone],[.104,.176,tone],[.26,.14,white],[.365,.116,tone],[.486,.088,white],[.596,.063,tone],[.692,.042,tone],[.71,.045,black]]
 for(let k=1;k<rings.length;k++){
  const [a,r,c]=rings[k-1],[h,s]=rings[k]
  b.rod(c,[x,a,z],[x,h,z],r,s,12)
 }
 b.rod(black,[x,.71,z],[x,.712,z],.031)
}
function delineator({body:b,trim,shadow},x,z,mounted){
 const lift=mounted?.608:0
 if(!mounted){
  shade(shadow,x,z,.49,.8)
  b.box(iron,x,.052,z,.34,.104,.57)
 }
 trim.box(zinc,x,lift+.65,z,.058,1.18,.06)
 b.box(white,x,lift+.79,z,.29,1.02,.054)
 for(let i=0;i<3;i++)b.plate(0xc3331d,x,lift+.36+i*.303,z+.03,[[-.145,-.057],[.145,.055],[.145,.217],[-.145,.105]],.009)
 b.box(iron,x,lift+1.3,z,.29,.025,.06)
}
function taper(kit,front){
 const {body:b,trim,flash,shadow}=kit
 if(front){
  // A short shared-road site keeps full-size cones and arrow board.
  // Their count and spacing change instead of scaling the equipment.
  const count=Math.ceil(front/2)
  for(let i=0;i<count;i++)cone(kit,4.54-2.34*i/(count-1),front-.42-(front-1.16)*i/(count-1),i)
 }else for(let i=0;i<8;i++)cone(kit,5.04-2.84*i/7,-2*i,i)
 // Diamond excavation warning. A digging figure and spoil heap, no mirrored text.
 const x=front?5.02:4.82,z=(front??0)-1.52
 b.box(iron,x,.06,z,.55,.12,.8)
 shade(shadow,x,z,.73,1)
 trim.box(zinc,x,.8,z,.055,1.47,.049)
 for(const [w,c,d] of [[.806,orange,0],[.759,black,.026],[.714,orange,.047]])
  b.box(c,x,1.28,z+d,w,w,.032,0,pi/4)
 const seg=(u,v,U,W,r)=>b.rod(black,[x+u,1.28+v,z+.066],[x+U,1.28+W,z+.066],r,r,7)
 b.rod(black,[x-.052,1.5,z+.06],[x-.052,1.5,z+.077],.055)
 seg(-.077,.15,-.157,-.012,.055)
 seg(-.15,0,-.224,-.185,.033);seg(-.149,0,-.032,-.066,.034);seg(-.032,-.066,-.036,-.207,.032)
 seg(-.082,.131,.014,.025,.022);seg(-.185,.079,.157,-.123,.013)
 b.plate(black,x,1.28,z+.074,[[.045,-.21],[.157,-.086],[.25,-.143],[.27,-.21]],.01)
 // Portable arrow board at the end of the taper. Dark visors surround amber lenses.
 const ax=3.79,az=front?0:-15.96
 shade(shadow,ax,az,2.52,1.57)
 b.box(iron,ax,.246,az,1.99,.18,.83)
 for(const s of [-1,1]){
  const X=ax+s*.8
  b.box(tyre,X,.12,az,.22,.21,.9)
  trim.box(zinc,X,.842,az,.068,1.49,.083)
 }
 b.box(0x282e2e,ax,1.51,az,2.12,.96,.16,.053)
 b.box(black,ax,1.51,az+.089,2.04,.89,.036)
 for(let i=0;i<16;i++){
  const k=(i-10)%3+1
  const X=ax+(i<10?-.81+.18*i:-.81+.142*k),Y=1.51+(i<10?0:(i<13?-1:1)*.119*k)
  b.rod(iron,[X,Y,az+.103],[X,Y,az+.183],.072,.068)
  flash.rod(white,[X,Y,az+.18],[X,Y,az+.192],.057)
 }
 for(const sign of [-1,1])for(const offset of [-1,1]){
  const X=ax+sign*.969,Y=1.51+offset*.38
  trim.rod(zinc,[X,Y,az+.108],[X,Y,az+.126],.015)
 }
 b.box(white,ax,.637,az+.093,2.11,.261,.049)
 for(let i=0;i<7;i++)b.plate(0xd23a16,ax-.855+i*.284,.637,az+.124,[[-.17,-.13],[-.026,-.13],[.141,.13],[0,.13]],.009)
}
function channel(kit,length,barrier,start=15){
 const {body:b,shadow}=kit
 if(barrier==='cones'){
  const n=Math.ceil(length/6)
  for(let i=1;i<2*n;i++)if(i!==n)cone(kit,2.2,-start-.08-i*(length-.54)/(2*n),i)
 }else{
  const count=Math.ceil(length/4.2),span=length/count
  const side=[[.314,0],[.314,.09],[.151,.325],[.104,.763],[.083,.789]]
  const section=side.concat([...side].reverse().map(([x,y])=>[-x,y]))
  for(let i=0;i<count;i++){
   const z=-start-(i+.5)*span
   shade(shadow,2.27,z,1.04,i===count-1?span:span*1.41,.7)
   b.plate([0xa69e90,0xa9a69f,0x948f88,0xaca89e][i%4],2.22,0,z,section,span-.038)
   for(const s of [-1,1]){
    b.box(0x444342,1.905,.037,z+s*.691,.007,.074,.205)
    b.box(0x605e58,2.103,.66,z+s*1.03,.01,.037,.037)
   }
   b.box(iron,2.22,.84,z,.036,.127,.125)
   b.box(0xffad27,2.22,.855,z+.069,.058,.094,.013)
  }
 }
 for(const p of [0,.5,1])delineator(kit,2.215,-start-.08-p*(length-.54),barrier!=='cones')
}
// A compact road excavator, boom raised just enough to expose the linkage.
// Positive longitudinal offsets are toward the approaching driver.
function excavator({body:b,trim,flash,shadow},x,z){
 const box=(c,X,y,Z,...dims)=>b.box(c,x+X,y,z+Z,...dims)
 const plate=(c,X,profile,d,r)=>b.plate(c,x+X,0,z,profile,d,true,r)
 const bar=(c,a,h,r,metal=false)=>(metal?trim:b).rod(c,[x+a[0],a[1],z+a[2]],[x+h[0],h[1],z+h[2]],r)
 const pin=(Y,Z,r=.084)=>bar(iron,[-.17,Y,Z],[.49,Y,Z],r,true)
 shade(shadow,x,z,3.8,5.9)
 box(tyre,0,.49,0,1.96,.437,2.56,.06)
 for(const s of [-1,1]){
  const X=s*.945
  plate(tyre,X,[[-1.81,.27],[-1.57,.026],[1.55,.026],[1.83,.24],[1.81,.512],[1.54,.773],[-1.56,.773],[-1.81,.55]],.441,.022)
  shade(shadow,x+X,z,.932,4.2,.97)
  plate(iron,X,[[-1.51,.13],[1.51,.13],[1.68,.37],[1.49,.651],[-1.49,.651],[-1.68,.39]],.494)
  for(let i=0;i<7;i++){
   const Z=(i-3)*.463,r=i===0||i===6?.234:.118,Y=i===0||i===6?.394:.27
   bar(tyre,[X,Y,Z],[X+s*.261,Y,Z],r)
   bar(0x525048,[X+s*.261,Y,Z],[X+s*.28,Y,Z],r*.56)
  }
  for(const Y of [.055,.76])for(let i=0;i<22;i++)box(0x292b2b,X,Y,(i-10.5)*.148,.529,.081,.099)
  for(const D of [-1,1])for(let i=0;i<4;i++)box(0x323331,X,.231+.101*i,D*1.818,.511,.047,.03)
 }
 b.rod(iron,[x,.659,z],[x,.983,z],.861)
 box(ochre,0,1.06,0,2.42,.206,3.24,.058)
 box(yellow,0,1.391,-1.099,2.427,.895,1.556,.154)
 box(iron,0,1.5,-1.876,1.964,.286,.041)
 box(yellow,.76,1.479,.131,.884,.77,1.467,.054)
 for(const s of [-1,1])for(let i=0;i<9;i++)box(iron,1.215*s,1.632,-1.404+.071*i,.025,.241,.035)
 for(const Z of [-1.604,-.627])bar(iron,[-1.064,1.783,Z],[-1.064,2.025,Z],.026)
 bar(iron,[-1.064,2.025,-1.604],[-1.064,2.025,-.627],.026)
 box(black,-1.212,1.261,-1.104,.022,.126,.792)
 box(0xe4c135,-1.227,1.26,-1.341,.021,.092,.183)
 for(let i=0;i<7;i++)box(iron,.78,1.248+.062*i,.873,.64,.029,.015)
 bar(iron,[.77,1.756,-.79],[.77,2.392,-.79],.062)
 bar(iron,[.77,2.392,-.79],[.77,2.457,-.953],.062)
 // Profiled cab, corner pillars, seals, latching door and roof drip rail.
 box(iron,-.765,1.383,.464,.929,.589,1.734,.052)
 plate(black,-.747,[[-.411,1.48],[-.398,2.925],[1.018,2.925],[1.316,1.826],[1.316,1.48]],.828,.037)
 trim.plate(0x293f4b,x-.753,0,z,[[-.359,1.675],[-.331,2.84],[1.095,2.84],[1.426,1.813],[1.426,1.675]],.914,true)
 bar(black,[-1.154,2.855,1.016],[-1.154,1.651,1.404],.047)
 bar(black,[-.33,2.855,1.016],[-.33,1.651,1.404],.047)
 for(const Z of [-.358,.127])box(black,-1.21,2.259,Z,.044,1.225,.059)
 box(zinc,-1.215,1.719,.232,.021,.047,.159)
 bar(black,[-1.202,2.871,1.098],[-1.202,1.709,1.464],.039)
 bar(black,[-.294,2.871,1.098],[-.294,1.709,1.464],.039)
 box(black,-.747,2.867,1.103,.957,.098,.072)
 box(black,-.747,1.793,1.437,.941,.055,.062)
 bar(black,[-.467,1.795,1.463],[-.892,2.177,1.344],.015)
 bar(black,[-1.058,1.991,1.398],[-.485,2.648,1.19],.012)
 for(const X of [-1.047,-.461]){
  box(black,X,2.96,1.128,.169,.13,.083)
  trim.box(0xd0d8d6,x+X,2.956,z+1.182,.147,.097,.022)
 }
 box(iron,-.765,1.451,1.339,.941,.151,.039)
 for(let i=0;i<4;i++)box(black,-.755,1.226+i*.055,1.34,.759,.022,.068)
 box(yellow,-.747,2.963,.315,.964,.118,1.59,.046)
 box(black,-.726,3.064,.023,.163,.09,.157)
 flash.rod(white,[x-.726,3.102,z+.023],[x-.726,3.254,z+.023],.085,.057)
 // Twin hydraulic rams with exposed piston rods, lines over the knuckle,
 // pin bosses, folded dipper and bucket with replaceable pointed teeth.
 plate(yellow,.161,[[.252,.989],[.122,1.381],[1.394,3.398],[1.742,3.624],[4.163,4.095],[4.263,3.801],[1.966,3.125],[.629,1.043]],.356,.033)
 plate(ochre,.161,[[3.669,4.193],[3.859,4.331],[4.346,4.112],[4.995,.527],[4.746,.427],[3.986,3.642]],.293,.024)
 for(const s of [-1,1]){
  const X=.161+s*.282
  bar(ochre,[X,1.176,.843],[X,2.52,1.561],.091)
  bar(0xbdc7cb,[X,2.52,1.561],[X,3.214,1.933],.062,true)
  bar(tyre,[X*.618,1.7,.251],[X*.618,3.732,1.597],.022)
  bar(tyre,[X*.618,3.732,1.597],[X*.618,4.238,3.744],.022)
 }
 bar(ochre,[.161,3.718,1.659],[.161,4.017,2.912],.113)
 bar(zinc,[.161,4.017,2.912],[.161,4.221,3.827],.063,true)
 bar(yellow,[.161,3.967,4.408],[.161,2.191,4.987],.099)
 bar(zinc,[.161,2.191,4.987],[.161,1.135,5.334],.065,true)
 bar(iron,[.161,1.135,5.334],[.161,.572,4.867],.069)
 for(const [Y,Z] of [[1.301,.452],[3.205,1.897],[3.94,4.109],[.614,4.875]])pin(Y,Z)
 plate(0x48443e,.161,[[3.999,.177],[4.822,.151],[5.225,.323],[5.295,.826],[4.643,.975],[4.548,.773],[4.999,.486],[4.854,.332]],1.147,.025)
 for(const s of [-1,1])plate(0x343432,.161+s*.574,[[4.007,.161],[4.853,.164],[5.23,.314],[5.291,.824],[4.659,.96]],.044)
 for(let i=0;i<5;i++)plate(iron,-.344+i*.256,[[3.745,.106],[4.236,.161],[4.293,.272],[3.939,.201]],.095)
 shade(shadow,x+.161,z+4.577,1.92,2.434)
}
function tipper({body:b,trim,shadow,flash},x,z){
 const box=(c,X,y,Z,...dims)=>b.box(c,x+X,y,z+Z,...dims)
 shade(shadow,x,z,3.98,9.3,.96)
 box(tyre,0,.733,-.247,1.501,.399,7.217)
 box(iron,0,1.022,.31,2.4,.202,7.009)
 for(const s of [-1,1]){
  const X=x+s*.966
  for(const Z of [-2.64,.927,2.367]){
   shade(shadow,X,z+Z,.993,1.942)
   const disc=(c,u,v,r)=>b.rod(c,[X+s*u,.538,z+Z],[X+s*v,.538,z+Z],r,r,22)
   disc(tyre,-.309,.212,.537)
   disc(iron,.212,.225,.384)
   disc(zinc,.225,.237,.31)
   disc(iron,.237,.249,.21)
   disc(zinc,.249,.258,.115)
   for(let j=0;j<8;j++){
    const a=pi*j/4
    box(zinc,s*1.221,.538+.16*Math.sin(a),Z+.16*Math.cos(a),.019,.044,.044)
   }
  }
  box(iron,s*1.037,.966,1.676,.454,.083,3.058)
  box(tyre,s*1.026,.659,3.042,.415,.709,.072)
  box(zinc,s*.959,.676,-.737,.41,.682,1.942,.054)
  for(const Z of [-1.22,-.207])box(iron,s*.966,.687,Z,.434,.712,.068)
 }
 box(white,0,1.991,-2.682,2.331,2.01,2.105,.097)
 trim.box(windowTint,x,2.423,z-2.773,2.376,.865,1.764,.072)
 box(white,0,2.982,-2.707,2.363,.171,2.059,.063)
 box(iron,0,1.183,-3.711,2.34,.395,.235,.051)
 for(let i=0;i<4;i++)box(iron,0,1.301+i*.111,-3.753,1.332,.079,.063)
 for(const s of [-1,1]){
  for(const Z of [-3.61,-2.047])box(white,s*1.161,2.408,Z,.079,.929,.091)
  box(iron,s*1.171,1.808,-2.202,.034,.057,.214)
  box(iron,s*1.171,1.526,-1.932,.022,.918,.022)
  box(0xe4d5a5,s*.902,1.257,-3.847,.232,.136,.039)
  box(iron,s*1.251,2.397,-3.356,.095,.395,.222,.041)
  box(iron,s*1.197,2.294,-3.345,.115,.033,.065)
  box(black,.962*s,3.101,-2.063,.219,.075,.165)
  flash.rod(white,[x+s*.962,3.139,z-2.063],[x+s*.962,3.275,z-2.063],.088,.071)
 }
 box(ochre,0,1.172,1.17,2.402,.239,5.183,.044)
 for(const s of [-1,1]){
  box(yellow,s*1.116,1.956,1.17,.146,1.41,5.223)
  for(let i=0;i<8;i++)box(ochre,s*1.195,1.994,-1.309+i*.708,.095,1.36,.108)
  box(yellow,s*1.15,2.664,1.171,.227,.112,5.291)
 }
 box(ochre,0,1.951,3.721,2.337,1.417,.141)
 for(let i=0;i<5;i++)box(yellow,-1.114+i*.557,1.998,3.807,.094,1.312,.078)
 for(const Y of [1.341,2.635])box(yellow,0,Y,3.779,2.443,.101,.153)
 box(iron,0,.798,3.417,2.389,.332,.244)
 box(zinc,0,.45,3.652,2.331,.113,.113)
 box(white,0,.791,3.544,.488,.128,.021)
 for(let i=0;i<7;i++)box(iron,(i-3)*.046,.791,3.556,.025,.064,.006)
 for(const s of [-1,1]){
  box(iron,s*.789,.612,3.543,.087,.239,.226)
  box(0x881e13,s*.815,.782,3.551,.334,.171,.035)
  box(orange,s*1.069,.782,3.551,.144,.171,.035)
  box(white,s*.966,1.855,3.864,.329,.849,.023)
  for(let i=0;i<3;i++)b.plate(0xc62d11,x+s*.966,1.572+i*.282,z+3.881,[[-s*.16,.144],[s*.16,-.023],[s*.16,-.162],[-s*.16,-.01]],.008)
 }
}

// Station zero of a compact site marks the flash board.
export function compactSiteExtents(length){
 const total=T.MathUtils.clamp(length,18,50),front=Math.min(15,.4*total)
 return {front,rear:total-front}
}
export function makeWorksite({length=45,equipment='excavator',barrier='concrete',compact=false}={}){
 const group=new T.Group()
 group.name='Temporary lane closure'
 const kit={body:new Finish(),trim:new Finish(),shadow:new Finish(),flash:new Finish()}
 // In multi-event drives station zero is the flash board. The total
 // envelope includes the taper and must clear the adjoining events.
 const {front,rear}=compactSiteExtents(length)
 taper(kit,compact?front:undefined)
 channel(kit,compact?rear:(Number.isFinite(length)?T.MathUtils.clamp(length,25,90):45),barrier,compact?0:15)
 if(equipment==='excavator')excavator(kit,3.88,compact?-Math.min(13,rear*.5+1.5):-28)
 if(equipment==='truck')tipper(kit,3.899,compact?-Math.min(13,rear*.5+.25):-28)
 kit.body.mount(group,new T.MeshStandardMaterial({roughness:.674,metalness:.065,vertexColors:true}))
 kit.trim.mount(group,new T.MeshStandardMaterial({roughness:.268,metalness:.381,vertexColors:true}))
 kit.shadow.mount(group,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 const bulbs=new T.MeshBasicMaterial({vertexColors:true})
 kit.flash.mount(group,bulbs)
 // One steady, synchronised cadence driven by the replay clock.
 group.userData.update=t=>bulbs.color.setHex(Math.cos(2*pi*t)>-.3?0xffce26:0xce8519)
 group.userData.update(0)
 return group
}
