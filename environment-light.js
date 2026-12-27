import {Box3,Color,Mesh,MeshStandardMaterial,Ray,Vector3,MathUtils} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const shirts={Rust:'#99462e',Slate:'#44586f',Ivory:'#e7dfcb'};
const rad=Math.PI/180;

// Relative artist light levels in the existing RGB rig. They do not have a
// calibration in lux. Only the key's direction is tied to the vehicle axes.
export function cabinPreview(stage){
 const {scene,lights,driver}=stage;
 const {hemi,key,fill,bounce,soft,rim}=lights;
 const shirt=driver.model.getObjectByName('Top_tee').material;
 const original=Object.values(lights).map(l=>[l,l.color.clone(),l.intensity,l.position.clone()]);
 const baseColor=shirt.color.clone(),baseEnv=scene.environmentIntensity;
 const visor=new Mesh(new RoundedBoxGeometry(.392,.184,.019,3,.008),
  new MeshStandardMaterial({color:0x404851,roughness:.88}));
 visor.position.set(.022,1.175,.317);
 visor.castShadow=true;
 const bounds=new Box3().setFromObject(visor);
 const cold=new Color('#a9ccff'),warm=new Color('#ffddab');
 function draw(settings,render){
  const {azimuth,altitude,interior,dash,cloud,fog,rain,snow}=settings;
  const az=rad*azimuth,el=rad*altitude;
  const day=MathUtils.smoothstep(altitude,-13,18);
  const cover=Math.max(cloud,.8*rain,.8*snow);
  const direct=MathUtils.smoothstep(altitude,-1,7)*(1-cover*.009)*(1-fog*.009);
  const ambient=day*(1-cover*.004);
  const night=1-day;
  const lamp=interior/100,panel=dash/100;
  try{
   shirt.color.set(shirts[settings.shirt]);
   if(settings.visor)scene.add(visor);
   // The driver looks down +Z. A positive bearing turns to their right.
   key.position.set(-Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
    .multiplyScalar(4).add(key.target.position);
   key.color.set('#ffaf64').lerp(new Color('#fff8ed'),day);
   key.intensity=2.28*direct;
   // Soft reflected skylight on the driver's left keeps the silhouette
   // readable at low sun, even with the interior controls turned down.
   scene.environmentIntensity=.034+.22*ambient+.15*lamp+.065*night;
   hemi.intensity=.16+.66*ambient+.70*lamp+.14*night;
   hemi.color.copy(cold).lerp(warm,lamp);
   soft.intensity=.07+.49*ambient+.72*lamp+.30*night;
   soft.color.set('#ffdebb').lerp(cold,.46*night);
   rim.position.x=1.35-3.3*night;
   rim.intensity=.54+1.83*ambient+.72*lamp+1.18*night;
   rim.color.set('#91c2ff').lerp(new Color('#eef6ff'),day);
   fill.intensity=.055+.23*ambient+.32*panel+.135*night;
   fill.color.set('#7dc8ff').lerp(new Color('#eaf5ff'),day);
   bounce.intensity=.045+.19*ambient+.18*lamp+.26*panel+.13*night;
   bounce.color.set('#91d8ff').lerp(warm,lamp);
   render();
  }finally{
   if(visor.parent)scene.remove(visor);
   scene.environmentIntensity=baseEnv;
   shirt.color.copy(baseColor);
   for(const [light,color,intensity,position] of original){
    light.color.copy(color);light.intensity=intensity;light.position.copy(position);
   }
  }
 }
 // A deliberately separate geometry intervention. Test the lowered visor's
 // axis-aligned envelope only on otherwise clear camera-to-sample segments.
 function inspect(rows,{camera,warning},down){
  const origin=camera.position;
  const error=warning||(down&&bounds.containsPoint(origin)?'Camera inside visor':'');
  return rows.map(row=>{
   if(error)return {...row,status:'invalid',reason:error};
   if(!down||row.status!=='visible')return row;
   const depth=-row.point.clone().applyMatrix4(camera.matrixWorldInverse).z;
   const near=origin.clone().lerp(row.point,camera.near/depth);
   const ray=new Ray(near,row.point.clone().sub(near).normalize());
   const hit=ray.intersectBox(bounds,new Vector3());
   return hit&&near.distanceToSquared(hit)<near.distanceToSquared(row.point)
    ?{...row,status:'blocked',reason:'Sun visor'}:row;
  });
 }
 return {draw,inspect,dispose(){visor.geometry.dispose();visor.material.dispose()}};
}
