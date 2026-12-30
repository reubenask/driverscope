import {handOff} from './grip.js';
import * as T from 'three';
const teal='#008f83',blue='#177ccd',gold='#e08a12';
const ease=T.MathUtils.smoothstep;
const v=(...p)=>new T.Vector3(...p);
const footViews=new Set(['legs','pedals']);
// A view can offer a line even while the user has switched it off.
export function trackingForView(view){
 if(view==='aerial'||view==='ar')return {};
 if(view==='cockpit')return {gaze:false,head:false,arms:false,legs:false,hands:true};
 const feet=footViews.has(view),hands=view==='hands',portrait=view==='face'||view==='eyes';
 return {
  gaze:!hands&&!feet&&view!=='arms',head:!hands&&!feet&&view!=='arms',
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
 const scale=compact?(detail?.78:.62):1, dash=[6*scale,4.5*scale];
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
   stroke(c,a,b,'#3828139e',3*scale,dash);
   stroke(c,a,b,yellow,1.7*scale,dash);
  }
  for(const [i,p] of path.entries()){
   if(!valid(p))continue;
   const foot=i===3,ankle=i===2;
   const label=detail&&ankle&&separation(left[2],right[2])>24;
   const r=(label?(w<245?8:10):foot?5.3:4)*scale;
   const contact=side==='right'&&foot&&['Accelerator','Brake'].includes(s.feet.right.state);
   const color=contact?(s.transfer===1?'#d3582e':teal):yellow;
   if(contact&&pads){
    const tread=s.transfer===1?pads.brake:pads.gas;
    if(valid(tread)){
      stroke(c,p,tread,ink,3.4*scale,dash);stroke(c,p,tread,yellow,1.8*scale,dash);
      continue;
    }
   }
   if(foot&&side==='right'&&detail&&!s.footRest&&s.feet.right.state==='In transit'&&pads){
     const destination=pads[s.pedalTarget];
     if(valid(destination)&&separation(p,destination)>30)arrow(c,p,destination,yellow,1.5,[3,5]);
   }
   if(contact)dot(c,p,r+4*scale,color+'42',color,1.35);
   dot(c,p,r,label?color:'#503d21',label?'#fff9e6':color,1.55*scale);
   if(!label)dot(c,p,r*.51,color,null);
   if(label){
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    c.font='750 '+(w<245?8:compact?10:12)+'px Roboto,sans-serif';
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
// Full-screen captions share the canvas coordinates of the phone controls.
// Drop an obstructed caption rather than drawing a detached leader line.
function behindControls(x,y,width,height){
 for(const button of document.querySelectorAll('#focusControls:not([hidden]) > :not([hidden]), #focusControls section:not([hidden]), #focusControls :is(#alertButton,#gripButton)')){
  const r=button.getBoundingClientRect();
  if(x+width>r.left-4&&x<r.right+4&&y+height>r.top-4&&y<r.bottom+4)return true;
 }
 return false;
}
function tag(c,pt,label,col,w,h,output,anchored=false){
 c.save();c.font=output?'600 16px Roboto, sans-serif':w<550?'580 11px Roboto, sans-serif':'570 12px Roboto, sans-serif';const width=c.measureText(label).width+30;
 const x=Math.min(w-width-9,Math.max(9,pt[0]-width/2));
 let y=Math.max(anchored?5:8,pt[1]-44);
 // In expanded landscape the controls share the top of the scene. Drop a
 // high gaze caption below its endpoint if it would overlap either group.
 const phone=!output&&document.body.classList.contains('phone-focus');
 if(phone&&!anchored&&behindControls(x,y,width,27)){
  y=pt[1]+13;
  if(behindControls(x,y,width,27)){c.restore();return}
 }
 if(!phone&&!output&&!anchored&&w<=1100&&h<540&&y<46&&document.body.matches('.solo[data-view=orbit]')){
  const bar=document.getElementById('toolbar');
  const start=bar.offsetLeft,end=start+document.getElementById('supportBox').offsetLeft;
  const weather=document.getElementById('weatherBox');
  if(c.canvas.parentElement.offsetTop===0&&(x<start+weather.offsetLeft+weather.offsetWidth+4||x+width>end-4))y=pt[1]+13;
 }
 // The warning can remain visible even with every phone control hidden.
 // Keep the tracking ray visible, but omit a caption it would partly cover.
 const warning=document.getElementById('orbitWarning');
 if(!output&&warning&&!warning.hidden){
  const view=c.canvas.getBoundingClientRect(),r=warning.getBoundingClientRect();
  const left=view.x+x*view.width/w,top=view.y+y*view.height/h;
  if(left<r.right+4&&left+width*view.width/w>r.left-4&&top<r.bottom+4&&top+27*view.height/h>r.top-4){
   c.restore();return;
  }
 }
 if(y+27>h){c.restore();return}
 c.fillStyle='#ffffffef';c.shadowColor='#12304620';c.shadowBlur=8;c.shadowOffsetY=3;
 c.beginPath();c.roundRect(x,y,width,27,7);c.fill();c.shadowColor='transparent';c.strokeStyle='#1834461a';c.lineWidth=1;c.stroke();
 dot(c,[x+12,y+13.5],3.1,col);c.fillStyle='#193344';c.textBaseline='middle';c.fillText(label,x+21,y+13.9);c.restore()
}
export function draw(scene,pose,sample,layers,view,output,liveScale){
 if(view==='aerial')return drawIrises(scene,pose,layers,output,liveScale);
 const [ctx,w,h]=size(output?.graphics||document.querySelector('#graphics'),output,output?.scale||liveScale),camera=scene.camera;
 if(view==='ar')return drawIrises(scene,pose,layers,output,liveScale);
 const P=pt=>project(pt,camera,w,h);
 const dist=camera.position.distanceTo(scene.controls.target),close=dist<1;
 const visible=(pt,margin=10)=>pt[2]<1&&pt[2]>-1&&pt[0]>margin&&pt[0]<w-margin&&pt[1]>margin&&pt[1]<h-margin;
 const normal=camera.position.clone().sub(pose.center).normalize();
 const faceAspect=normal.dot(pose.faceDir),faceVisible=faceAspect>-.08;
 const near=normal.x>0?'left':'right';
 // In a profile, anchor to the visible iris. Head turns shouldn't switch the
 // anchor mid-glance. A frontal view can use the iris on the gaze side.
 const eyes=pose.eyes.map(p=>p.clone().addScaledVector(pose.target.clone().sub(p).normalize(),.019));
 // Measure the projected gaze relative to the eye line, independently of
 // which side of the driver the camera is on. Blend through a profile
 // using the head's local left/right axis, not the vehicle centreline.
 const a=P(eyes[0]),b=P(eyes[1]);
 const mid=pose.center.clone().addScaledVector(pose.direction,.019);
 const center=P(mid),ray=P(mid.addScaledVector(pose.direction,.052));
 const eyeSpan=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const sign=((ray[0]-center[0])*(b[0]-a[0])+(ray[1]-center[1])*(b[1]-a[1]))/Math.max(1,eyeSpan*eyeSpan);
 const rightness=normal.dot(eyes[1].clone().sub(eyes[0]).normalize());
 const blend=T.MathUtils.lerp(ease(rightness,-.18,.18),ease(sign,-.11,.11),ease(faceAspect,.25,.49));
 const fromEye=eyes[0].clone().lerp(eyes[1],blend);
 const start=P(fromEye);
 // Keep arrowheads within the unobstructed canvas, including when the
 // inspector is expanded. Work in viewer coordinates, not CSS screen pixels.
 const box=[18,18,w-18,h-18];
 if(!output&&(view==='face'||view==='eyes'||view==='torso'||view==='sensor'||close)){
  const viewer=ctx.canvas.getBoundingClientRect();
  const left=document.querySelector('.parts').getBoundingClientRect();
  const right=document.querySelector('.orbit-tools').getBoundingClientRect();
  if(left.bottom>viewer.top&&left.width<viewer.width*.4)box[0]=Math.max(18,(left.right-viewer.left)*w/viewer.width+14);
  if(right.width&&right.top<viewer.top+viewer.height*.8)box[2]=Math.min(w-18,(right.left-viewer.left)*w/viewer.width-14);
  if(left.top>viewer.top)box[1]=Math.min(72,h*.16);
 }
 const inside=p=>p[2]>-1&&p[2]<1&&p[0]>=box[0]&&p[0]<=box[2]&&p[1]>=box[1]&&p[1]<=box[3];
 function stopAtEdge(a,b){
  if(inside(b)||!inside(a))return b;
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const t=Math.min(1,dx?(box[dx<0?0:2]-a[0])/dx:1,dy?(box[dy<0?1:3]-a[1])/dy:1);
  return [a[0]+dx*t,a[1]+dy*t,b[2]];
 }
 let target=P(pose.target),cut=false;
 // A close-up or a rear view may put the physical target beyond the frustum.
 if(!inside(target)&&inside(start)){
   let a=0,b=1;
   for(let i=0;i<13;i++){
    const m=(a+b)*.5, projected=P(fromEye.clone().lerp(pose.target,m));
    if(inside(projected))a=m;else b=m;
   }
   cut=true;target=P(fromEye.clone().lerp(pose.target,a));
 }
 ctx.lineJoin='round';ctx.lineCap='round';
 const tracking=visibleTracking(layers,view);
 const detail=footViews.has(view);
 const miniature=output?.observer?(!output.expanded||w<550||h<350):!output&&(w<550||h<280)&&['orbit','top','side'].includes(view);
 const pad=name=>P(scene.pedals.group.getObjectByName(name+'Pad').getWorldPosition(v()));
 const padStrength=detail?1:sample.replay||sample.driveDuration?0:ease(sample.t,30,30.34)*(1-ease(scene.controls.target.y,.66,.84));
 // These annotations describe physical pedal travel. System commands stay
 // in the readouts, without drawing a false connection to a resting shoe.
 const pads=view!=='cockpit'&&(layers.pedalLabels??layers.labels)&&padStrength>0&&!sample.systemPedals&&!sample.footRest
     ?{gas:pad('Accelerator'),brake:pad('Brake')}:null;
 if(tracking.legs)legPaths(ctx,pose,sample,P,near,detail,w,camera.position.clone().sub(scene.controls.target).normalize(),pads);
 for(const name of ['left','right']){
  const arm=pose[name].map(P);
  const front=ease(Math.hypot(normal.y,normal.z),.47,.87);
  if(arm.some(p=>p[2]>1||p[2]<-1))continue;
  if(tracking.arms&&!close){
   ctx.globalAlpha=(name===near?.96:.26+.70*front)*ease(dist,1,1.28);
   for(let i=0;i<2;i++){
    stroke(ctx,arm[i],arm[i+1],'#ffffffbd',miniature?2.35:3.35);
    stroke(ctx,arm[i],arm[i+1],blue,miniature?1.3:1.75);
   }
   for(let i=0;i<3;i++)dot(ctx,arm[i],miniature?2.3:w<550?3.2:4.25,blue,'#f3faff',miniature?1:1.55);
   ctx.globalAlpha=1;
  }
  const off=handOff(sample,name);
  const p=P(pose[name][3].clone().lerp(pose[name][4],ease(sample[name+'Release'],0,.25)));
  if(layers.hands&&!footViews.has(view)&&visible(p)&&(!close||dist>.6)){
   const a=off?'#e99323':teal;
   const r=miniature?5:w<550?6.5:9;
   dot(ctx,p,r,a+'2e',a,miniature?1.15:1.45);dot(ctx,p,r*.52,a,'white',miniature?1:1.6);
  }
 }
 if(tracking.head&&Math.abs(normal.dot(pose.faceDir))<.963){
  const pt=pose.center.clone().add(v(0,-.036,.054).applyQuaternion(pose.q)),s=P(pt),e=P(pt.addScaledVector(pose.faceDir,.273));
  if(s[2]<1&&e[2]<1&&e[2]>-1){
   ctx.globalAlpha=(.37+.63*ease(faceAspect,-.25,.15))*(1-ease(Math.abs(faceAspect),.93,.963));
   arrow(ctx,s,stopAtEdge(s,e),gold,miniature?1.55:2.2,miniature?[4,3]:[6,5]);ctx.globalAlpha=1;
  }
 }
 const gazeAspect=Math.abs(normal.dot(pose.direction));
 if(tracking.gaze&&pose.blink<.65&&start[2]<1&&start[2]>-1&&target[2]>-1&&target[2]<1){
  const d=Math.hypot(target[0]-start[0],target[1]-start[1]);
  // A mirror can be on the camera axis and still be well separated
  // from the pupil on screen. Preserve the ray to a visible target.
  const edge=Math.min(target[0]-box[0],box[2]-target[0],target[1]-box[1],box[3]-target[1]);
  const projected=cut?0:ease(edge,0,16)*ease(d,30,68);
  const strength=(.38+.62*ease(faceAspect,-.25,.15))*Math.max(projected,1-ease(gazeAspect,.94,.975))*(1-ease(pose.blink,.12,.65));
  // When looking straight into the camera, perspective can project the
  // road target back across the nose. Leave just the two iris rings.
  const axial=ease(faceAspect,.96,.998)*ease(gazeAspect,.966,.997);
  ctx.globalAlpha=strength*(1-axial);
  if(d>14){
   const u=(target[0]-start[0])/d,l=(target[1]-start[1])/d;
   ctx.beginPath();ctx.moveTo(start[0],start[1]);ctx.lineTo(target[0]-l*10,target[1]+u*10);ctx.lineTo(target[0]+l*10,target[1]-u*10);ctx.closePath();ctx.fillStyle='#00b3a321';ctx.fill();
   arrow(ctx,start,[target[0]-u*10,target[1]-l*10],teal,miniature?1.7:2.5);
   if(!cut){
    ctx.globalAlpha*=ease(edge,0,16);
    dot(ctx,target,miniature?6:8.4,teal+'2a',teal,1.5);dot(ctx,target,miniature?2.8:3.6,teal,'white',1.15);
    const space=miniature?ease(d,19,36)*ease(target[1],39,43):ease(d,36,72)*ease(target[1],42,50);
    ctx.globalAlpha*=sample.settled*space;
    if(layers.labels&&ctx.globalAlpha>.005){
      // Place the instrument caption beyond the sightline, away from the
      // driver's grip on the far side of the wheel.
      const side=u>=0?1:-1,room=side>0?w-target[0]:target[0];
      const beside=sample.zone==='Instruments'&&room>(output?154:117);
      const point=beside?[target[0]+side*(output?81:64),target[1]+30.5]:target;
      tag(ctx,point,sample.zone,teal,w,h,output);
    }
    ctx.globalAlpha=strength*(1-axial);
   }
  }
  if(faceVisible&&pose.blink<.65){
    // Never put a pupil marker on the bridge of the nose during a handover.
    ctx.globalAlpha*=ease(Math.abs(blend-.5),.30,.49)*(1-ease(pose.blink,.12,.65));
    dot(ctx,start,miniature?2.8:close?6:4.2,teal+'55','#76fff1',miniature?1:1.4);
  }
  ctx.globalAlpha=1;
 }
 if(view!=='hands'&&view!=='arms'&&layers.face&&faceVisible&&pose.blink<.65&&(dist<1.55||normal.z>.87||layers.profileEye)){
  ctx.save();ctx.globalAlpha=1-ease(pose.blink,.12,.65);
  for(let i=0;i<2;i++){
   if(layers.profileEye&&faceAspect<.5&&i!==Number(rightness>0))continue;
   const pos=P(eyes[i]);
   if(visible(pos))dot(ctx,pos,Math.max(3.8,Math.min(11,6/dist)),null,'#57f1da',1.45)
  }
  ctx.restore();
 }
 // The two callouts follow the tread centres under arbitrary camera motion.
 // Draw the active pedal on top, including when the toe obscures the tread.
 if(pads){
   ctx.save();ctx.globalAlpha=padStrength;
   const {gas,brake}=pads;
   const points=[{pt:brake,name:'Brake',travel:sample.brake,color:'#cc5128',count:sample.feet.brakeCount},
     {pt:gas,name:'Accelerator',travel:sample.throttle,color:'#008476',count:sample.feet.acceleratorCount}].sort((a,b)=>a.pt[0]-b.pt[0]);
   const shift=view==='pedals'?Math.min(.19*w,166):Math.min(.138*w,144);
   for(const [i,o] of points.entries()){
     if(!visible(o.pt,4))continue;
     // The compact overview has room for one live pedal annotation.
     // Keep the inactive value in the panel and both in the footwell.
     if(!detail&&w<560&&sample.feet.right.state!==o.name)continue;
     const [x,y]=o.pt,sign=i?1:-1;
     const col=sample.feet.right.state===o.name?o.color:'#566c7b';
     const count=footViews.has(view)&&w>570?' · '+o.count+(o.count===1?' contact':' contacts'):'';
     const label=o.name+' '+Math.round(100*o.travel)+'%'+count;
     ctx.save();ctx.font=output?'600 16px Roboto, sans-serif':'570 12px Roboto, sans-serif';
     const span=ctx.measureText(label).width+28;
     const aboveShoes=detail&&!i&&w>520?ease(x/w,.36,.53):0;
     const sideShift=T.MathUtils.lerp(sign,.66,aboveShoes);
     const destX=T.MathUtils.clamp(x+sideShift*shift,39+span/2,w-span/2-10);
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
     if(!output&&document.body.classList.contains('phone-focus')&&behindControls(destX-span/2,destY-14,span,28))continue;
     const dest=[destX,destY];
     const elbow=[x+sideShift*.42*shift,destY];
     for(const [a,b] of [[o.pt,elbow],[elbow,dest]]){
       stroke(ctx,a,b,'#ffffffd9',3.6);stroke(ctx,a,b,col,1.6)
     }
     dot(ctx,o.pt,7.4,col+'42','white',1.5);dot(ctx,o.pt,4.1,col,'white',1.2);
     tag(ctx,[destX,destY+30.5],label,col,w,h,output,true);
     ctx.restore();
   }
   ctx.restore();
 }
 drawIrises(scene,pose,layers,output,liveScale);
}
function drawIrises(scene,pose,layers,output,liveScale){
 if(output?.observer||(!output&&!document.querySelector('#irises').clientWidth))return;
 const [c,ew,eh]=size(output?.irises||document.querySelector('#irises'),output?.eyes,output?.scale||liveScale);
 if(layers.face&&pose.blink<.65){
  c.globalAlpha=1-ease(pose.blink,.12,.65);
  for(let i=0;i<2;i++){
   const gaze=pose.target.clone().sub(pose.eyes[i]).normalize();
   const p=project(pose.eyes[i].clone().addScaledVector(gaze,.018),scene.eyeCam,ew,eh);
   const r=ew*.051;
   c.lineWidth=1.45;c.strokeStyle='#71ffdf';c.shadowBlur=3;c.shadowColor='#073831cd';
   for(let j=0;j<4;j++){
    c.beginPath();c.arc(p[0],p[1],r,j*Math.PI/2+.14,(j+1)*Math.PI/2-.14);c.stroke()
   }
  }
 }
}
