// One forward-facing, 11-block circuit. Local longitudinal distance starts
// at z=+9. Each 110 m block ends with an 18 m cross street, including block 11.
import * as T from 'three'

const half=11.7,blocks=11,period=110,sidewalk=.15
const V=(x,y,z)=>new T.Vector3(x,y,z)
const color=(hex,amount=1)=>new T.Color(hex).multiplyScalar(amount)

function texture(canvas){
 const map=new T.CanvasTexture(canvas)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.anisotropy=8
 map.colorSpace=T.SRGBColorSpace
 return map
}

// Baked aggregate, worn wheel paths, repairs, crosswalks and thermoplastic
// markings share one mipmapped surface so their edges recede together.
function streetMap(random,highway,twoLane,faded,environment){
 const canvas=document.createElement('canvas'),w=canvas.width=1024,h=canvas.height=3072
 const g=canvas.getContext('2d',{alpha:false})
 function patch(x,y,width,height,fill){
  g.fillStyle=fill
  g.fillRect(x,y,width,height)
 }
 function stroke(pts,width,paint){
  g.beginPath()
  for(const [x,y] of pts)g.lineTo(x,y)
  g.lineWidth=width;g.strokeStyle=paint;g.stroke()
 }
 function fade(x,y,span,len,stops){
  const grad=g.createLinearGradient(x,0,x+span,0)
  for(const [t,col] of stops)grad.addColorStop(t,col)
  patch(x,y,span,len,grad)
 }
 g.setTransform(w/(half*2),0,0,-h/period,w/2,h)
 patch(-half,0,2*half,period,'#636569')
 // Longitudinal paving passes, running repairs and a few sealed hairline cracks.
 for(let x=-half;x<half;x+=.05){
  patch(x,0,.05,110,'rgba(22,25,30,'+(random()*.045)+')')
 }
 for(let i=0;i<180;i++){
  const x=random()*23-11.5,start=random()*89+1
  patch(x,start,.07+random()*.65,random()*9,random()<.5?'#bcbfc50b':'#141b280d')
 }
 for(let i=0;i<19;i++){
  const points=[]
  let x=22*random()-11,y=2+97*random()
  for(let n=0;n<16;n++){
   points.push([x,y]);x+=(random()-.52)*.36;y+=random()*.45
  }
  stroke(points,.085,'#19202a20')
  stroke(points,.024,'#121b2c73')
 }
 for(const lane of twoLane?[-2.15,2.15]:[-9.35,-5.75,-2.15,2.15,5.75,9.35]){
  patch(lane-1.80,0,.047,92,'#31334261')
  for(const offset of [-.79,.79]){
   const x=lane+offset
   fade(x-.67,0,1.34,92,[[0,'#1d202800'],[.46,'#21253031'],[.61,'#1d202827'],[1,'#1d202800']])
   for(let i=0;i<21;i++){
    const r=random()-.5
    patch(x+r*.68,random()*74+3,.016+random()*.13,random()*12,'#191a2416')
   }
  }
  fade(lane-.6,0,1.2,92,[[0,'#eae6d600'],[.5,'#eae6d613'],[1,'#eae6d600']])
 }
 const paint='#e6e5dce2'
 if(twoLane)for(let y=2;y<period;y+=10)patch(-.073,y,.146,4,'#f1bd56ed')
 for(const side of [-1,1]){
  g.save();g.scale(side,1)
  if(twoLane){
   // The two travel lanes end at white edge lines. A narrow, worn hard
   // shoulder blends into gravel and the grass below the alpine guardrail.
   patch(4.05,0,.14,period,paint)
   fade(4.19,0,.78,period,[[0,'#1b20241f'],[.65,'#30333865'],[1,'#595448']])
   fade(4.91,0,half-4.91,period,[[0,'#756d60'],[.05,'#918567'],[.15,'#807848'],[.44,'#64673d'],[1,'#646941']])
   for(let i=0;i<2300;i++){
    const x=4.8+random()*6.9,y=random()*period
    patch(x,y,.04+random()*.59,.06+random()*1.7,random()<.5?'#4245261c':'#b8aa6026')
   }
   for(let i=0;i<4200;i++){
    const x=4.66+random()*1.12,y=random()*period
    patch(x,y,.014+random()*.065,.027+random()*.11,random()<.5?'#45402e64':'#d4c39865')
   }
   g.restore()
   continue
  }
  // Narrow, continuous pair of amber centre lines. White dashes are
  // centred precisely between the 2.15, 5.75 and 9.35 m traffic lanes.
  if(highway){
   patch(.098,0,.116,110,'#e9b65de5')
   if(environment==='country'){
    // Keep the outer strip paved for the parked cars, work zones and
    // merging traffic. Weathered shoulders distinguish this rural road.
    fade(7.6,0,4.1,period,[[0,'#473e323d'],[.78,'#75695766'],[1,'#897b56']])
    for(let i=0;i<6500;i++)patch(10.6+random()*1.1,random()*period,.02+random()*.11,.03+random()*.18,random()<.5?'#a59877ad':'#362f218a')
    patch(7.48,0,.14,period,paint)
    for(let i=0;i<11;i++)patch(3.88,2+i*10,.14,4,paint)
   }else{
    patch(11.075,0,.15,110,paint)
    if(!faded)for(const x of [3.95,7.55])for(let i=0;i<11;i++)patch(x-.073,2+i*10,.146,4,paint)
    if(environment==='city'){
     patch(11.38,0,.32,period,'#aaa79f')
     fade(10.3,0,1.4,period,[[0,'#10151d00'],[.84,'#10151d46'],[1,'#10151dc7']])
     for(let y=8;y<period;y+=19){
      patch(11.34,y,.32,.72,'#25272a')
      for(let k=0;k<8;k++)patch(11.37,y+.038+k*.086,.25,.04,'#737679')
     }
    }
   }
   g.restore()
   continue
  }
  patch(.098,.3,.116,91.4,'#e9b65de5')
  patch(11.075,0,.15,92,paint)
  for(const x of [3.95,7.55]){
   patch(x-.073,side>0?67:5,.146,20,paint)
   for(let i=0;i<7;i++)patch(x-.073,(side>0?6:28)+i*9,.146,4,paint)
  }
  patch(.32,side>0?86.4:5,10.68,.42,paint)
  for(const s of [1,88]){
   for(let x=.38;x<11.1;x+=.95)patch(x,s,.48,3.0,'#e2dfd5d9')
  }
  // An in-lane straight-ahead arrow and turn lanes at the junction.
  g.save()
  if(side<0){g.translate(0,92);g.scale(1,-1)}
  for(const [x,turn] of [[2.15,-1],[5.75,0],[9.35,1]]){
   const t=turn
   patch(x-.10,72,.20,turn?2.45:3.37,paint)
   if(turn){
    stroke([[x,74.4],[x+t*.57,75.2]],.2,paint)
    g.beginPath()
    for(const [u,v] of [[.27,75.56],[.98,75.74],[.60,74.45],[.54,75.12]])g.lineTo(x+u*t,v)
   }else{
    g.beginPath()
    for(const [u,v] of [[-.51,74.83],[0,76.8],[.51,74.83],[0,75.39]])g.lineTo(x+u,v)
   }
   g.fillStyle=paint;g.fill()
  }
  g.restore()
  // Concrete gutter, curb contact shade, grated drains.
  patch(11.38,0,.32,92,'#aaa79f')
  fade(10.3,1,1.4,90,[[0,'#10151d00'],[.84,'#10151d46'],[1,'#10151dc7']])
  for(let y=8;y<90;y+=19){
   patch(11.34,y,.32,.72,'#25272a')
   for(let k=0;k<8;k++)patch(11.37,y+.038+k*.086,.25,.04,'#737679')
  }
  g.restore()
 }
 // Occluded light from the avenue trees on the west curb.
 for(let t=13;t<91;t+=11.7){
  const x=-9.2+random(),y=t+random()
  g.beginPath()
  for(let i=0;i<95;i++){
   const a=random()*Math.PI*2,r=Math.sqrt(random())*2.7
   const px=x+r*Math.cos(a),py=y+r*.81*Math.sin(a)
   const size=.14+random()*.54
   g.moveTo(px+size,py);g.arc(px,py,size,0,Math.PI*2)
  }
  g.fillStyle='#19253232'
  g.fill()
 }
 // Stipple the paint along with the road surface, including darker pits.
 const img=g.getImageData(0,0,w,h),data=img.data
 for(let i=0;i<data.length;i+=4){
  const r=random(),noise=(r-.5)*36+(r<.036?-25:r>.965?14:0)
  data[i]+=noise;data[i+1]+=noise;data[i+2]+=noise
 }
 g.putImageData(img,0,0)
 return texture(canvas)
}

function pavers(random){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=256
 const g=canvas.getContext('2d')
 const im=g.createImageData(256,256)
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const i=(y*256+x)*4
  const shade=x%128<2||y%64<2?-.23:x%128===2||y%64===2?.06:0
  const val=(154+random()*22)*(1+shade)
  im.data[i]=val;im.data[i+1]=val;im.data[i+2]=val-3;im.data[i+3]=255
 }
 g.putImageData(im,0,0)
 return texture(canvas)
}

// Merge the static roadside furniture in small spatial batches. Tapered
// metalwork is lit around the tube to preserve a curved silhouette at dusk.
function batch(){
 const xyz=[],rgb=[],uv=[],index=[]
 function vertex(p,c){
  const i=xyz.length/3
  xyz.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);uv.push(p.x*.5,p.z*.5)
  return i
 }
 function quad(a,b,c,d,co){
  const i=vertex(a,co)
  vertex(b,co);vertex(c,co);vertex(d,co)
  index.push(i,i+1,i+2,i,i+2,i+3)
 }
 function box(x,y,z,w,h,d,co){
  const p=[]
  for(const k of [-h/2,h/2])
   for(const [u,v] of [[-1,1],[1,1],[1,-1],[-1,-1]])p.push(V(x+w*u/2,y+k,z+d*v/2))
  for(let i=0;i<4;i++){
   const j=(i+1)%4
   quad(p[i],p[j],p[j+4],p[i+4],color(co,[.85,.57,.60,1][i]))
  }
  quad(p[4],p[5],p[6],p[7],color(co,1.11))
  quad(p[0],p[3],p[2],p[1],color(co,.45))
 }
 function tube(start,end,r,r2,co,n=8){
  const axis=end.clone().sub(start).normalize(),u=V(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u)
  const offset=xyz.length/3
  for(let j=0;j<n;j++){
   const angle=j*2*Math.PI/n
   const dir=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle))
   const t=Math.max(0,dir.y*.82-dir.x*.5+dir.z*.25)
   const light=color(co,.48+.68*t+.43*t**8)
   vertex(start.clone().addScaledVector(dir,r),light)
   vertex(end.clone().addScaledVector(dir,r2),light)
   const a=offset+j*2,b=offset+(j+1)%n*2
   index.push(a,b,b+1,a,b+1,a+1)
  }
 }
 function lens(x,y,z,r,co){
  const i=vertex(V(x,y,z),color(co,1.38))
  for(let k=0;k<12;k++){
   const a=k*Math.PI/6
   vertex(V(x+Math.sin(a)*r,y+Math.cos(a)*r,z),color(co,.92))
   index.push(i,i+1+(k+1)%12,i+1+k)
  }
 }
 function add(scene,material,name){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  if(material.map)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index);geo.computeBoundingSphere()
  const mesh=new T.Mesh(geo,material)
  mesh.name=name;scene.add(mesh)
 }
 return {box,tube,quad,lens,add}
}

// Static diffuse penumbra from west-side architecture and the poles.
// Kept separate from the albedo so we can vary the shade between blocks.
function streetShade(scene,random,avenue){
 const xyz=[],rgba=[],idx=[]
 function shadow(z,x,dx,dz,span,alpha,soft,height=0){
  const px=(u,v)=>[x+u,height+.002,z+v-dz*u/dx]
  const corner=(u,v,a)=>{
   xyz.push(...px(u,v))
   rgba.push(.012,.024,.044,alpha*a)
  }
  const i=xyz.length/3
  for(const [u,opacity] of [[0,1],[dx-soft*.8,1],[dx,0]]){
   corner(u,0,0);corner(u,-soft,opacity);corner(u,-span+soft,opacity);corner(u,-span,0)
  }
  for(const offset of [0,4])for(let n=0;n<3;n++){
   const k=i+offset+n
   idx.push(k,k+1,k+5,k,k+5,k+4)
  }
 }
 for(let i=0;i<(avenue?.sections??blocks);i++){
  const z=9-period*i
  for(const start of [3,43]){
   if(avenue?.clear(-1,start-z+15,15))continue
   const depth=12+random()*11,span=14+random()*16
   const at=z-start-random()*6
   shadow(at,-half,depth,depth*.5,span,.34+random()*.16,.8)
   shadow(at+2,-15.7,4,2,span,.47,.8,sidewalk)
  }
  for(const lamp of [16,45,77]){
   const origin=z-lamp
   if(avenue?.clear(-1,-origin,2))continue
   for(const side of [-1,1])shadow(origin,side*12.01,side<0?.29:4.7,side<0?.145:2.35,.17,.48,.058,sidewalk)
   shadow(origin-.145,-half,5.2,2.60,.17,.51,.06)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
 geo.setIndex(idx)
 const shade=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,side:T.DoubleSide,
  vertexColors:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-2}))
 shade.name='Street shade'
 scene.add(shade)
}

function lamp(b,side,z,lights){
 const x=12.02*side,s=side,pole=0x9ca5a7
 b.box(x,.45,z,.34,.62,.34,0x67696a)
 b.tube(V(x,.67,z),V(x,8.35,z),.115,.067,pole)
 b.tube(V(x,8.3,z),V(x-s*.56,8.85,z),.078,.065,pole)
 b.box(x,.93,z,.15,.23,.17,0x596468)
 b.tube(V(x-s*.55,8.85,z),V(x-s*1.72,9.18,z),.066,.054,pole)
 b.box(x-s*2.00,9.2,z,.86,.12,.31,0x6a7175)
 lights.box(x-s*2.00,9.12,z,.68,.06,.27,0xfff1d2)
}

function signal(b,lights,side,z){
 const x=12.07*side,metal=0xa7abad
 b.box(x,.58,z,.48,.86,.48,0x696e73)
 b.tube(V(x,.83,z),V(x,7.31,z),.148,.112,metal,12)
 b.tube(V(x,6.6,z),V(side*1.16,6.6,z),.124,.068,metal,10)
 b.tube(V(x,7.2,z),V(side*8.01,6.6,z),.049,.042,metal)
 for(const lane of [2.15,5.75,9.35]){
  const cx=lane*side
  b.box(cx,6.31,z,.088,.59,.12,0x49525b)
  b.box(cx,6.04,z,1.28,.53,.27,0x202427)
  if(side<0)continue
  b.box(cx,6.04,z+.14,1.23,.49,.032,0x11161a)
  for(const k of [-1,0,1]){
   const ox=cx+k*.39
   b.lens(ox,6.04,z+.162,.178,0x3e4543)
   b.box(ox,6.22,z+.225,.31,.037,.20,0x24292d)
   if(k===1)lights.lens(ox,6.04,z+.179,.145,0x42ffbc)
   else b.lens(ox,6.04,z+.179,.147,k===-1?0x371b19:0x362b20)
  }
 }
}

// A shared city has no fixed junction cycle. Build the verges in short
// lengths so they follow curves and leave the selected conflict zones open.
function sharedSidewalks(scene,random,avenue){
 const walks=batch(),kerbs=batch(),lights=batch(),asphalt=batch()
 for(const side of [-1,1]){
  const x=half*side
  for(let d=-9;d<period*avenue.sections-9;d+=2){
   const z=-d
   asphalt.quad(V(x,-.025,z),V(80*side,-.025,z),V(80*side,-.025,z-2),V(x,-.025,z-2),color(0x646669))
   const edge=avenue.edge(side,d+1)
   if(edge==null)continue
   const u=side*edge
   const a=avenue.lowered(side,d)?.001:sidewalk,b=avenue.lowered(side,d+2)?.001:sidewalk
   walks.quad(V(u,a,z),V(80*side,a,z),V(80*side,b,z-2),V(u,b,z-2),color(0xffffff))
   kerbs.quad(V(u,-.025,z),V(u,a,z),V(u,b,z-2),V(u,-.025,z-2),color(0x95958e))
   kerbs.quad(V(u,a+.001,z),V(u+side*.22,a+.001,z),V(u+side*.22,b+.001,z-2),V(u,b+.001,z-2),color(0xc3c1b9))
  }
  for(let b=0;b<avenue.sections;b++)for(const n of [16,45,77]){
   const d=b*period-9+n
   if(!avenue.clear(side,d,2))lamp(kerbs,side,-d,lights)
  }
 }
 const fixtures=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 asphalt.add(scene,fixtures,'Junction backfill')
 kerbs.add(scene,fixtures,'Curbs and street lighting')
 lights.add(scene,new T.MeshBasicMaterial({vertexColors:true}),'Signal lights')
 walks.add(scene,new T.MeshBasicMaterial({map:pavers(random),vertexColors:true,side:T.DoubleSide}),'Sidewalks')
 streetShade(scene,random,avenue)
}

export function addRoad(scene,random,highway=false,bent=false,unsignalled=false,twoLane=false,faded=false,sections=blocks,layout){
 const length=period*sections
 const map=streetMap(random,highway,twoLane,faded,layout?.environment)
 map.repeat.y=sections
 const road=new T.Mesh(new T.PlaneGeometry(half*2,length,1,bent?length/2:1),new T.MeshBasicMaterial({map}))
 road.rotation.x=-Math.PI/2;road.position.z=9-length*.5;road.name=twoLane?'Two-lane carriageway':'Six-lane carriageway'
 // The lit patches use local coordinates for lamps and camera-relative
 // coordinates for the travelling headlight beams. They never alter traction.
 const wetness=road.material.userData.wetness=new T.Vector2()
 road.material.onBeforeCompile=shader=>{
  shader.uniforms.precipitation={value:wetness}
  shader.uniforms.pavedEdge={value:twoLane?4.8:12}
  const vary='varying vec3 street;\n'
  shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   street=vec3(position.x,position.y,(modelMatrix*vec4(position,1.)).z);`)
  shader.fragmentShader='uniform vec2 precipitation; uniform float pavedEdge;\n'+vary+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float wheel=abs(mod(abs(street.x)-.35,3.6)-1.8);
   float track=sin(street.y*.335+street.x)*.052+sin(street.y*.9+street.x*.15)*.024;
   float path=smoothstep(.09,.62,abs(wheel-.82+track));
   float verge=smoothstep(pavedEdge,pavedEdge+.3,abs(street.x));
   path=mix(path,1.,verge);
   float grain=texture2D(map,vMapUv*vec2(1.0,1.9)).r;
   float wet=precipitation.x;
   float snow=precipitation.y;
   float alongRoad=smoothstep(3.,35.,-street.z);
   vec3 tint=vec3(.46,.59,.71)*diffuse.r;
   float glint=alongRoad*(.36+.5*path)*smoothstep(.064,.23,grain)*(1.-verge);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.48+tint*glint*.38,wet);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.9,.98)*diffuse.r,snow*(.14+.72*path)*smoothstep(.02,.155,grain));
   float night=1.-smoothstep(.16,.76,diffuse.r);
   float block=mod(street.y+605.,110.);
   float along=min(abs(block-16.),min(abs(block-45.),abs(block-77.)));
   vec2 lamp=vec2((abs(street.x)-10.)*.15,along*.123);
   vec2 beam=vec2((street.x-cameraPosition.x)/max(1.,2.-street.z*.24),(street.z+11.)*.055);
   float amount=exp(-dot(beam,beam)*1.75)*smoothstep(1.,4.,-street.z);
   vec3 light=vec3(.32,.23,.14)*exp(-dot(lamp,lamp)) + vec3(.63,.70,.76)*amount;
   diffuseColor.rgb+=sampledDiffuseColor.rgb*night*light;`)
 }
 scene.add(road)
 if(layout?.environment==='city')return sharedSidewalks(scene,random,layout)
 if(highway||twoLane)return
 const walks=batch(),junctions=batch(),lights=batch()
 const fixtures=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 for(let block=0;block<blocks;){
  const b=batch()
  for(let k=0;k<2&&block<blocks;k++,block++){
   const start=9-period*block,end=start-92
   for(const s of [-1,1]){
    const x=half*s
    walks.quad(V(x,sidewalk,start),V(90*s,sidewalk,start),V(90*s,sidewalk,end),V(x,sidewalk,end),color(0xffffff))
    junctions.quad(V(x,0,end),V(90*s,0,end),V(90*s,0,end-18),V(x,0,end-18),color(0x606267))
    b.box(x+s*.11,.075,start-46,.22,.155,92,0xb0aea5)
    b.box(50.96*s,.078,start-.1,78,.156,.2,0xa9aaa9)
    b.box(50.96*s,.078,end+.1,78,.156,.2,0xa9aaa9)
    for(const pos of [16,45,77])lamp(b,s,start-pos,lights)
    if(!unsignalled||Math.abs(start-(s>0?3:89)+312)>19)signal(b,lights,s,start-(s>0?3:89))
    for(const pos of [1,5,87,91]){
     const p=12.34*s,z=start-pos
     b.tube(V(p,.15,z),V(p,1.04,z),.083,.076,0x495258)
     b.tube(V(p,.86,z),V(p,.96,z),.087,.083,0xc3c2b2)
    }
   }
  }
  b.add(scene,fixtures,'Lamp posts and signal gantries')
 }
 walks.add(scene,new T.MeshBasicMaterial({map:pavers(random),vertexColors:true,side:T.DoubleSide}),'Sidewalks')
 junctions.add(scene,fixtures,'Cross streets')
 const illuminated=new T.MeshBasicMaterial({vertexColors:true})
 // Signal lamps retain their light output as the sky changes.
 illuminated.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
   'diffuseColor.rgb = vec3(1.0);\n#include <color_fragment>')
 }
 lights.add(scene,illuminated,'Signal lights')
 streetShade(scene,random)
}
