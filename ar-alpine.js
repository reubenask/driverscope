import * as T from 'three'

// Distances in metres. Only the distant ridgeline is tied to the horizon.
// The shore, pines, guard rail and reflectors move with the travelled distance.
const tau=2*Math.PI
const shade=(hex,k)=>new T.Color(hex).multiplyScalar(k)
function batch(){
 const xyz=[],rgb=[],uv=[],indices=[]
 function vertex(x,y,z,c,u=0,v=0){
  xyz.push(x,y,z);rgb.push(c.r,c.g,c.b);uv.push(u,v)
  return xyz.length/3-1
 }
 function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
 function finish(parent,name,material){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  g.setIndex(indices)
  if(material.map||material.userData.uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const mesh=new T.Mesh(g,material)
  mesh.name=name;parent.add(mesh)
  return g.index
 }
 return {vertex,quad,finish,get count(){return indices.length}}
}

// Periodic one-dimensional terrain noise with deterministic wrap at the seam.
function octave(random,n){
 const values=Array.from({length:n},()=>random()*2-1)
 return a=>{
  const x=((a%1+1)%1)*n,i=Math.floor(x)
  return T.MathUtils.lerp(values[i%n],values[(i+1)%n],x-i)
 }
}
function grainTexture(){
 // Independent seed so changing the texture does not rearrange the mountains.
 let seed=327
 const noise=Uint8Array.from({length:256*256},()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24)
 const grain=new T.DataTexture(noise,256,256,T.RedFormat)
 grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipMapLinearFilter
 grain.generateMipmaps=true
 grain.wrapS=grain.wrapT=T.RepeatWrapping
 grain.needsUpdate=true
 return grain
}
function ridge(horizon,random,far,grain){
 const b=batch(),n=far?1280:560,levels=far?20:8
 const fields=[18,41,98,220,504,1024].map(f=>octave(random,f))
 const snow=new T.Color(0xf6fcff),ice=new T.Color(0xa6c3df),rock=new T.Color(0x567193)
 const foothill=new T.Color(0x395575),forest=new T.Color(0x29414a)
 const haze=new T.Color(0xb9cddc)
 const mountain=(a,t)=>{
  const slope=a+.008*t+.003*Math.sin(t*7+a*70)
  let height=0
  for(let k=0;k<fields.length;k++)height+=fields[k](slope+t*.006*k)*.50**k
  return height
 }
 for(let i=0;i<=n;i++){
  const a=i/n
  const peak=far?60+29*mountain(a,0)+18*Math.cos(8*a*tau+.4):18+9*mountain(a,0)
  for(let j=0;j<=levels;j++){
   const t=j/levels,f=mountain(a,t),angle=a*tau
   const r=(far?319:245)-t*(far?60:25)+f*14
   const h=T.MathUtils.lerp(peak,-4,t)+t*(1-t)*30*f
   const tilt=(f-mountain(a-1/n,t))*4.3
   const light=T.MathUtils.clamp(.56+tilt*.47+.23*f,.09,.96)
   const snowline=T.MathUtils.smoothstep(h-14*Math.abs(tilt)-7*f+random()*11,43,59)
   const c=far?rock.clone().lerp(foothill,t).multiplyScalar(.48+light*.83).lerp(ice.clone().lerp(snow,light),snowline):
    forest.clone().lerp(foothill,1-t).multiplyScalar(.55+light*.61)
   c.lerp(haze,(far?.07:.025)+t*t*(far?.45:.09))
   const k=b.vertex(r*Math.sin(angle),h,-r*Math.cos(angle),c,a*12,h*.0043)
   if(i&&j)b.quad(k-levels-2,k-1,k,k-levels-1)
  }
 }
 const material=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
 // High ridges retain a distinct aerial silhouette in fair weather. They
 // disappear into actual scene fog when the visibility setting drops.
 material.onBeforeCompile=shader=>{
  shader.uniforms.rubble={value:grain}
  shader.vertexShader='varying vec2 ridgeUV;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ridgeUV=uv;')
  shader.fragmentShader='varying vec2 ridgeUV; uniform sampler2D rubble;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 p=ridgeUV;
   p.x+=.028*texture2D(rubble,p*.16).r+.006*texture2D(rubble,p*.76).r;
   float n=texture2D(rubble,p*.65).r*.44+texture2D(rubble,p*1.6).r*.32+texture2D(rubble,p*3.1).r*.24;
   float ice=smoothstep(.33,.86,vColor.r);
   float crag=smoothstep(.69,.90,n*1.14+ice*.23);
   diffuseColor.rgb*=clamp(1.0+(n-.50)*.98-crag*.40,.30,1.26);
  `).replace('#include <fog_fragment>',
   '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-smoothstep(80.,315.,fogFar));\n#endif')
 }
 material.userData.uv=true
 b.finish(horizon,far?'Snow ridge':'Forested foothills',material)
}

// Each tree is made from two crossed, alpha-tested, individually drawn
// silhouettes. Bake the needles once rather than issuing a draw per branch.
function branches(random){
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=512
 const c=canvas.getContext('2d')
 function branch(x,y,dx,dy,w,stroke){
  c.strokeStyle=stroke;c.lineWidth=w
  c.beginPath();c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.stroke()
 }
 for(let j=0;j<4;j++){
  const root=j*256+128
  branch(root,510,0,-500,5,'#4e4934')
  const base=410+random()*78
  for(let i=0;i<220;i++){
   const p=random(),y=p*base+8
   const sign=random()<.5?-1:1
   const reach=sign*(4+90*p**.82)*(.15+.85*random()),drop=reach*sign*(.09+random()*.43)-6
   branch(root,y,reach,drop,2,'#28382d')
   const tone=.37+random()*.41+.14*(1-p)+.12*(sign<0)
   const green='rgb('+[77,105,73].map(v=>Math.round(v*tone)).join(',')+')'
   for(let k=0;k<90;k++){
    const t=random(),u=root+reach*t,v=y+t*drop+Math.sin(Math.PI*t)*8
    branch(u,v,sign*random()*9,random()*(9+14*p)-9,.8+random()*2.2,green)
   }
  }
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map,side:T.DoubleSide,alphaTest:.32,vertexColors:true})
}

function fir(b,x,y,z,h,random){
 const u=Math.floor(random()*4)/4
 const tint=shade(random()>.5?0xe2ffff:0xffffcd,.81+random()*.63)
 const dark=tint.clone().multiplyScalar(.45)
 const r=h*(.23+random()*.08)
 const angle=random()*Math.PI/2
 for(let k=0;k<2;k++){
  const a=angle+k*Math.PI/2,v=r*Math.cos(a),w=r*Math.sin(a)
  const i=b.vertex(x-v,y,z-w,dark,u+.002,0)
  b.vertex(x+v,y,z+w,dark,u+.248,0)
  b.vertex(x+v,y+h,z+w,tint,u+.248,1)
  b.vertex(x-v,y+h,z-w,tint,u+.002,1)
  b.quad(i,i+1,i+2,i+3)
 }
}

function lake(block,random,bent,length){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=512
 const c=canvas.getContext('2d')
 c.fillStyle='#4599ac';c.fillRect(0,0,512,512)
 for(let i=0;i<8200;i++){
  c.fillStyle=random()<.48?'#c9eeff39':'#22517c32'
  c.fillRect(random()*512,random()*512,1+random()*22,.2+random()*1.1)
 }
 const map=new T.CanvasTexture(canvas)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.repeat.set(6,21*length/1210)
 map.anisotropy=8
 map.colorSpace=T.SRGBColorSpace
 const water=new T.Mesh(new T.PlaneGeometry(300,length,1,bent?length/2:1),new T.MeshBasicMaterial({map}))
 water.material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float distanceFade=1.0-smoothstep(0.0,.09, vMapUv.x);
   float streak=texture2D(map,vMapUv*vec2(.22,.62)).g;
   diffuseColor.rgb*=mix(vec3(.48,.62,.75),vec3(1.08,1.23,1.12),distanceFade);
   diffuseColor.rgb+=vec3(.8,.9,1.)*max(0.,streak-.25)*.75;
  `)
 }
 water.rotation.x=-Math.PI*.5;water.position.set(161.7,-.51,9-length/2);water.name='Glacial lake'
 block.add(water)
}

export function addAlpine(block,random,layout={}){
 const horizon=new T.Group(),grain=grainTexture()
 ridge(horizon,random,true,grain);ridge(horizon,random,false,grain)
 const {sections=11,leadIn=0}=layout,length=110*sections
 lake(block,random,layout.turn||leadIn,length)
 const trees=branches(random),solid=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 const precipitation=solid.userData.wetness=new T.Vector2()
 solid.onBeforeCompile=shader=>{
  shader.uniforms.precipitation={value:precipitation}
  shader.uniforms.grass={value:grain}
  shader.vertexShader='varying vec3 bank;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n bank=position;')
  shader.fragmentShader='varying vec3 bank; uniform vec2 precipitation; uniform sampler2D grass;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 p=bank.xz;
   float detail=texture2D(grass,p*.112).r*.50+texture2D(grass,p*.028).r*.36+texture2D(grass,p*.002).r*.65;
   float ground=smoothstep(12.3,12.9,abs(bank.x));
   diffuseColor.rgb*=mix(1.,clamp(.17+detail,.40,1.32),ground);
   vec3 drift=vec3(.76,.826,.918)*diffuse.r*clamp(.6+detail*.55,.72,1.1);
   diffuseColor.rgb=mix(diffuseColor.rgb,drift,precipitation.y*ground*smoothstep(.24,.56,detail));
  `)
 }
 const slope=octave(random,36),swell=octave(random,7)
 function elevation(x,z){
  const a=(9-z)/length
  if(x>0)return -.027-.05*(x-11.7)-.32*Math.max(0,x-14.9)+Math.min(.17,(x-11.7)*.09)*slope(a)
  const d=-x-11.7
  return -.027+d*(.22+.12*swell(a)+.11*slope(a+d*.001))
 }
 const rail=[],banks=[]
 for(let section=0;section<sections;section++){
  const b=batch(),plants=batch(),spans=[],pines=[],verge=[]
  const z0=9-110*section
  for(const s of [-1,1]){
   const x0=12.19*s
   for(let j=0;j<=55;j++){
    const z=z0-j*2
    const width=s===1?10:48
    for(let i=0;i<=width;i++){
     const x=(11.7+i*1.25)*s
     const color=shade(i<1?0x807d72:s===1?0x958c60:0x79834d,.59+random()*.45)
     const k=b.vertex(x,elevation(x,z),z,color)
     if(!layout.turn&&s<0&&i>0&&i<=12)verge.push({k,station:-z-leadIn})
     if(j&&i)b.quad(k-1,k,k-width-1,k-width-2)
     if(s<0&&i>2&&random()<(i<9?.033:.11)){
      const first=plants.count
      fir(plants,x,elevation(x,z)-.66,z,4+random()*11,random)
      if(i<=12)pines.push({center:-z,side:s,first,end:plants.count,tree:true})
     }
    }
   }
   for(let j=0;j<22;j++){
    const z=z0-j*5,x=x0+s*.14*Math.sin(Math.PI*j/22)
    const next=x0+s*.14*Math.sin(Math.PI*(j+1)/22)
    // A slip road has its own permanent gap. Crossing gaps vary by drive.
    if(layout.slip&&s===1&&Math.abs(-z+2.5-layout.slip)<110)continue
    const first=b.count
    // Galvanised W-beam, timber posts and amber delineators.
    const profile=[[0,.40,0x69717a],[-.08,.46,0x82898a],[0,.54,0xd1d7d4],[-.08,.62,0x737f86],[0,.71,0xe6e5d7]]
    for(const [off,h,col] of profile){
     const c=new T.Color(col)
     const k=b.vertex(x+s*off,h,z,c)
     b.vertex(next+s*off,h,z-5,c)
     if(h>.4)b.quad(k-2,k-1,k+1,k)
    }
    const post=shade(0x6a6255,1)
    const k=b.vertex(x-.06,-.22,z,post)
    b.vertex(x+.06,-.22,z,post)
    b.vertex(x+.06,.74,z,post)
    b.vertex(x-.06,.74,z,post)
    b.quad(k,k+1,k+2,k+3)
    if(!(j%2)){
     const amber=new T.Color(s===1?0xffbe53:0xefefe7)
     const p=b.vertex(x-.055,.72,z,amber)
     b.vertex(x+.055,.72,z,amber);b.vertex(x+.055,.8,z,amber);b.vertex(x-.055,.8,z,amber)
     b.quad(p,p+1,p+2,p+3)
    }
    spans.push({center:-z+2.5,side:s,first,end:b.count})
    if(s===1&&random()<.16){
     const px=13.8+random()*1.08
     const first=plants.count
     fir(plants,px,elevation(px,z)-.3,z,3+random()*6,random)
     pines.push({center:-z,side:s,first,end:plants.count,tree:true})
    }
   }
  }
  const index=b.finish(block,'Banks and safety rail',solid)
  const pos=block.children.at(-1).geometry.attributes.position
  for(const {k,station} of verge)banks.push({pos,k,station,ground:pos.getY(k)})
  for(const span of spans)rail.push({...span,index,original:index.array.slice(span.first,span.end),open:false})
  const plantIndex=plants.finish(block,'Spruce stands',trees)
  for(const span of pines)rail.push({...span,index:plantIndex,original:plantIndex.array.slice(span.first,span.end),open:false})
 }
 // A shared road can be revisited with a different sequence or no crossing.
 // Toggle only the affected beam, posts and reflectors, leaving the banks,
 // seeded terrain and the number of cached landscapes unchanged.
 let current=''
 horizon.userData.setOpenings=(stations=[],period=1210)=>{
  const key=JSON.stringify(stations)
  if(key===current)return
  current=key
  // Grade a short approach into the hillside for a transverse street.
  // Keep the original heights for every subsequent unmodified drive.
  const streets=stations.filter(s=>s.street)
  let graded=false
  for(const {pos,k,station,ground} of banks){
   const flat=streets.some(s=>Math.abs(station-s.station)<7)
   const y=flat?Math.min(ground,-.03):ground
   if(pos.getY(k)!==Math.fround(y)){
    pos.setY(k,y)
    pos.needsUpdate=true
    graded=true
   }
  }
  for(const span of rail){
   const open=stations.some(s=>{
    // Shared road crossings and auxiliary lanes also clear trees from
    // the paved extension. Numeric stations retain the legacy rail gap.
    const range=typeof s==='object'
    if(range?s.rightOnly&&span.side<0:span.tree)return false
    if(span.tree&&span.side<0&&!s.street)return false
    const delta=span.center-(range?s.station:s)
    const along=leadIn?delta-leadIn:layout.turn?delta-160:delta-period*Math.round(delta/period)
    return Math.abs(along)<(range?s.radius:5)
   })
   if(span.open===open)continue
   const {index,original,first,end}=span
   if(open)index.array.fill(original[0],first,end)
   else index.array.set(original,first)
   index.needsUpdate=true
   span.open=open
  }
  return graded
 }
 return horizon
}
