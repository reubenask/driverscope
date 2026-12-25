import {handOff} from './grip.js';
import * as T from 'three';
const teal='#009b8c',blue='#1882d8',gold='#e99523';
const v=(...p)=>new T.Vector3(...p);
const footViews=new Set(['legs','pedals']);
// A view can offer a line even while the user has switched it off.
export function trackingForView(view){
 const feet=footViews.has(view),hands=view==='hands',portrait=view==='face'||view==='eyes';
 return {
  gaze:!hands&&!feet,head:!hands&&!feet,
  arms:!feet&&!portrait,
  legs:feet||['orbit','side','front','top'].includes(view),
  hands
 };
}
export function visibleTracking(layers,view){
 const active=trackingForView(view);
 for(const key in active)active[key]&&=layers[key];
 return active;
}
function size(canvas,layout,ratio){
 const w=layout?.width||canvas.clientWidth,h=layout?.height||canvas.clientHeight,d=ratio||Math.min(devicePixelRatio,4);
 if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
 }
 const ctx=canvas.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
 return [ctx,w,h];
}
function project(p,c,w,h){let u=p.clone().project(c);return [(1+u.x)*w/2,(1-u.y)*h/2,u.z]}
function stroke(c,a,b,col,width,dash=[]){
 c.beginPath();c.moveTo(...a.slice(0,2));c.lineTo(...b.slice(0,2));c.strokeStyle=col;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function dot(c,p,r,fill,edge,width=1.5){
 c.beginPath();c.arc(p[0],p[1],r,0,2*Math.PI);
 if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
// A dashed amber path and a narrow dark keyline work on both the dark
// trousers and pale floor. Draw the far side first in profile.
function legPaths(c,pose,s,P,near,detail,w,axis,pads){
 const left=pose.legs.left.map(P),right=pose.legs.right.map(P);
 const separation=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const compact=w<550,ink='#563c11',yellow='#ffd15b';
 const scale=compact?.8:1, dash=[6*scale,5*scale];
 const spread=separation(left[1],right[1])+separation(left[2],right[2]);
 for(const side of near==='left'?['right','left']:['left','right']){
  const path=side==='left'?left:right;
  const valid=p=>p[2]>-1&&p[2]<1;
  c.save();
  const reveal=T.MathUtils.smoothstep(Math.hypot(axis.y,axis.z),.07,.32);
  if(side!==near&&reveal===0){c.restore();continue}
  c.globalAlpha=side===near?.94:reveal*(.4+.42*T.MathUtils.smoothstep(spread,12,Math.max(13,Math.min(w*.22,150))));
  for(let i=0;i<3;i++){
   const a=path[i],b=path[i+1];
   if(!valid(a)||!valid(b))continue;
   stroke(c,a,b,'#382813be',3.45*scale,dash);
   stroke(c,a,b,yellow,1.85*scale,dash);
  }
  for(const [i,p] of path.entries()){
   if(!valid(p))continue;
   const foot=i===3,ankle=i===2;
   const label=detail&&ankle&&separation(left[2],right[2])>24;
   const r=(label?10:foot?5.3:4)*scale;
   const contact=side==='right'&&foot&&s.feet.right.state!=='In transit';
   const color=contact?(s.transfer===1?'#d3582e':teal):yellow;
   if(contact&&pads){
    const tread=s.transfer===1?pads.brake:pads.gas;
    if(valid(tread)){
      stroke(c,p,tread,ink,3.4*scale,dash);stroke(c,p,tread,yellow,1.8*scale,dash);
      continue;
    }
   }
   if(foot&&side==='right'&&detail&&s.feet.right.state==='In transit'&&pads){
     const destination=pads[s.pedalTarget];
     if(valid(destination)&&separation(p,destination)>30)arrow(c,p,destination,yellow,1.5,[3,5]);
   }
   if(contact)dot(c,p,r+4,color+'42',color,1.35);
   dot(c,p,r+1,ink,'#fff9e6',1);
   dot(c,p,r,color,null);
   if(label){
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    c.font='750 '+(compact?10:12)+'px Roboto,sans-serif';
    c.fillText(side==='left'?'L':'R',p[0],p[1]+.4);
   }
  }
  c.restore();
 }
}
function arrow(c,a,b,col,width,dash=[]){
 const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<9)return;
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
 const point=[b[0]-Math.cos(angle)*7,b[1]-Math.sin(angle)*7];
 stroke(c,a,point,'#ffffffaf',width+2.2,dash);stroke(c,a,point,col,width,dash);
 c.save();c.translate(b[0],b[1]);c.rotate(angle);c.beginPath();c.moveTo(1,0);c.lineTo(-11,4.8);c.lineTo(-8,0);c.lineTo(-11,-4.8);c.closePath();c.fillStyle=col;c.fill();c.restore();
}
function tag(c,pt,label,col,w,h){
 c.save();c.font=c.canvas.width===2688?'600 16px Roboto, sans-serif':'560 12px Roboto, sans-serif';const width=c.measureText(label).width+30;
 const x=Math.min(w-width-9,Math.max(9,pt[0]-width/2)),y=pt[1]<48?pt[1]+17:pt[1]-44;
 if(y+27>h){c.restore();return}
 c.fillStyle='#ffffffef';c.shadowColor='#12304620';c.shadowBlur=8;c.shadowOffsetY=3;
 c.beginPath();c.roundRect(x,y,width,27,7);c.fill();c.shadowColor='transparent';c.strokeStyle='#1834461a';c.lineWidth=1;c.stroke();
 dot(c,[x+12,y+13.5],3.1,col);c.fillStyle='#193344';c.textBaseline='middle';c.fillText(label,x+21,y+13.9);c.restore()
}
export function draw(scene,pose,sample,layers,view,output,liveScale){
 const [ctx,w,h]=size(output?.graphics||document.querySelector('#graphics'),output,output?.scale||liveScale),camera=scene.camera;
 const P=pt=>project(pt,camera,w,h);
 const dist=camera.position.distanceTo(scene.controls.target),close=dist<1;
 const visible=(pt,margin=10)=>pt[2]<1&&pt[2]>-1&&pt[0]>margin&&pt[0]<w-margin&&pt[1]>margin&&pt[1]<h-margin;
 const normal=camera.position.clone().sub(pose.center).normalize();
 const faceVisible=normal.dot(pose.faceDir)>-.08;
 const near=normal.x>0?'left':'right';
 // In a frontal view, draw from the pupil on the gaze side so the ray
 // never cuts through the second eye. In profile, prefer the visible eye.
 const eyes=pose.eyes.map(p=>p.clone().addScaledVector(pose.direction,.019));
 let index=near==='left'?0:1;
 if(normal.dot(pose.faceDir)>.68){
   const a=P(eyes[index]),b=P(eyes[1-index]);
   const t=P(eyes[index].clone().addScaledVector(pose.direction,.052));
   if((t[0]-a[0])*(b[0]-a[0])+(t[1]-a[1])*(b[1]-a[1])>0)index=1-index;
 }
 const fromEye=eyes[index];
 const start=P(fromEye);
 let target=P(pose.target),cut=false;
 // A close-up or a rear view may put the physical target beyond the frustum.
 if(!visible(target,18)&&visible(start,7)){
   let a=0,b=1;
   for(let i=0;i<13;i++){
    const m=(a+b)*.5, projected=P(fromEye.clone().lerp(pose.target,m));
    if(visible(projected,18))a=m;else b=m;
   }
   cut=true;target=P(fromEye.clone().lerp(pose.target,a));
 }
 ctx.lineJoin='round';ctx.lineCap='round';
 const tracking=visibleTracking(layers,view);
 const detail=footViews.has(view);
 const pad=name=>P(scene.pedals.group.getObjectByName(name+'Pad').getWorldPosition(v()));
 const pads=layers.labels&&(detail||sample.t>=30&&scene.controls.target.y<.84)
     ?{gas:pad('Accelerator'),brake:pad('Brake')}:null;
 if(tracking.legs)legPaths(ctx,pose,sample,P,near,detail,w,camera.position.clone().sub(scene.controls.target).normalize(),pads);
 for(const name of ['left','right']){
  const arm=pose[name].map(P);
  const front=normal.z>.78||normal.y>.72||Math.abs(normal.x)<.55;
  if(arm.some(p=>p[2]>1||p[2]<-1))continue;
  if(tracking.arms&&!close){
   ctx.globalAlpha=(front||name===near)?.96:.29;
   for(let i=0;i<2;i++){
    stroke(ctx,arm[i],arm[i+1],'#ffffffb0',3.6);
    stroke(ctx,arm[i],arm[i+1],blue,1.8);
   }
   for(let i=0;i<3;i++)dot(ctx,arm[i],4.6,blue,'#f3faff',1.8);
   ctx.globalAlpha=1;
  }
  const off=handOff(sample,name);
  const p=off?arm[4]:arm[3];
  if(layers.hands&&!footViews.has(view)&&visible(p)&&(!close||dist>.6)){
   const a=off?'#e99323':teal;
   dot(ctx,p,10,a+'2e',a,1.5);dot(ctx,p,4.8,a,'white',1.8);
  }
 }
 if(tracking.head&&Math.abs(normal.dot(pose.faceDir))<.963){
  const pt=pose.center.clone().add(v(0,-.036,.054).applyQuaternion(pose.q)),s=P(pt),e=P(pt.addScaledVector(pose.faceDir,.273));
  if(s[2]<1&&e[2]<1&&e[2]>-1){
   if(!faceVisible)ctx.globalAlpha=.52;
   arrow(ctx,s,e,gold,2.2,[6,5]);ctx.globalAlpha=1;
  }
 }
 if(tracking.gaze&&Math.abs(normal.dot(pose.direction))<.975&&pose.blink<.65&&start[2]<1&&start[2]>-1&&target[2]>-1&&target[2]<1){
  if(!faceVisible)ctx.globalAlpha=.60;
  const d=Math.hypot(target[0]-start[0],target[1]-start[1]);
  if(d>14){
   const u=(target[0]-start[0])/d,l=(target[1]-start[1])/d;
   ctx.beginPath();ctx.moveTo(start[0],start[1]);ctx.lineTo(target[0]-l*10,target[1]+u*10);ctx.lineTo(target[0]+l*10,target[1]-u*10);ctx.closePath();ctx.fillStyle='#00b3a321';ctx.fill();
   arrow(ctx,start,[target[0]-u*10,target[1]-l*10],teal,2.5);
   if(!cut){dot(ctx,target,9,teal+'2a',teal,1.7);dot(ctx,target,3.6,teal,'white',1.1);
   if(visible(target,12)&&layers.labels&&d>102)tag(ctx,target,sample.zone,teal,w,h);}
  }
  if(faceVisible)dot(ctx,start,close?6:4.2,teal+'55','#76fff1',1.4);
  ctx.globalAlpha=1;
 }
 if(view!=='hands'&&layers.face&&faceVisible&&pose.blink<.65&&(dist<1.55||normal.z>.87)){
  for(let i=0;i<2;i++){
   const pos=P(pose.eyes[i].clone().addScaledVector(pose.direction,.02));
   if(visible(pos))dot(ctx,pos,Math.max(3.8,Math.min(11,6/dist)),null,'#57f1da',1.45)
  }
 }
 // The two callouts follow the tread centres under arbitrary camera motion.
 // Draw the active pedal on top, including when the toe obscures the tread.
 if(pads){
   const {gas,brake}=pads;
   const points=[{pt:brake,name:'Brake',travel:sample.brake,color:'#cc5128',count:sample.feet.brakeCount},
     {pt:gas,name:'Accelerator',travel:sample.throttle,color:'#008476',count:sample.feet.acceleratorCount}].sort((a,b)=>a.pt[0]-b.pt[0]);
   const shift=view==='pedals'?Math.min(.19*w,166):Math.min(.138*w,144);
   for(const [i,o] of points.entries()){
     if(!visible(o.pt,4))continue;
     const [x,y]=o.pt,sign=i?1:-1;
     const col=sample.feet.right.state===o.name?o.color:'#566c7b';
     const count=footViews.has(view)&&w>570?' · '+o.count+(o.count===1?' touch':' touches'):'';
     const label=o.name+' '+Math.round(100*o.travel)+'%'+count;
     ctx.save();ctx.font=output?'600 16px Roboto, sans-serif':'570 12px Roboto, sans-serif';
     const span=ctx.measureText(label).width+28;
     const aboveShoes=detail&&!i&&x>w*.45&&w>520;
     const destX=T.MathUtils.clamp(x+(aboveShoes?.66:sign)*shift,39+span/2,w-span/2-10);
     let destY=T.MathUtils.clamp(y+(i?1:-1)*(detail?(i?72:115):53),70,h-43);
     // Keep a callout clear of the moving ankle and toe markers.
     if(detail&&tracking.legs){
       for(const leg of [pose.legs.left,pose.legs.right]){
         for(const p of leg.slice(2).map(P)){
          if(Math.abs(p[0]-destX)<span/2+12&&Math.abs(p[1]-destY)<33)
           destY=T.MathUtils.clamp(p[1]+sign*34,70,h-43);
         }
       }
     }
     const dest=[destX,destY];
     const elbow=[x+(aboveShoes?.29:sign*.42)*shift,destY];
     for(const [a,b] of [[o.pt,elbow],[elbow,dest]]){
       stroke(ctx,a,b,'#ffffffd9',3.6);stroke(ctx,a,b,col,1.6)
     }
     dot(ctx,o.pt,7.4,col+'42','white',1.5);dot(ctx,o.pt,4.1,col,'white',1.2);
     tag(ctx,[destX,destY+30.5],label,col,w,h);
     ctx.restore();
   }
 }
 if(!output&&!document.querySelector('#irises').clientWidth)return;
 const [c,ew,eh]=size(output?.irises||document.querySelector('#irises'),output?.eyes,output?.scale||liveScale);
 if(layers.face&&pose.blink<.65){
  for(let i=0;i<2;i++){
   const p=project(pose.eyes[i].clone().addScaledVector(pose.target.clone().sub(pose.eyes[i]).normalize(),.019),scene.eyeCam,ew,eh);
   const r=ew*.051;
   c.lineWidth=1.4;c.strokeStyle='#55ffe0';c.shadowBlur=3;c.shadowColor='#073831cd';
   for(let j=0;j<4;j++){
    c.beginPath();c.arc(p[0],p[1],r,j*Math.PI/2+.14,(j+1)*Math.PI/2-.14);c.stroke()
   }
  }
 }
}
