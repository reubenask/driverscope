import * as T from 'three';
import {pedalsAt} from './motion.js';

// The front tyre bottoms out at -0.173 m. Leave the existing contact
// shadow just above the surface. Travel is along vehicle +Z.
const roadY=-.179;

// Interpolate a real horizontal plane and compress depth only, keeping
// perspective (including an off-axis frustum) without a hard far clipping edge.
const roadVertex=`
 varying vec3 world;
 void main(){
  world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  gl_Position.z=gl_Position.w*.99999;
 }
`;

const roadFragment=`
 varying vec3 world;
 uniform sampler2D grain;
 uniform float day,overcast,dusk,wet,flurry,lamps,haze,travel,shine;
 uniform vec3 sun,lanePose;
 float band(float d,float radius,float blur){
  return 1.-smoothstep(radius-blur,radius+blur,abs(d));
 }
 void main(){
  vec3 look=world-cameraPosition;
  float dist=length(look);
  look/=max(.001,dist);
  // Vehicle +X is left. Offset and heading are positive to the right.
  // Rotate about the vehicle centre before sampling the fixed road.
  vec2 carXZ=world.xz+vec2(.38,0.);
  vec2 p=mat2(lanePose.y,lanePose.z,-lanePose.z,lanePose.y)*carXZ
    +vec2(-lanePose.x,travel);
  float x=abs(p.x);
  vec2 pixel=max(vec2(.001),fwidth(p));
  // Mip-filter the aggregate. Low-contrast, longer patches suggest the two
  // tracks of a tyre without glitter while the camera moves or scrubs.
  float fine=texture2D(grain,p*.68).r-.5;
  float tint=texture2D(grain,p*vec2(.11,.017)).r-.5;
  float coarse=texture2D(grain,p*vec2(.019,.006)).r-.5;
  float edge=smoothstep(5.94,6.15,x+.12*coarse+.08*tint);
  float paint=smoothstep(0.,1.,1.-pixel.x*2.);
  float lane=abs(mod(p.x+1.8,3.6)-1.8);
  float dash=band(mod(p.y+2.,10.)-5.,1.75,.09+pixel.y);
  float stripe=band(lane-1.8,.068,.014+pixel.x)*dash*(1.-smoothstep(3.,4.,x));
  stripe=max(stripe,band(x-5.37,.075,.014+pixel.x));
  float shoulder=band(x-5.64,.081,.025+pixel.x)*(.5+.5*cos(p.y*16.)*(1.-smoothstep(.08,.24,pixel.y)));
  float clear=day*(1.-overcast*.27);
  vec3 light=vec3(1.,.83,.66);
  vec3 asphalt=mix(vec3(.115,.177,.25),vec3(.51,.57,.615),clear);
  asphalt+=dusk*vec3(.105,.038,.028);
  float wear=band(lane-.74,.22,.28);
  asphalt*=1.-.047*wear-wet*.21;
  asphalt+=.034*fine+.028*tint+.052*coarse-.033*shoulder*paint;
  // A dusting of snow collects first outside the wheel tracks.
  vec3 frost=mix(vec3(.26,.335,.43),vec3(.855,.906,.94),day);
  float dust=.11+.42*(1.-wear)+.27*coarse+.14*fine;
  asphalt=mix(asphalt,frost,flurry*clamp(dust,.0,1.));
  vec3 grass=mix(vec3(.071,.133,.152),vec3(.326,.462,.373),clear);
  grass+=.06*fine+.064*tint+.11*coarse+.03*band(x-6.18,.12,.17);
  grass=mix(grass,frost,flurry*.93);
  vec3 road=mix(asphalt,grass,edge);
  vec3 paintColor=mix(vec3(.37,.466,.59),vec3(.952,.956,.916),day);
  road=mix(road,paintColor,stripe*paint*(.49+.13*tint-.23*flurry));
  // A grazing sheen follows the world-space light, with a second cool
  // diffuse lobe for wet surfaces. Headlights travel with the vehicle.
  float spec=max(0.,dot(sun,reflect(look,vec3(0.,1.,0.))));
  float wetness=wet*(.69+.36*tint+.24*coarse);
  float glint=pow(spec,24.)*(.07+.18*wetness)+pow(spec,190.)*(.07+.4*wetness);
  road+=light*glint*shine*(1.-edge);
  road+=wetness*(1.-edge)*(.065+.095*day)*(1.+look.y);
  float z=max(0.,world.z-1.98);
  float beam=band(abs(carXZ.x)-.55,.38+.15*z,.39+.23*z)*smoothstep(0.,1.8,z)*exp(-.065*z);
  road+=vec3(.26,.293,.328)*lamps*beam*(1.-.7*day)*(1.+.45*wetness);
  vec2 car=(world.xz-vec2(.0,.62))*vec2(1.45,.73);
  road*=1.-.18*exp(-dot(car,car));
  // Fade into the matching sky below the horizon. The road is an opaque
  // pass before the cutaway meshes, even where it blends with the sky.
  float alpha=(1.-smoothstep(8.,95.,dist))*smoothstep(0.,.18,cameraPosition.y-world.y);
  alpha*=exp(-max(0.,dist-1.25)*(.015+haze*.142));
  gl_FragColor=vec4(road*alpha,alpha);
 }
`;

// Seeded rain and snow share one instanced draw. Sample each particle at
// absolute time and distance so reversing, skipping or looping is lossless.
const particleVertex=`
 attribute vec4 seed;
 uniform float clock,travel,wet,flurry,wind,drift,speed,day;
 varying float opacity;
 varying vec2 local;
 void main(){
  float snow=step(.5,seed.w);
  float variation=fract(seed.w*2.);
  float amount=mix(wet,flurry,snow);
  float strength=smoothstep(0.,.19,amount-variation*.81);
  float fall=mix(6.5+seed.x*3.,.9+seed.x,snow);
  float phase=clock*(1.+seed.y)+seed.z*76.;
  vec3 p=seed.xyz*vec3(24.,7.5,24.);
  p+=vec3(.31*fall*drift+.18*sin(phase)*snow,-clock*fall,-travel);
  p=mod(p,vec3(24.,7.5,24.))-vec3(12.,.179,12.);
  float d=length(p-cameraPosition);
  float radius=length(p.xz);
  // Keep the cabin and the observer clear. Fade out as particles enter the
  // protected volume and keep the foreground sparse in inspection views.
  vec3 box=abs(p-vec3(-.32,.55,.17))-vec3(1.05,.99,2.16);
  float dry=smoothstep(0.,.6,max(box.x,max(box.y,box.z)));
  float clear=smoothstep(.75,2.65,d)*smoothstep(.08,.59,p.y+.18);
  float fade=(1.-smoothstep(7.,11.9,radius))*(1.-smoothstep(5.5,7.3,p.y));
  vec4 view=modelViewMatrix*vec4(p,1.);
  vec3 velocity=mat3(modelViewMatrix)*vec3(.31*wind*fall,-fall,-speed);
  vec2 along=normalize(velocity.xy+vec2(0.,.0001));
  vec2 across=vec2(along.y,-along.x);
  float size=mix(.0025,.009,snow)*(.73+seed.y*.66);
  float streak=mix(.011,.00047,snow)*length(velocity.xy);
  view.xy+=across*position.x*size+along*position.y*(size+streak);
  opacity=clear*fade*dry*strength*mix(.27,.74,snow)*(.72+day*.28);
  gl_Position=projectionMatrix*view;
  local=position.xy;
 }
`;
const particleFragment=`
 varying float opacity;
 varying vec2 local;
 void main(){
  float a=opacity*(1.-smoothstep(.04,1.,dot(local,local)));
  gl_FragColor=vec4(.90,.947,1.,a);
 }
`;

export function createOrbitRoad(){
 const group=new T.Group();
 group.name='Scripted road and precipitation';
 group.renderOrder=-30;
 let state=47931;
 const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const noise=new T.DataTexture(Uint8Array.from({length:256*256},()=>random()*256),256,256,T.RedFormat);
 noise.wrapS=noise.wrapT=T.RepeatWrapping;
 noise.generateMipmaps=true;
 noise.magFilter=T.LinearFilter;noise.minFilter=T.LinearMipmapLinearFilter;
 noise.needsUpdate=true;
 const u={sun:{value:new T.Vector3()},grain:{value:noise},lanePose:{value:new T.Vector3(0,1,0)}};
 for(const key of ['day','dusk','overcast','lamps','shine','clock','travel','wet','flurry','haze','wind','drift','speed']){
  u[key]={value:0};
 }
 const plane=new T.Mesh(new T.PlaneGeometry(244,244),new T.ShaderMaterial({
  uniforms:u,vertexShader:roadVertex,fragmentShader:roadFragment,depthWrite:false,depthTest:false,
  blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,toneMapped:false
 }));
 plane.rotation.x=-Math.PI/2;plane.position.y=roadY;plane.renderOrder=-30;
 const drops=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
 const count=12500;
 const seeds=Float32Array.from({length:count*4},random);
 drops.instanceCount=count;
 drops.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4));
 const weather=new T.Mesh(drops,new T.ShaderMaterial({
  vertexShader:particleVertex,fragmentShader:particleFragment,uniforms:u,
  transparent:true,depthWrite:false,toneMapped:false
 }));
 weather.frustumCulled=false;
 plane.raycast=weather.raycast=()=>{};
 group.add(plane,weather);
 const {smoothstep,degToRad}=T.MathUtils;
 function update(s,time,distance,camera,speed,drift=time*s.wind,lane){
  plane.visible=camera.position.y>roadY;
  weather.visible=s.rain>0||s.snow>0;
  const el=degToRad(s.altitude),az=degToRad(s.azimuth);
  u.sun.value.set(-Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
  u.clock.value=time;
  u.drift.value=drift*.01;
  u.travel.value=distance;
  const heading=lane?.heading??0;
  u.lanePose.value.set(lane?.offset??0,Math.cos(heading),Math.sin(heading));
  u.day.value=smoothstep(s.altitude,-14,22);
  u.wet.value=s.rain*.01;
  u.flurry.value=s.snow*.01;
  u.overcast.value=Math.max(s.cloud,s.rain*.8,s.snow*.8)*.01;
  u.haze.value=Math.min(1,(s.fog+.2*s.rain+.3*s.snow)*.01);
  u.dusk.value=(1.-smoothstep(Math.abs(s.altitude-3),0,16))*(1.-u.overcast.value);
  u.shine.value=(1.-u.overcast.value)*(1.-u.haze.value)*smoothstep(s.altitude,-2,6)*(.28+.011*s.glare);
  u.lamps.value=Number(s.lamps);
  u.wind.value=s.wind*.01;
  if(weather.visible)u.speed.value=(speed??pedalsAt(time).speed)/3.6;
 }
 function dispose(){
  noise.dispose();
  for(const mesh of [plane,weather]){mesh.geometry.dispose();mesh.material.dispose()}
 }
 return {group,update,dispose};
}
