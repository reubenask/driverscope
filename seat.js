import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const V=(...a)=>new T.Vector3(...a);
const mat=(color,roughness=.55,metalness=.12)=>new T.MeshStandardMaterial({color,roughness,metalness});
const add=(parent,g,m,p)=>{const o=new T.Mesh(g,m);parent.add(o);o.position.copy(p);return o};
export function prepSeat(s){
 s.rotation.y=Math.PI/2;s.position.set(0,-.039,.426);s.scale.set(.965,.98,.97);
 s.updateMatrixWorld(true);
 const sets=new Map();
 const smooth=T.MathUtils.smoothstep, bump=(x,w)=>Math.exp(-((x/w)**2));
 const piece=(name,g)=>{
   if(!sets.has(name))sets.set(name,[]);
   for(let a of Object.keys(g.attributes))if(!['position','normal'].includes(a))g.deleteAttribute(a);
   sets.get(name).push(g.index?g.toNonIndexed():g);
 };
 s.traverse(o=>{
  if(!o.isMesh)return;
  // Reuse the original foam and hinges, replacing the elevated truck floor
  // bracket with a low enclosed carriage, bolted into the floor pan.
  if(!/head_restraint|reclin|pivot|cushion|lower_shell/i.test(o.name))return;
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld);
  const a=g.attributes.position;
  for(let i=0;i<a.count;i++){
    const x=Math.abs(a.getX(i)),y=a.getY(i),z=a.getZ(i);
    const pad=.067*smooth(y,.22,.32)*(1-smooth(y,.4,.56))*(1-smooth(z,.13,.436));
    const upper=smooth(y,.8,1.17);
    const thigh=smooth(z,.02,.39)*smooth(y,.213,.31);
    const recline=smooth(y,.46,.79);
    const squab=smooth(y,.245,.34)*smooth(z,.143,.312)*(1-smooth(z,.317,.408));
    const bolster=bump(x-.215,.032)*smooth(y,.282,.36)*smooth(z,-.08,.027);
    a.setY(i,y+pad+upper*.018-.168+.06*thigh-.012*recline+.042*squab+.03*bolster);
    const guide=/head_restraint/i.test(o.name)?smooth(y,1.14,1.208):0;
    const support=(.05+.028*bump(x-.203,.038))*smooth(y,.442,.685)*(1-smooth(y,1.019,1.203))*smooth(z,-.325,-.208);
    a.setZ(i,z-.06*guide-.025*upper-.12*Math.max(0,y-.745)+support);
  }
  piece(o.material.name,g);
 });
 const base='Seat | Carriage',metal='Seat | Satin metal trim',shadow='Seat | Welt',thread='Seat | Piping',insert='Seat | Switches';
 const box=(name,x,y,z,w,h,d,r,rx=0)=>piece(name,new RoundedBoxGeometry(w,h,d,3,r).rotateX(rx).translate(x,y,z));
 // The seat hides its motors within a stepped low-profile base.
 box(base,0,.008,.074,.471,.115,.492,.045);
 box(shadow,0,.063,.093,.499,.042,.492,.018);
 box(base,0,.098,.077,.532,.098,.485,.045,-.085);
 for(let k of [-1,1]){
   box(shadow,.182*k,-.035,.066,.061,.039,.52,.008);
   box(metal,.182*k,-.01,.065,.036,.011,.517,.005);
   box(base,.244*k,.121,.11,.049,.089,.422,.021,-.1);
   box(insert,.264*k,.129,.128,.013,.065,.274,.006,-.1);
   box(metal,.271*k,.139,.173,.012,.019,.082,.006,-.1);
   box(metal,.271*k,.14,.114,.011,.037,.016,.005,-.32);
   piece(metal,new T.CylinderGeometry(.014,.014,.011,32).rotateZ(Math.PI/2).translate(.272*k,.123,.05));
   piece(shadow,new T.CylinderGeometry(.010,.010,.011,32).rotateZ(Math.PI/2).translate(.273*k,.123,.05));
   piece(metal,new T.TorusGeometry(.0235,.0021,6,48).rotateY(Math.PI/2).translate(.278*k,.250,-.115));
 }
 const upholstery=new T.Mesh(mergeGeometries(sets.get('Seat | Graphite nappa')),new T.MeshBasicMaterial({side:T.DoubleSide}));
 // Follow the actual bolsters with thin contrast welting. Fit the lateral
 // seam and the cushion perimeter independently so neither floats.
 const ray=new T.Raycaster();
 const profiles=[
   {count:41,origin:u=>V(.4,.348+.57*u,-.135-.125*u),dir:V(-1,0,0)},
   {count:24,origin:u=>V(.224,.5,.003+.331*u),dir:V(0,-1,0)},
   {count:13,origin:u=>V(.4,1.068+.127*u,-.325-.021*u),dir:V(-1,0,0)}
 ];
 for(const {count,origin,dir} of profiles){
   const pts=[];
   for(let i=0;i<=count;i++){
     ray.set(origin(i/count),dir);
     const hit=ray.intersectObject(upholstery,false)[0];
     if(!hit||hit.distance>.32)continue;
     pts.push(hit.point.addScaledVector(dir,-.00035));
   }
   if(pts.length<3)continue;
   for(let k of [-1,1]){
     const curve=new T.CatmullRomCurve3(pts.map(p=>V(k*p.x,p.y,p.z)));
     piece(thread,new T.TubeGeometry(curve,count*3,.00124,6));
   }
 }
 upholstery.geometry.dispose();upholstery.material.dispose();
 const group=new T.Group();
 const materials={
   [base]:mat(0x2b3034,.63,.06),[metal]:mat(0xadb3b8,.26,.58),[shadow]:mat(0x13191e,.81,.02),
   [thread]:mat(0x897d6e,.67,.01),[insert]:mat(0x1a1e23,.49,.04)
 };
 for(const [name,gs] of sets){
  const m=materials[name]??(name.includes('metal')?mat(0x8e9599,.32,.71):name.includes('nappa')?mat(0x363636,.54,.03):name.includes('woven')?mat(0x454445,.76,.02):mat(0x242932));
  if(name.includes('nappa')||name.includes('woven')){
   m.envMapIntensity=.58;
   m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 upholstery;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n upholstery=position;');
    shader.fragmentShader='varying vec3 upholstery;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
     #include <color_fragment>
     vec3 c=upholstery;
     vec2 coord=vec2(c.x,c.y+.66*c.z);
     float grain=fract(sin(dot(floor(c*980.),vec3(39.17,21.35,8.3)))*14323.127);
     diffuseColor.rgb *= .928+.144*grain;
     float dist=abs(abs(c.x)-(.152-.017*smoothstep(.73,.96,c.y)));
     if(c.y> .21 && c.y<.965){
      diffuseColor.rgb*=1.-.43*exp(-dist*dist/.000008);
      if(abs(dist-.005)<.00065)diffuseColor.rgb+=.038*smoothstep(.24,.4,fract(coord.y*167.));
     }
    `);
   };
  }
  const g=mergeGeometries(gs);
  const o=add(group,g,m,V());o.receiveShadow=true;o.castShadow=true;o.name=name;
 }
 return group;
}
export function seatbelt(model){
 const p=new T.Group();
 // Surface guides in the vehicle frame (mm): centre, then outward normal.
 // A rotating cross-section lets the full 48 mm of webbing wrap the chest
 // and turn around the hips. These guides cover the driver's motion envelope.
 function drape(guides,lap){
   const curve=new T.CatmullRomCurve3(guides.map(([x,y,z])=>V(x,y,z).multiplyScalar(.001)));
   const normals=new T.CatmullRomCurve3(guides.map(([,,,x,y,z])=>V(x,y,z).normalize()));
   const frames=[];
   for(let i=0;i<=88;i++){
     const t=i/88,c=curve.getPoint(t),tangent=curve.getTangent(t);
     const n=normals.getPoint(t).projectOnPlane(tangent).normalize();
     const lateral=n.clone().cross(tangent).multiplyScalar(lap?-1:1);
     frames.push({c,n,lateral});
   }
   // 1.2 mm webbing with rounded selvages. The two woven edge stripes
   // share the mesh, so they follow every twist without z-fighting.
   const profile=[
     [-24,0,1],[-23.65,.6,1],[-22,.6,1],[-21.5,.6,2.4],[-21,.6,2.4],[-20.5,.6,1],
     [20.5,.6,1],[21,.6,2.4],[21.5,.6,2.4],[22,.6,1],[23.65,.6,1],[24,0,1],
     [23.65,-.6,1],[-23.65,-.6,1]
   ];
   const pos=[],idx=[],color=[],uv=[],npts=profile.length;
   let length=0;
   for(const [i,{c,n,lateral}] of frames.entries()){
     if(i)length+=c.distanceTo(frames[i-1].c);
     for(const [j,[offset,depth,shade]] of profile.entries()){
       const a=c.clone().addScaledVector(lateral,offset*.001).addScaledVector(n,depth*.001);
       pos.push(a.x,a.y,a.z);color.push(shade,shade,shade);uv.push(offset*.001,length);
       if(i){
         const u=i*npts+j,v=i*npts+(j+1)%npts;
         if(lap)idx.push(u-npts,v-npts,u,v-npts,v,u);
         else idx.push(u-npts,u,v-npts,v-npts,u,v);
       }
     }
   }
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   g.setAttribute('color',new T.Float32BufferAttribute(color,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setIndex(idx);g.computeVertexNormals();
   const m=mat(0x222832,.78,.03);m.vertexColors=true;m.side=T.DoubleSide;
   m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 webbing;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n webbing=uv;');
    shader.fragmentShader='varying vec2 webbing;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 threads=webbing*vec2(750.,1400.);
     float fade=1.-smoothstep(.22,.93,length(fwidth(threads)));
     diffuseColor.rgb*=1.+fade*(.12*sin(threads.x*6.283)+.09*cos((threads.x+threads.y)*6.283));
    `);
   };
   const o=add(p,g,m,V());o.name=lap?'Lap webbing':'Shoulder webbing';o.castShadow=o.receiveShadow=true;

 }
 drape([
   [263,992,-298,4,9,0],[196,967,-191,4,9,0],[150,946,-110,4,9,2],
   [127,924,-56,4,6,7],[100,887,-25,4,5,8],[67,827,31,3,5,8],
   [43,789,65,2,4,9],[4,724,97,0,4,9],[-44,644,117,-2,2,9],
   [-85,576,119,-4,1,9],[-120,519,113,-8,1,7],[-154,470,100,-9,0,5],
   [-194,419,80,-9,1,3],[-213,362,56,-9,1,2],[-221,309,43,-10,0,1]
 ],false);
 drape([
   [212,242,25,10,0,0],[199,340,51,10,1,-1],[190,394,71,9,3,-2],
   [153,441,95,7,1,6],[118,459,121,5,0,8],[75,466,141,3,0,9],
   [0,478,157,0,1,10],[-67,493,145,-3,1,9],[-100,495,125,-5,0,8],
   [-136,473,103,-7,0,7],[-174,437,77,-9,0,3],[-195,388,56,-10,1,1],
   [-212,309,43,-10,0,0]
 ],true);
 const fitting=(dim,col,xyz,a=0)=>{
   const o=add(p,new RoundedBoxGeometry(...dim,4,.005),mat(col,.48,.17),V(xyz[0],xyz[1]-.168,xyz[2]-.12*Math.max(0,xyz[1]-.745)));
   o.rotation.x=a;o.castShadow=o.receiveShadow=true;
 };
 fitting([.038,.107,.068],0x20242b,[-.216,.435,.036],.15);
 fitting([.011,.017,.048],0xbc392b,[-.229,.488,.044],.15);
 fitting([.009,.032,.038],0x9ca4ac,[-.216,.493,.044],.15);
 fitting([.023,.016,.061],0x292f37,[-.216,.505,.046],.15);
 fitting([.056,.044,.034],0x222a33,[.259,1.16,-.248]);
 fitting([.031,.186,.043],0x333e4a,[.245,1.079,-.255],.08);
 return p;
}
