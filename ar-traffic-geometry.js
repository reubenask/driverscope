import {bendPoint,lane} from './ar-encounters.js'

export function localPoint(ego,a,turn){
 const point=p=>turn?bendPoint(turn,p.s,p.x-lane):{x:p.x,z:p.s,h:0}
 const base=point(ego),b=point(a),dx=b.x-base.x,dz=b.z-base.z
 const angle=base.h+ego.h,c=Math.cos(angle),v=Math.sin(angle)
 return {x:c*dx-v*dz,z:v*dx+c*dz,yaw:angle-b.h-a.h,walked:a.walked,progress:a.progress}
}
