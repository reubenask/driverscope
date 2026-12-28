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
   float antialias=clamp(fwidth(edge),.05,.42);
   float nail=dorsal*(1.-smoothstep(.93-antialias,.96+antialias,edge));
   float fold=dorsal*exp(-pow(abs(edge-.99)/(.054+antialias),2.));
   float tip=smoothstep(.67,.78+antialias,nailCoord.y+.16*plate.x*plate.x);
   vec3 tint=mix(vec3(1.01,.96,1.06),vec3(1.25,1.42,1.41),tip);
   diffuseColor.rgb*=mix(vec3(1.),tint,nail)*(1.-.19*fold);
  `).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   // Keep grazing highlights on the moving nails broad enough to survive
   // the fingertip rolling out of the shadow of the leather.
   roughnessFactor=mix(max(.70,roughnessFactor),.45,nail);
  `);
}

// Approximate soft contact shadows where a finger excludes ambient light.
// The rim uses its own local space. Thigh shading follows live finger bones.
function contactShader(material,key,fragment,uniforms={},chunk='color_fragment'){
 const original=material.onBeforeCompile;
 material.customProgramCacheKey=()=>key;
 material.onBeforeCompile=(shader,renderer)=>{
  original.call(material,shader,renderer);
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace('#include <project_vertex>',
    'surfacePoint=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
  const token='#include <'+chunk+'>';
  shader.fragmentShader='varying vec3 surfacePoint;\n'+Object.entries(uniforms).map(([k,u])=>
    typeof u.value==='number'?'uniform float '+k+';\n':'uniform vec3 '+k+'['+u.value.length+'];\n').join('')+
   shader.fragmentShader.replace(token,chunk==='color_fragment'?token+'\n'+fragment:fragment+'\n'+token);
 };
}
export function handContacts(driver,wheel){
 wheel.updateWorldMatrix(true,false);
 const wheelFrame=wheel.matrixWorld.clone().invert();
 const m=driver.model.getObjectByName('Skin_tee').material;
 // Local amber bounce, evaluated on the skinned mesh and the grip.
 // No additional shadow pass, halo through the palm, or illumination
 // of the lowered hands. `normal` in the standard shader is in view space.
 const spill=`
   if(hazard>.5){
    for(int i=0;i<2;i++){
     vec3 toGuide=guides[i]-surfacePoint;
     float d=length(toGuide);
     float facing=max(dot(normal,mat3(viewMatrix)*toGuide/max(d,.0001)),0.);
     float fade=1.-smoothstep(.015,.165,d);
     outgoingLight+=vec3(.31,.097,.012)*fade*fade*facing;
    }
   }
 `;
 contactShader(m,'skin-contact',`
   vec3 rimLocal=(mat4(${wheelFrame.elements.map(n=>n.toFixed(8)).join(',')})*vec4(surfacePoint,1.)).xyz;
   float rimGap=length(vec2(length(rimLocal.xy)-.180,rimLocal.z));
   float contact=1.-smoothstep(.018,.036,rimGap);
   // Reflections cannot see the full environment inside a grasp. Compress
   // specular peaks here before applying the local contact shadow.
   vec3 glare=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
   float confined=1.-smoothstep(.024,.070,rimGap);
   outgoingLight-=confined*(glare-glare/(1.+16.*glare));
   outgoingLight*=1.-vec3(.38,.44,.46)*contact;
 `+spill,wheel.lightGuides,'opaque_fragment');
 const names=['Hand','HandMiddle1','HandIndex3','HandMiddle3','HandRing3','HandPinky3','HandThumb3'];
 const joints=['Left','Right'].flatMap(s=>names.map(n=>driver.bones[s+n]));
 const centers=joints.map(()=>new T.Vector3());
 contactShader(driver.model.getObjectByName('Trousers').material,'denim-contact',`
   float occ=0.;
   for(int i=0;i<14;i++){
    float r=(i%7<2)?.073:.036;
    float d=distance(surfacePoint,handCenters[i]);
    occ=max(occ,1.-smoothstep(.24*r,r,d));
   }
   // The fingertips also mask the sky reflected in the denim fibres.
   outgoingLight*=1.-occ*.74;
 `,{handCenters:{value:centers}},'opaque_fragment');
 // The leather opposite the fingertips is in shadow even when the rim
 // faces away from the key light. Sample each distal pad and the base of
 // the grasp, including the thumb, in the actual pose on this frame.
 const padBones=['Left','Right'].flatMap(side=>
  ['Middle1','Thumb3','Index3','Middle3','Ring3','Pinky3'].map(n=>driver.bones[side+'Hand'+n]));
 const pads=padBones.map(()=>new T.Vector3());
 contactShader(wheel.gripMaterial,'leather-contact',`
   float shade=0.;
   for(int i=0;i<12;i++){
     float r=(i%6==0)?.043:.014;
     float d=distance(surfacePoint,gripPads[i]);
     shade=max(shade,1.-smoothstep(.54*r,1.68*r,d));
   }
   outgoingLight*=1.-vec3(.56,.62,.65)*shade;
 `+spill,{gripPads:{value:pads},...wheel.lightGuides},'opaque_fragment');
 return ()=>{
  joints.forEach((bone,i)=>centers[i].set(i%7<2?0:.014,0,0).applyMatrix4(bone.matrixWorld));
  padBones.forEach((bone,i)=>pads[i].set(i%6===0?0:.011,0,0).applyMatrix4(bone.matrixWorld));
 };
}
