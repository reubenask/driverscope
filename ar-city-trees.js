import * as T from 'three'

// Street planting for the demonstration route. No downloaded foliage assets.
// Each sprig includes individual paired leaves, forks, and a woody stalk.
function leafSprays(rand){
 const canvas=document.createElement('canvas'),tile=384
 canvas.width=canvas.height=tile*2
 const g=canvas.getContext('2d')
 const pick=(a,b)=>a+rand()*(b-a)
 g.lineCap='round'
 for(let slot=0;slot<4;slot++){
  g.save()
  g.translate((slot%2)*tile,Math.floor(slot/2)*tile)
  g.beginPath();g.rect(0,0,tile,tile);g.clip()
  const stem=(x,y,u,v,r)=>{
   g.strokeStyle='#514b35';g.lineWidth=r
   g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  const leaf=(x,y,a,n,light)=>{
   const l=pick(13,27)*n
   const dx=Math.cos(a)*l,dy=Math.sin(a)*l
   const w=pick(.11,.37),shade=light*pick(.62,1.16)
   const red=pick(79,128),green=pick(118,156),blue=pick(49,85)
   for(const side of [-1,1]){
    const strength=shade*(side===1?1:.84)
    g.fillStyle='rgb('+[red,green,blue].map(v=>Math.round(v*strength)).join(',')+')'
    g.beginPath();g.moveTo(x,y)
    g.quadraticCurveTo(x+dx*.48-dy*w*side,y+dy*.48+dx*w*side,x+dx,y+dy)
    g.fill()
   }
  }
  const fan=slot===2?8:12
  for(let i=0;i<fan;i++){
   const angle=(i+rand())/fan*Math.PI*2,r=pick(70,140)
   const bx=190+Math.sin(angle)*r,by=178+Math.cos(angle)*r*.85
   const ax=190+pick(-30,30),ay=pick(250,308)
   stem(192,376,ax,ay,2.6)
   stem(ax,ay,bx,by,1.45)
   for(let j=0;j<7;j++){
    const t=pick(.2,1)
    const x=ax+(bx-ax)*t,y=ay+(by-ay)*t
    const a=angle+pick(-1.4,1.4)
    const u=bx+Math.sin(a)*pick(15,41),v=by+Math.cos(a)*pick(15,41)
    stem(x,y,u,v,.8)
    const light=pick(.64,1.22)*(1.25-by/610)
    for(let k=0;k<11;k++){
     const f=.18+.82*k/10
     leaf(x+(u-x)*f+pick(-8,8),y+(v-y)*f+pick(-8,8),Math.atan2(v-y,u-x)+(k%2?-1:1)*pick(.4,1.8),pick(.7,1.25),light)
    }
   }
  }
  g.restore()
 }
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace
 texture.anisotropy=2
 return texture
}

function barkGrain(random){
 const canvas=document.createElement('canvas')
 canvas.width=256;canvas.height=512
 const g=canvas.getContext('2d')
 g.fillStyle='white';g.fillRect(0,0,256,512)
 for(let i=0;i<3100;i++){
  const x=256*random(),y=512*random(),h=4+random()**3*76
  const w=1+random()**4*7,k=random()*5-2.5
  g.fillStyle=random()<.62?'#392b255b':'#ffefd454'
  g.beginPath()
  g.moveTo(x,y)
  g.lineTo(x+w,y+h*.3)
  g.lineTo(x+k,y+h)
  g.lineTo(x-w*.35,y+h*.62)
  g.fill()
 }
 const texture=new T.CanvasTexture(canvas)
 texture.wrapT=T.RepeatWrapping
 texture.colorSpace=T.SRGBColorSpace
 return texture
}

// One indexed mesh per material per two blocks. The camera can travel the
// full avenue without traversing thousands of individual scene objects.
function batch(){
 const xyz=[],rgb=[],indices=[],uv=[]
 return {
  vertex(p,c,u=0,v=0){xyz.push(p.x,p.y,p.z);rgb.push(c.r,c.g,c.b);uv.push(u,v);return xyz.length/3-1},
  quad(a,b,c,d){indices.push(a,b,c,a,c,d)},
  add(scene,material,name){
   if(!xyz.length)return
   const geometry=new T.BufferGeometry()
   geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
   geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   if(material.map)geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geometry.setIndex(indices)
   geometry.computeBoundingSphere()
   const mesh=new T.Mesh(geometry,material)
   mesh.name=name
   scene.add(mesh)
  }
 }
}

const V=(x,y,z)=>new T.Vector3(x,y,z)
const sun=V(-50,80,25).normalize()
const turn=Math.PI*2
const tint=(base,strength)=>new T.Color(base).multiplyScalar(strength)

// Rings follow the branch tangent. Turning the wood grain along the forks
// avoids the sharp intersections caused by stacking straight cylinders.
function limb(wood,path,radii,sides,bark,random){
 let tangent=V(1,0,0),previous
 const grain=Array.from({length:sides},()=>.77+.4*random())
 for(let j=0;j<path.length;j++){
  const center=path[j]
  const axis=(path[j+1]||center).clone().sub(path[j-1]||center).normalize()
  const bitangent=new T.Vector3().crossVectors(axis,tangent).normalize()
  tangent.crossVectors(bitangent,axis).normalize()
  const ring=[]
  for(let k=0;k<sides;k++){
   const a=turn*k/sides,n=tangent.clone().multiplyScalar(Math.cos(a)).addScaledVector(bitangent,Math.sin(a))
   const light=(.49+.66*Math.max(0,n.dot(sun)))*(j===0?.73:1)
   const p=center.clone().addScaledVector(n,radii[j]*(.88+.13*grain[k]))
   ring.push(wood.vertex(p,tint(bark,light*grain[k]*1.3),k/sides,j*.47))
  }
  if(previous)for(let k=0;k<sides;k++){
   const m=(k+1)%sides
   wood.quad(previous[k],previous[m],ring[m],ring[k])
  }
  previous=ring
 }
}

function sprig(leaves,base,axis,size,tone,exposure,random){
 const a=turn*random()
 const across=V(Math.cos(a),0,Math.sin(a)).cross(axis).normalize()
 // Rotate the plane of a spray about its stem, preserving its base.
 across.applyAxisAngle(axis,turn*random()).multiplyScalar(size*(.41+.23*random()))
 const tip=base.clone().addScaledVector(axis,size)
 const slot=Math.floor(random()*4),u=.5*(slot%2),v=.5*Math.floor(slot/2)
 const low=tint(tone,exposure*.43),high=tint(tone,exposure*1.21)
 const i=leaves.vertex(base.clone().sub(across),low,u+.004,v+.004)
 leaves.vertex(base.clone().add(across),low,u+.496,v+.004)
 leaves.vertex(tip.clone().add(across),high,u+.496,v+.496)
 leaves.vertex(tip.clone().sub(across),high,u+.004,v+.496)
 leaves.quad(i,i+1,i+2,i+3)
}

function tree(wood,leaves,root,scale,random){
 const pick=(a,b)=>a+random()*(b-a)
 const lean=V(pick(-.45,.45),0,pick(-.38,.38))
 const trunk=h=>root.clone().addScaledVector(lean,h/4).add(V(0,h*scale,0))
 const bark=random()<.5?0x786958:0x695c50
 const tone=[0xfffde1,0xeefffe,0xf0e5ae,0xfff8d4][Math.floor(random()*4)]
 const fork=pick(2.25,2.88),r=pick(.159,.231)*scale
 limb(wood,[trunk(0),trunk(.46),trunk(1.8),trunk(fork),trunk(4.35),trunk(5.9)],
  [1.85*r,r*1.1,r,.93*r,r*.55,.04],10,bark,random)
 const rotation=random()*turn,width=pick(.87,1.1)
 for(let i=0;i<10;i++){
  const a=rotation+2.4*i+pick(-.22,.22)
  const start=trunk(fork+i*.175),reach=(2.43-i*.16)*pick(.73,1.06)*width*scale
  const spread=V(Math.sin(a)*reach,(1.72+.16*i+pick(-.27,.35))*scale,Math.cos(a)*reach)
  const mid=start.clone().addScaledVector(spread,.43).add(V(pick(-.18,.18),pick(.03,.49),pick(-.18,.18)))
  const top=start.clone().add(spread)
  limb(wood,[start,mid,top],[.097*scale,.065*scale,.024],6,bark,random)
  for(let j=-1;j<=1;j++){
   const az=a+j*pick(.58,1.35)
   const branch=j===0?top:mid.clone().lerp(top,pick(.04,.73))
   const length=scale*pick(.69,1.25)
   const tip=branch.clone().addScaledVector(V(Math.sin(az),pick(.48,1.11),Math.cos(az)),length)
   limb(wood,[branch,tip],[.034*scale,.011],4,bark,random)
   for(let k=0;k<5;k++){
    const angle=az+(k-2)*.98+pick(-.28,.28)
    const axis=V(Math.sin(angle),k===0?pick(-.82,-.08):pick(.1,1.45),Math.cos(angle)).normalize()
    const exposure=(.64+Math.max(0,axis.dot(sun))*.52+Math.max(0,-Math.sin(a))*.33)*pick(.78,1.16)
    const node=branch.clone().lerp(tip,pick(.34,1))
    sprig(leaves,node,axis,scale*pick(1.48,2.46),tone,exposure,random)
   }
  }
 }
}

function streetBox(wood,x,z,radius,halfLength,y0,y1,color){
  const i=wood.vertex(V(x-radius,y0,z-halfLength),tint(color,.38))
  wood.vertex(V(x+radius,y0,z-halfLength),tint(color,.28))
  wood.vertex(V(x+radius,y0,z+halfLength),tint(color,.32))
  wood.vertex(V(x-radius,y0,z+halfLength),tint(color,.47))
  wood.vertex(V(x-radius,y1,z-halfLength),tint(color,.91))
  wood.vertex(V(x+radius,y1,z-halfLength),tint(color,.49))
  wood.vertex(V(x+radius,y1,z+halfLength),tint(color,.58))
  wood.vertex(V(x-radius,y1,z+halfLength),tint(color,1))
  for(let k=0;k<4;k++){const next=(k+1)%4;wood.quad(i+k,i+k+4,i+4+next,i+next)}
  wood.quad(i+4,i+7,i+6,i+5)
}

function planter(wood,leaves,x,z,len,random){
 streetBox(wood,x,z,.42,len/2,.04,.46,0x958e80)
 streetBox(wood,x,z,.45,len/2+.03,.44,.5,0xbab4a6)
 streetBox(wood,x,z,.37,len/2-.09,.5,.78,0x415130)
 const count=Math.ceil(len*6)
 for(let i=0;i<count;i++){
  const stem=z+(i/(count-1)-.5)*(len-.4)
  for(let k=-1;k<=1;k++){
   const axis=V(k*(.52+random()),1,random()-.5).normalize()
   sprig(leaves,V(x+k*.21,.54,stem),axis,.51+.21*random(),0xe2edcb,.76+.6*random(),random)
  }
 }
}

// Contact shade stays on the pavement. Long cast shadows belong to the road
// renderer, which can light an entire block from a single sun angle.
function contactMaterial(){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=64
 const c=canvas.getContext('2d'),falloff=c.createRadialGradient(32,32,0,32,32,32)
 falloff.addColorStop(0,'#101625cf');falloff.addColorStop(.58,'#10162568');falloff.addColorStop(1,'#10162500')
 c.fillStyle=falloff
 c.fillRect(0,0,64,64)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
}

function contact(shade,x,y,z,r,d){
 const white=new T.Color(0xffffff)
 const i=shade.vertex(V(x-r,y,z+d),white,0,0)
 shade.vertex(V(x+r,y,z+d),white,1,0)
 shade.vertex(V(x+r,y,z-d),white,1,1)
 shade.vertex(V(x-r,y,z-d),white,0,1)
 shade.quad(i,i+1,i+2,i+3)
}

export function addTrees(scene,random,pavement=.15,strip=false,avenue){
 const woodMaterial=new T.MeshBasicMaterial({map:barkGrain(random),vertexColors:true})
 const leafMaterial=new T.MeshBasicMaterial({vertexColors:true,map:leafSprays(random),alphaTest:.34,side:T.DoubleSide})
 const contactShade=contactMaterial()
 for(let block=0;block<(avenue?avenue.sections/2:strip?1:5);block++){
  const wood=batch(),leaves=batch(),shade=batch()
  for(const side of [-1,1])for(let part=0;part<(avenue?2:strip?1:block===4?3:2);part++){
   const start=110*(2*block+part),x=13*side
   const spacing=avenue?16:10.6+random()*1.6
   let previous
   // Reserve space for the outer crown beyond every trunk at each crossing.
   for(let d=avenue?start+1:start+3+random()*3;d<(avenue?start+97:Math.min(strip?65:1120,start+72));d+=spacing){
    if(avenue?.clear(side,d,4.5)){previous=null;continue}
    const z=-d,rootX=x+(random()-.5)*.34
    tree(wood,leaves,V(rootX,0,z),.85+.34*random(),random)
    streetBox(wood,rootX,z,.63,.77,0,pavement+.013,0x645f56)
    streetBox(wood,rootX,z,.57,.71,0,pavement+.022,0x3c342a)
    contact(shade,rootX,pavement+.006,z,1.08,1.54)
    if(previous!=null&&random()<.36&&!avenue){
     const center=(z+previous)/2
     planter(wood,leaves,x,center,spacing*.55,random)
     contact(shade,x,pavement+.006,center,1,spacing*.4)
    }
    previous=z
   }
  }
  wood.add(scene,woodMaterial,'Plane trees · bark and planters')
  leaves.add(scene,leafMaterial,'Plane trees · foliage')
  shade.add(scene,contactShade,'Plane trees · pavement contact')
 }
}
