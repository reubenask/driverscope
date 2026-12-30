// Metres, ground at y = 0, forward along -Z. One shared set of surfaces
// per body style. Vertex colours group chrome, trim and tyre details by finish.
import * as T from 'three'

const mix=(a,b,t)=>a+(b-a)*t
const clamp=x=>Math.max(0,Math.min(1,x))
const tau=2*Math.PI
const shells=new Map()
const point=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const ramp=(table,z)=>{
 const i=table.findIndex(p=>p[0]>=z)
 if(i<=0)return table[i===0?0:table.length-1]
 const a=table[i-1],b=table[i]
 return point(a,b,(z-a[0])/(b[0]-a[0]))
}

// Each patch shares its interior normals. Adjacent patches meet along
// intentional creases such as the shoulder, wheel opening and window belt.
class Finish{
 constructor(){
  this.positions=[];this.colors=[];this.faces=[]
 }
 patch(nx,ny,fn,c=0xffffff){
  const start=this.positions.length/3,constant=typeof c!=='function'
  const rgb=constant&&new T.Color(c)
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   const u=i/nx,v=j/ny,p=fn(u,v)
   this.positions.push(...p)
   const col=constant?rgb:new T.Color(c(u,v))
   this.colors.push(col.r,col.g,col.b)
   if(i&&j){
    const k=start+j*(nx+1)+i,l=k-nx-1
    this.faces.push(l-1,l,k,k,k-1,l-1)
   }
  }
 }
 strip(a,b,c){
  this.patch(a.length-1,1,(u,v)=>(v?b:a)[Math.round(u*(a.length-1))],c)
 }
 box(x,y,z,w,h,d,c){
  const pts=[[-1,-1],[-1,1],[1,1],[1,-1],[-1,-1]]
  const ring=s=>pts.map(([a,b])=>[x+w*a/2,y+h*b/2,z+s*d/2])
  const a=ring(-1),b=ring(1)
  this.strip(a,b,c)
  for(const r of [a,b])this.strip([r[0],r[1]],[r[3],r[2]],c)
 }
 geometry(){
  const buffer=new T.BufferGeometry()
  buffer.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  buffer.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  buffer.setIndex(this.faces)
  buffer.computeVertexNormals()
  return buffer
 }
}

function wheelMesh(){
 const f=new Finish(),ring=(r,x,a)=>[x,r*Math.cos(a),r*Math.sin(a)]
 const rolls=[[0,-.1],[.279,-.1],[.334,-.083],[.34,-.056],[.34,.055],[.337,.082],[.323,.102],[.29,.112],[.261,.111],[.254,.11],[.24,.109],[.233,.084],[.23,.032],[0,.032]]
 const colors=[0x171719,0x27292a,0x222324,0x17181a,0x242626,0x292a2b,0x232426,0x1e2021,0x151719,0xb2bbc2,0x656771,0x38393e,0x14161a]
 for(let i=1;i<rolls.length;i++){
  const a=rolls[i-1],b=rolls[i]
  f.patch(24,1,(u,v)=>ring(...(v?b:a),u*tau),colors[i-1])
 }
 f.patch(20,1,(u,v)=>ring(v*.19,.036,u*tau),0x565b62)
 for(let i=0;i<8;i++){
  const a=tau*i/8
  for(const side of [-1,1]){
   f.patch(1,2,(u,v)=>ring(mix(.046,.25,v),.108-.019*Math.sin(v*Math.PI),a+side*(.05+v*.14)+(u-.5)*(.24-.145*v)),0xa8b2bb)
  }
 }
 f.patch(12,1,(u,v)=>ring(v*.075,.11,u*tau),0x33373c)
 f.patch(12,1,(u,v)=>ring(v*.035,.111,u*tau),0xb2b7bb)
 return f.geometry()
}

function design(suv){
 const body=new Finish(),metal=new Finish(),glass=new Finish(),dark=new Finish(),tail=new Finish(),lamp=new Finish()
 const wheelZ=[-1.44,1.43],lift=suv?.094:0
 // longitudinal section, half width and shoulder height
 const sections=[
  [-2.34,.701,.627],[-2.316,.778,.69],[-2.255,.85,.749],[-2.11,.896,.788],
  [-1.85,.919,.835],[-1.49,.928,.88],[-1.12,.918,.902],[-.56,.909,.924],
  [.22,.909,.947],[.84,.92,.972],[1.32,.936,.996],[1.74,.931,1.016],
  [2,.924,1.02],[2.19,.899,1.009],[2.292,.84,.997],[2.348,.736,.973]
 ]
 const hip=z=>ramp(sections,z)[2]+lift
 const wid=z=>ramp(sections,z)[1]
 const arch=z=>Math.abs(z-wheelZ[0])<.41?z-wheelZ[0]:z-wheelZ[1]
 const cut=z=>{
  const d=Math.abs(arch(z))
  const r=suv?.393:.379
  return d<r?.341+Math.sqrt(r*r-d*d):.165+lift*.5
 }
 const belt=(z,side,a=1)=>[wid(z)*side*a,hip(z),z]
 const Z=sections.map(([z])=>z)
 for(const z of wheelZ){
  const r=suv?.393:.379
  for(let i=0;i<=16;i++)Z.push(z+(r-.00001)*Math.cos(i*Math.PI/16))
  Z.push(z-r-.001,z+r+.001)
 }
 Z.sort((a,b)=>a-b)
 const rails=[[-.086,0],[-.036,.08],[-.029,.185],[-.036,.27],[-.018,.48],[-.004,.76],[-.002,.81],[-.007,.835],[0,.887],[.003,.935],[0,1]]
 function section(side,z,offset=0){
   const low=cut(z)
   return rails.map(([x,p])=>[side*(wid(z)+x*(low>.28?.37:1)+offset),mix(low,hip(z),p),z])
  }
 for(const side of [-1,1]){
  body.patch(Z.length-1,rails.length-1,(u,v)=>section(side,Z[Math.round(u*(Z.length-1))])[Math.round(v*(rails.length-1))])
  const rim=Z.map(z=>[side*(wid(z)-.03),cut(z),z])
  dark.strip(rim,rim.map(([x,y,z])=>[x-side*.263,y,z]),0x181b1e)
  for(const z of wheelZ){
   const r=suv?.393:.379
   const lip=(u,v)=>{
    const q=Math.PI*u,x=z+(r+.018*v)*Math.cos(q)
    return [side*(wid(x)-.031+.023*v),.341+(r+.018*v)*Math.sin(q),x]
   }
   ;(suv?dark:body).patch(16,1,lip,suv?0x282c31:0xffffff)
  }
  dark.box(side*.862,.182+lift*.4,0,.083,.09,2.10,0x202629)
  metal.box(side*.904,.213+lift*.4,0,.008,.015,2.08,0x999fa3)
 }
 const top=(z,u)=>[wid(z)*u,hip(z)+.046*(1-u*u)+.017*Math.exp(-((Math.abs(u)-.79)**2)/.011),z]
 body.patch(18,sections.length-1,(u,v)=>top(sections[Math.round(v*(sections.length-1))][0],2*u-1))
 for(const s of [-1,1]){
  dark.patch(7,1,(u,v)=>{
   const p=top(mix(-2.285,-1.06,u),s*(.68+u*.11+.009*v))
   return [p[0],p[1]+.002,p[2]]
  },0x34363d)
 }
 // Greenhouse with curved front and back glass, a solid roof, inset
 // window frames, black B pillars and a thin polished belt moulding.
 const roof=1.486+(suv?.219:0),front=-1.16,rear=suv?2.173:1.786
 const nodes=[
  [front,hip(front)+.043,.781],[-.96,hip(front)+.158,.75],[-.58,roof-.177,.705],
  [-.33,roof-.093,.69],[-.18,roof-.059,.681],[.18,roof-.041,.68],
  [.56,roof-.047,.685],[suv?1.53:.845,roof-.066,.697],
  [suv?1.82:1.04,roof-.113,.71],[suv?1.99:1.45,mix(roof,hip(rear),.618),.749],
  [rear,hip(rear)+.046,.79]
 ]
 function roofPoint(u,z){
  const [,h,w]=ramp(nodes,z)
  return [u*w,h+.052*(1-u*u),z]
 }
 for(let i=1;i<nodes.length;i++){
  const panel=i<=3||i>=9?glass:body
  panel.patch(12,1,(u,v)=>roofPoint(2*u-1,nodes[i-1+v][0]),panel===glass?0x192532:0xffffff)
 }
 for(const side of [-1,1]){
  const edge=(z,v)=>point(belt(z,side),roofPoint(side,z),v)
  const cabin=(u,v)=>edge(nodes[Math.round(u*(nodes.length-1))][0],v)
  body.patch(nodes.length-1,1,cabin)
  const paneStart=front+.125,paneEnd=rear-(suv?.29:.334)
  const pane=(z,v,offset=0)=>{
   const [,h]=ramp(nodes,z),distance=h-hip(z)
   const t=mix(.035/distance,1-.045/distance,v)
   const p=edge(z,t)
   p[0]+=side*(.006+offset)
   return p
  }
  const az=[paneStart,...nodes.map(([z])=>z).filter(z=>z>paneStart&&z<paneEnd),paneEnd]
  const at=u=>az[Math.round((az.length-1)*u)]
  glass.patch(az.length-1,1,(u,v)=>pane(at(u),v),0x182433)
  metal.patch(az.length-1,1,(u,v)=>pane(at(u),v*.032,.003),0xa8b0b8)
  dark.patch(az.length-1,1,(u,v)=>pane(at(u),1-v*.032,.003),0x1c2025)
  dark.patch(1,1,(u,v)=>pane(.195-.076*v+.089*u,v,.005),0x101418)
  dark.patch(1,1,(u,v)=>pane(1.04-.083*v+.023*u,v,.004),0x192328)
  for(const z of [-.894,.218,1.27]){
   const stops=section(side,z,.003).filter(p=>p[1]>(z>1?.77:.21))
   dark.strip(stops,stops.map(([x,y,z])=>[x,y,z+.006]),0x272b30)
  }
  for(const z of [.042,1.105]){
   dark.box(side*(wid(z)+.004),hip(z)-.097,z,.021,.032,.181,0x272a2e)
   metal.box(side*(wid(z)+.017),hip(z)-.092,z,.014,.019,.168,0xbabcc0)
  }
  const mirror=(u,v,add)=>{
   const a=u*tau,b=(v-.5)*Math.PI
   return [side*(.978+(.143+add)*Math.cos(a)*Math.cos(b)),1.014+lift+.068*Math.sin(b),-.843+.095*Math.sin(a)*Math.cos(b)]
  }
  dark.box(side*.905,.982+lift,-.837,.165,.045,.078,0x1c2022)
  body.patch(12,6,(u,v)=>mirror(u,v,0))
  glass.patch(6,3,(u,v)=>mirror(.048+.407*u,.22+v*.52,.004).map((p,i)=>i===2?p+.006:p),0x52646f)
 }
 // Facias follow the profile ends; black air openings, lamps and trim
 // sit on a gently crowned corner radius, rather than on a flat plate.
 const face=(front,x,y,out=0)=>{
  const z=front?-2.34:2.348
  const d=Math.abs(x)
  const bend=.031*d*d+Math.max(0,d-.62)**2*1.02
  return [x,y+lift,z+(front?-1:1)*(.065-bend+out)]
 }
 for(const f of [true,false]){
  const z=f?-2.34:2.348,H=hip(z)-lift,W=wid(z)
  body.patch(16,6,(u,v)=>{
   const x=u*2-1,y=mix(.165,H,v)
   const p=face(f,x*(W-.087*(1-v)**5),y,-.057*Math.abs(v-.57)**2*4)
   if(v===1)return top(z,x)
   return p
  })
  // Wrap around corner panels where the bumper meets the quarter.
  for(const side of [-1,1]){
   body.patch(6,2,(u,v)=>{
    const x=mix(W-.06,.897,u),y=mix(.226,H-.008,v)
    return face(f,side*x,y,-.029*(v-.5)**2*4-.052*u**6)
   })
   dark.patch(8,1,(u,v)=>face(f,side*(.47+.31*u),.29+.013*u+.049*v,.013),0x191c20)
   metal.patch(6,1,(u,v)=>face(f,side*(.425+.322*u),.283+.008*u+.011*v,.02),0x798087)
  }
  dark.patch(14,1,(u,v)=>face(f,(2*u-1)*(.72-.05*v),.17+.116*v,.006),0x181b20)
  const y=f?.437:.687
  dark.patch(8,1,(u,v)=>face(f,(2*u-1)*.29,y-.075+.15*v,.028),0x161b21)
  metal.patch(8,1,(u,v)=>face(f,(2*u-1)*.267,y-.057+.114*v,.03),0xdfe3e3)
  for(let i=0;i<7;i++){
   const X=(i-3)*.046+(i>2?.012:-.01)
   dark.patch(1,1,(u,v)=>face(f,X+.029*(u-.5),y-.029+.058*v,.033),0x454b4d)
  }
 }
 // Front grille and projector strips
 dark.patch(12,1,(u,v)=>face(true,(2*u-1)*(.355+.074*v),.324+.307*v,.014),0x161b20)
 for(let i=0;i<7;i++)metal.patch(10,1,(u,v)=>face(true,(2*u-1)*(.34+.012*i),.36+i*.04+.006*v,.017),0x555d63)
 for(const s of [-1,1]){
  const front=(u,v)=>face(true,s*(.395+.43*u),.529+.043*u+(.129-.041*u)*v,.014)
  glass.patch(8,1,front,0x35404b)
  lamp.patch(8,1,(u,v)=>front(u,.7+.165*v).map((x,i)=>i===2?x-.012:x))
  const rear=(u,v,off)=>face(false,s*(.221+.634*u),.79+.045*u+(.052+.061*u)*v,.015+off)
  dark.patch(10,1,(u,v)=>rear(u,v,0),0x38131b)
  tail.patch(10,1,(u,v)=>rear(u,.68+.247*v,.006))
  tail.patch(10,1,(u,v)=>rear(.58+.42*u,.18+.143*v,.007))
  tail.patch(1,1,(u,v)=>rear(.949+.05*u,.2+v*.61,.008))
  dark.patch(6,1,(u,v)=>face(false,s*(.508+.193*u),.429+.012*u+.036*v,.009),0x461a20)
  dark.patch(9,1,(u,v)=>face(false,s*(.54+.048*u+.006*v),.76-.31*u,.006),0x25282b)
 }
 dark.patch(14,1,(u,v)=>face(false,.793*(2*u-1),.449+.009*v,.007),0x282d31)
 metal.patch(14,1,(u,v)=>face(false,.576*(2*u-1),.757+.012*v,.01),0xafb7bd)
 if(suv)body.box(0,roof-.06,1.832,1.465,.052,.28,0xe0e4e7)
 return {body:body.geometry(),metal:metal.geometry(),dark:dark.geometry(),glass:glass.geometry(),tail:tail.geometry(),lamp:lamp.geometry(),wheel:wheelMesh(),wheelZ}
}

function contactPatch(){
 const g=new T.PlaneGeometry(2.98,6.16,14,24)
 g.rotateX(-Math.PI/2)
 const a=g.attributes.position,cols=[]
 for(let i=0;i<a.count;i++){
  const r=Math.hypot(Math.max(0,Math.abs(a.getX(i))-.71),Math.max(0,Math.abs(a.getZ(i))-1.94))
  cols.push(.016,.018,.021,Math.exp(-r*r*7.8)*.91)
 }
 g.setAttribute('color',new T.Float32BufferAttribute(cols,4))
 return g
}
const shadow=contactPatch()
const physical=(color,metalness,roughness,environment=1)=>new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:environment,vertexColors:true,side:T.DoubleSide})

export function makeCar({paint=0x537696,suv=false}={}){
 if(!shells.has(suv))shells.set(suv,design(suv))
 const model=shells.get(suv),car=new T.Group()
 car.name=suv?'Touring crossover':'Executive sedan'
 const lenses=physical(0xa2030b,.25,.23)
 const parts={
  body:physical(paint,.55,.246,1.4),
  metal:physical(0xe4e7ea,.54,.29),
  dark:physical(0xffffff,.24,.46,.66),
  glass:physical(0xffffff,.44,.14,.8),
  tail:lenses,
  lamp:new T.MeshBasicMaterial({color:0xe9f7ff,side:T.DoubleSide})
 }
 for(const [k,m] of Object.entries(parts)){
  const mesh=new T.Mesh(model[k],m)
  mesh.castShadow=k==='body'
  car.add(mesh)
 }
 const wheels=new T.InstancedMesh(model.wheel,physical(0xffffff,.29,.43,.65),4)
 const m=new T.Matrix4(),flip=new T.Matrix4().makeRotationY(Math.PI)
 car.add(wheels)
 const under=new T.Mesh(shadow,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
 under.position.y=.012
 car.add(under)
 car.userData.move=(metres,braking=false)=>{
  const turn=-metres/.34
  let k=0
  for(const s of [-1,1])for(const z of model.wheelZ){
   m.makeRotationX(turn)
   if(s<0)m.multiply(flip)
   m.setPosition(s*.817,.34,z)
   wheels.setMatrixAt(k++,m)
  }
  wheels.instanceMatrix.needsUpdate=true
  lenses.emissive.setHex(braking?0xff1612:0xcc0e09)
  lenses.emissiveIntensity=braking?2.45:.6
 }
 car.userData.move(0)
 return car
}
