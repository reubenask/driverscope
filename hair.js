// Swept waves, fitted against the actual head in its neutral pose.
// Distances are metres. The guide field runs front to back, tapering the
// waves down to fine individual hairs around the temples, ears and nape.
import * as T from 'three';
const V=(...a)=>new T.Vector3(...a);
const {sin,cos,acos,atan2,abs,max,min,PI}=Math,tau=PI*2;
const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
const keys=[[0,1.128],[.24,1.088],[.47,1.087],[.66,1.125],[.82,1.218],
 [1.06,1.39],[1.2,1.49],[1.29,1.54],[1.36,1.568],[1.41,1.59],[1.46,1.58],
 [1.54,1.56],[1.74,1.56],[1.90,1.65],[2.08,1.95],[2.28,2.18],[2.52,2.23],[PI,2.27]];
function edge(a){
 const x=abs(atan2(sin(a),cos(a)));
 for(let i=1;i<keys.length;i++)if(x<=keys[i][0]){
   const [p,u]=keys[i-1],[q,v]=keys[i];
   return u+(v-u)*(x-p)/(q-p)+.014*sin(a*8)+.015*sin(a*13)+.008*sin(a*31);
 }
 return keys.at(-1)[1];
}
const direction=(a,t)=>V(sin(t)*sin(a),cos(t),sin(t)*cos(a));
const density=(a,t)=>smooth(edge(a)-t,.003,.163+.34*smooth(abs(atan2(sin(a),cos(a))),.68,1.37));
export function addGroom(driver,scene){
 const head=driver.bones.Head,body=driver.model.getObjectByName('Body');
 driver.model.updateMatrixWorld(true);body.skeleton.update();
 const cards=driver.model.getObjectByName('Hair');if(cards)cards.layers.disable(0);
 const inverse=head.matrixWorld.clone().invert();
 const points=Array.from({length:body.geometry.attributes.position.count},(_,i)=>body.getVertexPosition(i,V()).applyMatrix4(body.matrixWorld));
 const top=points.reduce((v,p)=>max(v,p.y),-Infinity),z=points.filter(p=>p.y>top-.04).map(p=>p.z);
 const center=V(0,top-.114,(min(...z)+max(...z))/2-.007);
 // Sample the scalp on a spherical grid once. Projecting from the crown
 // gives the same fitting procedure for angled and straight-on viewpoints.
 const tri=[],index=body.geometry.index?.array;
 for(let i=0;i<(index?.length??points.length);i+=3){
   const a=points[index?.[i]??i],b=points[index?.[i+1]??i+1],c=points[index?.[i+2]??i+2];
   if(max(a.y,b.y,c.y)>top-.208&&max(a.z,b.z,c.z)<center.z+.146)tri.push([a,b,c]);
 }
 const W=120,H=36,grid=new Float32Array(W*(H+1)),ray=new T.Ray(),hit=V();
 const xyz=[],normals=[],colors=[],faces=[],across=[];
 const add=(p,n,k,grey=false)=>{
   xyz.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);colors.push(k,k*(grey?.95:.80),k*(grey?.91:.73));
 };
 for(let i=0;i<W;i++){
   const phi=tau*i/W;
   for(let j=0;j<=H;j++){
     const theta=edge(phi)*j/H,n=direction(phi,theta);
     ray.origin.copy(center).addScaledVector(n,.225);ray.direction.copy(n).negate();
     let d=0;
     for(const [a,b,c] of tri)if(ray.intersectTriangle(a,b,c,false,hit)){
       const r=.225-hit.distanceTo(ray.origin);if(r>d)d=r;
     }
     const depth=density(phi,theta),side=smooth(abs(n.x),.36,.98);
     const lump=sin(14*n.x+3*n.z)*cos(18*n.z+6*n.y)+.42*sin(33*n.x+15*n.z+20*n.y);
     const height=(.011+.0025*lump+.002*max(0,n.y)-.004*side+.0005*max(0,n.z))*depth;
     grid[i*(H+1)+j]=(d||.106)+height-.0028;
     const p=center.clone().addScaledVector(n,grid[i*(H+1)+j]);
     add(p,n,.0185+.005*lump);across.push(0);
     const v=i*(H+1)+j,u=((i+1)%W)*(H+1)+j;
     if(j<H&&(depth>.035||n.z<-.27))faces.push(v,v+1,u,u,v+1,u+1);
   }
 }
 function radius(a,t){
   const x=((a/tau+1)%1)*W,i=Math.floor(x),y=min(H-.00001,H*t/edge(a)),j=Math.floor(y);
   const low=i*(H+1)+j,high=(i+1)%W*(H+1)+j;
   const f=x-i,g=y-j;
   return (1-g)*((1-f)*grid[low]+f*grid[high])+g*((1-f)*grid[low+1]+f*grid[high+1]);
 }
 let seed=17;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const range=(a,b)=>a+(b-a)*rand();
 const pert=()=>rand()+rand()-1;
 const scalp=faces.length;
 // A local comb field brings the forehead up and across. The sides are
 // brushed back along the head with a softer, much lower wave.
 function comb(n) {
   const crown=smooth(n.y,.24,.8),front=smooth(n.z,-.35,.49);
   return V((1.01+.21*sin(n.z*7+n.x*3))*smooth(n.y,.10,.48)*front+.13*sin(n.y*9),
    -.57+1.08*front+.12*cos(n.x*9-n.z*5),-.89+.31*crown*front)
    .projectOnPlane(n).normalize();
 }
 function ribbon(q,surf,side,width,bright,grey,bend=0){
   const v=xyz.length/3;
   across.push(-1,1);
   add(q.clone().addScaledVector(side,-width),surf.clone().addScaledVector(side,-bend).normalize(),bright,grey);
   add(q.clone().addScaledVector(side,width),surf.clone().addScaledVector(side,bend).normalize(),bright,grey);
   return v;
 }
 function join(v){faces.push(v-2,v,v-1,v-1,v,v+1)}
 const count=520;
 for(let i=0;i<count+120;i++){
   const border=i>=count;
   const phi=border?range(-1.36,1.36):(i*2.3999632+pert()*.065)%tau,bound=edge(phi),theta=border?bound-range(.060,.25):acos(1-1.7*(i+.51+.49*pert())/count);
   if(theta>bound)continue;
   const n=direction(phi,theta),d=density(phi,theta),front=smooth(n.z,.25,.72),top=smooth(n.y,.32,.71);
   const k=border?.39+.55*front:Math.sqrt(d)*(.56+.44*top);
   if(d<.013&&!border)continue;
   const p=center.clone().addScaledVector(n,radius(phi,theta)),lay=comb(n);
   const side=n.clone().cross(lay).normalize(),steps=18;
   const reach=range(.048,.074)*(.47+.53*k);
   const half=range(.006,.010)*(.48+.52*k);
   const peak=range(.006,.0135)*k*(1+.36*front)*(border?1.37:1.);
   const phase=1.25*sin(4.4*n.x+1.3*n.y)+1.2*pert(),period=range(5.5,7.65);
   const drift=range(-.006,.006),bend=range(.003,.008)*k;
   const temple=smooth(abs(n.x),.54,.9)*smooth(n.z,-.38,.29)*(1-top);
   const shade=range(.76,1.31);
   // Each guide is surrounded by parallel, tapered hairs. Curl around
   // the long axis is slight, keeping a perceptible broad S silhouette.
   for(let f=0;f<15;f++){
     const stray=f===14,base=f<4;
     const spread=base?(f-1.5)*.47:range(-1,1);
     const grey=!base&&rand()<.016+.125*temple;
     const x0=pert()*.0045,ph=phase+pert()*(stray?.92:.29);
     const adv=reach*(1+pert()*(stray?.25:.12));
     const w0=(base?.00102:stray?.000095:range(.000135,.000278))*(.72+.28*k);
     const height=peak+(base?-.00195:stray?range(.0015,.005):range(-.00048,.0015));
     const bright=(grey?range(.092,.173):base?range(.024,.045):range(.039,.093))*shade;
     const root=(border?.004:.34-.135*front)+.044*pert();
     for(let j=0;j<=steps;j++){
       const t=j/steps,ang=ph+period*t,arc=sin(PI*t);
       const x=adv*(t-root)+x0;
       const y=half*spread*(.55+.45*arc)+drift*t+bend*sin(ang);
       const h=height*arc*(.92-.31*cos(ang+.32))-.0023-(x*x+y*y)*4.53-.0038*spread*spread*arc;
       const q=p.clone().addScaledVector(lay,x).addScaledVector(side,y).addScaledVector(n,h);
       const dh=height*(PI*cos(PI*t)*(.92-.31*cos(ang+.32))+.31*arc*period*sin(ang+.32))-9*x*adv;
       const surf=n.clone().addScaledVector(lay,-dh/adv).addScaledVector(side,spread*.64+.3*sin(ang)).normalize();
       const width=w0*(.035+.965*arc)*(1-.95*t**7),color=bright*(.46+.54*arc);
       const v=ribbon(q,surf,side,width,color,grey,base?.21:.35);
       if(j)join(v)
     }
   }
 }
 // A low row of swept locks curls back across the exposed forehead.
 // Work in polar coordinates so each guide stays against the rounded brow.
 for(let i=0;i<21;i++){
   const root=-1.03+i*.079+pert()*.042;
   const bend=range(.29,.53),lift=range(.17,.31),height=range(.010,.018);
   const curl=range(.054,.111),phase=range(-1.36,.73);
   for(let f=0;f<33;f++){
     const spread=pert()*.074;
     const off=pert()*.026,frizz=f>29,grey=rand()<.018;
     const w=range(.000093,.000227)*(frizz?.56:1);
     const col=grey?range(.12,.19):range(.019,.083);
     const bulge=height+pert()*(frizz?.006:.002);
     const turn=bend+pert()*.055,tilt=lift+pert()*.055;
     for(let j=0;j<=20;j++){
       const t=j/20,arc=sin(PI*t),wave=sin(6.8*t+phase);
       const a=root+off+turn*t-.028*sin(6*t);
       const u=edge(a)-.027+spread*.94-tilt*t+curl*wave*arc;
       const n=direction(a,u);
       const q=center.clone().addScaledVector(n,radius(a,u)-.002+bulge*arc*(.95-.18*wave));
       const side=V(sin(a)*cos(u),-sin(u),cos(a)*cos(u));
       const surface=n.clone().addScaledVector(side,spread*6-.50*wave).normalize();
       const v=ribbon(q,surface,side,w*(.05+.95*arc),col*(.2+.8*arc),grey,.16);
       if(j)join(v)
     }
   }
 }
 // Follow the hairline in short, softly curved wisps, keeping the
 // original texture visible below the temples.
 for(let i=0;i<1800;i++){
   const phi=tau*rand(),theta=edge(phi)-(.001+.43*rand()**1.48);
   const n=direction(phi,theta),p=center.clone().addScaledVector(n,radius(phi,theta)+.0007);
   const lay=comb(n),side=n.clone().cross(lay).normalize(),width=range(.000075,.00015);
   const grey=rand()<.095*smooth(abs(n.x),.62,.98);
   const length=range(.009,.021),deflect=pert()*.005,col=grey?range(.07,.185):range(.012,.044);
   for(let j=0;j<=6;j++){
     const t=j/6,w=width*(1-.96*t);
     const q=p.clone().addScaledVector(lay,length*t).addScaledVector(side,deflect*sin(3.4*t)).addScaledVector(n,.0029*sin(t*2.8)-.001*t);
     const v=ribbon(q,n,side,w,col,grey);
     if(j)join(v)
   }
 }
 const g=new T.BufferGeometry();
 for(const [key,data] of [['position',xyz],['normal',normals],['color',colors]])g.setAttribute(key,new T.Float32BufferAttribute(data,3));
 g.setAttribute('across',new T.Int8BufferAttribute(across,1));
 g.setIndex(faces);
 g.addGroup(0,scalp,0);
 g.addGroup(scalp,faces.length-scalp,1);
 const mat=[new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),
  new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x424142,shininess:13})];
 // Break the wide lock highlights into finer fibres. Keep every detail
 // fixed on its ribbon and fade it before it reaches subpixel size.
 mat[1].onBeforeCompile=shader=>{
   shader.vertexShader='attribute float across;varying float strand;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n strand=across;');
   shader.fragmentShader='varying float strand;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     float foot=fwidth(strand);
     float grain=.32*cos(strand*8.6)*(1.-smoothstep(.21,.55,foot))
                +.29*sin(strand*19.5)*(1.-smoothstep(.062,.22,foot));
     outgoingLight*=1.+grain;
     outgoingLight+=vec3(.0055,.0043,.0041);
     #include <opaque_fragment>
   `);
 };
 const groom=new T.Mesh(g,mat);groom.name='Swept waves';groom.matrixAutoUpdate=false;
 scene.add(groom);
 function update(){
   head.updateWorldMatrix(true,false);
   groom.matrix.multiplyMatrices(head.matrixWorld,inverse);
   groom.matrixWorldNeedsUpdate=true;
   groom.visible=driver.model.visible;
 }
 update();return update;
}
