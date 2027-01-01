import {studyWorld} from './ar-study-world.js'
import {drawConcept} from './ar-concept-cues.js'
import {driverGlass,clipCabin} from './ar-cockpit-layout.js'
// The quiet line: one line that stands for the whole space around the car.
// Its middle is ahead, and its two ends are behind. It rises under whatever matters.
import {drawRoad} from './environment-road.js'
import {preset} from './environment-study.js'
import {G,car,bike,person,rr,poly,limitSign,wheelIcon,cabin,text,zoom,rise} from './ar-draw.js'
import {lineY,presentation,width} from './ar-presentation.js'
export {lineX,onGlass} from './ar-presentation.js'
const ink=['#eefaff','#eefaff','#ffc247','#ff5a52'],layers=new WeakMap()
function icon(c,kind,x,y,color,s=1){
 c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=c.fillStyle=color;c.lineWidth=.42;c.lineCap='round';c.lineJoin='round';const L=(...p)=>{c.beginPath();p.forEach((q,i)=>i?c.lineTo(...q):c.moveTo(...q));c.stroke()},O=(x,y,r,f)=>{c.beginPath();c.arc(x,y,r,0,7);f?c.fill():c.stroke()}
 if(kind==='dog'||kind==='deer'){
  L([-2,-.92],[-1.42,-.33],[.92,-.33],[1.22,-1.47],[2,-1.06],[1.54,-.58],[1.1,-.58],[.72,.5],[-1,.5],[-1.42,-.33])
  L([-.97,.51],[-1.6,1.58]);L([.65,.5],[1.04,1.58])
  if(kind==='deer')L([1.2,-1.42],[.55,-1.98],[.57,-2.36])
 }
 if(kind==='person'){O(0,-1.7,.55,1);L([0,-.9],[0,.4],[-.7,1.8]);L([0,.4],[.7,1.8]);L([-.9,.1],[0,-.6],[.9,.1])}
 if(kind==='bike'||kind==='moto'){const f=kind==='moto';O(-1.5,.9,.85,f);O(1.5,.9,.85,f);L([-1.5,.9],[-.3,-.4],[1,-.4],[1.5,.9]);L([-.3,-.4],[.2,.9],[1,-.4]);L([.9,-1],[1.5,-1]);if(f)rr(c,-.8,-.7,1.7,.8,.3,color)}
 if(kind==='van'||kind==='queue'){rr(c,-1.7,-1.6,3.4,3.1,.4,color);rr(c,-1,-1.1,2,.75,.1,"#122b39")}
 if(kind==='barrier'||kind==='debris'){L([-2,1.4],[0,-1.9],[2,1.4],[-2,1.4]);L([0,-.6],[0,.2]);O(0,.84,.13,1)}
 if(kind==='car'){rr(c,-1.9,-.3,3.8,1.5,.4,color);L([-1.2,-.4],[-.8,-1.3],[.8,-1.3],[1.2,-.4])}
 if(kind==='siren'){L([0,-1.4],[0,1.4]);L([-1.4,0],[1.4,0]);O(0,0,2)}
 if(kind==='limit')O(0,0,1.5)
 if(kind==='signal'){rr(c,-1,-2,2,4,.35,'#182b39',color,.28);for(const y of [-1.15,0,1.15])O(0,y,.39,1)}
 c.restore()
}
function moto(c,w,o){
 const p=G(o.x,o.z,w)
 c.save();c.translate(p.x,p.y);c.scale(p.k,p.k)
 const oval=(x,y,rx,ry,col)=>{
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill()
 }
 oval(0,0,.45,.08,'#0b151d55')
 rr(c,-.105,-.62,.21,.62,.086,'#11191f')
 rr(c,-.054,-.51,.108,.45,.055,'#253541')
 for(const d of [-1,1]){
  c.save();c.scale(d,1)
  rr(c,.16,-1.05,.113,.72,.055,'#253644')
  rr(c,.14,-.38,.165,.08,.04,'#11191f')
  rr(c,.215,-.58,.11,.24,.055,'#8294a0')
  oval(.27,-.357,.049,.043,'#0b151d')
  rr(c,.22,-1.4,.15,.46,.075,'#233243')
  rr(c,.23,-1.32,.128,.045,.02,'#dfedef')
  rr(c,.32,-1.38,.11,.074,.035,'#20313d')
  c.restore()
 }
 rr(c,-.26,-1.49,.52,.62,.165,gradient(c,-1.49,-.87,'#475f70','#283e52','#112636'))
 rr(c,-.23,-1.39,.46,.047,.021,'#a8bdc2')
 rr(c,-.166,-1.27,.332,.3,.071,'#203040')
 rr(c,-.244,-.97,.488,.31,.114,'#285675')
 rr(c,-.228,-.887,.456,.15,.059,'#152637')
 rr(c,-.155,-.856,.31,.073,.035,'#ff553f')
 rr(c,-.113,-.706,.226,.103,.015,'#f4f4e3')
 oval(0,-1.62,.17,.176,gradient(c,-1.8,-1.456,'#fffefa','#d1dce4','#80909e'))
 rr(c,-.158,-1.619,.316,.113,.045,'#c7dbe0')
 rr(c,-.121,-1.571,.242,.043,.018,'#263444')
 c.restore()
}
function ambulance(c,w,o,clock){
 const p=G(o.x,o.z,w)
 c.save();c.translate(p.x,p.y);c.scale(p.k,p.k)
 c.fillStyle='#0b151d55';c.beginPath();c.ellipse(0,0,1.15,.135,0,0,7);c.fill()
 rr(c,-1,-2.53,2,2.24,.13,'#eaeeee','#bcc8cd',.02)
 rr(c,-.98,-1.16,1.96,.28,0,'#cf392c')
 rr(c,-1,-.43,2,.19,.045,'#26343f')
 rr(c,-.225,-.647,.45,.13,.025,'#fbf5d2','#34414a',.017)
 rr(c,-.012,-2.33,.024,1.6,0,'#89969c')
 for(const d of [-1,1]){
  c.save();c.scale(d,1)
  rr(c,.56,-.31,.34,.31,.05,'#11181d')
  rr(c,.094,-2.23,.709,.81,.072,'#263c4b')
  rr(c,.111,-2.196,.674,.25,.06,'#39586b')
  rr(c,.326,-2.127,.245,.6,.01,'#f5f6f2')
  rr(c,.147,-1.951,.6,.245,.01,'#f5f6f2')
  rr(c,.395,-2.675,.505,.151,.044,Math.floor(clock*5)%2===(d>0?1:0)?'#82c9ff':'#2457b8')
  rr(c,.789,-.862,.147,.366,.04,'#9b251e')
  rr(c,.793,-.743,.14,.08,.016,'#f9d5a4')
  c.restore()
 }
 c.restore()
}
function gradient(c,y0,y1,...colors){
 const g=c.createLinearGradient(0,y0,0,y1)
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
 return g
}
// A small deterministic sample of road wear in metres. Only the camera
// advances, so this also rests at a stop and reproduces on a reverse seek.
function fleck(n){
 n=Math.imul(n^(n>>>16),0x45d9f3b)
 return ((n^(n>>>16))>>>0)/4294967296
}
function surface(c,w,d){
 const mid=w*.5,road=(x,z)=>G(x,z,w)
 c.save()
 // Haze in the valley with a slightly cooler upper glass tint.
 c.fillStyle=gradient(c,25,58,'#11354b6e','#4d889512','#f9f4dc40')
 c.fillRect(0,20,w,37)
 c.beginPath();c.moveTo(mid,57);c.lineTo(mid+203,100);c.lineTo(mid-203,100);c.closePath();c.clip()
 c.fillStyle=gradient(c,57,84,'#2235420d','#1125355e','#26394724')
 c.fillRect(0,57,w,43)
 for(const dir of [-1,1]){
  // Keep the side bands outside the white edge.
  const a=dir*5.34,b=dir*6.96
  poly(c,[road(a,2),road(a,300),road(b,300),road(b,2)],'#13283d30')
  for(const x of [1.71,1.89,5.12]){
   poly(c,[road(dir*x,2),road(dir*x,60),road(dir*(x+.021),60),road(dir*(x+.021),2)],'#0e172522')
  }
 }
 for(const lane of [-3.6,0,3.6])for(const side of [-.79,.79]){
  const x=lane+side
  for(const [r,tone] of [[.28,'#182c3708'],[.17,'#16252c07']]){
   poly(c,[road(x-r,2),road(x-r,80),road(x+r,80),road(x+r,2)],tone)
  }
 }
 const first=Math.floor(d)
 for(let n=first+4;n<=first+33;n++){
  const z=n-d,fade=Math.max(0,Math.min(1,(33-z)*.12))
  c.globalAlpha=fade
  for(let i=0;i<14;i++){
   const ix=(n*31+i)*2171,dx=fleck(ix*71)*12-6,depth=z+fleck(ix*19)
   const start=road(dx,depth),end=road(dx+.012,depth+.19+fleck(ix)*.38)
   c.strokeStyle=i%3?'#1e2d3811':'#f3f5ef15'
   c.lineWidth=.024*start.k;c.beginPath();c.moveTo(start.x,start.y);c.lineTo(end.x,end.y);c.stroke()
  }
  if(n%17===0){
   const a=road(-5.3,z),b=road(5.3,z+.22)
   c.lineWidth=a.k*.017;c.strokeStyle='#23343e22'
   c.beginPath();c.moveTo(a.x,a.y);c.lineTo(mid,a.y+.07);c.lineTo(b.x,b.y);c.stroke()
  }
 }
 c.restore()
 // The guardrail and lamp posts cast soft bands toward the far lane.
 for(const dir of [-1,1]){
  for(let z=70-(d%5);z>2;z-=5){
   const a=road(dir*5.33,z),b=road(dir*5.53,z)
   poly(c,[a,b,road(dir*5.53,z+.57),road(dir*5.33,z+.57)],'#dce7dc83')
  }
 }
}
function contact(c,w,o){
 const p=G(o.x,o.z,w)
 c.save();c.translate(p.x,p.y);c.rotate(-.083)
 c.scale(p.k*(o.w+.52),p.k*(o.w+.45)*.15)
 const g=c.createRadialGradient(.1,0,0,.1,0,.87)
 g.addColorStop(0,'#0b172380');g.addColorStop(.4,'#1027334b');g.addColorStop(1,'#0e203000')
 c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
}
function mirror(c,w,list,clock,d){
 const x=w/2-24,y=5,W=48,H=12,cx=w/2,hz=y+5
 rr(c,cx-1.6,1,3.2,5,.4,'#101923')
 rr(c,x-1,y-.94,W+2,H+2.25,3,gradient(c,4,19,'#384751','#0b151c','#101922'),'#0b131b',.26)
 c.save();c.beginPath();c.roundRect(x,y,W,H,2.2);c.clip()
 c.fillStyle=gradient(c,y,hz,'#94aec4','#e4edea');c.fillRect(x,y,W,H)
 for(let i=0;i<2;i++){
  c.beginPath();c.moveTo(x,hz+1)
  for(let j=0;j<=96;j++){
   const u=j/96-.5
   c.lineTo(x+W*(u+.5),hz-Math.abs(u)*(4.7-i*2)*(1+Math.sin(j*.24)*.16)-.36*fleck(j*900))
  }
  c.lineTo(x+W,hz+1);c.fillStyle=i?'#3f665f':'#72908c';c.fill()
 }
 c.fillStyle='#567664';c.fillRect(x,hz,W,H)
 const verge=gradient(c,hz,17,'#adb9bc','#6a7d85','#485d68')
 poly(c,[{x:cx-.4,y:hz},{x:cx+.4,y:hz},{x:cx+35,y:y+H+2},{x:cx-35,y:y+H+2}],verge)
 for(const dir of [-1,1]){
  poly(c,[{x:cx,y:hz},{x:cx+dir*27,y:hz+7},{x:cx+dir*25,y:hz+7}],'#dae2d9')
  for(let z=d%10+2;z<80;z+=10){
   const pt=(a,b)=>({x:cx+dir*a*48/b,y:hz+65/b})
   poly(c,[pt(1.72,z),pt(1.88,z),pt(1.88,z+3.5),pt(1.72,z+3.5)],'#f1f3ec')
  }
 }
 for(const o of list.filter(o=>o.road&&o.z<-3).sort((a,b)=>a.z-b.z)){
  const d=-o.z,k=78/(d+5),X=cx+o.x*k*.62,B=hz+Math.min(8.2,k*1.15)
  if(o.icon==='siren'){rr(c,X-1*k*.6,B-2.3*k*.6,2*k*.6,2.2*k*.6,.2,'#f5f6f2');rr(c,X-.8*k*.6,B-1.9*k*.6,1.6*k*.6,.7*k*.6,.1,'#20333f');rr(c,X-1*k*.6,B-.9*k*.6,2*k*.6,.25*k*.6,0,'#d6362e');for(const s of [0,1])rr(c,X+(s?.1:-.8)*k*.6,B-2.6*k*.6,.7*k*.6,.32*k*.6,.1,Math.floor(clock*5)%2===s?'#7fc0ff':'#2457b8')}
  else{rr(c,X-.12*k*.6,B-.6*k*.6,.24*k*.6,.6*k*.6,.1,'#11191f');rr(c,X-.35*k*.6,B-1.35*k*.6,.7*k*.6,.85*k*.6,.15*k*.6,o.icon==='moto'?'#2c3740':'#d8a21b');c.fillStyle='#e9eef0';c.beginPath();c.arc(X,B-1.6*k*.6,.24*k*.6,0,7);c.fill();if(o.icon==='moto'){c.fillStyle='#fffbe0';c.beginPath();c.arc(X,B-.75*k*.6,.2*k*.6,0,7);c.fill()}}
 }
 c.fillStyle=gradient(c,y,y+H,'#11253849','#cce8f505','#091e292a')
 c.fillRect(x,y,W,H)
 c.restore()
 rr(c,x,y,W,H,2.2,null,'#ffffff3b',.16)
}
function mark(c,o,color,Y){
 const {x,y,radius:r,fixed}=o.marker??o.stripe
 if(o.stripe){
  rr(c,x-3.2,y-.5,6.4,1,.5,color,'#0e202f',.24)
  return
 }
 if(fixed){
  rr(c,x-3.35,y-3.35,6.7,6.7,1.8,'#0e202fe6',color,.35)
  icon(c,o.icon,x,y,color,1.15)
  if(o.decision?.source==='external'){
   const badge=o.decision.fusion==='uncertain'?'?':'R'
   rr(c,x+.35,y-3.35,3,3,1.25,color)
   text(c,badge,x+1.84,y-1.88,2.35,'#0e202f','center',750)
  }
  return
 }
 const h=Math.max(.56,r*.23)
 c.beginPath();c.ellipse(x,y,r,h,0,0,7)
 c.strokeStyle='#13212f70';c.lineWidth=.94;c.stroke()
 c.strokeStyle=color;c.lineWidth=.53;c.stroke()
 const top=y+h
 if(top<Y-1){
  const g=c.createLinearGradient(0,top,0,Y);g.addColorStop(0,color);g.addColorStop(1,color+'40')
  c.strokeStyle=g;c.lineWidth=.32;c.beginPath();c.moveTo(x,top);c.lineTo(x,Y);c.stroke()
 }
}
function caption(c,w,o,primary,driver){
 // A stable sky-level caption leaves space for the ground contact cue
 // and the traveller's silhouette to move without a label jumping across it.
 const size=primary?4.1:3.1,weight=primary?650:600,h=primary?7.4:5.7
 const urgent=o.cueLevel===3,color=ink[o.cueLevel]
 c.font=weight+' '+size+'px system-ui, sans-serif'
 const W=c.measureText(o.cueText).width+6
 const track=o.id==='overhead'?w/2-35:primary?w/2:o.marker.fixed?w/2+(o.marker.x-w/2)*5:o.marker.x
 const right=driver&&o.captionY<21?w/2+driverGlass.mirrorShift-27:w-8
 const x=Math.min(right-W/2,Math.max(8+W/2,track))
 const y=o.captionY
 rr(c,x-W/2,y-h/2,W,h,h/2,urgent?'#ac2c25':'#112433ed',primary?null:color,.28)
 text(c,o.cueText,x,y+.05,size,urgent?'#fff':color,'center',weight)
}
function quietLine(c,w,s,style,Y){
 const swell=s.told.map(o=>{const main=style!=='line'&&s.main?.id===o.id,far=o.lineDistance;return {x:o.lineX,h:(main?4.4:style==='line'&&o.cueLevel>1?3.4:1.5)*Math.max(.55,1-far/90),wide:main?6:4,color:style==='quiet'&&!main?ink[1]:ink[o.cueLevel],o,main}})
 const at=x=>swell.reduce((q,b)=>q+b.h*Math.exp(-(((x-b.x)/b.wide)**2)),0),x0=8,x1=w-8
 const g=c.createLinearGradient(x0,0,x1,0);const base=a=>'rgba(238,250,255,'+a+')';g.addColorStop(0,base(0));g.addColorStop(.06,base(.75));g.addColorStop(.94,base(.75));g.addColorStop(1,base(0))
 c.beginPath();for(let x=x0;x<=x1;x+=.5)c.lineTo(x,Y-at(x)-.18);for(let x=x1;x>=x0;x-=.5)c.lineTo(x,Y+.18);c.closePath();c.fillStyle=g;c.save();c.globalAlpha*=.9;c.fill();c.restore()
 for(const b of swell.filter(b=>b.color!==ink[1])){const q=c.createRadialGradient(b.x,Y,0,b.x,Y,b.wide*1.9);q.addColorStop(0,b.color);q.addColorStop(.55,b.color+'dd');q.addColorStop(1,b.color+'00');c.beginPath();for(let x=b.x-b.wide*1.9;x<=b.x+b.wide*1.9;x+=.4)c.lineTo(x,Y-at(x)-.25);for(let x=b.x+b.wide*1.9;x>=b.x-b.wide*1.9;x-=.4)c.lineTo(x,Y+.25);c.closePath();c.fillStyle=q;c.fill()}
 // Small pictures say what each rise is. They step aside when two would touch.
 const placed=[];for(const b of [...swell].sort((a,b)=>b.main-a.main)){let x=b.x;while(placed.some(q=>Math.abs(q-x)<6.5))x+=x<w/2?-3.2:3.2;placed.push(x);icon(c,b.o.icon,x,Y+4,b.color,b.main?1.15:.9)}
}
export function drawDrive(canvas,t,setup,steps){
 return drawDriveFrame(canvas,setup,presentation(t,setup,steps))
}

// A transition run supplies its own authority and fallback speed, while
// keeping the same road, dashboard, driver rig and hazard graphics.
export function drawDriveFrame(canvas,setup,s){
 const c=canvas.getContext('2d'),w=width,clock=s.sceneTime
 const world=setup.scene&&(s.section?studyWorld({...s,t:s.roadTime,distance:s.roadDistance},s.section.scene):studyWorld(s,setup.scene))
 const driver=s.driverView,Y=driver?driverGlass.line:lineY
 canvas.dataset.cockpit=driver&&world?'driver':'road'
 canvas.dataset.roadView=world?'3d':setup.scene?'unavailable':'classic'
 c.save();c.scale(canvas.width/w,canvas.height/100);c.clearRect(0,0,w,100)
 if(setup.scene&&!world){
  // Do not silently substitute an illustration for an unavailable stimulus.
  c.fillStyle='#132533';c.fillRect(0,0,w,100)
  text(c,'3D view unavailable',w/2,50,5,'#fff','center',600)
  c.restore();return s
 }
 if(world){
  c.drawImage(world,0,0,w,100)
  // Soft transmission loss and a graduated tint at the upper edge of the glass.
  const glass=c.createLinearGradient(0,0,0,driver?61:88)
  glass.addColorStop(0,'#1c374ebb');glass.addColorStop(.22,'#1c394b38')
  glass.addColorStop(.62,'#61819721');glass.addColorStop(1,driver?'#21394900':'#21394942')
  c.fillStyle=glass;c.fillRect(0,0,w,driver?61:88)
  if(!driver){
  const shade=c.createLinearGradient(0,68,0,86)
  shade.addColorStop(0,'#0c182200');shade.addColorStop(1,'#0816248c')
  c.fillStyle=shade;c.fillRect(0,68,w,32)
  cabin(c,w)
  }
 }else{
  let road=layers.get(canvas);if(!road){road=document.createElement('canvas');road.width=Math.round(canvas.width*zoom);road.height=Math.round(canvas.height*zoom);layers.set(canvas,road)}
  drawRoad(road,{...preset('Day'),fog:0,glare:25},clock,s.distance,0,{offset:0,heading:0})
  c.save();c.translate(w/2,rise);c.scale(zoom,zoom);c.translate(-w/2,-57);c.drawImage(road,0,0,w,100)
  surface(c,w,s.distance)
  for(const o of s.list.filter(o=>o.road&&o.z>3.2).sort((a,b)=>b.z-a.z)){
   contact(c,w,o)
   if(o.icon==='car')car(c,w,o,'#5f7f93');if(o.icon==='limit')limitSign(c,w,{...o,y0:1.7});if(o.icon==='bike')bike(c,w,o,clock*7);if(o.icon==='person')person(c,w,{...o,name:o.flip?'Person crossing from the left':''},o.walked*6);if(o.icon==='moto')moto(c,w,o)
   if(o.icon==='siren')ambulance(c,w,o,clock)
  }
  c.restore()
  {c.save();const shade=c.createLinearGradient(0,62,0,86);shade.addColorStop(0,'#0b1c2900');shade.addColorStop(.6,'#0b1c2966');shade.addColorStop(1,'#0b1c2980');c.beginPath();c.rect(0,62,w,38);c.clip();c.fillStyle=shade;c.fillRect(0,62,w,38);c.restore()}
  cabin(c,w);mirror(c,w,s.list,clock,s.distance)
 }
 if(setup.style!=='none'){
  c.save()
  const screen=s.policy?.cockpit??'original'
  if(s.policy&&s.policy.background!=='normal'){
   c.fillStyle=s.policy.background==='bright'?'#fffbdf47':'#00112055'
   c.fillRect(0,0,w,driver?61:88)
  }
  if(screen==='band')rr(c,5,driver?driverGlass.band-6:69,w-10,12,2,'#081d2cd9','#c1d7e42c',.3)
  c.globalAlpha=s.contrast
  if(s.main?.illustration)drawConcept(c,w,s.main.illustration,driver)
  for(const o of s.told){
   if(!o.marker&&!o.stripe)continue
   c.save()
   if(driver&&(screen==='spatial'||!(o.marker??o.stripe).fixed))clipCabin(c,w)
   const b=s.markerField
   if(b){c.beginPath();c.rect(b.x,b.y,b.w,b.h);c.clip()}
   mark(c,o,ink[o.cueLevel],Y)
   if((o.marker??o.stripe).echo){
    c.globalAlpha*=.5;c.translate(1.7,-1);mark(c,o,ink[o.cueLevel],Y)
   }
   c.restore()
  }
  if(screen==='original')quietLine(c,w,s,setup.style,Y)
  for(const o of s.told)if(o.cueText)caption(c,w,o,setup.style==='quiet',driver)
  c.restore()
 }
 if(!driver)dashboard(c,w,s)
 else if(s.authority.message)assistMessage(c,w/2,s.authority.message)
 c.restore();return s
}

function dashboard(c,w,s){
 const {steering,pedals,message}=s.authority,mid=w/2
 const axis=(x,title,value)=>{
  text(c,title,x,91.2,2.7,'#bcd4e0','center',550)
  text(c,value,x,96.1,4,value==='System'?'#86e7d6':'#f5faff','center',600)
 }
 axis(mid-46,'STEERING',steering);axis(mid+46,'PEDALS',pedals)
 wheelIcon(c,mid-60,94,2.45,'#d7e5ef',false)
 c.save();c.translate(mid+60,94);c.rotate(-.2)
 rr(c,-1.55,-2.35,3.1,4.7,.65,null,'#d7e5ef',.4)
 for(const y of [-1.25,0,1.25])rr(c,-.9,y-.13,1.8,.26,.1,'#d7e5ef')
 c.restore()
 text(c,String(s.speed),mid-5,94.5,7.6,'#eefaff','center',500)
 text(c,'km/h',mid+4.8,95.65,2.85,'#b9ccdb','center',500)
 c.fillStyle='#fff';c.beginPath();c.arc(mid+15,94,3.4,0,7);c.fill()
 c.strokeStyle='#d6362e';c.lineWidth=.86;c.stroke()
 text(c,String(s.limit),mid+15,94.1,3.5,'#111','center',650)
 assistMessage(c,mid,message)
}
function assistMessage(c,mid,message){
 if(message){
  c.font='600 3.35px system-ui, sans-serif'
  const W=c.measureText(message).width+6
  rr(c,mid-W/2,82.8,W,5.8,1.45,'#152633f2','#f8c963',.24)
  text(c,message,mid,85.8,3.35,'#ffd57b','center',600)
 }
}
