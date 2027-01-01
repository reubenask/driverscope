import * as T from 'three'

// The carriageway and the event trajectories are shared with the other
// environments. Keep every field, gate and tree in road coordinates so the
// same mesh can be projected into both the windscreen and the rear mirror.
const colour=(hex,light=1)=>new T.Color(hex).multiplyScalar(light)
function batch(){
 const xyz=[],rgb=[],uv=[],faces=[]
 function vertex(x,y,z,c,u=0,v=0){
  xyz.push(x,y,z);rgb.push(c.r,c.g,c.b);uv.push(u,v)
  return xyz.length/3-1
 }
 function quad(a,b,c,d){faces.push(a,b,c,a,c,d)}
 function face(c,a,b,d,e){
  quad(vertex(...a,c),vertex(...b,c),vertex(...d,c),vertex(...e,c))
 }
 function mount(block,name,material){
  if(!faces.length)return
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  if(material.map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  const mesh=new T.Mesh(g,material)
  mesh.name=name
  block.add(mesh)
 }
 return {vertex,quad,face,mount}
}

// Small windbreaks, a clipped hedge and two varieties of spreading oak.
// Generate four crown textures once, with warm upper leaves and shaded
// lower forks. Crossed sheets keep the row of trees inexpensive at a bend.
function canopy(random){
 const size=384,canvas=document.createElement('canvas')
 canvas.width=size*4;canvas.height=size
 const g=canvas.getContext('2d')
 g.lineCap='round'
 for(let i=0;i<4;i++){
  const hedge=i===3,root=i*size+192,top=hedge?116:155
  const palette=Array.from({length:32},(_,k)=>{
   const light=.21+k/24
   return 'rgb('+[i===1?107:88,115,i===2?76:51].map(c=>Math.round(c*light)).join(',')+')'
  })
  function limb(x,y,u,v,width,colour){
   g.strokeStyle=colour;g.lineWidth=width
   g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  const clusters=[]
  const fork=root+random()*12-6
  if(!hedge){
   limb(root,376,fork,253,13,'#413935')
   limb(root-4,376,fork-3,253,4,'#786954')
  }
  for(let n=0;n<23;n++){
   const a=2.4*n,r=.43+.57*random()
   const x=root+Math.cos(a)*r*121,y=top+Math.sin(a)*r*(hedge?61:107)
   const mx=fork+(x-fork)*.52,my=y+30+random()*37
   if(!hedge){
    limb(fork,207+random()*79,mx,my,2+random()*6,'#484037')
    limb(mx,my,x,y,2.5,'#645846')
   }
   for(let j=0;j<6;j++){
    const u=x+random()*49-24,v=y+random()*47-23
    if(!hedge)limb(mx,my,u,v,1.2,'#544941')
    clusters.push({x:u,y:v})
   }
  }
  clusters.sort((a,b)=>b.y-a.y)
  for(const {x,y} of clusters){
   const light=6+random()*10+11*(1-y/245)
   for(let j=0;j<162;j++){
    const a=random()*Math.PI*2,r=Math.sqrt(random())
    const dx=r*32*Math.cos(a),dy=r*(hedge?96:24)*Math.sin(a)
    const index=Math.round(light-.19*dx-.34*dy+14*random()-8)
    g.fillStyle=palette[Math.max(0,Math.min(31,index))]
    g.fillRect(x+dx,y+dy,1+random()*4,1+random()*5)
   }
  }
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map,alphaTest:.38,side:T.DoubleSide,vertexColors:true})
}

function plant(b,x,y,z,h,w,tile,angle,tint){
 const dark=tint.clone().multiplyScalar(.46)
 for(const a of [angle,angle+Math.PI*.5]){
  const u=tile*.25,dx=Math.cos(a)*w*.5,dz=Math.sin(a)*w*.5
  const k=b.vertex(x-dx,y,z-dz,dark,u+.002,0)
  b.vertex(x+dx,y,z+dz,dark,u+.248,0)
  b.vertex(x+dx,y+h,z+dz,tint,u+.248,1)
  b.vertex(x-dx,y+h,z-dz,tint,u+.002,1)
  b.quad(k,k+1,k+2,k+3)
 }
}

// Bake paired trunk and soft canopy shadows into the terrain vertices. The
// same local light direction is used on both banks. Shade the neighbours
// of each patch too, to keep the shadows continuous across mesh boundaries.
function shadePasture(mesh,shadows){
 const {position,color}=mesh.geometry.attributes
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),z=position.getZ(i)
  let light=1
  for(const tree of shadows){
   const dz=z-tree.z,dx=x-tree.x
   if(Math.abs(dz)>tree.w||Math.abs(dx)>tree.w+tree.offset)continue
   const root=(dx*dx+dz*dz)*.09
   const u=(dx-tree.offset)/tree.w,v=(dz+tree.offset*.24)/tree.w
   const crown=u*u+v*v*1.36
   light=Math.min(light,.26+.74*Math.min(1,root),.42+.58*Math.min(1,crown))
  }
  color.setXYZ(i,color.getX(i)*light,color.getY(i)*light,color.getZ(i)*light)
 }
}

function fields(random){
 const texels=new Uint8Array(256*256)
 for(let i=0;i<texels.length;i++)texels[i]=random()*256
 const map=new T.DataTexture(texels,256,256,T.RedFormat)
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.generateMipmaps=true
 map.wrapS=map.wrapT=T.RepeatWrapping;map.needsUpdate=true
 const m=new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide})
 const wetness=m.userData.wetness=new T.Vector2()
 m.onBeforeCompile=shader=>{
  shader.uniforms.weather={value:wetness}
  shader.fragmentShader='uniform vec2 weather;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   float edge=smoothstep(15.,26.,abs(p.x));
   float grain=texture2D(map,p*.084).r*.35+texture2D(map,p*.015).r*.36+texture2D(map,p*.0026).r*.29;
   float crop=sin((p.x+.28*p.y+grain*.12)*6.4);
   float detail=.20+grain*1.6+edge*crop*.065;
   float fenceShadow=.59+.41*smoothstep(.0,.9,abs(abs(p.x)-13.6));
   diffuseColor.rgb*=detail*fenceShadow*(1.-weather.x*.25);
  `).replace('#include <color_fragment>',`
   #include <color_fragment>
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.83,.88)*diffuse.r*detail,weather.y*smoothstep(.13,.57,grain));
  `)
 }
 return m
}

function fence(b,x,z){
 const post=colour(0x715744),sun=colour(0xa08769),dark=colour(0x584334)
 const a=x-.075,c=x+.075
 b.face(post,[a,-.25,z],[c,-.25,z],[c,1.16,z],[a,1.16,z])
 for(const u of [a,c])b.face(u===a?sun:dark,[u,-.25,z],[u,-.25,z-.15],[u,1.16,z-.15],[u,1.16,z])
 for(const h of [.46,.88]){
  const q=x+.062*Math.sign(x)
  b.face(post,[q,h,z],[q,h,z-3],[q,h+.13,z-3],[q,h+.13,z])
  b.face(sun,[x,h+.13,z],[q,h+.13,z],[q,h+.13,z-3],[x,h+.13,z-3])
 }
}

// A timber barn and a galvanised grain bin, in the field beyond the fence.
function farm(b,x,y,z){
 const wall=colour(0x7f463d),shadow=colour(0x5e3732),trim=colour(0xc4bdac),roof=colour(0x565a58)
 const u=x-6,v=x+6
 for(const d of [-1,1]){
  const w=z+9*d
  b.face(wall,[u,y-2,w],[v,y-2,w],[v,y+5,w],[u,y+5,w])
  b.face(wall,[u,y+5,w],[x,y+8,w],[v,y+5,w],[u,y+5,w])
  b.face(shadow,[x+6*d,y-2,z-9],[x+6*d,y-2,z+9],[x+6*d,y+5,z+9],[x+6*d,y+5,z-9])
  b.face(d>0?roof:colour(0x85847b),[x,y+8.2,z-9.5],[x,y+8.2,z+9.5],[x+6.6*d,y+4.9,z+9.5],[x+6.6*d,y+4.9,z-9.5])
  const side=x+6.02*d
  for(let j=-8;j<=8;j+=2){
   b.face(colour(0x422c27),[side,y-1,z+j],[side,y-1,z+j+.12],[side,y+5,z+j+.12],[side,y+5,z+j])
   if(Math.abs(j)<8){
    b.face(trim,[side,y+2.4,z+j+.26],[side,y+2.4,z+j+1.66],[side,y+3.6,z+j+1.66],[side,y+3.6,z+j+.26])
    const glass=side+.03*d
    b.face(colour(0x292c2c),[glass,y+2.5,z+j+.36],[glass,y+2.5,z+j+1.56],[glass,y+3.5,z+j+1.56],[glass,y+3.5,z+j+.36])
   }
  }
  const front=w+.04*d
  for(let j=-5.7;j<5.7;j+=.31)b.face(shadow,[x+j,y-1,w+.02*d],[x+j+.05,y-1,w+.02*d],[x+j+.05,y+5,w+.02*d],[x+j,y+5,w+.02*d])
  b.face(colour(0x422d27),[x-2.2,y-1,front],[x+2.2,y-1,front],[x+2.2,y+4.4,front],[x-2.2,y+4.4,front])
  const brace=front+.03*d
  for(const side of [-1,1])b.face(trim,[x-2.2*side,y,brace],[x+2.2*side,y+4.2,brace],[x+2.2*side,y+4.4,brace],[x-2.2*side,y+.2,brace])
  for(const a of [u,x-2.38,x+2.2,v-.18])b.face(trim,[a,y-1,front],[a+.18,y-1,front],[a+.18,y+4.8,front],[a,y+4.8,front])
  b.face(trim,[u,y+4.5,front],[v,y+4.5,front],[v,y+4.8,front],[u,y+4.8,front])
 }
 const bx=x+10*Math.sign(x)
 for(let i=0;i<=16;i++){
  const a=Math.PI*i/8,px=bx+2.9*Math.cos(a),pz=z+2.9*Math.sin(a)
  const c=colour(0xb5b7b3,.65-.34*Math.cos(a))
  const k=b.vertex(px,y-2,pz,c)
  b.vertex(px,y+9,pz,c)
  b.vertex(bx,y+10.5,z,colour(0x8b9193))
  if(i){b.quad(k-3,k,k+1,k-2);b.quad(k-2,k+1,k+2,k-1)}
 }
}

export function addCountry(block,random,{sections=16,leadIn=300,openings=[],frontage}={}){
 const grass=fields(random),leaves=canopy(random),timber=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
 const clear=(side,s,length)=>!openings.some(o=>(side>0||!o.rightOnly)&&Math.abs(o.station-s)<o.radius+length)
 const rural=(s,r)=>!frontage||frontage.rural?.(s,r)
 const widths=[11.7,12.1,13.4,14.8,16,17.5,18.75,20,21.25,22.5,24,26,28,31,36,42,49,57,65,73,81,89]
 const shadows=[]
 function height(x,s){
  const d=Math.abs(x)-11.7
  if(d<5.7||d<19&&!clear(Math.sign(x),s,3)||d<7.5&&frontage?.underRoof?.(s))return -.04
  const a=s*.036+x*.102
  return -.04+(d-5.7)*(.108+.05*Math.cos(a)+.034*Math.sin(.073*x-.057*s))
 }
 // Neighbouring sections share the same end heights. Splitting into
 // batches every 220 m bounds the amount drawn by each camera.
 for(let n=0;n<sections;n+=2){
  const start=110*n-9-leadIn,end=110*Math.min(n+2,sections)-9-leadIn
  const ground=batch(),structures=batch(),plants=batch()
  for(const side of [-1,1]){
   for(let s=start;s<=end;s++){
    const z=-s-leadIn
    // An indexed loop avoids a WebKit compiler crash when a long journey
    // builds terrain. Keep the vertex order and random samples identical.
    for(let i=0;i<widths.length;i++){
     const w=widths[i],x=w*side
     const field=Math.sin(.038*s+side*.15*w)>0?0xb6a15a:0x849751
     const base=i===0?0x8d8270:w<18?0x788144:field
     const shade=.85+.18*Math.sin(.147*s+x*.12)+.06*Math.cos(x*.22)+.08*random()
     const k=ground.vertex(x,height(x,s),z,colour(base,shade),x,z)
     if(i&&s>start)ground.quad(k-widths.length-1,k-1,k,k-widths.length)
    }
   }
   // A mixed route can replace the near verge, retaining the terrain,
   // canopy and weather textures beyond the houses and highway rails.
   if(frontage)frontage.draw(structures,side,start,end,clear,(w,s)=>{
    const x=w*side,z=-s-leadIn
    plant(plants,x,-.46,z,1.82,2.48,3,.17,colour(0xd1e1ad))
    shadows.push({x,z,w:2,offset:.32})
   })
   for(let s=start;s+3<=end;s+=3)if(rural(s+1.5,2)&&clear(side,s+1.5,2))fence(structures,side*13.6,-s-leadIn)
   for(let s=start+1;s<end;s+=2){
    if(!rural(s,2))continue
    const w=random()*1.3+2.3
    if(Math.cos(.093*s+side)>-.28&&clear(side,s,2))
     plant(plants,side*15.2,-.88,-s-leadIn,w*.77,w,3,0,colour(0xf1f3cf))
   }
   for(let s=start+7;s<end-5;s+=7+random()*15){
    const w=18.8+random()*4.9,h=5+random()*8,a=.44+random()*.68
    const tile=random()<.17?2:random()<.45?1:0
    const width=h*(tile===2?.55:.7+random()*.28)
    if(!clear(side,s,7))continue
    const setback=frontage?.setback?.(s)??(frontage&&s<frontage.until+7)
    const x=(setback?w+13:w)*side,z=-s-leadIn
    plant(plants,x,height(x,s)-.65,z,h,width,tile,a,colour(0xf9ffed))
    shadows.push({x,z,w:width*.66,offset:h*.31})
   }
   for(let s=start+2;s<end;s+=3+random()*3){
    const x=side*(61+14*Math.cos(.038*s+side)+random()*7),h=6+random()*9,z=-s-leadIn
    plant(plants,x,height(x,s)-2.3,z,h,h*.61,2,.5+random()*.6,colour(0xd1e1c7))
    shadows.push({x,z,w:8,offset:1})
   }
   const centre=start+(side<0?45:136)
   if(rural(centre,15)&&centre+12<end&&clear(side,centre,15)){
    farm(structures,side*33,height(side*33,centre),-centre-leadIn)
    shadows.push({x:side*33,z:-centre-leadIn,w:17,offset:2})
   }
  }
  ground.mount(block,'Pasture and grain fields',grass)
  structures.mount(block,frontage?'Residential street and highway barriers':'Farm buildings and split rails',timber)
  plants.mount(block,'Oaks and hedgerows',leaves)
 }
 for(const mesh of block.children)if(mesh.material===grass){
  const {position}=mesh.geometry.attributes
  const lo=position.getZ(position.count-1),hi=position.getZ(0)
  shadePasture(mesh,shadows.filter(o=>o.z+o.w>=lo&&o.z-o.w<=hi))
 }
 return new T.Group()
}
