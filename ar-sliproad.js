// Lakeside interchange. Local t follows the merge from the lake towards
// the through lane. Mirroring t builds the exit without mirroring its signs.
import * as T from 'three'
import {slipX} from './ar-slip-path.js'

const x=t=>slipX(false,t)
const paint=0xe0dfd6,steel=0x9ca5a6,ink=0x161b1f,yellow=0xffc333
const outer=t=>x(t)+2.62-.27*T.MathUtils.smoothstep(t,42,70)
// Full-length drives take the exiting car 426 m beyond the junction.
// Keep the deck and both rails past the 310 m clear-weather sightline
// of the furthest camera, including the merge's rear mirror.
const bridgeStart=-720

// Bake the light and shade of the roadside furniture into vertex colours,
// just like the adjoining Alpine route. Three draw calls for the whole ramp.
class Surface{
 positions=[];colors=[];uv=[];indices=[]
 quad(color,a,b,c,d,shade=1){
  const n=this.positions.length/3,co=new T.Color(color).multiplyScalar(shade)
  for(const p of [a,b,c,d]){
   this.positions.push(...p)
   this.colors.push(co.r,co.g,co.b)
  }
  this.indices.push(n,n+1,n+2,n,n+2,n+3)
 }
 box(color,u,h,z,w,height,depth){
  const row=dy=>[[-1,1],[1,1],[1,-1],[-1,-1]].map(([i,k])=>[u+w*i/2,h+height*dy/2,z+depth*k/2])
  const a=row(-1),b=row(1)
  for(let i=0;i<4;i++){
   const j=(i+1)%4
   this.quad(color,a[i],a[j],b[j],b[i],[.92,.56,.67,.85][i])
  }
  this.quad(color,...b)
 }
 mount(group,name){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
  g.setIndex(this.indices)
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})
  const m=new T.Mesh(g,mat)
  m.name=name
  group.add(m)
  return mat
 }
}

function pavement(material){
 // Fine aggregate stays fixed in road coordinates. The two slightly worn
 // wheel tracks move laterally with the lane, including on the bridge.
 const w=128,h=512,data=new Uint8Array(w*h*4)
 let seed=127
 const jitter=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)-.5
 for(let i=0;i<w;i++){
  const streak=jitter()*5
  for(let j=0;j<h;j++){
   const v=98+streak+15*jitter()+5*Math.cos(j*.035+i*.2)*jitter()
   data.set([v,v+2,v+6,255],(j*w+i)*4)
  }
 }
 const map=material.map=new T.DataTexture(data,w,h)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.colorSpace=T.SRGBColorSpace
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.anisotropy=4;map.needsUpdate=true
 const precipitation=material.userData.wetness=new T.Vector2()
 material.onBeforeCompile=shader=>{
  shader.uniforms.precipitation={value:precipitation}
  shader.fragmentShader='uniform vec2 precipitation;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   float worn=1.-smoothstep(.10,.60,abs(abs(vMapUv.x*6.)-.82));
   float grain=smoothstep(.02,.155,sampledDiffuseColor.r);
   float verge=smoothstep(1.75,2.52,abs(vMapUv.x*6.));
   diffuseColor.rgb*=1.-.17*worn-.24*verge;
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.51+diffuse.r*vec3(.034,.043,.053)*grain*(1.-worn),precipitation.x);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.9,.98)*diffuse.r,precipitation.y*(.86-.72*worn)*grain);
  `)
 }
}

// Roadside signs face oncoming traffic in both configurations. The word
// EXIT, border and diagonal arrow are geometry, avoiding font dependencies.
function advanceSign(b,exit,u,z){
 b.box(steel,u,1.42,z,.1,2.84,.1)
 b.box(0x626765,u,.29,z,.27,.68,.26)
 const y=2.58
 function face(c,d,...points){
  b.quad(c,...points.map(([a,h])=>[u+a,y+h,z+d]))
 }
 function bar(c,d,a,h,w,l){
  face(c,d,[a,h],[a+w,h],[a+w,h+l],[a,h+l])
 }
 if(exit){
  const green=0x126b56
  b.box(0x555f61,u,y,z+.085,2.34,1.05,.08)
  bar(green,.13,-1.16,-.51,2.32,1.02)
  bar(0xf6f5eb,.135,-1.115,-.465,2.23,.93)
  bar(green,.14,-1.09,-.44,2.18,.88)
  const white=0xffffff
  for(const [a,h,w,l] of [[-.954,-.181,.065,.37],[-.91,.127,.201,.062],[-.91,-.022,.18,.061],[-.91,-.181,.21,.062],[-.194,-.181,.064,.37],[-.03,.127,.29,.062],[.082,-.181,.066,.32]])
   bar(white,.15,a,h,w,l)
  for(const s of [-1,1])face(white,.15,[-.48-.04-s*.112,-.181],[-.48+.04-s*.112,-.181],[-.48+.04+s*.112,.189],[-.48-.04+s*.112,.189])
  face(white,.15,[.42,-.19],[.51,-.28],[.95,.16],[.86,.25])
  bar(white,.15,.61,.155,.34,.1);bar(white,.15,.85,-.085,.10,.34)
 }else{
  for(const [r,d,c] of [[1,.08,steel],[.97,.09,yellow],[.903,.10,ink],[.854,.11,yellow]])
   face(c,d,[-r,0],[0,r],[r,0],[0,-r])
  bar(ink,.12,-.175,-.46,.125,.79)
  face(ink,.12,[-.306,.256],[-.112,.582],[.082,.256],[-.112,.256])
  face(ink,.12,[-.12,.14],[.278,-.258],[.278,-.423],[-.12,-.025])
  bar(ink,.12,.167,-.43,.111,.16)
 }
}

export function makeSlipRoad(exit=false){
 const group=new T.Group(),road=new Surface(),lines=new Surface(),rail=new Surface()
 group.name=exit?'Lakeside exit':'Lakeside merge'
 const z=t=>exit?t:-t
 function strip(layer,t,end,left,right,c,h){
  layer.quad(c,[left(t),h,z(t)],[right(t),h,z(t)],[right(end),h,z(end)],[left(end),h,z(end)])
 }
 const solid=(a,b,f,w)=>strip(lines,a,b,t=>f(t)-w/2,t=>f(t)+w/2,paint,.009)
 // Bridge deck and shoulder. Cover the through road's continuous edge line
 // only at the junction, where it becomes a broken lane separator.
 for(let t=bridgeStart;t<70;){
  const dt=t< -96?4:1,b=t+dt
  const inside=t< -32?q=>x(q)-2.62:()=>10.92
  strip(road,t,b,inside,outer,0xffffff,.004)
  for(const [q,edge] of [[t,inside],[t,outer],[b,outer],[b,inside]])road.uv.push((edge(q)-x(q))/6,q/23)
  solid(t,b,q=>x(q)+1.8,.155)
  if(t<0)solid(t,b,q=>x(q)-1.8,.154)
  if(t>=-32&&t<0)solid(t,b,()=>11.15,.15)
  t=b
 }
 for(let t=0;t<57;t+=5)solid(t,t+2,()=>11.15,.19)
 // Diverging hatching stops clear of both lane boundaries and the crash pad.
 for(let t=-25;t< -7;t+=2.65){
  const a=11.26,b=x(t)-1.95,mid=(a+b)/2
  for(const u of [a,b])lines.quad(paint,[u,.01,z(t)],[mid,.01,z(t+.68)],[mid,.01,z(t+1.25)],[u,.01,z(t+.57)])
 }
 // A diagonal lane arrow on the approach and another on the bridge.
 function arrow(t,u,s){
  function mark(...points){
   lines.quad(paint,...points.map(([a,d])=>[u+s*a,.01,z(t)-d]))
  }
  mark([-.35,-2.25],[-.13,-2.25],[-.13,-.45],[-.35,-.45])
  mark([-.35,-.45],[-.13,-.45],[.49,1.5],[.27,1.5])
  mark([-.12,1.03],[.66,2.22],[.66,.47],[.36,1.13])
 }
 const arrowAt=exit?54:12
 arrow(arrowAt,x(arrowAt),exit?1:-1)
 arrow(-48,x(-48),exit?1:-1)
 // Concrete edge beams, galvanised top rail and small retroreflectors.
 function barrier(start,end,f,side,bridge){
  const profile=bridge?[[.09,-.62,0x596068],[.09,-.06,0x898c8b],[0,.01,0xb2b1ab],[-.13,.01,0x737678],[-.13,.13,0x888a88],[-.024,.34,0xb7b8b3],[0,.57,0xa0a5a4],[.16,.57,0xd3d1c7],[.16,-.62,0x777e81]]
                       :[[0,.40,steel],[-.08,.46,0x82898a],[0,.54,0xd1d7d4],[-.08,.62,0x737f86],[0,.71,0xe6e5d7]]
  const vertex=(t,[dx,h])=>[f(t)+dx*side,h,z(t)]
  for(let t=start;t<end;){
   const b=Math.min(end,t+(t< -96?5:2))
   function beam([a,c]){
    rail.quad(c[2],vertex(t,a),vertex(b,a),vertex(b,c),vertex(t,c))
   }
   for(let j=1;j<profile.length;j++)beam([profile[j-1],profile[j]])
   if(bridge){
    beam([[.02,.715],[.02,.815,0x7d878e]])
    beam([[.02,.815],[.14,.815,0xd5dcdb]])
    beam([[.14,.815],[.14,.715,0x667074]])
   }
   t=b
  }
  for(let t=start;t<end;t+=4){
   rail.box(bridge?steel:0x716b60,f(t)+side*.078,bridge?.65:.27,z(t),.1,bridge?.21:.94,.13)
   if((t-start)%12===0){
    rail.box(ink,f(t),bridge?.8:.714,z(t),.132,.144,.09)
    rail.box(side>0?0xffbe53:0xf4f4e3,f(t),bridge?.82:.734,z(t)+.05,.099,.085,.016)
   }
  }
 }
 barrier(bridgeStart,42,q=>outer(q)-.18,1,true)
 barrier(bridgeStart,-27,q=>x(q)-2.44,-1,true)
 barrier(-110,-27,()=>12.19,1,false)
 barrier(42,110,q=>x(q)+2.44+.4*T.MathUtils.smoothstep(q,42,70),1,false)
 // Terminal and striped impact cushion where the bridge meets the bank.
 rail.box(0x505b5f,12.88,.41,z(-28),1.53,.81,4.2)
 for(let t=-29.6;t<=-26;t+=.59)rail.box(steel,12.88,.46,z(t),1.57,.77,.50)
 for(const t of [-30.22,-25.72]){
  rail.box(yellow,12.88,.49,z(t),1.54,.9,.33)
  for(let j=0;j<3;j++)for(const side of [-1,1]){
   const h=.71-j*.24,p=(u,y)=>[12.88+side*u,y,z(t)+.175]
   rail.quad(ink,p(0,h),p(.705,h-.176),p(.705,h-.054),p(0,h+.122))
  }
 }
 advanceSign(rail,exit,12.71,z(exit?79:-74))
 if(exit)advanceSign(rail,true,12.88,z(-28))
 const asphalt=road.mount(group,'Slip road asphalt')
 pavement(asphalt)
 const stripe=lines.mount(group,'Gore, shoulder and lane markings')
 stripe.polygonOffset=true;stripe.polygonOffsetFactor=-1;stripe.polygonOffsetUnits=-1
 rail.mount(group,'Bridge barriers and approach signs')
 return group
}

// Several full bridge decks at the same location would overlap. A collector
// lane serves nearby entries and exits together, preserving each junction's
// station and direction without any structures in the travelled lane.
export function sharedJunctions(events){
 const group=new T.Group(),openings=[],deck=new Surface(),paintwork=new Surface(),metal=new Surface()
 const ramps=[],crossings=[],marked=[]
 for(const {kind,id,station:s} of events){
  if(kind==='merge'||kind==='exit'){
   const exit=kind==='exit'
   ramps.push({s,exit,start:s-(exit?42:156),end:s+(exit?156:42)})
  }else if(kind==='crossing'||id==='concept-crossing'){
   const zebra=['urban','bicycle','concept-crossing','carla-06'].includes(id)
   const junction=/^carla-0[2-5]$/.test(id)||['concept-siren','concept-sudden','concept-left','concept-right','concept-redlight'].includes(id)
   openings.push({station:s,radius:junction?9:5,street:junction})
   if(zebra)marked.push(s)
   crossings.push({s,half:junction?4.6:2.1,junction,zebra})
  }
 }
 function pave(x0,x1,start,end,edge0=x1){
  deck.quad(0xffffff,[x0,.004,-start],[edge0,.004,-start],[x1,.004,-end],[x0,.004,-end])
  for(const [u,t] of [[x0,start],[edge0,start],[x1,end],[x0,end]])deck.uv.push((u-12.94)/6,t/23)
 }
 function stripe(x,width,a,b){
  paintwork.quad(paint,[x-width/2,.011,-a],[x+width/2,.011,-a],[x+width/2,.011,-b],[x-width/2,.011,-b])
 }
 const widthAt=t=>ramps.reduce((w,{start,end})=>Math.max(w,T.MathUtils.smoothstep(Math.min(t-start,end-t),0,30)),0)
 const edge=t=>10.94+4.73*widthAt(t)
 for(const {s,exit,start,end} of ramps){
  openings.push({station:(start+end)/2,radius:(end-start)/2+2.5,rightOnly:true})
  advanceSign(metal,exit,16.48,-s+9)
  // A small pavement arrow marks the lane change in the bypass lane.
  const d=exit?1:-1
  const arrow=(...pts)=>paintwork.quad(paint,...pts.map(([x,z])=>[12.94+d*x,.011,-s-z]))
  arrow([-.46,-2.1],[-.2,-2.1],[.36,1.28],[.1,1.28])
  arrow([-.19,.83],[.39,2.03],[.66,.63],[.22,1.09])
 }
 if(ramps.length){
  // Make the union once. Even two adjacent exits share one pavement,
  // one broken line and one guardrail at every longitudinal position.
  const first=Math.min(...ramps.map(r=>r.start)),last=Math.max(...ramps.map(r=>r.end))
  for(let t=first;t<last;t++){
   const a=edge(t),b=edge(t+1)
   if(Math.max(a,b)<=10.94)continue
   pave(10.94,b,t,t+1,a)
   if((t-first)%5<2&&a>11.64)stripe(11.15,.15,t,t+1)
   const x=Math.max(11.08,a-.78),y=Math.max(11.08,b-.78)
   paintwork.quad(paint,[x,.01,-t],[x+.13,.01,-t],[y+.13,.01,-t-1],[y,.01,-t-1])
   if(crossings.some(c=>Math.abs(c.s-t-.5)<c.half+.5))continue
   const l=Math.max(12.2,a-.1),r=Math.max(12.2,b-.1)
   metal.quad(steel,[l,.4,-t],[r,.4,-t-1],[r,.68,-t-1],[l,.68,-t])
   metal.quad(0xd1d7d4,[l,.68,-t],[r,.68,-t-1],[r+.13,.68,-t-1],[l+.13,.68,-t])
   if((t-first)%4===0)metal.box(0x716b60,l+.08,.22,-t,.13,.94,.11)
  }
 }
 for(const {s,half,junction,zebra} of crossings){
  if(!junction&&!zebra)continue
  // A short shoulder apron continues across each break in the rail.
  // Where a collector is present, start beyond its outside stripe.
  pave(junction?-25:-14.1,-11.62,s-half,s+half)
  const start=Math.max(11.62,edge(s))
  pave(start,junction?27:start+3,s-half,s+half)
 }
 for(const s of marked){
  for(const d of [-1,1]){
   const extent=d>0?Math.max(11.1,edge(s)-.65):11.1
   for(let x=.64;x<extent-.22;x+=.95)stripe(d*x,.47,s-1.5,s+1.5)
   stripe(d*(extent+.32)*.5,extent-.32,s-d*3.72,s-d*3.34)
  }
 }
 if(deck.positions.length)pavement(deck.mount(group,'Shared ramp and crossing pavement'))
 if(paintwork.positions.length){
  const m=paintwork.mount(group,'Crosswalks and collector markings')
  m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1
 }
 if(metal.positions.length)metal.mount(group,'Collector signs and barriers')
 return {group,openings}
}
