import * as T from 'three';
import {normals} from './appearance.js';
const V=(...p)=>new T.Vector3(...p);
const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
const lobe=(x,c,w)=>Math.exp(-(((x-c)/w)**2));

// Both the real-time driver and the Blender export use the same skin. Build
// anatomical frames from the bind matrices, before posing either shoulder.
export function shapeArms(model,bones){
 const skin=model.getObjectByName('Skin_tee'),tee=model.getObjectByName('Top_tee');
 const rig=skin.skeleton;
 function bind(b){return V().setFromMatrixPosition(rig.boneInverses[rig.bones.indexOf(b)].clone().invert())}
 function section(a,b){
   const axis=b.clone().sub(a),distance=axis.length();axis.normalize();
   const depth=axis.clone().cross(V(0,1,0)).normalize();
   if(depth.z<0)depth.negate();
   const up=V(0,1,0);up.addScaledVector(axis,-axis.y).normalize();
   return {a,axis,up,depth,distance};
 }
 const extra=.026;
 for(const side of ['Left','Right']){
  const sign=side==='Left'?1:-1;
  const start=bind(bones[side+'Arm']),hinge=bind(bones[side+'ForeArm']),wrist=bind(bones[side+'Hand']);
  const upper=section(start,hinge),lower=section(hinge,wrist);
  // A longer humerus gives the elbow room to drop. The wrist is still
  // constrained by the rim and all hand joints retain their original length.
  bones[side+'ForeArm'].position.x+=extra;
  for(const mesh of [skin,tee]){
   const cloth=mesh===tee;
   const {position:p,skinWeight,skinIndex}=mesh.geometry.attributes;
   const handSide=mesh.skeleton.bones.map(o=>o.name.includes(side+'ForeArm')||o.name.includes(side+'Hand'));
   const pt=V(),u=V(),f=V();
   for(let i=0;i<p.count;i++){
    pt.fromBufferAttribute(p,i);
    const x=pt.x*sign;
    if(x<.137)continue;
    u.copy(pt).sub(start);f.copy(pt).sub(hinge);
    const t=u.dot(upper.axis)/upper.distance,r=f.dot(lower.axis)/lower.distance;
    const attachment=cloth?ease(x,.137,.222)*ease(pt.y,1.217,1.292):1;
    if(attachment===0||r>1.08)continue;
    let following=0;
    for(let j=0;j<4;j++)if(handSide[skinIndex.getComponent(i,j)])following+=skinWeight.getComponent(i,j);
    // Skinning already translates vertices weighted to the lower chain.
    // Spread the remaining stretch over the length of the upper arm.
    pt.addScaledVector(upper.axis,extra*attachment*(ease(t,.03,.96)-following));
    const elbow=ease(r,-.20,.12);
    const y=u.dot(upper.up)+.024,d=u.dot(upper.depth)-.002;
    const biceps=lobe(t,.642,.182),triceps=lobe(t,.55,.243),deltoid=lobe(t,.17,.20);
    const front=ease(y,-.024,.023);
    const h=(1-elbow)*attachment;
    const volume=front*(.34*biceps+.125*deltoid)+(1-front)*(.141*triceps+.136*deltoid);
    pt.addScaledVector(upper.up,h*(y*volume+.0055*biceps));
    pt.addScaledVector(upper.depth,h*d*(.112*biceps+.129*deltoid));
    if(!cloth){
     const fy=f.dot(lower.up)+.010*(1-ease(r,.25,.88)),fd=f.dot(lower.depth)+.003;
     const pronator=lobe(r,.18,.22),extensor=lobe(r,.345,.24),wrist=lobe(r,.85,.13);
     const radial=ease(fy,-.02,.015);
     pt.addScaledVector(lower.up,elbow*fy*(.019*extensor+radial*.085*pronator+.06*wrist));
     // Broad flexor mass crosses the inside of the joint, keeping
     // the bend continuous between upper arm and brachioradialis.
     const medial=lobe(r,.012,.142)*ease(.72*fy+.69*fd,-.016,.041);
     pt.addScaledVector(lower.up,.006*medial);
     pt.addScaledVector(lower.depth,.005*medial);
     // In the driving pose the radius has turned inwards. Follow the
     // oblique brachioradialis ridge towards the base of the thumb.
     const radialHeight=.72*fy+.69*fd,outer=.69*fy-.72*fd;
     const crest=.0039*lobe(r,.239,.211)*lobe(radialHeight,.009+.026*r,.018)*ease(outer,.001,.037);
     const tendon=.0021*lobe(r,.643,.215)*lobe(radialHeight,.014,.011)*ease(outer,.001,.027);
     const hollow=.0015*lobe(r,.37,.17)*lobe(radialHeight,-.005,.015)*ease(outer,.001,.032);
     const ulna=.0025*lobe(r,.873,.058)*lobe(radialHeight,-.018,.013)*ease(outer,.001,.021);
     const lateral=elbow*(crest+tendon+ulna-hollow);
     pt.addScaledVector(lower.up,.69*lateral);
     pt.addScaledVector(lower.depth,-.72*lateral);
     const pad=.0041*elbow*lobe(r,.236,.184)*ease(radialHeight,.0,.043);
     const tip=-.0042*lobe(r,.027,.095)*ease(-radialHeight,.006,.041);
     pt.addScaledVector(lower.up,.72*(pad+tip));
     pt.addScaledVector(lower.depth,.69*(pad+tip));
     const back=.73*y+.68*d;
     const peak=h*.0060*lobe(t,.657,.155)*ease(back,.003,.050);
     const narrow=h*.0042*lobe(t,.79,.110)*ease(-back,.003,.045);
     pt.addScaledVector(upper.up,.73*(peak+narrow));
     pt.addScaledVector(upper.depth,.68*(peak+narrow));
     // Give the point of the elbow a short taper and let the extensor
     // group swell just below it, then narrow again above the wrist.
     const flare=.0032*lobe(r,.30,.151)*ease(outer,.005,.032);
     pt.addScaledVector(lower.up,.69*flare);
     pt.addScaledVector(lower.depth,-.72*flare);
     pt.addScaledVector(lower.depth,elbow*fd*(.029*pronator-.012*extensor+.072*wrist));
    }
    p.setXYZ(i,pt.x,pt.y,pt.z);
   }
  }
 }
 for(const mesh of [skin,tee]){
   const g=mesh.geometry;g.attributes.position.needsUpdate=true;
   normals(g,.86);g.computeBoundingSphere();
 }
}

// Build a separate grip shape for each hand. Compression against leather
// must fade as fingers straighten, leaving the open palm undistorted.
export function cupPalms(model,origin,tilt,radius){
 const mesh=model.getObjectByName('Skin_tee'),g=mesh.geometry;
 const {position:p,skinIndex,skinWeight}=g.attributes;
 const neutral=p.clone(),neutralNormals=g.attributes.normal.clone();
 const sk=mesh.skeleton;
 const inv=new T.Matrix3(),frame=new T.Matrix4();
 const point=V(),axis=V(1,0,0),direction=V();
 model.updateMatrixWorld(true);sk.update();
 for(let i=0;i<p.count;i++){
  if(Math.abs(p.getX(i))<.537)continue;
  mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).sub(origin).applyAxisAngle(axis,-tilt);
  const radial=Math.hypot(point.x,point.y);
  direction.set(point.x*(1-radius/radial),point.y*(1-radius/radial),point.z);
  const d=direction.length();
  if(d>.025||d<.0001)continue;
  const flare=Math.exp(-(((point.y/radial-.36)/.14)**2));
  const pad=.0178+.0015*flare;
  const depth=.5*(pad-d+Math.hypot(pad-d,.0018))*(1-ease(d,.022,.025));
  frame.elements.fill(0);
  for(let j=0;j<4;j++){
    const w=skinWeight.getComponent(i,j),k=16*skinIndex.getComponent(i,j);
    if(w>0)for(let a=0;a<16;a++)frame.elements[a]+=w*sk.boneMatrices[k+a];
  }
  frame.multiply(mesh.bindMatrix).premultiply(mesh.bindMatrixInverse).premultiply(mesh.matrixWorld);
  inv.setFromMatrix4(frame).invert();
  direction.multiplyScalar(depth/d).applyAxisAngle(axis,tilt).applyMatrix3(inv);
  p.setXYZ(i,p.getX(i)+direction.x,p.getY(i)+direction.y,p.getZ(i)+direction.z);
 }
 normals(g,.84);
 const gripNormals=g.attributes.normal;
 const variants=[1,-1].map(sign=>{
  const offsets=new T.BufferAttribute(new Float32Array(p.count*3),3);
  const n=new T.BufferAttribute(new Float32Array(p.count*3),3);
  offsets.name=n.name=sign>0?'LeftGrip':'RightGrip';
  for(let i=0;i<p.count;i++){
   if(sign*neutral.getX(i)<=0)continue;
   for(let j=0;j<3;j++){
    offsets.setComponent(i,j,p.getComponent(i,j)-neutral.getComponent(i,j));
    n.setComponent(i,j,gripNormals.getComponent(i,j)-neutralNormals.getComponent(i,j));
   }
  }
  return {offsets,n};
 });
 g.setAttribute('position',neutral);g.setAttribute('normal',neutralNormals);
 g.morphTargetsRelative=true;
 g.morphAttributes.position=variants.map(v=>v.offsets);
 g.morphAttributes.normal=variants.map(v=>v.n);
 mesh.updateMorphTargets();
 return (left,right)=>{
  mesh.morphTargetInfluences[0]=1-ease(left,.025,.32);
  mesh.morphTargetInfluences[1]=1-ease(right,.025,.32);
 };
}
