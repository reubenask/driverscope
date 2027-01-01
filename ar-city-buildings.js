// Street-level architecture. Dimensions in metres. One pair of indexed batches
// per block keeps both the number of submissions and the visible geometry low.
import * as T from 'three'

// Small repeating architectural materials drawn once, never once per frame.
// The glass sheet holds 16 bays × 16 storeys of glazing, frames and blinds.
function surface(random,glass){
 const canvas=document.createElement('canvas')
 canvas.width=glass?512:256
 canvas.height=glass?1024:256
 const c=canvas.getContext('2d')
 function fill(x,y,w,h,color){
  c.fillStyle=color
  c.fillRect(x,y,w,h)
 }
 if(glass){
  fill(0,0,512,1024,'#17242e')
  for(let y=0;y<1024;y+=64){
   const lit=random()<.18
   const blind=6+random()*40
   for(let x=0;x<512;x+=32){
    const b=25+random()*26
    fill(x+1,y+2,30,60,`rgb(${b-7},${b+6},${b+12})`)
    fill(x+1,y+5,30,9,'#19252cb0')
    fill(x+1,y+14,30,1,'#bbcccf52')
    if(random()<.32){
     const h=2+Math.round((random()<.52?blind:random()*44))
     fill(x+1,y+15,30,h,'#e4e1cd60')
     for(let i=1;i<h;i+=3)fill(x+1,y+15+i,30,.7,'#d2c5a461')
    }else if(lit){
     fill(x+1,y+16,30,40,'#dfb28045')
     fill(x+4,y+17,22,1,'#f2d7b5')
     if(random()<.5)fill(x+8,y+25,12,1,'#fcdfa9')
    }
    fill(x+1,y+53,30,8,'#0c1a2588')
    fill(x+1,y+2,.9,60,'#9aafbb7a')
    fill(x+30,y+2,1,61,'#050f18aa')
    fill(x,y+2,32,.85,'#acbac28c')
    fill(x,y+59,32,2,'#111d22b0')
   }
  }
 }else{
  const image=c.createImageData(256,256)
  for(let i=0;i<image.data.length;i+=4){
   const k=i/4
   let n=230+random()*23
   if(!(k%128)||!(Math.floor(k/256)%64))n*=.78
   image.data[i]=image.data[i+1]=image.data[i+2]=n
   image.data[i+3]=255
  }
  c.putImageData(image,0,0)
 }
 const t=new T.CanvasTexture(canvas)
 t.wrapS=t.wrapT=T.RepeatWrapping
 t.colorSpace=T.SRGBColorSpace
 t.anisotropy=4
 return t
}

// Reflect a virtual opposite street instead of the interior lighting rig.
// The reflection moves with the camera and curves around the round towers.
// No scene capture, external imagery, extra render target or shader clock.
function glazing(random){
 const m=new T.MeshBasicMaterial({map:surface(random,true),vertexColors:true})
 m.onBeforeCompile=shader=>{
  const vary='varying vec3 cityP; varying vec3 cityN; varying float originZ;\n'
  shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    cityP=(modelMatrix*vec4(position,1.0)).xyz;
    originZ=modelMatrix[3].z;
    cityN=mat3(modelMatrix)*normal;`)
  shader.fragmentShader=vary+shader.fragmentShader.replace('#include <map_fragment>',`
    vec3 n=normalize(cityN);
    vec3 sight=normalize(cityP-cameraPosition);
    vec3 ray=reflect(sight,n);
    float face=clamp(dot(ray,n),0.,1.);
    vec3 wall=cityP+ray*(34./max(.17,face));
    float across=dot(vec2(wall.x,wall.z-originZ),vec2(n.z,-n.x));
    float roof=16.+47.*fract(floor(across/28.)*.618+floor(across/83.)*.29);
    vec3 other=texture2D(map,vec2(across/24.,wall.y/55.)).rgb;
    vec3 glass=texture2D(map,vMapUv).rgb;
    vec3 sky=mix(vec3(.56,.69,.79),vec3(.13,.30,.47),smoothstep(0.,.98,ray.y));
    vec3 reflected=mix(vec3(.07,.086,.094)+other*1.45,sky,smoothstep(roof-.7,roof+.7,wall.y));
    float fresnel=pow(1.-face,3.);
    vec3 light=glass*1.4+reflected*(.46+.45*fresnel);
    float night=1.-smoothstep(.16,.76,diffuse.r);
    vec2 grid=vec2(vMapUv.x*16.,vMapUv.y*16.);
    vec2 pane=fract(grid);
    float lit=step(.73,fract(sin(dot(floor(grid),vec2(23.353,81.79)))*617.35));
    vec2 interior=smoothstep(vec2(.08),vec2(.13),pane)*(1.-smoothstep(vec2(.85),vec2(.92),pane));
    diffuseColor.rgb*=light;
    diffuseColor.rgb+=night*lit*interior.x*interior.y*vec3(.76,.49,.23)*(.07+glass.r*3.);`)
 }
 return m
}

function surfaces(scene,material,glass){
 const pos=[],colors=[],uv=[],normal=[],indices=[]
 function quad(a,b,c,d,tint,width,height,u=0,v=0,nx=0,nz=0,bottom=1){
  const i=pos.length/3
  pos.push(...a,...b,...c,...d)
  indices.push(i,i+1,i+2,i,i+2,i+3)
  uv.push(u,v,u+width,v,u+width,v+height,u,v+height)
  const {r,g,b:blue}=tint
  for(let j=0;j<4;j++){
   // Ambient street shadow at the base and more daylight on upper storeys.
   const y=j<2?a[1]:c[1]
   const open=Math.min(1,Math.max(0,y/24))
   const k=(j<2?bottom:1)*(.67+.43*open)*(.65+.35*Math.min(1,y/2))
   colors.push(k*r,k*g,k*blue*(1.11-.11*open))
   if(glass)normal.push(nx,0,nz)
  }
 }
 function finish(){
  const geo=new T.BufferGeometry()
  const attrib=(name,data,size=3)=>geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  attrib('position',pos)
  attrib('color',colors)
  attrib('uv',uv,2)
  if(glass)attrib('normal',normal)
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  const mesh=new T.Mesh(geo,material)
  mesh.name=glass?'Street glazing':'Street architecture'
  scene.add(mesh)
 }
 return {quad,finish}
}

const stone=['#d1c7b4','#d9d2c3','#cbc2b4','#b1afa7','#d5d8d7','#a99f8e']
const steel=['#71818a','#acbbc2','#667985','#838b91','#52636e']
const blue=['#a4c9d6','#8ebcce','#a9c6cb','#bdd3d9','#81b4cb','#98b7c8']
const tint=(color,factor)=>new T.Color(color).multiplyScalar(factor)
const dim=(c,k)=>c.clone().multiplyScalar(k)

export function addCity(scene,random,pavement=.15,east=false,avenue){
 // Home turns east at the first junction. Gallery turns go either way
 // at the third one, exposing the rear walls of both corner plots.
 const cornerBlock=avenue?-1:east?0:2
 // Local seed keeps the rest of the drive stable if the facade detail changes.
 let state=(random()*4294967296)>>>0
 const rand=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296)
 const pick=options=>options[Math.floor(rand()*options.length)]
 const opaque=new T.MeshBasicMaterial({map:surface(rand,false),vertexColors:true})
 const glass=glazing(rand)
 const shade=[],opacity=[]

 for(let block=0;block<(avenue?.sections??11);block++){
  const shell=surfaces(scene,opaque,false),windows=surfaces(scene,glass,true)

  // Each facade runs from a to b with the outside to the viewer's right
  // looking along a→b from above. Extrusions include reveals and soffits.
  function wall(a,b,style,height,base,far,round){
   const w=Math.hypot(b[0]-a[0],b[1]-a[1])
   const dx=(b[0]-a[0])/w,dz=(b[1]-a[1])/w,nx=-dz,nz=dx
   const at=(u,y,out=0)=>[a[0]+u*dx+nx*out,y,a[1]+u*dz+nz*out]
   const exposure=.52+.73*Math.max(0,-.9*nx+.44*nz)
   const finish=tint(style.trim,exposure)
   function relief(l,r,low,high,out,c,edges=true){
    const A=at(l,low,out),B=at(r,low,out),C=at(r,high,out),D=at(l,high,out)
    const wide=(r-l)/4,tall=(high-low)/4
    shell.quad(A,B,C,D,c,wide,tall)
    if(!out||!edges)return
    const L=at(l,low),R=at(r,low)
    shell.quad(L,R,B,A,dim(c,.33),wide,out/4)
    shell.quad(L,A,D,at(l,high),dim(c,.54+.22*dx),out/4,tall)
    shell.quad(B,R,at(r,high),C,dim(c,.54-.22*dx),out/4,tall)
   }
   function glaze(l,r,low,high,panes,levels,c,depth=0,shade=.6){
    const u=Math.floor(rand()*16)/16,v=Math.floor(rand()*16)/16
    windows.quad(at(l,low,depth),at(r,low,depth),at(r,high,depth),at(l,high,depth),
     c,panes/16,levels/16,u,v,nx,nz,shade)
   }
   const bays=Math.max(1,Math.round(w/style.bay)),step=w/bays
   const levels=Math.round((height-base)/style.floor)
   const mid=dim(finish,.8)
   const glassColor=tint(style.glass,.88+.27*exposure)
   if(levels)glaze(0,w,base,height,bays,levels,glassColor,0,far?.89:.85)
   if(far){
    for(let k=0;k<=levels;k+=6)relief(0,w,base+style.floor*k-.19,base+style.floor*k,.15,mid,false)
    relief(0,w,height-.5,height,.15,finish,false)
    return
   }
   const {type}=style
   // Floor plates, curtain wall mullions, bronze fins and residential railings.
   if(type==='fluted'||type==='stone'){
    const thick=type==='stone'?.32:.095
    for(let i=0;i<=bays;i++){
     const x=i*step,l=Math.max(0,x-thick),r=Math.min(w,x+thick)
     relief(l,r,base,height,type==='stone'?.40:.51,finish)
    }
   }else if(!round){
    for(let i=0;i<=bays;i+=type==='balcony'?4:6){
     const x=i*step
     relief(Math.max(0,x-.19),Math.min(w,x+.19),base,height,.19,finish)
    }
   }
   for(let level=0;level<levels;level++){
    const y=base+style.floor*level
    if(type==='balcony'){
     relief(0,w,y,y+.24,1.12,finish)
     relief(0,w,y+.24,y+1.02,1.04,tint('#61777e',exposure),false)
     relief(0,w,y+1.02,y+1.08,1.08,finish,false)
    }else if(type==='stone'){
     relief(0,w,y,y+.84,.29,mid)
     relief(0,w,y+.84,y+.96,.42,finish)
    }else if(round){
     relief(0,w,y,y+.41,.08,finish,false)
    }else if(level%4===0){
     relief(0,w,y,y+.27,.24,mid)
    }
   }
   if(levels)relief(0,w,height-.65,height,.25,finish,!round)
   if(round||base>7)return
   // A shaded shopfront, recessed doorways, staggered entrance canopies
   // and continuous limestone piers around each corner.
   const steel=tint('#5b666a',exposure),frame=tint('#373f43',exposure)
   const y=pavement+.006
   const A=at(0,y),B=at(0,y,1.49),C=at(w,y,1.49),D=at(w,y)
   shade.push(...A,...B,...C,...A,...C,...D)
   for(const alpha of [.59,0,0,.59,0,.59])opacity.push(.014,.021,.028,alpha)
   const shop=tint(style.bronze?'#b2a494':'#8a9aab',exposure*1.8)
   glaze(0,w,.18,base,Math.ceil(w/1.2),1,shop,0,.63)
   relief(0,w,.02,.36,.29,dim(frame,.79))
   relief(0,w,.36,.43,.27,mid)
   relief(0,w,base-.62,base+.08,.48,mid)
   const spans=Math.max(1,Math.round(w/5.1))
   for(let j=0;j<spans;j++){
    const x=j*w/spans,x2=(j+1)*w/spans
    relief(x,x+.35,.15,base-.44,.45,dim(finish,.72))
    relief(x+.35,x2,3.18,3.65,.10,frame)
    if(j===Math.floor(spans/2)){
     relief(x+.42,x2-.04,3.78,4.02,1.36,steel)
     for(const u of [x+.85,x2-.48])relief(u,u+.1,.14,3.2,.06,steel)
     if(style.lobby)relief(x+.72,x2-.38,3.07,3.14,.15,tint('#fff0ce',1.65))
    }else if((j+block)%3===0){
     relief(x+.35,x2,3.65,3.88,.85,style.awning)
     for(let h=2.42;h<3.02;h+=.16)relief(x+.35,x+1.47,h,h+.08,.07,mid,false)
    }else if(style.bronze){
     // The glass reflects the street over warmer shop display panels.
     relief(x+1.35,x2-.85,.43,2.76,.055,style.awning,false)
     relief(x+1.49,x2-.99,.68,2.62,.06,tint('#c5a47d',.94),false)
     relief(x+.45,x2-.1,2.89,2.94,.24,tint('#fff0ce',1.04),false)
    }
   }
   relief(w-.24,w,.15,base,.37,mid)
  }


  function design(type){
   const masonry=type==='stone'||type==='balcony'
   return {type,trim:pick(masonry?stone:steel),glass:pick(blue),
    bronze:rand()<.31,lobby:rand()<.45,
    floor:type==='balcony'?3.22:type==='stone'?3.58:3.92,
    bay:type==='stone'?2.24:1.49,awning:tint(pick(['#5b392f','#223639','#635446','#41474f']),.75)}
  }
  function rectangle(side,x,s,depth,width,style,top,base,far=false){
   const A=[side*x,-s],B=[side*(x+depth),-s],C=[side*x,-s-width]
   const sideFace=side===1?[C,A]:[A,C],front=side===1?[A,B]:[B,A]
   wall(...sideFace,style,top,base,far,false)
   wall(...front,style,top,base,far,false)
   if((avenue&&!far)||(block===cornerBlock&&(!east||side===1)&&s+width>110*block+76)){
    const save=state
    const D=[side*(x+depth),-s-width]
    wall(...(side===1?[D,C]:[C,D]),style,top,base,far,false)
    state=save
   }
  }
  for(const side of [1,-1]){
   // Leave the entire intersection clear, including projecting balconies.
   const origin=block*110-9
   const roundSide=(block%4===0&&side===1)||(block%4===2&&side===-1)
   const n=roundSide?2:3
   const ends=n===2?[0,39+rand()*6,92]:[0,27+rand()*7,58+rand()*7,92]
   let last=''
   for(let i=0;i<n;i++){
    const s=origin+ends[i]+1.5,width=ends[i+1]-ends[i]-3
    // On a study road the cross streets move with the experiment. Set
    // back the entire plot beyond a junction, including projecting bays.
    const setback=avenue?.setback(side,s,width)??0
    const x=17.15+rand()*3.4+setback,depth=25+rand()*11
    const round=roundSide&&i===1
    let type=round?'round':pick(['fluted','glass','stone','balcony'])
    if(block===0&&!round)type=(side===1?['stone']:['glass','fluted','stone'])[i]
    if(type===last)type=type==='glass'?'fluted':'glass'
    last=type
    const style=design(type)
    const low=!round&&i===n-1&&(side===1?block%2===1:block%2===0)
    const levels=low?3+Math.floor(rand()*3):(type==='stone'?6:type==='balcony'?10:13)+Math.floor(rand()*10)
    const base=5.65,top=base+levels*style.floor
    if(!Number.isFinite(setback))continue
    if(round){
     rectangle(side,x,s,depth,width,style,base,base)
     const radius=Math.min((depth-1)/2,(width-1)/2)
     const segments=32,point=k=>{
      const u=k*Math.PI*2/segments
      return [side*(x+depth*.5)+radius*Math.cos(u),-s-width*.5-radius*Math.sin(u)]
     }
     for(let k=0;k<segments;k++){
      const u=(k+.5)*Math.PI*2/segments
      if(side*Math.cos(u)>.05&&Math.sin(u)>.05)continue
      wall(point(k),point(k+1),style,top,base,false,true)
     }
    }else{
     rectangle(side,x,s,depth,width,style,top,base)
    }
    // Set-back rooftop mechanical core.
    if(!round&&levels>9)rectangle(side,x+4.8,s+5,depth*.55,width*.55,design('glass'),top+3.92,top,true)
   }
   // Secondary skyline visible through the gaps and above the street wall.
   if(avenue&&!Number.isFinite(avenue.setback(side,origin,110)))continue
   for(let k=0;k<2;k++){
    const style=design('glass'),s=origin+k*44+2.5
    rectangle(side,61+rand()*22,s,29,26+rand()*12,style,(17+Math.floor(rand()*24))*style.floor,0,true)
   }
  }
  if(block===cornerBlock){
   const save=state
   for(const side of east?[1]:[1,-1])for(const direction of [-1,1]){
    const z=-110*block-92-direction*12.4
    for(const [a,b,type,levels] of [[50,68,'stone',7],[68.2,90.4,'glass',12]]){
     const style=design(type),height=5.65+levels*style.floor
     const span=[side*a,side*b],end=z-12*direction
     if(direction!==side)span.reverse()
     wall([span[0],z],[span[1],z],style,height,5.65,false,false)
     wall([side*a,side===direction?z:end],[side*a,side===direction?end:z],style,height,5.65,false,false)
    }
   }
   state=save
  }
  shell.finish()
  windows.finish()
 }
 // Single feathered contact shadow batch. No shadow-map pass is required.
 const footprint=new T.BufferGeometry()
 footprint.setAttribute('position',new T.Float32BufferAttribute(shade,3))
 footprint.setAttribute('color',new T.Float32BufferAttribute(opacity,4))
 const shadow=new T.Mesh(footprint,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
 shadow.name='Building contact shade'
 scene.add(shadow)
}
