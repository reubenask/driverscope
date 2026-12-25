import * as T from 'three';

// Evaluate details in each finger's bind frame. X follows the distal bone,
// -Y faces the nail and Z runs across it. The same coordinates follow the
// skin when the hand opens, turns and returns to the steering wheel.
export function finishHands(mesh){
 const {position:p,skinIndex:ids,color}=mesh.geometry.attributes;
 const coords=new T.BufferAttribute(new Float32Array(p.count*3),3);
 const shapes={Thumb:[14,7.9,6.45,-.5],Index:[13.2,6.4,5.0,-.6],Middle:[13.8,6.6,5.15,.1],Ring:[12.5,6.1,4.95,.1],Pinky:[10.5,5.1,4.05,-.75]};
 const {bones,boneInverses}=mesh.skeleton;
 const digit=bones.map(o=>o.name.match(/(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/));
 const v=new T.Vector3();
 for(let i=0;i<p.count;i++){
  const joint=ids.getX(i),info=digit[joint];
  coords.setXYZ(i,0,-3,-2);
  if(!info)continue;
  v.fromBufferAttribute(p,i).applyMatrix4(boneInverses[joint]).multiplyScalar(1000);
  const [_,side,finger,segment]=info;
  const [a,length,width,offset]=shapes[finger];
  const back=T.MathUtils.smoothstep(-v.y,0,4);
  const jointColor=Math.exp(-(v.x*v.x)/49)*back;
  color.setXYZ(i,color.getX(i)*(1-.022*jointColor),color.getY(i)*(1-.105*jointColor),color.getZ(i)*(1-.127*jointColor));
  if(segment!=='3')continue;
  const lateral=side==='Right'?v.z:-v.z;
  coords.setXYZ(i,(lateral-offset)/width,(v.x-a)/length,-v.y*.25);
 }
 mesh.geometry.setAttribute('digitCoord',coords);
}

export function nailShader(shader){
 shader.vertexShader='attribute vec3 digitCoord; varying vec3 nailCoord;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n nailCoord=digitCoord;');
 shader.fragmentShader='varying vec3 nailCoord;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 plate=abs(nailCoord.xy);
   float edge=pow(pow(plate.x,2.75)+pow(plate.y,3.1),.35);
   float dorsal=smoothstep(.12,.62,nailCoord.z);
   float nail=dorsal*(1.-smoothstep(.87,1.02,edge));
   float fold=dorsal*exp(-pow(abs(edge-.98)*8.,2.));
   vec3 tint=mix(vec3(1.01,.92,.995),vec3(1.16,1.22,1.19),smoothstep(.74,.84,nailCoord.y));
   diffuseColor.rgb*=mix(vec3(1.),tint,nail)*(1.-.22*fold);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   roughnessFactor=mix(roughnessFactor,.38,nail);
  `);
}

// Approximate soft contact shadows where a finger excludes ambient light.
// The rim uses its own local space. Thigh shading follows live finger bones.
function contactShader(material,key,fragment,uniforms={}){
 const original=material.onBeforeCompile;
 material.customProgramCacheKey=()=>key;
 material.onBeforeCompile=(shader,renderer)=>{
  original.call(material,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
    'surfacePoint=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
  shader.fragmentShader='varying vec3 surfacePoint;\n'+Object.keys(uniforms).map(k=>'uniform vec3 '+k+'[12];\n').join('')+
   shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+fragment);
 };
}
export function handContacts(driver,wheel){
 wheel.updateWorldMatrix(true,false);
 const wheelFrame=wheel.matrixWorld.clone().invert();
 const m=driver.model.getObjectByName('Skin_tee').material;
 contactShader(m,'skin-contact',`
   vec3 rimLocal=(mat4(${wheelFrame.elements.map(n=>n.toFixed(8)).join(',')})*vec4(surfacePoint,1.)).xyz;
   float rimGap=length(vec2(length(rimLocal.xy)-.180,rimLocal.z));
   diffuseColor.rgb*=1.-vec3(.29,.35,.37)*(1.-smoothstep(.018,.038,rimGap));
 `);
 const names=['Hand','HandMiddle1','HandIndex3','HandMiddle3','HandPinky3','HandThumb3'];
 const joints=['Left','Right'].flatMap(s=>names.map(n=>driver.bones[s+n]));
 const centers=joints.map(()=>new T.Vector3());
 contactShader(driver.model.getObjectByName('Trousers').material,'denim-contact',`
   float occ=0.;
   for(int i=0;i<12;i++){
    float r=(i%6<2)?.075:.040;
    float d=distance(surfacePoint,handCenters[i]);
    occ=max(occ,1.-smoothstep(.15*r,r,d));
   }
   diffuseColor.rgb*=1.-occ*.52;
 `,{handCenters:{value:centers}});
 return ()=>joints.forEach((bone,i)=>centers[i].setFromMatrixPosition(bone.matrixWorld));
}
