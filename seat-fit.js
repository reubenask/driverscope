import {MathUtils} from 'three';

// Kinematic offsets for the reference mannequin, in metres and radians.
// The dressed rig already has a 14° nominal recline and a curved lumbar pad.
const {clamp,smoothstep:smooth,degToRad:rad}=MathUtils;
export function postureFit(p){
 const back=rad(14-p.back),tilt=rad(14-p.angle);
 // The pad in the reference model is 24 mm ahead of the carriage's rear
 // stop. Account for the different radii of the neck and the restraint.
 const forward=(p.headForward||0)*.001-.024;
 const gap=.015+.51*tilt-.67*back-forward;
 // Retain a forward gaze while the cervical segment accommodates the pad.
 // Its neutral joint vector is 66 mm upwards and 21 mm forward.
 const neckZ=clamp(Math.max(-gap,p.headRest?-.035:0),-.035,.032);
 const neck=Math.asin((.021+neckZ)/Math.hypot(.066,.021))-Math.atan2(.021,.066);
 return {back,tilt,neck,forward,slide:p.slide*.001,height:(p.headHeight||0)*.001,
   lumbar:p.supportType==='none'||p.support===false?-.025:p.supportType==='lumbar'?-.006:0};
}

// The production seat is batched by upholstery material. Keep its draw calls
// and the original vertex order for the baked shading. Allocate bind data
// only on first entering the lab, and always deform from the bind position.
function bind(mesh){
 const g=mesh.geometry, {position:p,normal:n}=g.attributes;
 return {p,n,g,xyz:p.array.slice(),normals:n.array.slice()};
}
function mark({p,n,g}){
 p.needsUpdate=n.needsUpdate=true;
 g.boundingSphere=g.boundingBox=null;
}
function restore(data){
 data.p.array.set(data.xyz);data.n.array.set(data.normals);mark(data);
}

// A common axis for the seat and the spine also carries the restraint guide.
const y0=.436,z0=-.016;
function seatPart(data,fit){
 const {p,n,xyz,normals}=data;
 const {back,forward,height,lumbar}=fit;
 const cos=Math.cos(back),sin=Math.sin(back);
 for(let i=0,j=0;i<p.count;i++,j+=3){
   const x=xyz[j],y=xyz[j+1],z=xyz[j+2];
   if(y<.25||z>.035)continue;
   // Lift the head restraint as one piece, extending the chrome stalks
   // only between the stationary collars and the underside of the pad.
   const head=smooth(y,1.011,1.046);
   const w=smooth(y,.25,.434)*(1-smooth(z,-.056,.035));
   const pad=lumbar*smooth(y,.328,.47)*(1-smooth(y,.5,.74))*
     smooth(z,-.25,-.165)*(1-smooth(Math.abs(x),.14,.225));
   const dy=y-y0+head*height,dz=z-z0+head*forward+pad;
   p.setY(i,y+w*(y0+dy*cos-dz*sin-y));
   p.setZ(i,z+w*(z0+dy*sin+dz*cos-z));
   const ny=normals[j+1],nz=normals[j+2];
   n.setY(i,ny+w*(ny*cos-nz*sin-ny));
   n.setZ(i,nz+w*(ny*sin+nz*cos-nz));
 }
 mark(data);
}

function strap(data,fit,lap){
 const {p,g,xyz}=data;
 const {back=0,tilt=0,slide=0,restraint=0}=fit;
 for(let i=0,j=0;i<p.count;i++,j+=3){
   const y=xyz[j+1],z=xyz[j+2];
   // Guide stays on the seat, centre follows the chest, buckle stays
   // on the carriage. Leave room over the thighs during knee lift.
   const anchor=1-smooth(z,-.298,-.145);
   const bend=lap?0:(tilt+(back-tilt)*anchor)*smooth(y,.45,.59);
   const c=Math.cos(bend),s=Math.sin(bend);
   const lift=Math.max(0,slide)*.58*smooth(y,.36,.48)*(1-smooth(y,.499,.56));
   const ease=Math.abs(tilt)*.05*smooth(y,.4,.56)*(1-smooth(y,.62,.754));
   const tension=lap?0:restraint*smooth(y,.54,.88)*(1-anchor);
   p.setY(i,y0+(y-y0)*c-(z-z0)*s+lift);
   p.setZ(i,z0+(y-y0)*s+(z-z0)*c+ease+tension);
 }
 g.computeVertexNormals();mark(data);
}

export function createSeatFit(seat,belt){
 let prior,cushions,straps;
 const anchors=belt.children.filter(o=>o.position.y>.7).map(o=>[o,o.position.clone(),o.rotation.x]);
 return fit=>{
   if(prior===fit||(!prior&&!fit))return;
   seat.position.z=belt.position.z=fit?.slide||0;
   const back=fit?.back||0,c=Math.cos(back),s=Math.sin(back);
   for(const [anchor,v,rotation] of anchors){
     anchor.position.set(v.x,y0+(v.y-y0)*c-(v.z-z0)*s,z0+(v.y-y0)*s+(v.z-z0)*c);
     anchor.rotation.x=rotation+back;
   }
   const changed=keys=>keys.some(key=>fit?.[key]!==prior?.[key]);
   if(changed(['back','height','forward','lumbar'])){
     cushions??=seat.children.map(bind);
     cushions.forEach(d=>fit?.back===undefined?restore(d):seatPart(d,fit));
   }
   // A changing brake load only deforms the narrow shoulder webbing.
   const refit=changed(['back','slide','tilt']);
   if(refit||changed(['restraint'])){
     straps??=['Shoulder webbing','Lap webbing'].map(id=>bind(belt.getObjectByName(id)));
     if(fit)strap(straps[0],fit,false);else restore(straps[0]);
     if(refit){
       if(fit?.back!==undefined)strap(straps[1],fit,true);else restore(straps[1]);
     }
   }
   prior=fit;
 };
}
