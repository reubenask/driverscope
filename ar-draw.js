import {drawRoad} from './environment-road.js'
import {preset} from './environment-study.js'
import {project,view,sizes,horizon,focal,speed} from './ar-design.js'
import {clipCabin,driverGlass} from './ar-cockpit-layout.js'
import {conceptAt,exitGuide} from './ar-sketch-frame.js'
// Narrower than the app's 95 degree picture, so distant things are readable.
const zoom=1.75,rise=46,layers=new WeakMap()
const toScreen=(p,w)=>({x:w/2+(p.x-w/2)*zoom,y:rise+(p.y-horizon)*zoom})
const col={guide:'#7df0ff',car:'#74f2a6',caution:'#ffc247',act:'#ff5a52',status:'#eefaff'}
const D=Math.PI/180
function poly(c,pts,fill,stroke,lw=.4){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}}
const G=(x,z,w)=>project({x,y:0,z},w)
function rr(c,x,y,w,h,r,fill,stroke,lw){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=lw||.4;c.stroke()}}
function strip(c,w,pts,half,fill){ // ground ribbon along [x,z] points
 const L=[],R=[]
 pts.forEach((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz)||1
  L.push(G(p[0]-dz/n*half,p[1]+dx/n*half,w));R.unshift(G(p[0]+dz/n*half,p[1]-dx/n*half,w))})
 poly(c,[...L,...R],fill)
}
function chevrons(c,w,pts,color,phase){
 let run=0,next=phase%4+1
 for(let i=1;i<pts.length;i++){
  const [x0,z0]=pts[i-1],[x1,z1]=pts[i],len=Math.hypot(x1-x0,z1-z0)
  while(run+len>=next){
   const t=(next-run)/len,x=x0+(x1-x0)*t,z=z0+(z1-z0)*t,ux=(x1-x0)/len,uz=(z1-z0)/len
   const P=(f,s)=>G(x+ux*f+uz*s,z+uz*f-ux*s,w)
   poly(c,[P(1.1,0),P(-.2,.95),P(-1,.95),P(.3,0),P(-1,-.95),P(-.2,-.95)],color);next+=4
  }
  run+=len
 }
}
function junction(c,w,z,offset,day){
 const a=G(-90,z-5.5,w),b=G(90,z-5.5,w),e=G(90,z+5.5,w),f=G(-90,z+5.5,w)
 const g=c.createLinearGradient(0,f.y,0,a.y);g.addColorStop(0,'#93a2ab');g.addColorStop(1,'#7f8f9a')
 poly(c,[a,b,e,f],g)
 for(const s of [-1,1])for(let x=8;x<70;x+=6)poly(c,[G(s*x-offset,z-.09,w),G(s*(x+3)-offset,z-.09,w),G(s*(x+3)-offset,z+.09,w),G(s*x-offset,z+.09,w)],'#eef3ee')
 poly(c,[G(-1.7,z-6.4,w),G(1.7,z-6.4,w),G(1.7,z-6,w),G(-1.7,z-6,w)],'#f3f6f0')
}
// Draw in metres relative to the projected contact point. Motion is a pure
// function of the supplied phase, including when seeking and replaying.
function actor(c,w,o,scale=1){
 const p=G(o.x,o.z,w)
 c.save();c.translate(p.x,p.y);c.scale(p.k*scale,-p.k*scale)
 c.lineCap=c.lineJoin='round'
 const line=(color,width,...pts)=>{
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...pts[0])
  for(let i=1;i<pts.length;i++)c.lineTo(...pts[i])
  c.stroke()
 }
 const oval=(x,y,rx,ry,fill,stroke,width)=>{
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI)
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
 }
 const shape=(color,...pts)=>poly(c,pts.map(([x,y])=>({x,y})),color)
 return {line,oval,shape}
}
function car(c,w,o,color='#5b7083'){
 const {line,oval,shape}=actor(c,w,o)
 oval(0,0,1.05,.13,'#0b151d66')
 for(const s of [-1,1]){
  rr(c,s*.72-.13,0,.26,.43,.06,'#10181f')
  rr(c,s*.815-.085,.94,.17,.1,.045,color,'#233546',.018)
 }
 shape(color,[-.8,.93],[-.57,1.36],[-.46,1.43],[0,1.46],[.46,1.43],[.57,1.36],[.8,.93])
 const glass=c.createLinearGradient(0,.98,0,1.37)
 glass.addColorStop(0,'#1b2c39');glass.addColorStop(1,'#476073')
 shape(glass,[-.68,.98],[-.5,1.33],[0,1.36],[.5,1.33],[.68,.98])
 shape('#c9e6ef33',[-.56,1.22],[-.5,1.33],[0,1.36],[.23,1.34],[-.39,1.14])
 line('#edf7fb70',.023,[-.46,1.41],[0,1.44],[.46,1.41])
 const body=c.createLinearGradient(0,.27,0,1)
 body.addColorStop(0,'#2c4150');body.addColorStop(.4,color);body.addColorStop(.79,color);body.addColorStop(1,'#93a9b5')
 rr(c,-.9,.23,1.8,.77,.15,body,'#1b303833',.02)
 line('#2034435a',.017,[-.6,.7],[-.44,.417],[.44,.417],[.6,.7])
 rr(c,-.87,.2,1.74,.19,.075,'#23323d')
 line('#c1d3dc99',.03,[-.68,.26],[.68,.26])
 shape('#ecfaff33',[-.8,.91],[-.68,1],[.68,1],[.8,.91],[0,.86])
 shape('#16293442',[-.9,.65],[-.4,.58],[.4,.58],[.9,.65],[.84,.4],[-.84,.4])
 if(o.front)rr(c,-.47,.5,.94,.27,.12,'#142535')
 else rr(c,-.2,1,.4,.035,.01,'#e05347')
 for(const s of [-1,1]){
  c.save();c.scale(s,1)
  shape(o.front?'#fffbe3':'#c92d2e',[.4,.81],[.84,.86],[.84,.68],[.54,.66])
  line(o.front?'#fff':'#ff7966',.042,[.48,.78],[.79,.81],[.79,.72])
  rr(c,.6,.35,.17,.045,.02,o.front?'#c9e6ed':'#eb584b')
  c.restore()
 }
 rr(c,-.24,.47,.48,.13,.025,'#e8edf0','#283d4c',.015)
 c.restore()
}
function person(c,w,o,step,tone=['#c98d6b','#a94842','#28384a']){
 const {line,oval,shape}=actor(c,w,o,(o.h||1.72)/1.72)
 const [skin,coat,pants]=tone,solid=skin===coat,shoe=solid?coat:'#172331'
 const stride=Math.sin(step),lift=Math.cos(step),hip=.86-.043*stride*stride
 if(!solid)oval(0,0,.36,.056,'#101b2555')
 if(o.name==='Person crossing from the left'||o.name==='Person behind the pillar')c.scale(-1,1)
 // One foot remains planted as the other passes it, with opposing arm swing.
 for(const side of [-1,1]){
  const swing=side*stride,up=Math.max(0,side*lift),ankle=[-.225*swing,.085+.14*up]
  const knee=[ankle[0]*.5-.14*up,.47+.036*up],leg=solid||side>0?pants:'#172635'
  line(leg,.155,[.025,hip],knee)
  line(leg,.116,knee,ankle)
  line(shoe,.09,ankle,[ankle[0]-.115,ankle[1]-.04])
  if(!solid)line('#cfd8da',.022,[ankle[0]+.035,ankle[1]-.069],[ankle[0]-.13,ankle[1]-.071])
 }
 const arm=side=>{
  const swing=side*stride,elbow=[.14*swing,hip+.26],hand=[.23*swing-.054,hip+.026+.075*swing*swing]
  line(side<0&&!solid?'#863b39':coat,.104,[-.04,hip+.48],elbow,hand)
  oval(hand[0],hand[1]-.04,.048,.065,skin)
 }
 arm(-1)
 line(skin,.11,[-.045,hip+.5],[-.062,hip+.665])
 oval(-.072,hip+.72,.114,.137,skin)
 shape(skin,[-.17,hip+.75],[-.21,hip+.69],[-.156,hip+.68])
 if(!solid){
  oval(-.061,hip+.766,.123,.093,'#382e2b')
  oval(.01,hip+.716,.055,.077,'#382e2b')
  oval(-.046,hip+.701,.025,.032,skin)
 }
 line(coat,.305,[.023,hip+.07],[-.04,hip+.428])
 if(!solid){
  line('#742f32',.098,[.065,hip+.42],[.136,hip+.112])
  line('#dd7864',.041,[-.157,hip+.46],[-.109,hip+.14])
  line('#415567',.042,[-.117,hip+.526],[-.018,hip+.552],[.079,hip+.516])
  line('#69282b',.025,[-.105,hip+.019],[.135,hip+.014])
 }
 arm(1)
 c.restore()
}
function bike(c,w,o,step){
 const {line,oval,shape}=actor(c,w,o)
 const dark='#142431',steel='#456772',skin='#c98d6b',gold='#d8a21b'
 const pedal=Math.sin(step),sway=.017*pedal
 // Rear three-quarter view. The front contact is slightly farther up the road.
 oval(0,.018,.34,.06,'#101b2555')
 const wheel=(x,y,r)=>{
  oval(x,y,.081,r,null,dark,.047)
  oval(x,y,.059,r-.024,null,'#afbcc3',.014)
  line(steel,.018,[x,y-r+.04],[x,y+r-.04])
  oval(x,y,.042,.042,dark)
 }
 wheel(-.152,.376,.326)
 line(steel,.042,[-.152,.376],[-.1,.9],[-.1,1.04])
 line('#22667b',.049,[.102,.34],[.08,.87],[-.102,.836],[0,.34],[.102,.34])
 line(dark,.04,[-.316,1.022],[-.1,1.04],[.23,1.022])
 // Opposed cranks with an outward knee bend as each pedal comes up.
 for(const side of [-1,1]){
  const up=side*pedal,foot=[.154*side+.039*side*Math.cos(step),.352+.17*up]
  const knee=[side*(.167+.029*up)-.049,.646+.126*up]
  line(dark,.044,[0,.34],foot)
  line('#293846',.147,[.066+side*.078,.922],knee)
  line(skin,.091,knee,foot)
  line(dark,.073,[foot[0]-.05,foot[1]],foot)
  line('#edf1ed',.027,[foot[0]-.065,foot[1]-.03],[foot[0]+.027,foot[1]-.03])
 }
 wheel(.102,.34,.316)
 line(steel,.04,[.102,.34],[.065,.89])
 rr(c,-.064,.855,.255,.072,.034,dark)
 rr(c,.024,.724,.139,.079,.024,'#ed4d3e',dark,.019)
 oval(.054,.957,.178,.117,'#2b3a49')
 for(const side of [-1,1]){
  const elbow=[-.003+.271*side,1.18],hand=[-.046+.274*side,1.027]
  line(gold,.114,[sway+.168*side,1.323],elbow)
  line(skin,.081,elbow,hand)
  oval(hand[0],hand[1],.049,.05,dark)
 }
 line(skin,.138,[sway-.038,1.4],[sway-.064,1.56])
 shape(gold,[-.113,1.012],[sway-.218,1.316],[sway-.157,1.418],[sway-.022,1.46],[sway+.145,1.415],[sway+.208,1.312],[.211,1.012])
 shape('#8c520e7a',[.164,1.384],[sway+.208,1.312],[.211,1.012],[.107,1.012])
 line('#f3d171',.029,[-.182,1.313],[-.15,1.394],[-.035,1.431])
 line('#f4c03d',.045,[-.115,1.318],[sway+.132,1.313])
 line('#ffefb5',.036,[-.091,1.076],[.18,1.076])
 oval(sway-.065,1.548,.118,.123,dark)
 oval(sway-.065,1.641,.153,.108,'#e9edf0')
 for(const x of [-.118,-.031])line(steel,.03,[sway+x,1.689],[sway+x+.023,1.621])
 c.restore()
}
function lights(c,w,o){
 const p=G(o.x,o.z,w),k=p.k,Y=y=>p.y-y*k;rr(c,p.x+3.4*k,Y(6),.16*k,6*k,0,'#4b5860');rr(c,p.x-4.5*k,Y(6),8*k,.13*k,0,'#4b5860')
 for(const d of [0,-3.6]){rr(c,p.x+(d-.24)*k,Y(5.9),.48*k,1.5*k,.08*k,'#141c21');['#ff3b30','#4b3a18','#1c3f2a'].forEach((q,i)=>{c.fillStyle=q;c.beginPath();c.arc(p.x+d*k,Y(5.62-i*.46),.18*k,0,7);c.fill()});}
}
function sideCar(c,w,o){ // seen from the side, nose to the left
 const p=G(o.x,o.z,w),k=p.k,q=a=>a.map(([x,y])=>({x:p.x+x*k,y:p.y-y*k}))
 c.fillStyle='#0b151d55';c.beginPath();c.ellipse(p.x,p.y,2.3*k,.14*k,0,0,7);c.fill()
 poly(c,q([[-2.15,.35],[-2.1,.75],[-1.25,.95],[-.55,1.42],[.75,1.45],[1.5,1],[2.1,.95],[2.15,.35]]),'#8c3f39')
 poly(c,q([[-1,.97],[-.45,1.34],[.1,1.36],[.1,.97]]),'#20333f');poly(c,q([[.2,.97],[.2,1.36],[.7,1.36],[1.25,.99]]),'#20333f')
 for(const x of [-1.3,1.35]){c.fillStyle='#11181d';c.beginPath();c.arc(p.x+x*k,p.y-.33*k,.34*k,0,7);c.fill();c.fillStyle='#aab6bb';c.beginPath();c.arc(p.x+x*k,p.y-.33*k,.18*k,0,7);c.fill()}
 rr(c,p.x-2.14*k,p.y-.78*k,.2*k,.13*k,.03*k,'#fff6cf')
}
// One centreline for the slip road, guidance and sign placement. The single
// support is beyond the outside edge, including the lateral sweep of the bend.
export function sketchExit(z){
 const x=d=>17*(d/30)**2
 const path=Array.from({length:26},(_,i)=>[x(i*1.2),z+i*1.2])
 return {path,sign:{x:x(16)+3.6,y:0,z:z+16}}
}
function exitRoad(c,w,z){
 const {path,sign}=sketchExit(z)
 strip(c,w,path,2.35,'#eef1ec');strip(c,w,path,2.2,'#87949b')
 const p=project(sign,w),k=p.k
 rr(c,p.x-.07*k,p.y-3*k,.14*k,3*k,0,'#59666e')
 rr(c,p.x-2.2*k,p.y-5*k,4.4*k,2.2*k,.15*k,'#0f6b48','#fff',.12*k)
 text(c,'Exit  ↗',p.x,p.y-3.85*k,1.05*k,'#fff')
}
function limitSign(c,w,o){
 const p=G(o.x,o.z,w),k=p.k,y=p.y-(o.y0+.45)*k;rr(c,p.x-.05*k,y,.1*k,(o.y0+.45)*k,0,'#59666e')
 c.fillStyle='#fff';c.beginPath();c.arc(p.x,y,.4*k,0,7);c.fill();c.strokeStyle='#d6362e';c.lineWidth=.12*k;c.stroke();text(c,'30',p.x,y+.02*k,.42*k,'#111')
}
function roadLimit(c,w,n){ // flattened so that it appears to lie on the road
 const p=G(0,13,w);c.save();c.translate(p.x,p.y);c.scale(.72,.24);c.fillStyle='#fff';c.beginPath();c.arc(0,0,8,0,7);c.fill();c.strokeStyle='#d6362e';c.lineWidth=2;c.stroke();text(c,String(n),0,.4,8.4,'#111');c.restore()
}
// Fog hides everything beyond a few metres, so only the AR can show the bend.
function thickFog(c,w){
 const far=G(0,15,w).y/100,near=G(0,6.5,w).y/100,g=c.createLinearGradient(0,0,0,100);g.addColorStop(0,'#c3ccd0');g.addColorStop(far,'#c3ccd0');g.addColorStop(near,'#c3ccd030');g.addColorStop(1,'#c3ccd000');c.fillStyle=g;c.fillRect(0,0,w,100)
}
// If the car misses the bend, it draws the road as straight.
function bendEdges(c,w,s,fault){
 const off=fault==='shifted'?1.6:0
 for(const q of [-1.8,1.8])strip(c,w,Array.from({length:46},(_,i)=>{
  const z=6.5+i*.6,t=Math.max(0,z-s.bend)
  const radius=104-q,bend=s.driver?radius-Math.sqrt(radius**2-t**2):t*t*.045
  return [q+off+(fault==='missed'?0:bend),z]
 }),.11,col.guide)
 if(fault!=='missed'){const p=G(4.6+off,s.bend+10,w);for(let i=0;i<3;i++){const x=p.x+i*4.6,y=p.y-6;c.strokeStyle=col.caution;c.lineWidth=1.1;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(x,y-2);c.lineTo(x+2,y);c.lineTo(x,y+2);c.stroke()}}
}
function siren(c,w,o,dir,u){ // dir 1 drives right (ambulance), -1 drives left (police car)
 const p=G(o.x,o.z,w),k=p.k,amb=dir>0;c.save();c.translate(p.x,p.y);c.scale(dir*k,k)
 c.fillStyle='#0b151d55';c.beginPath();c.ellipse(0,0,2.7,.15,0,0,7);c.fill()
 if(amb){rr(c,-2.5,-2.4,3.5,2.05,.12,'#f5f6f2');poly(c,[[1,-2.2],[1.7,-2.1],[2.15,-1.3],[2.5,-1.15],[2.5,-.35],[1,-.35]].map(([x,y])=>({x,y})),'#f5f6f2');poly(c,[[1.15,-2],[1.6,-1.95],[2,-1.3],[1.15,-1.3]].map(([x,y])=>({x,y})),'#20333f');rr(c,-2.5,-1.05,5,.28,0,'#d6362e');rr(c,-1,-2,.22,.8,0,'#d6362e');rr(c,-1.29,-1.71,.8,.22,0,'#d6362e')}
 else{poly(c,[[-2.15,-.35],[-2.1,-.95],[-1.5,-1],[-.75,-1.45],[.55,-1.42],[1.25,-.95],[2.1,-.75],[2.15,-.35]].map(([x,y])=>({x,y})),'#f5f6f2');poly(c,[[-1.2,-1],[-.7,-1.36],[.5,-1.34],[1,-.97]].map(([x,y])=>({x,y})),'#20333f');rr(c,-2.12,-.8,4.2,.2,0,'#2457b8')}
 for(const x of [-1.4,1.5]){c.fillStyle='#11181d';c.beginPath();c.arc(x,-.36,.37,0,7);c.fill();c.fillStyle='#aab6bb';c.beginPath();c.arc(x,-.36,.19,0,7);c.fill()}
 const y=amb?-2.55:-1.58,on=Math.floor(u*24)%2;for(const q of [0,1]){const x=(amb?-.2:-.45)+q*.5;c.globalAlpha=q===on?.45:.12;c.fillStyle='#3f8cff';c.beginPath();c.arc(x,y,.6,0,7);c.fill();c.globalAlpha=1;rr(c,x-.2,y-.1,.4,.24,.05,q===on?'#bfe0ff':'#2f6fe0')}
 c.restore()
}
function works(c,w,o){
 for(const x of [-1.4,-.5,.4,1.3]){const p=G(o.x+x,o.z-1.5,w),k=p.k;poly(c,[{x:p.x-.2*k,y:p.y},{x:p.x-.05*k,y:p.y-.75*k},{x:p.x+.05*k,y:p.y-.75*k},{x:p.x+.2*k,y:p.y}],'#f0692e');rr(c,p.x-.13*k,p.y-.45*k,.26*k,.14*k,0,'#fff')}
 const p=G(o.x,o.z,w),k=p.k;for(let i=0;i<6;i++)rr(c,p.x+(-1.5+i*.5)*k,p.y-1.1*k,.5*k,.35*k,0,i%2?'#fff':'#dc3b31')
 for(const s of [-1.3,1.25])rr(c,p.x+s*k,p.y-.75*k,.07*k,.75*k,0,'#59666e')
}
function route(s){
 const z=s.junction,dir=s.route==='left'?-1:1,pts=[],r=5,far=s.route==='left'?z+2.6:z-2.6,out=[[0,7]]
 for(let q=8;q<far-r;q+=1)out.push([0,q])
 for(let a=0;a<=90;a+=9)out.push([dir*(r-r*Math.cos(a*D)),far-r+r*Math.sin(a*D)])
 for(let q=1;q<22;q++)out.push([dir*(r+q),far]);return out
}
// A solid ribbon with an arrow head, readable at a shallow road angle.
function bigArrow(c,w,pts,color){
 const [a,b]=[pts.at(-3),pts.at(-1)],n=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/n,uz=(b[1]-a[1])/n
 strip(c,w,pts,.62,color+'c8');const P=(f,s)=>G(b[0]+ux*f+uz*s,b[1]+uz*f-ux*s,w);poly(c,[P(-.1,-1.35),P(2.3,0),P(-.1,1.35)],color)
}
// Upright arrows across the far side of the junction show direction from afar.
function turnBoards(c,w,s){
 const dir=s.route==='left'?-1:1,z=s.junction+6.2
 const h=s.hazard,at=h&&project(h,w)
 for(let i=0;i<5;i++){const x=dir*(1.2+i*2.1),q=(f,y)=>project({x:x+dir*f,y,z},w)
  // Guidance must never cover a road user.
  if(at&&Math.abs(q(.7,1).x-at.x)<(h.w/2+.5)*at.k+q(0,0).k*.9)continue
  poly(c,[q(0,.45),q(.75,1.1),q(0,1.75),q(.65,1.75),q(1.4,1.1),q(.65,.45)],col.guide)}
}
function van(c,w,o){
 const p=G(o.x,o.z,w),k=p.k,x=p.x,y=p.y;for(const s of [-1,1])rr(c,x+(s*.75-.13)*k,y-.45*k,.26*k,.45*k,.05*k,'#10181f')
 rr(c,x-k,y-2.35*k,2*k,2.1*k,.14*k,'#d9e0e3');rr(c,x-.85*k,y-2.1*k,.8*k,.7*k,.05*k,'#22343f');rr(c,x+.05*k,y-2.1*k,.8*k,.7*k,.05*k,'#22343f')
 rr(c,x-.02*k,y-2.2*k,.04*k,1.8*k,0,'#8b979c');for(const s of [-1,1])rr(c,x+(s*.88-.07)*k,y-1.15*k,.14*k,.4*k,.03*k,'#d8473c')
}
const sway=(dir,z0,z1)=>Array.from({length:30},(_,i)=>{const t=i/29,q=t*t*(3-2*t);return [dir*3.6*q,z0+(z1-z0)*t]})
const straight=(a,b)=>Array.from({length:20},(_,i)=>[0,a+(b-a)*i/19])
function corners(c,o,w,color,dx,dash){
 const p=G(o.x+dx,o.z,w),k=p.k,pad=.22,x=p.x-(o.w/2+pad)*k,y=p.y-((o.y0||0)+o.h+pad)*k,W=(o.w+2*pad)*k,H=(o.h+pad*1.4)*k,q=Math.min(W,H)*.3
 c.strokeStyle=color;c.lineWidth=Math.max(.55,.07*k);c.lineCap='round';c.beginPath()
 for(const [a,b,sx,sy] of [[x,y,1,1],[x+W,y,-1,1],[x,y+H,1,-1],[x+W,y+H,-1,-1]]){c.moveTo(a+sx*q,b);c.lineTo(a,b);c.lineTo(a,b+sy*q)}
 c.stroke();return {x:p.x,y,W}
}
export function clipBox(w,size){
 const s=sizes[size],f=w*focal*zoom,t=a=>Math.tan(a*D)*f
 return s.side===90?{x:0,y:0,w,h:100}:{x:w/2-t(s.side),y:rise-t(s.up),w:2*t(s.side),h:t(s.up)-t(s.down)}
}
function wheelIcon(c,x,y,r,color,hands){
 c.strokeStyle=color;c.lineWidth=r*.2;c.beginPath();c.arc(x,y,r,0,7);c.stroke()
 c.beginPath();c.moveTo(x-r,y);c.lineTo(x+r,y);c.moveTo(x,y);c.lineTo(x,y+r);c.stroke()
 if(hands)for(const s of [-1,1]){c.fillStyle='#fff';c.beginPath();c.ellipse(x+s*r,y-.1*r,r*.3,r*.45,0,0,7);c.fill()}
}
function text(c,t,x,y,size,color,align='center',weight=650){c.font=weight+' '+size+'px system-ui, sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(t,x,y)}
function enter(c,w){c.translate(w/2,rise);c.scale(zoom,zoom);c.translate(-w/2,-horizon)}
function filmPanel(c,w,u){ // stays on the glass, on the passenger's side
 const x=w/2+27,y=31,W=46,H=27;c.save();c.beginPath();c.roundRect(x,y,W,H,1.5);c.clip();const g=c.createLinearGradient(x,y,x+W,y+H);g.addColorStop(0,'#2a1c55f0');g.addColorStop(1,'#c4577af0');c.fillStyle=g;c.fillRect(x,y,W,H)
 c.fillStyle='#ffd98a';c.beginPath();c.arc(x+31,y+11,5,0,7);c.fill();c.fillStyle='#1b1438';for(let i=0;i<9;i++){const h=5+(i*7%11);c.fillRect(x+i*5.4-(u*20%5.4),y+H-h,4.4,h)}
 rr(c,x+3,y+H-2.6,W-6,.8,.4,'#ffffff55');rr(c,x+3,y+H-2.6,(W-6)*(.3+u*.1),.8,.4,'#fff');c.restore();rr(c,x,y,W,H,1.5,null,'#ffffff90',.3)
}
function ar(c,w,s,size,fault,dist,echo=1){
 if(fault==='off')return
 const box=clipBox(w,size)
 c.save();c.beginPath();c.rect(box.x,box.y,box.w,box.h);c.clip();enter(c,w)
 c.globalAlpha=(fault==='washed'?.1:.88)*echo
 if(s.turnCue==='stop'){strip(c,w,straight(7,Math.max(7.5,s.stop-.4)),.62,col.guide+'c8');poly(c,[G(-1.8,s.stop-.3,w),G(-1.8,s.stop+.5,w),G(1.8,s.stop+.5,w),G(1.8,s.stop-.3,w)],col.act)}
 if(s.turnCue==='preview'){bigArrow(c,w,route(s),col.guide);turnBoards(c,w,s)}
 if(s.id==='drift'){const q=s.drift?col.caution:col.car,a=-1.7-s.offset,b=1.7-s.offset;poly(c,[G(a,6,w),G(a,30,w),G(b,30,w),G(b,6,w)],q+'44');if(s.drift)strip(c,w,straight(5,34).map(p=>[1.8-s.offset,p[1]]),.12,col.caution)}
 if(s.bay){const z=s.bay,x=2-s.offset+.2;poly(c,[G(x,z,w),G(x,z+6,w),G(x+2.4,z+6,w),G(x+2.4,z,w)],col.guide+'70',col.guide,.6);const p=project({x:x+1.2,y:0,z:z+2.4},w);text(c,'P',p.x,p.y,.8*p.k,'#fff')}
 if(s.bend)bendEdges(c,w,s,fault)
 if(s.shownLimit)roadLimit(c,w,s.shownLimit)
 if(s.exit){const a=s.driver?exitGuide(s.exit):sketchExit(s.exit).path.slice(0,16);bigArrow(c,w,[...straight(6.5,s.exit-.5),...a],col.guide)}
 if(s.steer==='car'&&!s.route){const end=s.hazard?s.hazard.z-4:42;if(end>7)for(const x of [-1.15,1.15])strip(c,w,straight(7,end).map(p=>[p[0]+x,p[1]]),.07,col.car)}
 if(s.score!=null){const e=s.score>50?42:Math.max(9,s.hazard.z-3),q=s.score>50?col.car:col.caution;poly(c,[G(-1.7,6,w),G(-1.7,e,w),G(1.7,e,w),G(1.7,6,w)],q+'55',q,.35)}
 if(s.crossing)for(const [a,b] of [[-.9,-.55],[3.95,4.4]]){const z=s.crossing;poly(c,[G(-5.2,z+a-.7,w),G(5.4,z+a-.7,w),G(5.4,z+b+.5,w),G(-5.2,z+b+.5,w)],col.caution+'55');poly(c,[G(-5.2,z+a,w),G(5.4,z+a,w),G(5.4,z+b,w),G(-5.2,z+b,w)],col.caution)}
 if(s.change==='clear')bigArrow(c,w,sway(-1,7,17),col.guide)
 if(s.change==='wait')strip(c,w,straight(6,30).map(p=>[-1.8,p[1]]),.13,col.caution)
 if(s.escape)bigArrow(c,w,sway(-1,7,Math.max(15,s.hazard.z-9)),col.guide)
 if(s.ghost){c.save();c.globalAlpha*=.62;car(c,w,s.ghost,'#38c5ff');c.restore();strip(c,w,sway(-1,6,13).map(p=>[p[0]*Math.abs(s.ghost.x)/3.6,p[1]]),.12,col.guide)}
 if(s.blind){const v=s.van,a=v.z+1,b=v.z+10,q=[G(.9,a,w),G(.9,b,w),G(v.x-1,b,w),G(v.x-1,a,w)];poly(c,q,col.caution+'55',col.caution,.35);for(let i=0;i<6;i++){const z=a+(b-a)*i/6;poly(c,[G(.9,z,w),G(.9,z+.6,w),G(v.x-1,z+1.1,w),G(v.x-1,z+.5,w)],col.caution)}
  c.save();c.setLineDash([.9,.8]);const p=project({x:v.x,y:0,z:v.z},w);rr(c,p.x-1.15*p.k,p.y-2.5*p.k,2.3*p.k,2.6*p.k,.5,null,col.caution,.45);c.restore()}
 if(s.bike)corners(c,s.bike,w,col.caution,fault==='shifted'?3:0)
 // Arrows on the road show where the person is heading, without covering them.
 if(s.moving&&fault!=='missed'){const h=s.hazard,x0=h.x+.7+(fault==='shifted'?3:0);for(let i=0;i<3;i++){const x=x0+i*.75,z=h.z;poly(c,[G(x,z-1.3,w),G(x+.32,z-1.3,w),G(x+.75,z,w),G(x+.32,z+1.3,w),G(x,z+1.3,w),G(x+.43,z,w)],col.act)}}
 if(s.hazard&&fault!=='missed'&&s.main&&!s.pillar&&!s.bend){
  const dx=fault==='shifted'?3:0,m=s.messages.find(m=>m.hazard)||s.main,color=col[m.level]
  if(s.gap){const a=7,b=s.hazard.z-1,n=5;for(let i=0;i<n;i++){const z=a+(b-a)*i/n,q=(b-a)/n*.66;if(b>a+1)poly(c,[G(-1.15,z,w),G(-1.15,z+q,w),G(1.15,z+q,w),G(1.15,z,w)],color+['50','70','90','b0','d0'][i])}}
  if(s.predict){const h=s.hazard;poly(c,[G(h.x-.3,h.z-1,w),G(h.x-.3,h.z+1,w),G(-1.4,h.z+3,w),G(-1.4,h.z-3,w)],color+'77');chevrons(c,w,[[h.x-.4,h.z],[-1.6,h.z]],color,0)}
  if(s.hidden){c.save();c.globalAlpha*=.75;person(c,w,s.hazard,dist,[color,color,color]);c.restore()}
  if(s.gaze){const a=project(s.gaze,w),b=project({x:s.hazard.x,y:1,z:s.hazard.z},w);c.strokeStyle='#fff';c.lineWidth=.4;c.beginPath();c.arc(a.x,a.y,2.2,0,7);c.stroke();for(let i=1;i<9;i++){const q=i/9;c.fillStyle=color;c.beginPath();c.arc(a.x+(b.x-a.x)*q*.93,a.y+(b.y-a.y)*q-3*Math.sin(q*Math.PI),.3+q*.45,0,7);c.fill()}}
  c.save();if(s.confidence&&s.confidence<70)c.setLineDash([.8,1.1]);if(!s.gap||s.gap<2)corners(c,s.hazard,w,color,dx);c.restore()
  if(s.confidence){const p=project({x:s.hazard.x+dx,y:s.hazard.h+.55,z:s.hazard.z},w);for(let i=0;i<3;i++)rr(c,p.x-2.2+i*1.6,p.y-1.2,1.2,1.2,.2,i<Math.ceil(s.confidence/34)?color:null,color,.2)}
 }
 c.restore()
}
function near(c,w,s,fault,echo=1){ // near display: always low, screen-fixed, never over the road centre
 if(fault==='off')return
 c.save();c.globalAlpha=(fault==='washed'?.1:.96)*echo
 const y=80.5,m=s.main,color=m?col[m.level]:col.status,hand=s.steer==='handover'
 if(m){
  const label=m.text+(hand?' · '+s.seconds+' s':''),big=m.level==='act'?5:4
  c.font='650 '+big+'px system-ui, sans-serif';const W=c.measureText(label).width+7
  rr(c,w/2-W/2,y-9.7,W,7,1.7,m.level==='act'?'#a91a18e0':'#0b1c29b8',color,.35)
  text(c,label,w/2,y-6.1,big,m.level==='act'?'#fff':color)
 }
 // An edge arrow points to something still beyond the glass.
 if(s.siren&&m&&s.hazard.x<-9)for(let i=0;i<3;i++){const x=26-i*5;c.strokeStyle=col.act;c.lineWidth=1.6;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(x,52);c.lineTo(x-3,56);c.lineTo(x,60);c.stroke()}
 rr(c,w/2-29,y-1.5,58,6.4,1.6,'#0b1c29a6')
 if(s.score!=null){const q=s.score>50?col.car:col.caution,x=34,Y=68;rr(c,x-11,Y-11,22,22,3,'#0b1c29a6');c.strokeStyle='#ffffff40';c.lineWidth=1.3;c.beginPath();c.arc(x,Y,8.5,0,7);c.stroke();c.strokeStyle=q;c.beginPath();c.arc(x,Y,8.5,-Math.PI/2,-Math.PI/2+Math.PI*2*s.score/100);c.stroke();text(c,String(s.score),x,Y-.8,5,'#fff');text(c,'Mock score',x,Y+3.6,2.1,'#fff')}
 const you=s.steer!=='car',sc=hand?col.act:you?col.status:col.car
 text(c,(s.speed??50)+' km/h',w/2-26,y+1.8,3.5,col.status,'left')
 wheelIcon(c,w/2-4,y+1.7,1.8,sc,you);text(c,hand?'Hands on wheel':you?'You are steering':'Car is steering',w/2-.6,y+1.8,3,sc,'left',600)
 c.restore()
}
function cabin(c,w){
 c.save()
 const paint=(x,y,x1,y1,...colors)=>{
  const g=c.createLinearGradient(x,y,x1,y1)
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
  return g
 }
 // Laminated glass edges, soft headliner and a small sloping pillar at
 // each side. All instruments remain outside the projected road scene.
 for(const d of [0,1]){
  c.save()
  if(d){c.translate(w,0);c.scale(-1,1)}
  c.beginPath();c.moveTo(0,0);c.lineTo(10,0)
  c.bezierCurveTo(8,3,7,17,-3,70);c.lineTo(0,70);c.closePath()
  c.strokeStyle='#14233240';c.lineWidth=1.5;c.stroke()
  c.strokeStyle='#2d4047';c.lineWidth=.4;c.stroke()
  c.fillStyle=paint(0,0,9,1.66,'#212e39','#374958','#111c25','#0a131d');c.fill()
  c.restore()
 }
 c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,7)
 c.bezierCurveTo(w-7,1.3,9,1.3,0,7);c.closePath()
 c.fillStyle=paint(0,0,0,5,'#0e1921','#17242e','#26333f');c.fill()
 c.lineWidth=.25;c.strokeStyle='#101e29';c.stroke()
 const rim=y=>{c.beginPath();c.moveTo(0,y);c.quadraticCurveTo(w/2,y-7.5,w,y)}
 rim(90);c.lineTo(w,100);c.lineTo(0,100);c.closePath()
 c.fillStyle=paint(0,86,0,100,'#526675','#1c2a35','#121d28','#0c131d');c.fill()
 rim(90.35);c.lineWidth=.17;c.strokeStyle='#bacfdb60';c.stroke()
 for(const d of [-1,1]){
  c.save();if(d>0){c.translate(w,0);c.scale(-1,1)}
  c.beginPath();c.moveTo(0,94.5);c.lineTo(12,93.6);c.quadraticCurveTo(19,93,26,99)
  c.strokeStyle='#050e15';c.lineWidth=1.35;c.stroke()
  c.strokeStyle='#8095a5';c.lineWidth=.22;c.stroke()
  c.restore()
 }
 c.lineCap='round'
 const arch=(radius,stroke,weight)=>{
  c.beginPath();c.ellipse(w/2,120,radius+8,radius,0,Math.PI*1.065,Math.PI*1.935)
  c.lineWidth=weight;c.strokeStyle=stroke;c.stroke()
 }
 arch(30,'#081219',4)
 arch(31.3,paint(0,88,0,100,'#374653','#151f27','#243540'),1.8)
 arch(31.76,'#b3c9d226',.17)
 c.setLineDash([.38,.36]);arch(30.53,'#69849348',.105)
 c.restore()
}
// The crowded look common in concept pictures, for a fair comparison.
function busy(c,w,s,fault,dist){
 if(fault==='off')return
 c.save();c.globalAlpha=fault==='washed'?.1:.85
 c.save();enter(c,w);for(let i=0;i<9;i++){const z=9+i*3.2,x=5.2-s.offset,q=(y,d)=>project({x,y,z:z+d},w);poly(c,[q(.35,0),q(.8,.9),q(1.25,0),q(1.25,1),q(.8,1.9),q(.35,1)],'#41e6b0c8')}
 for(const x of [-1.8,1.8])strip(c,w,straight(6,45).map(p=>[p[0]+x,p[1]]),.08,'#ff9f3f');c.restore()
 if(s.driver){c.translate(15,23);c.scale(.83,.79)}
 rr(c,14,13,37,36,1.5,'#0f6b5b99','#41e6b0',.3);text(c,'City Centre · 12 km',16,17.5,3,'#fff','left');['Right 850 m','Left 700 m','Left 560 m','Right 340 m'].forEach((q,i)=>text(c,q,16,24+i*6,2.7,'#e4fff7','left',500))
 if(s.driver){
  text(c,'2 new messages',81,12,3,'#fff')
  text(c,'21°C · NE',w-18,23,3,'#fff')
  text(c,'City Centre   ↱  850 m',w-20,29,3,col.guide)
  c.restore();return
 }
 rr(c,w-49,54,28,25,1.5,'#0f6b5b99','#41e6b0',.3);c.strokeStyle='#fff';c.lineWidth=1;c.beginPath();c.moveTo(w-39,77);c.bezierCurveTo(w-39,66,w-31,68,w-28,57);c.stroke()
 c.fillStyle='#fff';c.beginPath();c.arc(40,73,4.6,0,7);c.fill();c.strokeStyle='#d6362e';c.lineWidth=1;c.stroke();text(c,'50',40,73.2,3.8,'#111')
 text(c,'Song: Morning Drive',w/2,9,3,'#fff');text(c,'2 new messages',w/2,14,3,'#fff');text(c,'21°C · NE',w-34,16,3,'#fff')
 c.restore()
}
// The gallery already supplies the road, mirror and cockpit. Project the
// existing sketch cues once, using the same focal length and new horizon.
function driverProjection(c,w,s,u,size,fault,amount){
 if(fault==='off')return
 const shift=driverGlass.horizon-rise
 if(fault==='washed'){
  c.save();clipCabin(c,w)
  const g=c.createRadialGradient(w/2,25,0,w/2,25,78)
  g.addColorStop(0,'#fffbe8cb');g.addColorStop(1,'#fff6d800')
  c.fillStyle=g;c.fillRect(0,0,w,60);c.restore()
 }
 function draw(echo){
  c.save()
  if(echo<1)c.translate(1.3,-1.7)
  c.save();clipCabin(c,w);c.translate(0,shift)
  ar(c,w,s,size,fault,u*30,echo)
  if(size!=='full'){
   const b=clipBox(w,size)
   c.setLineDash([1.2,1]);rr(c,b.x,b.y,b.w,b.h,.6,null,'#ffffffcc',.3);c.setLineDash([])
  }
  if(s.film)filmPanel(c,w,u)
  if(amount==='busy')busy(c,w,s,fault)
  c.restore()
  // Only this explicitly speculative overlay may appear on the pillar.
  if(s.pillar&&s.outcome!=='outside'&&fault!=='missed'){
   c.save();c.translate(0,shift);enter(c,w)
   c.globalAlpha=(fault==='washed'?.1:.8)*echo
   person(c,w,{...s.hazard,x:s.hazard.x+(fault==='shifted'?3:0)},u*30,[col.caution,col.caution,col.caution]);c.restore()
  }
  c.globalAlpha=(fault==='washed'?.1:.96)*echo
  if(s.main){
   const {text:words,level}=s.main,urgent=level==='act'
   const label=words+(s.steer==='handover'?' · '+s.seconds+' s':''),fs=urgent?4.4:4
   c.font='650 '+fs+'px system-ui, sans-serif'
   const W=c.measureText(label).width+7,x=s.stop?w/2-34:Math.min(w/2,w/2+driverGlass.mirrorShift-28-W/2)
   rr(c,x-W/2,6,W,7.8,3.9,urgent?'#ac2c25':'#112433ed',null)
   text(c,label,x,10,fs,urgent?'#fff':col[level])
   if(s.siren&&s.hazard.x<-9)text(c,'❮  ❮  ❮',19,20,6,col.act)
  }
  if(s.score!=null){
   rr(c,12,7,27,11,2,'#0c2236df')
   text(c,'Mock score',25.5,10,2.6,'#ffffff')
   text(c,String(s.score),25.5,15,4,s.score>50?col.car:col.caution)
  }
  c.restore()
 }
 if(fault==='double')draw(.48)
 draw(1)
}
export function render(canvas,id,u,size='full',fault='none',amount='needed',world=null){
 const s=view(id,u,size,fault,world?conceptAt(id,u):undefined),c=canvas.getContext('2d'),w=canvas.width/canvas.height*100
 canvas.dataset.cockpit=world?'driver':'sketch'
 canvas.dataset.roadView=world?'3d':'illustration'
 if(world){
  c.save();c.scale(canvas.height/100,canvas.height/100)
  c.drawImage(world,0,0,w,100)
  driverProjection(c,w,{...s,driver:true},u,size,fault,amount)
  c.restore()
  return s
 }
 const sky={...preset(s.period),fog:s.fog,glare:fault==='washed'?100:25}
 if(s.faded)sky.snow=85
 if(fault==='washed'&&s.period==='Day')Object.assign(sky,{altitude:9,azimuth:0,cloud:5})
 const dist=s.travel??u*5*(s.speed??50)/3.6
 let road=layers.get(canvas);if(!road){road=document.createElement('canvas');road.width=Math.round(canvas.width*zoom);road.height=Math.round(canvas.height*zoom);layers.set(canvas,road)}
 drawRoad(road,sky,u*5,dist,0,{offset:s.offset,heading:0})
 c.save();c.scale(canvas.height/100,canvas.height/100);c.clearRect(0,0,w,100)
 c.save();enter(c,w);c.drawImage(road,0,0,w,100)
 if(s.faded){for(const q of [-1.8,1.8])strip(c,w,Array.from({length:20},(_,i)=>[q,3.6+i*4]),.15,'#8f9ca3')}
 if(s.junction)junction(c,w,s.junction,s.offset)
 if(s.exit)exitRoad(c,w,s.exit)
 if(s.crossing)for(let x=-5;x<5.2;x+=1.05)poly(c,[G(x,s.crossing,w),G(x+.55,s.crossing,w),G(x+.55,s.crossing+3.4,w),G(x,s.crossing+3.4,w)],'#f1f4ef')
 if(s.bay)for(const d of [15,7.5]){const z=s.bay+d;if(z>4)car(c,w,{x:3.4-s.offset,z,w:1.8,h:1.45},d>8?'#7b8790':'#46627a')}
 if(s.lead)car(c,w,s.lead,'#8b6f5a')
 const o=s.hazard;if(o&&!s.hidden){c.globalAlpha=s.fog?.3:1;({car:()=>car(c,w,o,o.front?'#4e6f8f':'#7a8791'),person:()=>person(c,w,o,u*30),bike:()=>bike(c,w,o,u*30),works:()=>works(c,w,o),light:()=>lights(c,w,o),side:()=>sideCar(c,w,o),sign:()=>limitSign(c,w,o),bend:()=>{},amb:()=>siren(c,w,o,1,u)})[o.kind]();c.globalAlpha=1}
 if(s.bike)bike(c,w,s.bike,u*30)
 if(s.unmarked)person(c,w,s.unmarked,u*30+1)
 if(s.second)siren(c,w,s.second,-1,u)
 if(s.van)van(c,w,s.van)
 if(s.bend)thickFog(c,w)
 c.restore()
 if(fault==='washed'){const g=c.createRadialGradient(w/2,40,0,w/2,40,85);g.addColorStop(0,'#fffbe8e0');g.addColorStop(1,'#fff6d800');c.fillStyle=g;c.fillRect(0,0,w,100)}
 if(s.film&&fault!=='off')filmPanel(c,w,u)
 const echoes=f=>{if(fault!=='double')return;c.save();c.translate(1.3,-1.7);f();c.restore()} // light reflecting off both faces of the glass
 echoes(()=>ar(c,w,s,size,fault,dist,.5));ar(c,w,s,size,fault,dist);if(amount==='busy')busy(c,w,s,fault,dist)
 if(size!=='full'&&fault!=='off'){const b=clipBox(w,size);c.setLineDash([1.2,1]);rr(c,b.x,b.y,b.w,b.h,.6,null,'#ffffffcc',.3);c.setLineDash([])}
 cabin(c,w)
 if(s.pillar){c.fillStyle='#14202a';c.beginPath();c.moveTo(0,0);c.lineTo(23,0);c.quadraticCurveTo(17,45,11,89);c.lineTo(0,90);c.fill()
  if(['shown','misplaced','doubled'].includes(s.outcome)){c.save();enter(c,w);c.globalAlpha=.85;person(c,w,{...s.hazard,x:s.hazard.x+(fault==='shifted'?3:0)},u*30,[col.caution,col.caution,col.caution]);c.restore()}}
 echoes(()=>near(c,w,s,fault,.4));near(c,w,s,fault);c.restore();return s
}
export {toScreen,G,car,person,bike,rr,poly,siren,limitSign,wheelIcon,cabin,text,zoom,rise,strip,filmPanel,roadLimit,chevrons}
