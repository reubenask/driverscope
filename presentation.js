import {handOff,gripName} from './grip.js';
import {visibleTracking} from './overlay.js';
// Still and video exports share a clean 16:9 layout independent of the live window.
// Each layer draws at three physical pixels per layout unit, including text.
import {chapters,duration} from './motion.js';
import {stamp} from './weather-session.js';
import {speedLabel} from './orbit-stop.js';
const W=1280,H=720,scale=3;
export const frame={w:W,h:H,scale,width:896,height:560,top:94};
export const eyes={x:925,y:90,width:302,height:110};
const ink='#122e40',muted='#456173',teal='#007a6b',red='#b84822',rule='#d5e1e7';
export function presenter(screen,source){
 const c=screen.getContext('2d',{alpha:false});
 // Draw the header's vector outline at full export resolution.
 const mark=document.querySelector('.wordmark');
 const outline=new Path2D(mark.querySelector('path').getAttribute('d'));
 const markScale=116/mark.viewBox.baseVal.width;
 const graphics=document.createElement('canvas'),irises=document.createElement('canvas');
 const lower=document.createElement('canvas');
 const layers={graphics,irises,lower,scale,width:frame.width,height:frame.height,eyes};
 function box(x,y,w,h,r,fill,stroke){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke()}
 }
 function label(txt,x,y,sz,color=ink,bold=550,align='left'){
  c.fillStyle=color;c.textAlign=align;c.font=bold+' '+sz+'px Roboto, sans-serif';
  c.fillText(txt,x,y);
 }
 function lamp(x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 }
 const angle=(n,a,b)=>{const i=Math.round(n*180/Math.PI);return Math.abs(i)+'°'+(i===0?'':i>0?' '+a:' '+b)};
 function begin(){
   screen.width=W*scale;screen.height=H*scale;
   c.setTransform(scale,0,0,scale,0,0);c.textBaseline='middle';
   c.lineCap='round';c.lineJoin='round';
 }
 function compose(s,opts,view,coverage=null){
   const bg=c.createRadialGradient(433,310,50,420,325,804);
   bg.addColorStop(0,'#ffffff');bg.addColorStop(.57,'#f2f4f5');bg.addColorStop(1,'#dee3e6');
   c.fillStyle=bg;c.fillRect(0,0,W,H);
   const {width:w,height:h,top}=frame;
   box(0,0,898,94,0,'#ffffffdc');box(0,93,898,1,0,rule);
   box(0,654,898,60,0,'#ffffffdc');box(0,654,898,1,0,rule);
   c.drawImage(source,0,top*scale,w*scale,h*scale,0,top,w,h);
   c.drawImage(graphics,0,top,w,h);
   // Scenario remains visible while camera and eye movements change.
   c.save();
   c.translate(42,16);c.scale(markScale,markScale);
   c.fillStyle=teal;c.fill(outline,'evenodd');
   c.restore();
   const mode=s.mode&&s.mode!=='Manual'?'   ·   '+s.mode.toUpperCase():'';
   const note=s.replay?'   ·   CSV REPLAY   ·   SIMULATED GAZE':s.emergency?'   ·   '+(s.warningTrigger==='hands'?'HANDS OFF':'GAZE AWAY')+
    '   ·   '+(s.systemSteering?'SYSTEM STEERS':'DRIVER STEERS')+'   ·   SYSTEM BRAKE':
    s.driveDuration?'   ·   '+(s.modeled?'MODELED RESPONSE':'WEATHER ONLY'):'';
   label(' /   SIMULATION'+mode+note,167,26,14,muted,630);
   const title=chapters[s.chapter][2]==='hand'?'Wheel contact · '+gripName(s):
     mode&&chapters[s.chapter][2]==='closed'?'Mirror recheck':view==='hands'?'Steering correction':chapters[s.chapter][0];
   const cue={request:'Reminder',escalated:'Urgent warning',direct:'Take steering control'}[s.warningPhase];
   label(s.replay?s.action:s.emergency?(s.speed?'Emergency stop':'Vehicle stopped'):cue?cue:s.driveDuration?s.driveWeather+' · '+s.phase:s.t>=30?s.action:title,40,63,38,ink,680);
   if(s.emergency){
     box(397,44,246,38,10,'#fff0d6','#edcd97');
     lamp(415,63,5,'#dc7715');
     label('Hazards active  ·  '+s.travel.toFixed(1)+' m',430,63,18,'#874200',650);
   }
   if(s.replay||s.emergency||s.driveDuration||s.t>=30){
     label(speedLabel(s)+' km/h',849,55,35,ink,640,'right');
   }else if(s.closedTravel){
     label('Travel with eyes closed',849,29,17,muted,540,'right');
     label(s.closedTravel.seconds.toFixed(2)+' s   ·   '+s.closedTravel.metres.toFixed(1)+' m',849,63,27,ink,650,'right');
   }else{
     label('E-Class sedan study',849,47,18,muted,530,'right');
   }
   box(899,25,354,664,23,'#ffffff',rule);
   if(coverage)coverage.savePanel({c,label,box,source,scale,irises,lower,state:s});
   else{
   label('Driver signals',924,59,26,ink,670);
   const {x,y,width,height}=eyes;
   c.save();box(x,y,width,height,12,'#e0e9ea');c.clip();
   c.drawImage(source,x*scale,y*scale,width*scale,height*scale,x,y,width,height);
   c.drawImage(irises,x,y,width,height);c.restore();
   const row=(name,val,y,color=ink)=>{
     label(name,925,y,19,muted);
     label(val,1227,y,21,color,610,'right');
   };
   row('Gaze target',s.zone,228,s.eyeState==='Closed'?red:teal);
   row('Eyes',s.eyeState,261,s.eyeState==='Closed'?red:ink);
   row('Head yaw',angle(s.yaw,'left','right'),294);
   row('Head pitch',angle(s.pitch,'up','down'),327);
   box(925,350,302,1,0,rule);
   label('Wheel contact',925,377,22,ink,640);
   label(angle(s.steer,'right','left'),1227,377,18,ink,580,'right');
   ['left','right'].forEach((side,i)=>{
     const off=handOff(s,side);
     const x=925+i*157,col=off?red:teal;
     box(x,398,146,59,10,off?'#fff0e8':'#e7f6f2');
     label(i?'Right hand':'Left hand',x+12,414,16,muted,520);
     lamp(x+17,438,4.7,col);label(off?'Off wheel':'On wheel',x+30,438,20,col,660);
   });
   label(s.systemPedals?'System input':'Pedal travel',925,488,22,ink,640);
   label(speedLabel(s)+' km/h',1227,488,18,ink,580,'right');
   const meter=(title,val,y,col)=>{
    row(title,title==='Brake'&&s.emergency&&!s.speed?'Hold':Math.round(val*100)+'%',y,val>0?col:muted);
    box(925,y+14,302,7,3.5,'#e4edf1');
    if(val>0)box(925,y+14,val*302,7,3.5,col);
   };
   meter('Accelerator',s.throttle,522,teal);meter('Brake',s.brake,569,red);
   for(const [i,foot] of [s.feet.left,s.feet.right].entries()){
    const y=620+i*35;
    lamp(938,y,13,'#ffedbc');
    label(i?'R':'L',938,y,16,'#725010',720,'center');
    label(foot.state,962,y,18,foot.state==='Brake'?red:foot.state==='Accelerator'?teal:ink,610);
    const count=foot.contacts===null?(s.systemPedals?'System control':'Returning'):foot.contacts+(i?' total':'')+' contact'+(foot.contacts===1?'':'s');
    label(count,1227,y,17,muted,530,'right');
   }
   let x0=35;
   const active=visibleTracking(opts,view);
   for(const [key,name,color,width] of [['gaze','Gaze','#009787',105],['head','Head direction','#db8312',181],['arms','Arm tracking','#1479c5',168],['legs','Leg tracking','#cc9215',164]]){
    if(!active[key])continue;
    c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.setLineDash(key==='head'||key==='legs'?[6,6]:[]);
    c.moveTo(x0,683);c.lineTo(x0+26,683);c.stroke();c.setLineDash([]);
    if(key==='arms'||key==='legs')lamp(x0+13,683,5,color);
    label(name,x0+38,683,17,ink,560);x0+=width;
   }
   if(view==='hands'&&opts.hands){
    for(const [name,col] of [['On wheel','#009b8c'],['Off wheel','#e99323']]){
     lamp(x0+8,683,8,col);lamp(x0+8,683,6,'white');lamp(x0+8,683,4,col);
     label(name,x0+27,683,17,ink,560);x0+=145;
    }
   }
   }
   const length=s.runDuration||s.driveDuration||duration;
   label(stamp(s.t)+'   /   '+stamp(length),849,683,18,muted,600,'right');
   box(0,H-6,W,6,0,'#cbdde5');if(s.t>0)box(0,H-6,W*s.t/length,6,0,teal);
 }
 return {layers,compose,begin};
}

 // Continuous 38-second timebase with one cut per action. Azimuth, height
 // angle, vertical extent, vertical target and longitudinal target.
 const shots=[
  [0,'orbit',[-76,6,2.09,.574,.75],[-55,11,1.98,.57,.727]],
  [3.5,'torso',[-56,9,1.23,.856,.205],[-42,10,1.093,.864,.172]],
  [7.65,'orbit',[-68,9,1.62,.628,.334],[-57,14,1.53,.622,.314]],
  [11.73,'face',[4,4,.57,1.068,-.075],[-17,5,.517,1.085,-.074]],
  [14.48,'hands',[-137,44,.668,.741,.408],[-137,44,.642,.741,.408]],
  [16.64,'torso',[-65,8,1.23,.864,.224],[-54,14,1.165,.853,.226]],
  [19.65,'torso',[-38,22,1.37,.802,.202],[-62,12,1.32,.789,.193]],
  [24.76,'face',[-29,4,.533,1.058,-.062],[-12,5,.456,1.077,-.06]],
  [30,'pedals',[-108,39,.68,.212,.739],[-117,43,.59,.21,.744]],
  [34.42,'orbit',[-71,8,2.08,.568,.746],[-54,10,2.02,.57,.73]]
 ];
 function pose(t){const j=shots.findLastIndex(s=>s[0]<=t);
  const [start,id,a,b]=shots[j],end=shots[j+1]?.[0]??duration;
  const k=(t-start)/(end-start),u=k*k*(3-2*k);
  return [t,...a.map((x,i)=>(x+(b[i]-x)*u)*(i<2?Math.PI/180:1)),id];
 }

export function follow(stage,t,continuous=false,phase=''){
 // Keep the complete driver in frame during a long run. The demonstration's
 // chapter cuts are specific to its short, scripted maneuvers.
 // Hold a three-quarter view across the warning, braking and standstill.
 const [,a,b,span,y,z,id]=phase&&phase!=='monitor'?
  [t,-1.23,.22,1.31,.84,.215,'torso']:continuous?
  [t,-1.06+.29*Math.sin(t*.082)+.09*Math.sin(t*.037),.15+.064*Math.cos(t*.12),2+.12*Math.cos(t*.06),.59,.71,'orbit']:pose(t);
 stage.camera.fov=id==='orbit'?23:id==='face'?24:28;stage.camera.updateProjectionMatrix();
 const c=stage.controls;
 c.target.set(id==='pedals'?-.083:0,y,z);
 const fit=Math.min(1,stage.camera.aspect/({orbit:1.51,face:.93,torso:1.42,pedals:1.32,hands:1.36}[id]||1));
 const rho=span/(2*fit*Math.tan(stage.camera.fov*Math.PI/360));
 stage.camera.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).multiplyScalar(rho).add(c.target);
 c.update();
 return id;
}
