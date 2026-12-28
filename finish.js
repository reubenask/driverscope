import {finishHands,nailShader} from './hand-finish.js';
import * as T from 'three';
// The offline AO field follows the individual vertices as the driver moves.
// Bake only local contact darkening. Direct shadows are updated live.
export function shadeContacts(root,fields){
 if(!fields)return;
 root.traverse(o=>{
  if(!o.isMesh || !fields[o.name])return;
  const bytes=atob(fields[o.name]),g=o.geometry;
  if(bytes.length!==g.attributes.position.count)return;
  const colors=g.getAttribute('color')||new T.BufferAttribute(new Float32Array(3*bytes.length).fill(1),3);
  for(let i=0;i<bytes.length;i++){
    const k=(1-bytes.charCodeAt(i)/255)*(o.name==='Body'?.41:.82);
    colors.setXYZ(i,colors.getX(i)*(1-k*.95),colors.getY(i)*(1-k),colors.getZ(i)*(1-k));
  }
  g.setAttribute('color',colors);o.material.vertexColors=true;
 });
}
// Body-space skin detail remains fixed as the elbow flexes. Filter the
// small details away before they could sparkle on a distant screen.
function armFinish(mesh){
 finishHands(mesh);
 const material=mesh.material;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 armPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n armPoint=position;');
  shader.fragmentShader=`
    varying vec3 armPoint;
    float skinRandom(vec2 p){
      vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
      h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
    }
    float skinGrain(vec2 p){
      vec2 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);
      return mix(mix(skinRandom(a),skinRandom(a+vec2(1.,0.)),u.x),
       mix(skinRandom(a+vec2(0.,1.)),skinRandom(a+1.),u.x),u.y);
    }
  `+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 st=vec2(armPoint.x+.61*armPoint.z,armPoint.y-.76*armPoint.z)*1000.;
    float pixel=length(fwidth(st));
    float diffuse=skinGrain(st*.063)-.5;
    float fine=skinGrain(st*1.46)-.5;
    vec2 cell=st/8.5;
    vec2 rnd=vec2(skinRandom(floor(cell)),skinRandom(floor(cell)+16.));
    float mark=length(fract(cell)-(.24+.52*rnd));
    float freckle=(1.-smoothstep(.025,.11,mark))*smoothstep(.7,.98,rnd.x);
    float tone=diffuse*.076+(1.-smoothstep(.45,1.6,pixel))*fine*.095;
    diffuseColor.rgb*=1.+tone*vec3(.66,.88,1.)-(1.-smoothstep(.45,2.,pixel))*vec3(.16,.20,.24)*freckle;
  `);
  nailShader(shader);
 };
}
// A sparse row of real tapered lashes curls out from the upper rim.
// Interpolate both the neutral roots and the shape deltas on the same
// edge so the fibres roll downward with the lids, including partial blinks.
function upperLashes(face,head,bindHead){
 const g=face.geometry,p=g.attributes.position;
 const roots=[[21.8,1688.4,112.7],[26,1689.2,113.3],[28.9,1690.4,114.2],
  [32.9,1690.6,114.1],[36.8,1690.7,114],[39.2,1690.1,113.2],
  [41.6,1689.4,112.4],[43.3,1688.6,111],[45.5,1688.4,108.7],[47.6,1687.6,106.6]];
 const xyz=[],idx=[],shade=[],blink=[],squint=[];
 let seed=217;
 const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
 for(const side of [-1,1]){
  const find=name=>g.morphAttributes.position[face.morphTargetDictionary[name+(side>0?'Left':'Right')]];
  const ids=roots.map(([x,y,z])=>{
   let best=Infinity,at;
   for(let i=0;i<p.count;i++){
    const d=(1000*p.getX(i)-x*side)**2+(1000*p.getY(i)-y)**2+(1000*p.getZ(i)-z)**2;
    if(d<best){best=d;at=i}
   }
   return at;
  });
  const count=77;
  for(let i=0;i<count;i++){
   const u=(i+rnd())/count,x=24.2+22.6*u,j=roots.findIndex(k=>k[0]>x);
   const t=(x-roots[j-1][0])/(roots[j][0]-roots[j-1][0]);
   const at=attr=>new T.Vector3().fromBufferAttribute(attr,ids[j-1]).lerp(new T.Vector3().fromBufferAttribute(attr,ids[j]),t);
   const root=at(p),down=at(find('eyeBlink')),narrow=at(find('eyeSquint'));
   const spread=(u-.31)*1.08+.36*(rnd()-.5),rise=.56*(rnd()-.29);
   const length=(.0024+.0022*rnd())*(.48+.52*Math.sin(Math.PI*u));
   const radius=.000081+.000074*rnd(),tone=.013+.023*rnd();
   for(let k=0;k<=5;k++){
    const r=k/5,l=r*length,w=radius*(1-r*r);
    const b=xyz.length/3;
    for(const edge of [-w,w]){
     xyz.push(root.x+side*(spread*l+edge),root.y+.00026+l*(rise-.37+.65*r),root.z-.00033+l*(1-.25*r));
     shade.push(tone,tone*.63,tone*.51);
     blink.push(down.x,down.y-l*(rise+.80),down.z-l*.18);
     squint.push(narrow.x,narrow.y,narrow.z);
    }
    if(k)idx.push(b-2,b-1,b,b-1,b+1,b);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(shade,3));geo.setIndex(idx);
 geo.morphTargetsRelative=true;
 geo.morphAttributes.position=[blink,squint].map(v=>new T.Float32BufferAttribute(v,3));
 const mat=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,transparent:true,opacity:.43,depthWrite:false,forceSinglePass:true});
 const mesh=new T.Mesh(geo,mat);mesh.name='Upper lashes';
 mesh.matrixAutoUpdate=false;mesh.matrix.copy(bindHead).invert();
 mesh.frustumCulled=false;
 mesh.onBeforeRender=()=>{
  mesh.morphTargetInfluences[0]=face.morphTargetInfluences[face.morphTargetDictionary.eyeBlinkLeft];
  mesh.morphTargetInfluences[1]=face.morphTargetInfluences[face.morphTargetDictionary.eyeSquintLeft];
 };
 head.add(mesh);
}
export function faceFinish(driver){
 armFinish(driver.model.getObjectByName('Skin_tee'));
 const face=driver.model.getObjectByName('Body'),m=face.material,g=face.geometry;
 const eyes=new Set(['LeftEye','RightEye'].map(name=>face.skeleton.bones.indexOf(driver.bones[name])));
 const {skinIndex:si,skinWeight:sw}=g.attributes;
 const wet=new Float32Array(si.count);
 for(let i=0;i<si.count;i++)for(let j=0;j<4;j++)
  if(eyes.has(si.getComponent(i,j)))wet[i]+=sw.getComponent(i,j);
 g.setAttribute('wet',new T.BufferAttribute(wet,1));
 // Express corneal and eyelid shading in the head's local frame, even
 // as each eyeball rotates independently towards its fixation point.
 const head=driver.bones.Head;
 const bindHead=face.bindMatrix.clone().invert().multiply(face.skeleton.boneInverses[face.skeleton.bones.indexOf(head)].clone().invert());
 upperLashes(face,head,bindHead);
 const toHead={value:new T.Matrix4()},closed={value:0};
 m.onBeforeRender=()=>{
  toHead.value.copy(head.matrixWorld).invert().premultiply(bindHead);
  closed.value=Math.max(0,(face.morphTargetInfluences[face.morphTargetDictionary.eyeBlinkLeft]-.104)/.896);
 };
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{toHead,closed});
  const varying='varying float eyeWet; varying vec3 skinCoord; varying vec3 posedHead;\n';
  shader.vertexShader='attribute float wet;uniform mat4 toHead;'+varying+shader.vertexShader
   .replace('#include <begin_vertex>', '#include <begin_vertex>\n skinCoord=position;eyeWet=wet;')
   .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n posedHead=1000.*(toHead*modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='uniform float closed;'+varying+shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    vec2 uvHead=vMapUv*2048.;
    float along=abs(uvHead.x-1024.5)-140.;
    float lashDist=uvHead.y-558.-.0046*along*along;
    float lashes=exp(-.31*lashDist*lashDist)*(1.-smoothstep(39.,57.,abs(along)));
    diffuseColor.rgb*=1.-.44*lashes;
    // The rolling eyelid must not stretch the narrow painted skin strip.
    float lidY=uvHead.y-551.-.0038*along*along;
    float lid=(1.-smoothstep(2.,8.,abs(lidY)))*(1.-smoothstep(34.,60.,abs(along)));
    float skinPixel=length(fwidth(posedHead));
    float lidGrain=sin(24.*posedHead.x+7.*posedHead.y)*cos(16.*posedHead.y-7.*posedHead.x);
    diffuseColor.rgb*=1.+lid*vec3(.18,.085,.049)+lid*.074*lidGrain*(1.-smoothstep(.12,.29,skinPixel));
    // Keep an unbroken dark limbal ring and a deep pupil. Restrict the
    // original photographed glints to let actual corneal reflections move.
    vec2 iris=(uvHead-vec2(539.,1909.6))/34.;
    float radial=length(iris);
    float disk=(1.-smoothstep(.90,1.08,radial))*step(.9,eyeWet);
    if(disk>0.){
      float pupil=1.-smoothstep(.29,.41,radial);
      float rim=smoothstep(.72,.98,radial);
      float ang=atan(iris.y,iris.x);
      float phase=sin(13.*ang+1.9*radial)+.42*cos(21.*ang);
      float detail=.51*sin(47.*ang+2.1*phase)+.28*cos(83.*ang+4.*phase+4.*radial)+.27*sin(16.*ang+11.*radial);
      vec3 pigment=vec3(.029,.014,.010)*(1.+.26*iris.y+.47*detail*(1.-smoothstep(.16,.58,skinPixel)));
      pigment=mix(mix(pigment,vec3(.013,.006,.005),rim),vec3(.003,.0025,.002),pupil);
      diffuseColor.rgb=mix(diffuseColor.rgb,pigment+.47*min(diffuseColor.rgb,vec3(.045,.026,.015)),disk);
    }
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.65,.245,eyeWet);
  `).replace('#include <opaque_fragment>',`
    // Shade the globe beneath the real lid, including its travelling shadow.
    float eyex=abs(posedHead.x)-33.8;
    float topLid=mix(1689.25-.025*eyex*eyex,1680.7+.0205*eyex*eyex,closed);
    float topGap=topLid-posedHead.y;
    float glintEdge=max(.028,.035*skinPixel);
    if(eyeWet>.90){
      float socket=(.43+.57*smoothstep(-1.7,3.6,topGap))*(1.-.20*smoothstep(6.,14.,abs(eyex)));
      vec3 sky=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
      float key=1.-smoothstep(.018,.082+glintEdge,distance(sky,normalize(vec3(-.205,.172,1.))));
      float fill=1.-smoothstep(.015,.05+glintEdge,distance(sky,normalize(vec3(.126,.167,1.))));
      vec3 cornea=vec3(.47,.59,.83)*(key+.64*fill)*(1.-smoothstep(.7,3.5,skinPixel));
      outgoingLight=(totalDiffuse*mix(vec3(.90,.88,.95),vec3(1.04),disk)+.31*totalSpecular)*socket;
      outgoingLight+=cornea*smoothstep(-.4,1.65,topGap)*mix(.25,1.,disk);
    }
    // A narrow scattering rim helps the lower tear line meet the globe.
    float duct=abs(posedHead.x)-34.;
    float water=abs(posedHead.y-1680.04-.022*duct*duct);
    float gleam=(1.-smoothstep(.04,.34,water))*(1.-smoothstep(8.,12.,abs(duct)));
    outgoingLight+=gleam*(1.-closed)*smoothstep(107.,112.,posedHead.z)*vec3(.075,.061,.059);
    // The mouth interior shares the skin material. Limit the bright
    // studio fill to the exposed surface of the lips and front teeth.
    if(vMapUv.x<.20 && vMapUv.y>.62 && skinCoord.y>1.59 && skinCoord.y<1.634){
      float opening=(1.-smoothstep(.008,.031,abs(skinCoord.x)));
      float depth=smoothstep(.112,.132,skinCoord.z);
      outgoingLight=vec3(.015,.0028,.0026)+outgoingLight*vec3(.48,.35,.32)*depth*opening;
    }
    float lipX=abs(uvHead.x-1024.);
    float corner=smoothstep(39.,80.,lipX);
    float lipEdge=abs(uvHead.y-829.3-3.2*corner);
    float lipDepth=skinCoord.z+19.*skinCoord.x*skinCoord.x;
    float innerLip=(1.-smoothstep(2.,6.,lipEdge))*(1.-smoothstep(89.,104.,lipX));
    outgoingLight=mix(outgoingLight,vec3(.021,.0035,.0029),innerLip*(1.-smoothstep(.129,.134,lipDepth)));
    // At an oblique angle the innermost corners expose the back of the
    // cheek. Keep the outside illumination out of the oral cavity.
    if(!gl_FrontFacing)outgoingLight=vec3(.015,.0026,.0023);
    #include <opaque_fragment>
  `);
 };
}
export function groundShadow(scene){
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.FrontSide,uniforms:{},vertexShader:`
  varying vec2 coords;
  void main(){coords=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
  varying vec2 coords;
  void main(){
    vec2 off=max(abs(coords)-vec2(.39,1.01),vec2(0.));
    float dist=dot(off,off);
    float d=.081*exp(-dist*17.)+.047*exp(-dist*48.);
    vec2 rail=max(abs(vec2(abs(coords.x+.004)-.249,coords.y-.257))-vec2(.038,.577),vec2(0.));
    float falloff=dot(rail,rail);
    d+=.17*exp(-falloff*83.)+.44*exp(-falloff*1850.);
    vec2 tyre=(coords-vec2(.364,-.725))*vec2(1.,.64);
    d+=.39*exp(-dot(tyre,tyre)*73.);
    gl_FragColor=vec4(.085,.107,.126,d);
  }
 `});
 const plane=new T.Mesh(new T.PlaneGeometry(1.95,3.36),mat);
 plane.rotation.x=-Math.PI/2;plane.position.set(.004,-.174,.669);
 plane.renderOrder=-5;plane.name='Contact shadow';scene.add(plane);
}
