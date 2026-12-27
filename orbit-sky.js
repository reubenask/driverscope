import {Group,Mesh,PlaneGeometry,ShaderMaterial,Vector3,DataTexture,
 RedFormat,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,MathUtils} from 'three';

const rad=Math.PI/180;
const dayLevel=s=>MathUtils.smoothstep(s.altitude,-15,23);
const cover=s=>Math.max(s.cloud,.8*s.snow,.8*s.rain)/100;
const mist=s=>Math.min(1,(s.fog+.16*s.rain+.26*s.snow)/100);
const warm=s=>Math.max(0,1-Math.abs(s.altitude-3)/17)*(1-cover(s));
const night=new Vector3(33,53,75),day=new Vector3(142,169,172);
const dusk=new Vector3(156,126,134),dawn=new Vector3(169,172,175);
const darkMist=new Vector3(75,96,119),lightMist=new Vector3(210,221,227);
const fogColor=new Vector3();

// Display-space color shared with the far edge of the road.
export function horizonColor(s,out=new Vector3()){
 return out.copy(night).lerp(day,dayLevel(s)).lerp(s.period==='Dusk'?dusk:dawn,warm(s))
  .lerp(fogColor.lerpVectors(darkMist,lightMist,dayLevel(s)),mist(s))
  .multiplyScalar(1/255);
}

function hash(i){
 i=Math.imul(i^(i>>>16),0x7feb352d);
 i=Math.imul(i^(i>>>15),0x846ca68b);
 return ((i^(i>>>16))>>>0)/4294967296;
}
function tile(texture){
 texture.wrapS=texture.wrapT=RepeatWrapping;
 texture.magFilter=LinearFilter;
 texture.minFilter=LinearMipmapLinearFilter;
 texture.generateMipmaps=true;
 texture.needsUpdate=true;
 return texture;
}

// One periodic multiscale texture supplies cloud density and slope detail.
// Render cost is independent of the number of noise octaves.
function atmosphere(){
 const n=512,field=new Float32Array(n*n);
 for(let size=4;size<=n;size*=2){
  const weight=.45*Math.pow(size/4,-.55);
  const points=Float32Array.from({length:size*size},(_,i)=>weight*(hash(i+size*size)-.5));
  const smooth=t=>t*t*(3-2*t);
  for(let y=0;y<n;y++){
   const v=y*size/n,j=Math.floor(v),a=j*size,b=(j+1)%size*size,f=smooth(v-j);
   for(let x=0;x<n;x++){
    const u=x*size/n,l=Math.floor(u),r=(l+1)%size,k=smooth(u-l);
    field[y*n+x]+=(1-f)*((1-k)*points[a+l]+k*points[a+r])+f*((1-k)*points[b+l]+k*points[b+r]);
   }
  }
 }
 const pixels=Uint8ClampedArray.from(field,v=>128+v*255);
 return tile(new DataTexture(new Uint8Array(pixels.buffer),n,n,RedFormat));
}

// Periodic ridge profiles in four channels. Leave a valley along both
// directions of travel, with clearer peaks at the sides of the road.
function mountains(){
 const n=4096,rgba=new Uint8ClampedArray(n*4);
 for(let i=0;i<n;i++){
  const a=i/n,side=Math.abs(Math.sin(a*Math.PI*2));
  for(let layer=0;layer<4;layer++){
   let h=0;
   for(let octave=0;octave<8;octave++){
    const size=16<<octave,u=a*size;
    const x=Math.floor(u),k=u-x,seed=layer*16384+size;
    h+=((1-k)*hash(seed+x)+k*hash(seed+(x+1)%size)-.45)*Math.pow(.66,octave);
   }
   const valley=.19+.81*MathUtils.smoothstep(side,.13,.89);
   const tree=layer<2?0:hash(i+layer*n)*(layer===2?.035:.083);
   rgba[i*4+layer]=255*valley*([.63,.44,.25,.09][layer]+[.32,.19,.11,.045][layer]*h+tree);
  }
 }
 return tile(new DataTexture(new Uint8Array(rgba.buffer),n,1));
}

const vertexShader=`
varying vec3 ray;
void main(){
 // Reconstruct rays from the effective frustum, including an asymmetric
 // viewport. Translation is irrelevant at the atmospheric horizon.
 vec4 p=inverse(projectionMatrix)*vec4(position.xy,1.,1.);
 ray=transpose(mat3(viewMatrix))*p.xyz;
 gl_Position=vec4(position.xy,1.,1.);
}`;

const fragmentShader=`
varying vec3 ray;
uniform sampler2D clouds, ridges;
uniform vec3 sun, horizon;
uniform float day, cover, mist, warmth, dusk, glare, snow, drift;

float starField(vec3 d){
 vec2 p=d.xz/(1.+d.y)*105.;
 vec2 cell=floor(p);
 vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
 h+=dot(h,h.yzx+33.33);
 h=fract((h.xxy+h.yzz)*h.zyx);
 vec2 q=fract(p)-.25-.5*h.xy;
 float px=clamp(length(fwidth(p)),.027,.19);
 return smoothstep(.934,1.,h.z)*exp(-dot(q,q)*3.2/(px*px))*.56;
}

void main(){
 vec3 d=normalize(ray);
 float y=max(d.y,0.);
 float aa=max(.00012,fwidth(d.y)*.72);
 if(d.y<=0.){gl_FragColor=vec4(horizon,1.);return;}
 float angle=length(sun-d);
 float forward=pow(max(0.,1.-angle*.48),2.);
 float shine=smoothstep(-.024,.018,sun.y)*(1.-cover*.78);
 float height=1.-exp(-y*3.5);
 // Rayleigh-blue zenith, warmer and hazier around the sun and horizon.
 vec3 zenith=mix(vec3(.018,.044,.117),vec3(.185,.46,.71),day);
 vec3 low=mix(vec3(.265,.357,.493),vec3(.91,.944,.945),day);
 vec3 hot=mix(vec3(1.,.797,.593),vec3(1.,.493,.37),dusk);
 vec3 twilight=mix(vec3(.282,.508,.767),vec3(.237,.204,.469),dusk);
 zenith=mix(zenith,twilight,warmth);
 low=mix(low,hot,warmth*(.53+.47*forward));
 vec3 sky=mix(low,zenith,height);
 sky=mix(sky,mix(vec3(.103,.141,.20),vec3(.49,.58,.66),day),cover*height*.94);
 sky+=starField(d)*(1.-smoothstep(-.19,-.018,sun.y))*(1.-cover)*smoothstep(.015,.12,y);
 // Project wind-driven clouds onto a high plane. Sample toward the sun
 // for a softly illuminated cloud edge without moving the stars or land.
 vec2 uv=.13*d.xz/(y+.078)+vec2(.5*drift,.011+.866*drift);
 float field=texture2D(clouds,uv).r;
 float thickness=field+.35*(texture2D(clouds,uv*3.1).r-.5);
 float density=smoothstep(.62-.49*cover,.81-.44*cover,thickness);
 float side=texture2D(clouds,uv+.013*sun.xz).r;
 float light=clamp(.44+2.8*(field-side)-.86*(thickness-.5),0.,1.);
 vec3 cloud=mix(vec3(.16,.226,.307),vec3(.95,.968,.99),day)*(.80+.45*light-.17*cover*cover);
 cloud=mix(cloud,hot,warmth*forward*(.6+.36*light));
 sky=mix(sky,cloud,density*(.55+.42*cover)*smoothstep(.01,.15,y));
 float halo=.36/(1.+60.*angle*angle)+.56*exp(-35.*angle);
 float disk=1.-smoothstep(.010-aa,.010+aa,angle);
 vec3 haze=mix(vec3(1.,.68,.35),vec3(1.,.916,.69),day);
 sky+=shine*haze*(halo*(.49+glare)+glare*.11*forward)*(1.-density*.57);
 sky=mix(sky,vec3(1.,.995,.887),disk*shine*(1.-.85*density));

 if(y<.166){
  float u=atan(-d.x,d.z)/6.283185307+.5;
  // Explicit LOD avoids seams in the azimuth derivative at ±180 degrees.
  float lod=max(0.,log2(aa*835.));
  vec4 h=textureLod(ridges,vec2(u,.5),lod)*.16;
  vec4 land=1.-smoothstep(h-aa,h+aa,vec4(y));
  vec2 p=vec2(u*16.,y*2.55);
  float grain=texture2D(clouds,p).r-.5;
  float slope=textureLod(ridges,vec2(u+.0012,.5),lod).r*.16-h.r;
  vec2 detail=vec2(u*112.+y*2.6+grain*.12,y*6.);
  float rockDetail=texture2D(clouds,detail).r-.5;
  float white=smoothstep(.064,.13,y+grain*.094+snow*.049)
   *(1.-smoothstep(.001,.018,h.r-y+rockDetail*.099+grain*.041));
  vec3 rock=mix(horizon,low,.38)+(grain*.079+rockDetail*.088+slope*1.9)*(.34+.66*day);
  rock=mix(rock,vec3(.98,.97,.93),white*day*.53);
  sky=mix(sky,rock,land.r);
  sky=mix(sky,mix(horizon,low,.17)+grain*.048,land.g);
  vec3 forest=horizon*vec3(.80,.87,.88)+grain*.069;
  sky=mix(sky,forest,land.b);
  sky=mix(sky,horizon*vec3(.71,.79,.79)+grain*.046,land.a);
  sky+=shine*forward*vec3(1.,.68,.38)*.115*land.r;
 }
 sky=mix(sky,horizon,mist*exp(-.75*y));
 gl_FragColor=vec4(mix(horizon,sky,smoothstep(0.,.012,y)),1.);
}`;

export function createOrbitSky(){
 const group=new Group(),geometry=new PlaneGeometry(2,2);
 const uniforms={
  clouds:{value:atmosphere()},ridges:{value:mountains()},
  sun:{value:new Vector3()},horizon:{value:new Vector3()},
  day:{value:1},cover:{value:0},mist:{value:0},warmth:{value:0},
  dusk:{value:0},glare:{value:0},snow:{value:0},drift:{value:0}
 };
 const material=new ShaderMaterial({uniforms,vertexShader,fragmentShader,
  depthWrite:false,depthTest:false,toneMapped:false});
 const sky=new Mesh(geometry,material);
 sky.name='Panoramic sky';sky.frustumCulled=false;
 sky.renderOrder=group.renderOrder=-1000;
 sky.raycast=()=>{};
 group.add(sky);
 function update(s,time,drift=time*s.wind){
  const az=s.azimuth*rad,el=s.altitude*rad;
  uniforms.sun.value.set(-Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
  horizonColor(s,uniforms.horizon.value);
  uniforms.day.value=dayLevel(s);uniforms.warmth.value=warm(s);
  uniforms.dusk.value=Number(s.period==='Dusk');uniforms.cover.value=cover(s);
  uniforms.drift.value=drift*.000052;uniforms.mist.value=mist(s);
  uniforms.glare.value=s.glare/100;uniforms.snow.value=s.snow/100;
 }
 function dispose(){
  geometry.dispose();material.dispose();
  uniforms.clouds.value.dispose();uniforms.ridges.value.dispose();
 }
 return {group,update,dispose};
}
