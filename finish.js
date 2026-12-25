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
export function faceFinish(driver){
 armFinish(driver.model.getObjectByName('Skin_tee'));
 const face=driver.model.getObjectByName('Body'),m=face.material,g=face.geometry;
 const eyes=new Set(['LeftEye','RightEye'].map(name=>face.skeleton.bones.indexOf(driver.bones[name])));
 const {skinIndex:si,skinWeight:sw}=g.attributes;
 const wet=new Float32Array(si.count);
 for(let i=0;i<si.count;i++)for(let j=0;j<4;j++)
  if(eyes.has(si.getComponent(i,j)))wet[i]+=sw.getComponent(i,j);
 g.setAttribute('wet',new T.BufferAttribute(wet,1));
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute float wet; varying float eyeWet; varying vec3 skinCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n skinCoord=position;eyeWet=wet;');
  shader.fragmentShader='varying float eyeWet; varying vec3 skinCoord;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
    #include <color_fragment>
    // Keep a more reflective eye surface within the fitted skin.
    diffuseColor.rgb*=mix(1.,.96,eyeWet);
    // A fine lash line follows the upper lid on the moving skin mesh.
    vec2 uvHead=vMapUv*2048.;
    float along=abs(uvHead.x-1024.5)-140.;
    float lashDist=uvHead.y-558.-.0046*along*along;
    float lashes=exp(-.31*lashDist*lashDist)*(1.-smoothstep(39.,57.,abs(along)));
    diffuseColor.rgb*=1.-.72*lashes;
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.65,.165,eyeWet);
  `).replace('#include <opaque_fragment>',`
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
    float d=.107*exp(-dist*17.)+.067*exp(-dist*48.);
    vec2 tyre=(coords-vec2(.364,-.725))*vec2(1.,.64);
    d+=.39*exp(-dot(tyre,tyre)*73.);
    gl_FragColor=vec4(.08,.14,.19,d);
  }
 `});
 const plane=new T.Mesh(new T.PlaneGeometry(1.95,3.36),mat);
 plane.rotation.x=-Math.PI/2;plane.position.set(.004,-.174,.669);
 plane.renderOrder=-5;plane.name='Contact shadow';scene.add(plane);
}
