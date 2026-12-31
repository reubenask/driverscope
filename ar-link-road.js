import * as T from 'three'

// One continuous structure in route metres, shared by the forward and mirror
// cameras. Both maps are hidden at the exchange station. The interior's road
// markings, lamps and wall joints depend solely on distance along this link.
export function makeLinkRoad(eyeX){
 const scene=new T.Scene()
 const vertices=[],parts=[]
 function face(kind,a,b,c,d){
  for(const p of [a,b,c,a,c,d]){vertices.push(...p);parts.push(kind)}
 }
 // End stations 0 and 1 stretch to the chosen span in the vertex shader.
 function strip(kind,x,y,x2,y2){
  face(kind,[x,y,0],[x2,y2,0],[x2,y2,1],[x,y,1])
 }
 strip(0,-5.65,0,5.65,0)
 for(const d of [-1,1]){
  strip(1,d*5.65,0,d*5.65,.22)
  strip(1,d*5.65,.22,d*6.25,.22)
  strip(2,d*6.25,.22,d*6.25,4.32)
  strip(3,d*6.25,4.32,d*5,5.58)
  strip(4,d*5,5.58,0,5.58)
  // Two continuous rows of luminaire housings below the ceiling.
  strip(5,d*3.82,5.58,d*3.82,5.39)
  strip(5,d*3.32,5.58,d*3.32,5.39)
  strip(6,d*3.32,5.39,d*3.82,5.39)
  for(const end of [0,1]){
   const p=(x,y)=>[d*x,y,end]
   face(7,p(6.25,0),p(8,0),p(8,6.85),p(6.25,6.85))
   face(7,p(6.25,4.32),p(6.25,6.85),p(5,6.85),p(5,5.58))
   face(7,p(0,5.58),p(5,5.58),p(5,6.85),p(0,6.85))
   // Light scattering across the distant opening masks the change of
   // scenery, then clears to reveal the actual road beyond the portal.
   face(8+end,p(0,0),p(6.25,0),p(6.25,5.58),p(0,5.58))
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geometry.setAttribute('part',new T.Float32BufferAttribute(parts,1))
 const uniforms={span:{value:0},station:{value:0},fade:{value:0},day:{value:0},portals:{value:new T.Vector2()}}
 const material=new T.ShaderMaterial({
  uniforms,side:T.DoubleSide,transparent:true,forceSinglePass:true,
  vertexShader:`
   attribute float part;
   uniform float span;
   varying float surface;
   varying vec3 point;
   void main(){
    surface=part;
    point=vec3(position.xy,position.z*span);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,-point.z,1.);
    // Keep the hazy vanishing point on 500 m links even with a 480 m
    // street camera. Depth is independent of the street in this pass.
    gl_Position.z=min(gl_Position.z,gl_Position.w*.999999);
   }`,
  fragmentShader:`
   uniform float station,span,fade,day;
   uniform vec2 portals;
   varying float surface;
   varying vec3 point;
   float grain(vec2 p){
    vec3 n=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    n+=dot(n,n.yzx+33.33);
    return fract((n.x+n.y)*n.z)-.5;
   }
   float line(float t,float halfWidth){
    float aa=max(.0005,fwidth(t)*.52);
    return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(t));
   }
   float repeatAt(float t,float period){return abs(mod(t+period*.5,period)-period*.5);}
   float ridge(float x){
    float a=floor(x);
    return mix(grain(vec2(a,9.)),grain(vec2(a+1.,9.)),smoothstep(0.,1.,fract(x)));
   }
   void main(){
    float x=abs(point.x),y=point.y,z=point.z;
    float depth=abs(z-station),endDist=min(z,span-z);
    float pool=.5+.5*cos(.654498*z);
    float light=1.+.22*pool+.75*day*exp(-.18*endDist);
    float opacity=fade;
    vec3 c;
    if(surface<.5){
     // Pavement grain, wheel paths, dashed lane dividers and edge stripes.
     float lane=repeatAt(x,3.6);
     float wear=smoothstep(.15,.48,abs(lane-.84));
     float grit=grain(floor(point.xz*67.))*(1.-smoothstep(10.,36.,depth));
     float stripe=max(line(x-5.24,.071),line(x-1.8,.069)*line(repeatAt(z,9.),1.55));
     c=vec3(.055,.065,.075)*(.82+.24*wear+.46*grit);
     c=mix(c,vec3(.54,.6,.61),stripe);
     c*=(1.-.52*smoothstep(5.2,5.68,x))*light;
     c+=vec3(.08,.085,.08)*exp(-1.6*abs(x-3.55))*(.18+.82*pool);
    }else if(surface<1.5){
     c=vec3(.23,.24,.24)*light*(y<.215?.56:1.)*(1.-.51*line(repeatAt(z,1.2),.012));
    }else if(surface<2.5){
     float joint=max(line(repeatAt(y,.4),.007),line(repeatAt(z,2.4),.009));
     c=mix(vec3(.082,.1,.114),vec3(.32,.361,.37),smoothstep(.7,.87,y));
     c=mix(c,vec3(.028,.105,.129),line(y-1.21,.18));
     c*=light*(1.-.39*joint)*(.6+.4*smoothstep(.21,1.3,y))*(1.-.5*smoothstep(3.35,4.32,y));
     c+=vec3(1.,.57,.1)*line(repeatAt(z,4.8),.1)*line(y-.62,.058);
    }else if(surface<4.5){
     c=vec3(.074,.089,.098)*light*(surface<3.5?1.:.57);
     c*=1.-.4*line(repeatAt(z,2.4),.031);
     c+=vec3(.09,.1,.11)*pool*exp(-1.3*abs(x-3.55));
    }else if(surface<6.5){
     c=vec3(.026,.034,.045);
     if(surface>5.5)c+=vec3(1.,.98,.84)*line(repeatAt(z,9.6),1.68)*line(x-3.57,.169);
    }else if(surface<7.5){
     float inset=max(x-6.25,max(y-5.58,(x+y-10.57)*.707));
     c=vec3(.44,.46,.46)*(.21+.79*day);
     c*=.38+.62*smoothstep(.04,.65,inset);
     c*=1.-.42*line(repeatAt(x,2.),.016);
     if(y>6.5)c*=.36;
     if(y<1.55&&x<7.05)c=mix(vec3(.025),vec3(.92,.58,.057),line(repeatAt(x+y,.69),.17));
    }else{
     float away=surface<8.5?station:span-station;
     if(away<=0.)discard;
     opacity*=smoothstep(2.,min(.49*span,32.),away);
     // Continue the pavement in perspective into the portal glare.
     // At the exchange station the two views share the same horizon.
     float eyeY=surface<8.5?1.45:1.5;
     float scale=eyeY/max(.001,eyeY-y),run=depth*(scale-1.);
     float lane=x*scale,s=surface<8.5?-run:span+run;
     float stripe=max(line(lane-5.24,.071),line(lane-1.8,.069)*line(repeatAt(s,9.),1.55));
     float slope=(y-eyeY)/depth,bearing=point.x/depth;
     float hills=.053+.078*ridge(9.*bearing)+.023*ridge(43.*bearing)+.01*ridge(170.*bearing);
     c=mix(vec3(.35,.46,.49),vec3(.78,.9,.98),smoothstep(hills-.008,hills+.008,slope));
     c+=.17*exp(-7.*abs(slope));
     if(y<eyeY){
      vec3 asphalt=mix(vec3(.084,.1,.118),vec3(.62,.68,.65),stripe);
      asphalt=mix(asphalt,vec3(.22,.29,.26),smoothstep(5.65,6.25,lane));
      c=mix(asphalt,c,1.-exp(-.06*run));
     }
     float sky=surface<8.5?portals.x:portals.y;
     // Let the tunnel lights spill past the threshold at night.
     float spill=y<eyeY?exp(-.24*run):0.;
     c*=mix(vec3(.59,.76,1.)*sky,vec3(1.),max(sky,spill));
    }
    // The interior converges to the same haze from either direction.
    float haze=smoothstep(55.,185.,depth);
    c=mix(c,vec3(.31,.38,.43),haze);
    gl_FragColor=vec4(c,opacity);
    #include <colorspace_fragment>
   }`
 })
 const link=new T.Mesh(geometry,material)
 link.frustumCulled=false
 scene.add(link)
 const {smoothstep}=T.MathUtils
 const daylight=light=>light==='night'?.1:light==='dusk'?.58:1
 function place({position,length,outsideSeconds=0,fromLight,toLight},light,parking){
  const depth=Math.min(position,length-position)
  uniforms.span.value=length
  uniforms.station.value=position
  uniforms.portals.value.set(daylight(fromLight),daylight(toLight))
  uniforms.fade.value=smoothstep(depth,-50,-28)*(1-smoothstep(outsideSeconds,parking?0:4,parking?1.6:6))
  const cover=smoothstep(depth,-4,10)*uniforms.fade.value
  uniforms.day.value=T.MathUtils.lerp(daylight(light),.57,cover)
  link.position.set(eyeX,0,position)
  return cover
 }
 function render(renderer,camera){
  if(uniforms.fade.value<=0)return
  const clear=renderer.autoClear
  try{
   renderer.autoClear=false
   renderer.clearDepth()
   renderer.render(scene,camera)
  }finally{renderer.autoClear=clear}
 }
 return {place,render}
}
