import {Vector3, Quaternion, Box3} from 'three';

const finite=Number.isFinite;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const number=x=>finite(x) ? String(+x.toFixed(2)) : '—';
const axes=['x','y','z'];
const colors=['#be5d40','#008a78','#496dba'];
const sides=['left','right'];
const joints=['head','neck','chest','pelvis',...sides.flatMap(side=>
  ['shoulder','elbow','wrist','hand','hip','knee','ankle','heel','toe'].map(j=>side+'_'+j))];
const edges=[['head','neck'],['neck','chest'],['chest','pelvis'],['left_shoulder','right_shoulder'],['left_hip','right_hip'],
  ...sides.flatMap(side=>{
    const arm=['neck',side+'_shoulder',side+'_elbow',side+'_wrist',side+'_hand'];
    const leg=['pelvis',side+'_hip',side+'_knee',side+'_ankle',side+'_heel',side+'_toe'];
    return [arm,leg].flatMap(a=>a.slice(1).map((key,i)=>[a[i],key]));
  })];
const basis=(v,carla)=>carla?new Vector3(v.y,v.z,-v.x):v.clone();
const axis=i=>new Vector3().setComponent(i,1);
const seriesCache=new WeakMap();
function schema(p) {
  if(!seriesCache.has(p)) seriesCache.set(p,new Map(p.series.map(s=>[s.key,s.unit])));
  return seriesCache.get(p);
}

// No cross-source joins. Only a declared, calibrated coordinate system can
// project samples into a common spatial frame. Geometry never writes to rows.
export function reconstruct(p, frame) {
  const {source,clock}=p, spatial=source.spatial??{}, units=schema(p);
  const blocked=!clock.known?'Clock not aligned':frame.rowIndex==null?'No sample at this time':'';
  const values=blocked?{}:frame.values;
  const carla=spatial.axes==='carla';
  const calibration=blocked || (spatial.calibrated===true?'':'Calibration not declared');
  const issue3d=calibration || (!['world','vehicle','camera'].includes(spatial.frame)?'No 3D frame':
    !['xyz','carla'].includes(spatial.axes)?'Axes unknown':'');
  function vector(base,unit) {
    const keys=axes.map(k=>base+'_'+k);
    if(issue3d || keys.some(k=>!finite(values[k]) || units.get(k)!==unit)) return null;
    return basis(new Vector3(...keys.map(k=>values[k])),carla);
  }
  const points={}, orientations={};
  for (const key of [...joints,'vehicle']) {
    const position=vector(key,'m');
    if(position) points[key]=position;
    const keys=['x','y','z','w'].map(k=>key+'_q'+k);
    if(issue3d || keys.some(k=>!finite(values[k]) || units.get(k)!=='unitless')) continue;
    const q=new Quaternion(...keys.map(k=>values[k]));
    if(Math.abs(q.length()-1)>0.01) continue;
    q.normalize();
    orientations[key]=axes.map((_,i)=>basis(axis(i).applyQuaternion(q),carla));
  }
  const bones=edges.filter(([a,b])=>points[a]&&points[b]);
  const origin=vector('gaze_origin','m'), dir=vector('gaze_dir','unitless');
  const ray=origin && dir && finite(dir.length()) && dir.length()>1e-8 ? {origin,dir:dir.normalize()} : null;
  const calibrated2d=!calibration && spatial.frame==='image';
  function imageCoord(k,extent) {
    const value=values[k], unit=units.get(k);
    if(!calibrated2d || !finite(value)) return null;
    const n=unit==='normalized'?value:unit==='px'&&finite(extent)&&extent>0?value/extent:null;
    return n!=null&&n>=0&&n<=1?n:null;
  }
  const xy=(x,y)=>[imageCoord(x,spatial.width),imageCoord(y,spatial.height)];
  const gazeXY=xy('gaze_x','gaze_y'), min=xy('aoi_x_min','aoi_y_min'), max=xy('aoi_x_max','aoi_y_max');
  const gaze=gazeXY.every(finite)?gazeXY:null;
  const box=[...min,...max].every(finite)&&min[0]<max[0]&&min[1]<max[1]?[...min,...max]:null;
  const read=(key,allowed)=>finite(values[key])&&allowed.includes(units.get(key))?values[key]:null;
  const controls={
    wheel_angle:read('wheel_angle',['deg']), applied_steer:read('applied_steer',['deg','normalized']),
    applied_throttle:read('applied_throttle',['%']), applied_brake:read('applied_brake',['%']),
    speed:read('speed',['km/h']),head_yaw:read('head_yaw',['deg']),head_pitch:read('head_pitch',['deg'])
  };
  const n=Object.keys(points).length-Number(!!points.vehicle);
  const orientationsN=Object.keys(orientations).length;
  const noImage=calibration || (spatial.frame!=='image'?'Image frame not declared':'');
  const report=[
    ['Joint positions',n?n+' points · '+bones.length+' links':issue3d||'No valid XYZ triplets in metres',n>0],
    ['Orientations',orientationsN?orientationsN+(orientationsN===1?' unit quaternion':' unit quaternions'):issue3d||'No valid unit quaternions',orientationsN>0],
    ['3D gaze ray',ray?'Origin + direction':issue3d||'Need origin and nonzero direction',!!ray],
    ['Image gaze',gaze?'Mapped image coordinates':noImage||'Need valid normalized XY or pixels with image size',!!gaze],
    ['Area of interest',box?'Mapped rectangle':values.aoi!=null?'Label only · no mapped bounds':blocked||'No label or mapped bounds',!!box||values.aoi!=null],
    ['Vehicle path',points.vehicle&&spatial.frame==='world'?'World coordinates':issue3d||'Need world XYZ in metres',!!points.vehicle&&spatial.frame==='world'],
    ['Wheel angle',controls.wheel_angle!=null?'Mapped angle':blocked||'No valid wheel angle',controls.wheel_angle!=null],
    ['Vehicle commands',['applied_steer','applied_throttle','applied_brake'].filter(k=>controls[k]!=null).length+' of 3 applied channels',Object.keys(controls).some(k=>k.startsWith('applied_')&&controls[k]!=null)]
  ];
  return {points,bones,orientations,ray,gaze,box,aoi:values.aoi??null,controls,carla,report,blocked,issue3d,frame:spatial.frame,bodyCount:n};
}

function context(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h) return null;
  const dpr=Math.min(window.devicePixelRatio || 1,2);
  if(canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const c=canvas.getContext('2d');
  c.setTransform(dpr,0,0,dpr,0,0);
  c.clearRect(0,0,w,h);
  return {c,w,h};
}
function line(c,a,b,width,color) {
  c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.lineCap='round';c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function dot(c,a,r,color,border='white') {
  c.beginPath();c.arc(a.x,a.y,r,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle=border;c.lineWidth=1.2;c.stroke();
}
function ball(c,a,r,highlight) {
  const fill=c.createRadialGradient(a.x-r*.36,a.y-r*.42,r*.04,a.x-r*.18,a.y-r*.13,r*1.25);
  fill.addColorStop(0,highlight?'#b4fff5':'#e2edf7');
  fill.addColorStop(.52,highlight?'#219e91':'#84a4b9');
  fill.addColorStop(1,highlight?'#00625a':'#2d4d69');
  dot(c,a,r,fill,'#ffffffc0');
}

function orbit(canvas) {
  let yaw=-2.18,pitch=.18,zoom=1,center=null,span=1,start,previous;
  function fit() {center=null;zoom=1;yaw=-2.18;pitch=.18;if(previous)paint(previous);}
  function paint(scene) {
    previous=scene;
    const page=context(canvas);if(!page)return;
    const {w,h,c}=page;
    const {points,bones,ray,orientations,carla}=scene;
    const positions=Object.entries(points).filter(([key])=>key!=='vehicle');
    const justAxes=!positions.length&&!ray;
    const orientationOnly=justAxes && Object.keys(orientations).length>0;
    const space=positions.map(([,v])=>v);
    if(ray) space.push(ray.origin);
    if(!center && space.length) {
      const extents=new Box3().setFromPoints(space);
      center=extents.getCenter(new Vector3());
      span=Math.max(.35,extents.getSize(new Vector3()).length());
    }
    const scale=Math.min(w*.8,h*.87)*zoom/span;
    const rotate=v=>v.clone().applyAxisAngle(axis(1),yaw).applyAxisAngle(axis(0),pitch);
    const project=v=>{
      const a=rotate(v.clone().sub(center??new Vector3()));
      return {x:w*.5+scale*a.x,y:h*.5-scale*a.y,z:a.z};
    };
    const geometry=[];
    const queue=(z,draw)=>geometry.push({z,draw});
    for(const [a,b] of bones) {
      const from=project(points[a]),to=project(points[b]);
      const dx=to.x-from.x,dy=to.y-from.y;
      const magnitude=Math.hypot(dx,dy);
      if(magnitude<.01)continue;
      const slope=(dy<0?-1:1)*4/magnitude;
      const fill=c.createLinearGradient(from.x-dy*slope,from.y+dx*slope,from.x+dy*slope,from.y-dx*slope);
      fill.addColorStop(0,'#42637e');
      fill.addColorStop(.33,'#87aabb');
      fill.addColorStop(1,'#284966');
      queue((from.z+to.z)/2,()=>line(c,from,to,8,fill));
    }
    for (const [k,p] of positions) {
      const a=project(p);
      const size=k==='head'?15:k==='chest'||k==='pelvis'?8:5.8;
      queue(a.z+.014,()=>ball(c,a,size,k.includes('wrist')||k.includes('ankle')||k==='head'));
    }
    geometry.sort((a,b)=>a.z-b.z).forEach(item=>item.draw());
    function tripod(a,vectors,size,label) {
      vectors.forEach((v,i)=>{
        const local=rotate(v), b={x:a.x+local.x*size,y:a.y-local.y*size};
        line(c,a,b,label?2:1.6,colors[i]);
        if(label) {
          c.fillStyle=colors[i];c.font='600 10px Roboto,sans-serif';
          c.fillText(axes[i].toUpperCase(),b.x+2,b.y-2);
        }
      });
    }
    if(orientationOnly) {
      const first=Object.keys(orientations)[0];
      tripod({x:w/2,y:h/2},orientations[first],Math.min(w,h)*.3*zoom,true);
      c.fillStyle='#455f73';c.font='12px Roboto,sans-serif';c.textAlign='center';
      c.fillText(first.replaceAll('_',' ')+' · orientation only',w/2,h-15);c.textAlign='left';
    } else for(const [key,directions] of Object.entries(orientations)) {
      if(points[key]&&key!=='vehicle')tripod(project(points[key]),directions,key==='head'?30:18,false);
    }
    if(ray) {
      const a=project(ray.origin),b=project(ray.origin.clone().addScaledVector(ray.dir,span*.38));
      c.setLineDash([5,4]);line(c,a,b,2,'#b26b1c');c.setLineDash([]);
      dot(c,a,3,'#b26b1c');
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      for(const d of [-.47,.47])line(c,b,{x:b.x-8*Math.cos(angle+d),y:b.y-8*Math.sin(angle+d)},2,'#b26b1c');
    }
    tripod({x:35,y:h-34},axes.map((_,i)=>basis(axis(i),carla)),21,true);
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);start={x:e.clientX,y:e.clientY,yaw,pitch};
  };
  canvas.onpointermove=e=>{
    if(!start||!canvas.hasPointerCapture(e.pointerId))return;
    yaw=start.yaw+(e.clientX-start.x)*.012;
    pitch=clamp(start.pitch+(e.clientY-start.y)*.012,-1.56,1.56);
    paint(previous);
  };
  canvas.onlostpointercapture=()=>{start=null;};
  function zoomBy(factor){zoom=clamp(zoom*factor,.2,6);paint(previous);}
  canvas.onwheel=e=>{e.preventDefault();zoomBy(Math.exp(-e.deltaY*.0015));};
  canvas.onkeydown=e=>{
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')return fit();
    if(e.key==='+'||e.key==='-')return zoomBy(e.key==='+'?1.2:1/1.2);
    yaw+=(e.key==='ArrowRight'?.12:e.key==='ArrowLeft'?-.12:0);
    pitch=clamp(pitch+(e.key==='ArrowDown'?.12:e.key==='ArrowUp'?-.12:0),-1.56,1.56);
    paint(previous);
  };
  return {paint,fit,zoomBy,reset(){previous=null;center=null;fit();}};
}

// World track is a plan view, separate from the body camera. Decimate to
// bounded draw work, preserving each recorded gap as a discontinuity.
function pathFor(p) {
  const {spatial}=p.source;
  if(!p.clock.known||spatial?.frame!=='world'||!spatial.calibrated||!['xyz','carla'].includes(spatial.axes))return null;
  const xyz=axes.map(k=>p.series.find(s=>s.key==='vehicle_'+k&&s.unit==='m'));
  if(!xyz.every(Boolean))return null;
  const path=[];
  const stride=Math.ceil(p.order.length/1800);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,previous=null,group=0;
  for(const i of p.order) {
    const v=xyz.map(s=>s.values[i]);
    if(!v.every(finite)){previous=null;continue;}
    const pos=basis(new Vector3(...v),spatial.axes==='carla');
    const x=pos.x,y=pos.z;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(previous==null || !p.period || p.times[i]-p.until[previous]>1e-7)group++;
    previous=i;
    if(path.length===0 || path.at(-1).group!==group || i%stride===0)path.push({x,y,t:p.times[i],group});
  }
  if(!path.length)return null;
  const clipStride=Math.ceil(path.length/2000);
  const display=path.filter((_,i)=>i%clipStride===0);
  return function paint(canvas,t,position) {
    const page=context(canvas);if(!page)return;
    const {w,h,c}=page;
    const scale=Math.min((w-22)/Math.max(.01,maxX-minX),(h-22)/Math.max(.01,maxY-minY));
    const map=(x,y)=>({x:w/2+(x-(maxX+minX)/2)*scale,y:h/2+(y-(maxY+minY)/2)*scale});
    c.beginPath();
    let group=null;
    for(const pt of display) {
      if(pt.t>t)break;
      const a=map(pt.x,pt.y);
      if(group===pt.group)c.lineTo(a.x,a.y);else c.moveTo(a.x,a.y);
      group=pt.group;
    }
    c.strokeStyle='#4b7599';c.lineWidth=2;c.stroke();
    if(position)dot(c,map(position.x,position.z),5,'#00776f');
  };
}

function imageOverlay(canvas,scene,video) {
  const page=context(canvas);if(!page)return;
  const {w,h,c}=page;
  const ratio=video?Math.min(w/video.videoWidth,h/video.videoHeight):1;
  const width=video?video.videoWidth*ratio:w,height=video?video.videoHeight*ratio:h;
  if(!finite(width)||!finite(height))return;
  c.translate((w-width)/2,(h-height)/2);
  if(scene.box) {
    const [x,y,a,b]=scene.box;
    c.fillStyle='#00a79716';c.strokeStyle='#319e91';c.lineWidth=1.5;
    c.fillRect(x*width,y*height,(a-x)*width,(b-y)*height);
    c.strokeRect(x*width,y*height,(a-x)*width,(b-y)*height);
  }
  if(scene.gaze) {
    const [x,y]=scene.gaze;
    dot(c,{x:x*width,y:y*height},8,'#f3a32248','#fff');
    dot(c,{x:x*width,y:y*height},4,'#db841c');
  }
}

export function mountReconstruction(host,{prepared,escape:esc},videoHosts) {
  const $=s=>host.querySelector(s);
  function score(p) {
    return p.clock.known ? (p.source.spatial?.calibrated?50:0)+
      p.series.filter(c=>/_z$/.test(c.key)).length+
      p.series.filter(c=>['wheel_angle','speed','applied_steer'].includes(c.key)).length : -1;
  }
  let index=prepared.reduce((best,p,i)=>score(p)>score(prepared[best])?i:best,0);
  const signals=[['speed','Speed',' km/h'],['wheel_angle','Wheel angle','°'],['applied_steer','Steer command',''],['applied_throttle','Throttle command','%'],['applied_brake','Brake command','%'],['head_yaw','Head yaw','°'],['head_pitch','Head pitch','°']];
  host.innerHTML=`
    <div class="wrc-tools"><strong>Reconstruction</strong>
      <select aria-label="Reconstruction source">${prepared.map((p,i)=>'<option value="'+i+'">'+esc(p.source.label)+'</option>').join('')}</select>
      <span class="wr-tag"></span></div>
    <div class="wrc-belt">
      <div class="wrc-stage">
        <canvas tabindex="0" aria-label="Orbit 3D points with pointer or arrow keys. Use plus and minus to zoom."></canvas>
        <div class="wrc-orbit"><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Zoom in">+</button><button type="button">Fit</button></div>
        <span class="wrc-basis"></span><span class="wrc-tips">Drag to orbit</span><span class="wrc-blank"></span>
      </div>
      <div class="wrc-maps">
        <div class="wrc-path"><b>Vehicle path · plan</b><canvas aria-label="Logged world positions through current study time"></canvas></div>
        <div class="wrc-image"><b>Image plane</b><canvas aria-label="Gaze sample and logged area bounds"></canvas></div>
        <div class="wrc-aoi"></div>
        <div class="wrc-wheel">
          <svg viewBox="-32 -32 64 64" aria-label="Wheel angle diagram" fill="none" stroke="currentColor">
            <circle r="26" stroke-width="4"/><path d="M-25 -5 0 2 25 -5M0 2V26" stroke-width="4"/><circle r="7" stroke-width="4" fill="white"/><path stroke="#069680" stroke-width="5" d="M0 -21V-30"/>
          </svg>
        </div>
        <div class="wrc-signals">${signals.map(([k,name])=>'<div data-signal="'+k+'"><span>'+name+'</span><b></b></div>').join('')}</div>
      </div>
    </div>
    <div class="wrc-status"></div>
    <details class="wrc-report"><summary>Reconstruction capabilities</summary>
      <div></div><p>Only valid samples from the selected source are drawn. Links join measured endpoints. Marker sizes and ray length are illustrative. Calibration is source-declared. A logged area label does not establish a fixation.</p>
    </details>`;
  const stage=$('.wrc-stage'), body=orbit($('.wrc-stage canvas')), select=$('select'), maps=$('.wrc-maps');
  const [out,inside,fit]=host.querySelectorAll('.wrc-orbit button');
  out.onclick=()=>body.zoomBy(1/1.2);inside.onclick=()=>body.zoomBy(1.2);fit.onclick=()=>body.fit();
  let path, overlay, wrapper, clip, last, lastReport, bodyAvailable, imageAvailable;
  const mediaReady=()=>{if(last)paint(...last);};
  function setup() {
    const p=prepared[index],spatial=p.source.spatial;
    path=pathFor(p);
    const units=schema(p);
    bodyAvailable=p.clock.known&&spatial?.calibrated&&['world','camera','vehicle'].includes(spatial.frame)&&
      ['xyz','carla'].includes(spatial.axes)&&([...joints,'gaze_origin'].some(k=>units.has(k+'_z')||units.has(k+'_qw'))||units.has('vehicle_qw'));
    imageAvailable=p.clock.known&&spatial?.calibrated&&spatial.frame==='image'&&(units.has('gaze_x')||units.has('aoi_x_min'));
    body.reset();
    select.value=index;
    $('.wr-tag').textContent=p.source.provenance;
    $('.wrc-basis').textContent=(spatial?.frame||'Unknown')+' · '+(spatial?.axes||'unknown');
    overlay?.remove();
    clip?.removeEventListener('loadeddata',mediaReady);
    wrapper=videoHosts.get(p.source.id);
    clip=wrapper?.querySelector('video');
    if(clip&&spatial?.frame==='image'&&spatial.calibrated) {
      overlay=document.createElement('canvas');
      overlay.className='wrc-overlay';
      wrapper.querySelector('.wr-screen').append(overlay);
      clip.addEventListener('loadeddata',mediaReady);
    }else overlay=null;
  }
  function paint(frames,time) {
    last=[frames,time];
    const p=prepared[index], frame=frames[index], scene=reconstruct(p,frame), units=schema(p);
    const bodyVisible=scene.bodyCount||scene.ray||Object.keys(scene.orientations).length;
    stage.hidden=!bodyAvailable;
    $('.wrc-blank').hidden=!!bodyVisible;
    $('.wrc-blank').textContent=scene.blocked||'No valid 3D points';
    $('.wrc-path').hidden=!path;
    $('.wrc-image').hidden=!imageAvailable;
    $('.wrc-aoi').hidden=!units.has('aoi');
    $('.wrc-aoi').textContent='Logged area · '+(scene.aoi??'—');
    const wheel=scene.controls.wheel_angle;
    $('.wrc-wheel').hidden=!units.has('wheel_angle');
    $('.wrc-wheel svg').style.visibility=wheel==null?'hidden':'visible';
    $('.wrc-wheel svg').style.transform='rotate('+(wheel??0)+'deg)';
    let shown=0;
    for (const [k,,unit] of signals) {
      const slot=$('[data-signal="'+k+'"]'), value=scene.controls[k];
      slot.hidden=!units.has(k);
      if(slot.hidden)continue;
      shown++;
      slot.querySelector('b').textContent=value==null?'—':number(value)+(unit || (units.get(k)==='deg'?'°':' norm.'));
    }
    maps.hidden=!shown&&!path&&!imageAvailable&&!units.has('aoi');
    if(bodyAvailable)body.paint(scene);
    if(path)path($('.wrc-path canvas'),time,scene.points.vehicle);
    if(imageAvailable)imageOverlay($('.wrc-image canvas'),scene);
    if(overlay) {
      overlay.hidden=!wrapper.querySelector('.wr-cover').hidden||(!scene.gaze&&!scene.box);
      if(!overlay.hidden)imageOverlay(overlay,scene,clip);
    }
    const status=scene.blocked || (scene.bodyCount?scene.bodyCount+' mapped points · '+scene.bones.length+' links':scene.issue3d||'No joint positions at this time');
    $('.wrc-status').textContent=status+(scene.ray?' · Direction only, no target depth':'');
    const report=JSON.stringify(scene.report);
    if(lastReport!==report) {
      lastReport=report;
      $('.wrc-report div').innerHTML=scene.report.map(([name,detail,ok])=>
        '<div class="'+(ok?'wrc-ok':'')+'"><b>'+name+'</b><span>'+detail+'</span></div>').join('');
    }
  }
  setup();
  select.onchange=()=>{index=+select.value;setup();if(last)paint(...last);};
  const observer=new ResizeObserver(()=>{if(last)paint(...last);});
  // Repaint when a pane is restored or fills the grid, even when paused
  // and the outer review card has not changed dimensions.
  observer.observe(stage);
  observer.observe(maps);
  for(const wrapper of videoHosts.values())observer.observe(wrapper);
  return {paint,close(){observer.disconnect();clip?.removeEventListener('loadeddata',mediaReady);overlay?.remove();}};
}
