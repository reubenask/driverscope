// Fixed scenery, in metres relative to the centre of the first overpass.
// Each span has its own horizontal alignment. Only the ground road carries
// the study vehicle. Decks, bearings, piers and fittings share one draw call.
import * as T from 'three'

const zinc=0x8c989c,edge=0xc6c7bf,concrete=0xa7a59f,soffit=0x78797a
const steel=0x586976,underside=0x3a444c,rubber=0x262d30
const world=(x,y,z)=>[x,y,z]
function batch(shade=false){
 const positions=[],colors=[],indices=[],palette=new Map()
 function face(c,a,b,d,e,opacity){
  if(!palette.has(c))palette.set(c,new T.Color(c))
  const n=positions.length/3,colour=palette.get(c)
  let i=0
  for(const p of [a,b,d,e]){
   positions.push(p[0],p[1],p[2])
   colors.push(colour.r,colour.g,colour.b)
   if(shade)colors.push(opacity[i++])
  }
  indices.push(n,n+1,n+2,n,n+2,n+3)
 }
 function box(f,c,x,y,z,w,h,d){
  const v=[]
  for(const u of [-1,1])for(const a of [-1,1])for(const b of [-1,1])
   v.push(f(x+u*w/2,y+a*h/2,z+b*d/2))
  for(const [a,b,d,e] of [[0,1,3,2],[5,4,6,7],[0,4,5,1],[3,7,6,2],[4,0,2,6],[1,5,7,3]])face(c,v[a],v[b],v[d],v[e])
 }
 function mount(parent){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,shade?4:3))
  g.setIndex(indices)
  if(!shade)g.computeVertexNormals()
  const mat=shade?new T.MeshBasicMaterial({transparent:true,vertexColors:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}):
    new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.78,metalness:.065})
  const m=new T.Mesh(g,mat)
  m.name=shade?'Flyover shade':'Concrete spans and steelwork'
  parent.add(m)
 }
 return {face,box,mount}
}

// Expand each cross section along the local tangent. The upper connector
// crosses the lower deck obliquely without a support on either carriageway.
function viaduct(body,shadow,upper,shared){
 const {face,box}=body
 const z=upper?x=>-32-.99*x+.004*x*x:x=>.13*x+.0007*x*x
 const slope=upper?x=>-.99+.008*x:x=>.13+.0014*x
 const h=upper?x=>15.95-.009*x:x=>7.85+.006*x
 const half=upper?4.95:8.7,from=upper?-102:-64,to=190
 const piers=upper?[-88,-68,-46,-16.8,18,53,91,130,169]:[-47,-15.5,15.5,47,78,109,140,171]
 const local=x=>{
  const k=slope(x),u=1/Math.hypot(1,k),v=k*u
  return (a,y,w)=>[x+a*u-w*v,h(x)+y,z(x)+a*v+w*u]
 }
 const band=(a,b,c,offset,y,width,height)=>{
  const left=offset-width/2,right=offset+width/2
  for(const [w0,y0,w1,y1] of [[left,y-height,left,y],[left,y,right,y],[right,y,right,y-height],[right,y-height,left,y-height]])
   face(c,a(0,y0,w0),a(0,y1,w1),b(0,y1,w1),b(0,y0,w0))
 }
 const girders=upper?[-2.8,0,2.8]:[-7,-4.2,-1.4,1.4,4.2,7]
 for(let x=from;x<to;){
  const step=Math.abs(x)>62?9:3,a=local(x),b=local(x+step)
  band(a,b,soffit,0,0,2*half,.38)
  for(const w of girders){
   band(a,b,steel,w,-.38,.19,1.23)
   band(a,b,underside,w,-1.6,.65,.115)
  }
  for(const side of [-1,1]){
   const w=(half-.19)*side
   band(a,b,concrete,w,.69,.38,1.17)
   band(a,b,edge,w,.74,.437,.07)
   band(a,b,steel,w,.02,.395,.116)
   band(a,b,zinc,w,1.21,.104,.1)
   box(a,zinc,0,.96,w,.09,.46,.09)
   box(a,soffit,0,.35,w+.194*side,.026,.64,.018)
   if((x-from)%27===0&&(upper||Math.abs(x+31)>12)){
    box(a,zinc,0,4.11,w,.117,6.99,.117)
    box(a,zinc,0,7.53,w-.67*side,.102,.12,1.48)
    box(a,steel,0,7.52,w-1.42*side,.29,.145,.83)
    box(a,edge,0,7.438,w-1.42*side,.235,.025,.75)
   }
  }
  if((x-from)%9===0)box(a,underside,0,-.975,0,.115,1.08,half*2-3.4)
  x+=step
 }
 for(const pier of piers){
  // The lower bridge spans the collector lane. The diagonal upper bridge
  // also clears a possible transverse street about 50 m after the stack.
  const x=shared&&pier>0&&pier<20?(upper?30:20.5):pier
  const f=local(x),width=upper?7.4:15.2
  // Elastomer pads, cap beams, flared concrete hammerheads and footings.
  for(const w of girders)box(f,rubber,0,-1.815,w,.85,.2,.79)
  box(f,concrete,0,-2.36,0,2.4,.89,width)
  for(const w of upper?[0]:[-4.5,4.5]){
   const y0=-h(x)-3.5
   box(f,soffit,0,y0+1.78,w,2.56,3.56,2.75)
   box(f,concrete,0,(y0-2.8)/2,w,1.79,-2.8-y0,1.96)
   for(const side of [-1,1]){
    const lo=w+side*.96,hi=w+side*2.85,base=w+side*1.12
    for(const a of [-1,1])face(concrete,f(a,-4.29,base),f(a,-2.8,hi),f(a,-2.8,lo),f(a,-4.29,lo))
    face(soffit,f(-1,-4.29,base),f(1,-4.29,base),f(1,-2.8,hi),f(-1,-2.8,hi))
   }
  }
 }
 // Small numbered bridge plates rather than directional instructions.
 if(!upper)for(const x of [-15.5,15.5]){
  const y=2.76-h(x),f=local(x)
  box(f,edge,0,y,5.51,.91,.58,.055)
  box(f,0x195373,0,y,5.546,.865,.543,.02)
  for(const u of [-.172,.172]){
   for(const v of (u<0?[-.16,.16]:[-.16,0,.16]))box(f,edge,u,y+v,5.56,.226,.041,.013)
   for(const v of [-.1,.1])box(f,edge,u+v,y,5.56,.043,.346,.013)
  }
 }
 // Project a soft footprint onto the whole carriageway. This spans beyond
 // the near-field dynamic shadow map, so no hard edge travels with the car.
 const spread=half+1.2
 const stops=[[-spread,0],[-half+.3,.31],[half-.3,.31],[spread,0]]
 for(let i=0;i<12;i++){
  const point=(j,w)=>{
   const x=-11.68+j*23.36/12,t=x-h(x)*.5
   return world(x,.009,z(t)+w*Math.hypot(1,slope(t))-.27*h(x))
  }
  for(let k=1;k<stops.length;k++){
   const [u,a]=stops[k-1],[v,b]=stops[k]
   shadow.face(0x0b1621,point(i,u),point(i,v),point(i+1,v),point(i+1,u),[a,b,b,a])
  }
 }
}

export function makeInterchange(shared=false){
 const group=new T.Group(),body=batch(),shade=batch(true)
 group.name='Stack interchange'
 viaduct(body,shade,false,shared)
 viaduct(body,shade,true,shared)
 body.mount(group)
 shade.mount(group)
 return group
}
