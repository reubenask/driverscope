import {laneWidth,tyreSpan,wheelbase} from './lane-response.js';
import {distanceAt} from './environment-clock.js';
import {FPS} from './environment-study.js';
import {drawSedan} from './aerial-sedan.js';
import {speedLabel} from './orbit-stop.js';

// Fixed, road-relative plan view. Never reconstruct lane position from steering,
// rendered pixels or previous animation frames. Both camera and export use metres.
const half=laneWidth/2;
let grain;
function asphalt(){
 const tile=document.createElement('canvas');
 tile.width=tile.height=384;
 const c=tile.getContext('2d'),img=c.createImageData(384,384);
 let n=81;
 for(let i=0;i<img.data.length;i+=4){
  n=Math.imul(n,1664525)+1013904223|0;
  const g=(n>>>24)*.27;
  img.data[i]=28+g;img.data[i+1]=39+g;img.data[i+2]=48+g;img.data[i+3]=255;
 }
 c.putImageData(img,0,0);
 return tile;
}
function road(c,d,w,h,p,sky,modeled){
 const night=Math.max(0,Math.min(1,(18-(sky?.altitude??32))/50));
 const wet=(sky?.rain||0)/100,snow=(sky?.snow||0)/100;
 const strip=(x,width,col)=>{c.fillStyle=col;c.fillRect(x,-h,width,2*h)};
 const band=(x,r,col)=>{
  const g=c.createLinearGradient(x-r,0,x+r,0);
  g.addColorStop(0,'transparent');g.addColorStop(.5,col);g.addColorStop(1,'transparent');
  strip(x-r,2*r,g);
 };
 strip(-w,2*w,'#495763');
 grain??=asphalt();
 c.save();
 const k=3.84/384;
 c.translate(0,d%7.68);c.scale(k,k*2);
 c.globalAlpha=.34;
 c.fillStyle=c.createPattern(grain,'repeat');
 c.fillRect(-w/k,(-h-8)/(2*k),2*w/k,(h+8)/k);c.restore();
 for(const x of [-laneWidth,0,laneWidth]){
  band(x,1.6,'#aabbc61c');
  for(const s of [-1,1])band(x+s*.81,.38,'rgba(9,24,34,'+(.105+wet*.13)+')');
 }
 for(const sign of [-1,1]){
  c.save();c.scale(sign,1);
  // Narrow paved shoulder, steel barrier and a muted verge beyond it.
  strip(5.4,.61,'#12233350');strip(6,Math.max(0,w-6),'#496454');
  band(6.11,.48,'#0b1c2ac9');
  strip(6,.12,'#707e83');strip(6.01,.045,'#c7cfd0');
  for(let x=6.4;x<w;x+=.72)strip(x,.37,'#a4ba7810');
  for(let y=d%3-3*Math.ceil(h/3)-3;y<h;y+=3){
   c.fillStyle='#21313d';c.fillRect(6,y,.19,.09);
   c.fillStyle='#d5dad9';c.fillRect(5.99,y,.12,.038);
  }
  strip(5.34,.12,'#e1e3dc');
  if(modeled){
   strip(half-.062,.124,'#eeeede');
   strip(half-.048,.092,'#fffef2');
   // Raised reflectors and broad broken shoulder bars provide travel cues
   // while the two measured paint centres remain continuously visible.
   for(let y=d%4-4*Math.ceil(h/4)-4;y<h;y+=4){
    c.fillStyle='#1f2c3b';c.fillRect(half+.13,y,.085,.15);
    c.fillStyle='#dfe6d9bb';c.fillRect(half+.124,y,.08,.105);
    c.fillStyle='#c0cbc7a8';c.fillRect(5.57,y,.1,.76);
   }
  }
  c.restore();
 }
 if(wet)strip(-w,2*w,'rgba(18,38,61,'+(wet*.35)+')');
 if(snow)strip(-w,2*w,'rgba(227,240,249,'+(snow*.32)+')');
 if(night)strip(-w,2*w,'rgba(3,14,34,'+(night*.74)+')');
 const vignette=c.createRadialGradient(0,0,1.1,0,0,Math.max(4,w));
 vignette.addColorStop(0,'#06132200');vignette.addColorStop(1,'#05132455');
 strip(-w,2*w,vignette);
 if(modeled){
  c.strokeStyle='#e2f6ff66';c.lineWidth=Math.max(.012,1/p);
  c.beginPath();c.setLineDash([.1,.13]);
  c.moveTo(0,-h);c.lineTo(0,h);c.stroke();c.setLineDash([]);
 }
 return night;
}
// The leading or trailing axle can be closest. Project both outer tyre
// edges so the shorter dimension agrees with tyre_clearance_m in This run.
export function tyreGaps({offset,heading}){
 const sin=Math.sin(heading),cos=Math.cos(heading);
 return [-1,1].map(side=>{
  const x=side*tyreSpan/2,z=(side*sin>=0?1:-1)*wheelbase/2;
  const edge=offset+x*cos+z*sin;
  return {side,edge,gap:half-side*edge};
 });
}
function label(c,txt,x,y,size,color,fill='#112431ec'){
 c.font='580 '+size+'px Roboto, sans-serif';
 c.textAlign='center';c.textBaseline='middle';
 const w=c.measureText(txt).width+size*1.65,h=size*2.15;
 c.fillStyle=fill;c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,size*.67);c.fill();
 c.strokeStyle='#d6f1ff42';c.lineWidth=1;c.stroke();
 c.fillStyle=color;c.fillText(txt,x,y+.5);
}
function measure(c,l,p,space,size){
 const gaps=tyreGaps(l);
 const compact=space-half*p<112;
 const yLabel=compact? -2.94*p:0;
 const stroke=(x,y,x2,y2,col,width=1.5)=>{
  c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke();
 };
 for(const {side,edge,gap} of gaps){
  const active=l.assisted&&l.signal&&side*l.offset>0;
  const color=active?'#ffcd70':l.assisted?'#75f4e3':'#f4faff';
  const end=side*half*p,tyre=edge*p;
  // Keep the bracket at the outermost extent. Blend the projected guides
  // between axles near zero heading to avoid a dot jumping half a car.
  const baseline=-2.57*p;
  const tick=Math.max(3,Math.min(7,p*.06));
  const sin=Math.sin(l.heading),cos=Math.cos(l.heading);
  const front=(side*tyreSpan/2*sin-wheelbase/2*cos)*p;
  const rear=(side*tyreSpan/2*sin+wheelbase/2*cos)*p;
  const weight=Math.min(1,Math.max(0,.5+side*sin*180));
  c.setLineDash([3,3]);
  for(const [a,b,alpha] of [[baseline,front,1],[front,rear,1-weight]]){
   c.globalAlpha=alpha;
   stroke(tyre,a,tyre,b,'#1d3345aa',2.4);
   stroke(tyre,a,tyre,b,color,1);
  }
  c.globalAlpha=1;c.setLineDash([]);
  for(const [col,width] of [['#0c2135aa',3.6],[color,1.6]]){
   stroke(end,baseline,tyre,baseline,col,width);
   for(const x of [end,tyre])stroke(x,baseline-tick,x,baseline+tick,col,width);
  }
  for(const [y,alpha] of [[front,weight],[rear,1-weight]]){
   c.globalAlpha=alpha;c.fillStyle=color;c.beginPath();c.arc(tyre,y,tick*.68,0,Math.PI*2);c.fill();
   c.strokeStyle='#172f41';c.lineWidth=1;c.stroke();
  }
  c.globalAlpha=1;
  const text=Math.abs(gap).toFixed(2)+' m'+(gap<0?' over':'');
  if(!compact)stroke(end+side*tick,baseline,end+side*16,baseline,color,1);
  label(c,text,compact?side*1.37*p:end+side*(gap<0?64:53),compact?yLabel:baseline,size,color);
 }
}
export function drawAerial(canvas,state,sky,output,liveScale){
 const layout=output?null:document.getElementById('viewer');
 const width=output?.width||canvas.clientWidth,height=output?.height||canvas.clientHeight;
 const scale=output?.scale||liveScale;
 const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const c=canvas.getContext('2d');
 c.setTransform(scale,0,0,scale,0,0);
 const lane=state.lane?.modeled?state.lane:null;
 const pose=lane??{offset:0,heading:0};
 if(!output){
  Object.assign(canvas.dataset,{mode:state.mode||'Replay',time:state.t,clearance:lane?.clearance??'',
   offset:lane?.offset??'',heading:lane?.heading??''});
 }
 const distance=state.distance??distanceAt(state.t*FPS);
 const focus=!output&&document.body.classList.contains('phone-focus');
 const wide=output?.width||layout.clientWidth;
 const top=output?0:Math.max(layout.offsetTop,focus?62:height>440?68:42);
 const bottom=output?height:Math.min(height,layout.offsetTop+layout.clientHeight);
 const room=Math.max(60,bottom-top);
 const small=room<355,size=small||wide<540?11:Math.min(16,Math.max(13,wide/94));
 const cx=(layout?.offsetLeft||0)+wide/2;
 const pad=small?5:12,legend=small?0:size*2.5+pad;
 const available=room-legend-pad;
 const p=Math.max(6,Math.min(wide/5.15,available/6.55));
 const cy=top+pad+available*.54;
 const span=Math.max(cx,width-cx)/p+1;
 c.save();c.translate(cx,cy);c.scale(p,p);
 const darkness=road(c,distance,span,height/p+1,p,sky,!!lane);
 c.translate(pose.offset,0);c.rotate(pose.heading);
 if(darkness||sky?.lamps){
  for(const x of [-.63,.63]){
   const g=c.createRadialGradient(x,-2.36,.1,x,-2.86,1.78);
   g.addColorStop(0,'#efffff99');g.addColorStop(1,'#eaffff00');
   c.fillStyle=g;c.fillRect(x-2,-4.75,4,2.4);
  }
 }
 drawSedan(c,state,darkness);
 c.restore();
 if(sky?.fog){c.fillStyle='rgba(221,233,238,'+sky.fog*.0027+')';c.fillRect(0,0,width,height)}
 if(lane){
  c.save();c.translate(cx,cy);measure(c,lane,p,wide/2,size);c.restore();
 }
 const centered=Math.abs(pose.offset)<.005;
 const pos=centered?'Centered':'Offset '+Math.abs(pose.offset).toFixed(2)+' m '+(pose.offset>0?'right':'left');
 const trim=(Math.abs(lane?.trim??0)*180/Math.PI).toFixed(1);
 const assist=lane?.assisted&&wide>=360?'    ·    '+(+trim?'Assist '+trim+'° '+(lane.trim>0?'right':'left'):'Assist ready'):'';
 const status=lane?pos+assist+'    ·    '+speedLabel(state)+' km/h':state.replay?'CSV · No lane position':'Lane position unavailable';
 if(!small||!lane)label(c,status,cx,bottom-size*1.2-pad,size,'#edfaff');
}
