// One complete drive pose per capture time. Unlike the independent
// streams in Signal Sync, this file has one common, elapsed-seconds clock.
export const TWIN_HEADER='time_s,steering_deg,left_release_pct,right_release_pct,accelerator_pct,brake_pct,foot_to_brake_pct,speed_kmh';
const ownerHeader=TWIN_HEADER+',steering_owner';
export const TWIN_LIMITS=Object.freeze({bytes:4*1024*1024,rows:50000,duration:1800,gap:.25});
const names=TWIN_HEADER.split(',');
const maxima=[TWIN_LIMITS.duration,10,100,100,100,100,100,300];
const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const fields=line=>line.split(',',names.length+2).map(token=>token.trim().replace(/^"([^"]*)"$/,'$1'));
const lerp=(a,b,u)=>a+(b-a)*u;

// Contact is lost above the rig's 12% release threshold. Check endpoints
// and any crossing of the two linear traces, where min(left,right) can
// peak even if one hand is on the rim at each end of the interval.
function bothFree(a,b){
 const gap=a.left-a.right,other=b.left-b.right;
 if(Math.min(a.left,a.right)>12||Math.min(b.left,b.right)>12)return true;
 return gap*other<0&&lerp(a.left,b.left,gap/(gap-other))>12;
}
export function parseTwinCSV(text){
 const limits=TWIN_LIMITS;
 if(typeof text!=='string')throw new TypeError('Expected CSV text.');
 if(text.length>limits.bytes||new TextEncoder().encode(text).length>limits.bytes)throw Error('CSV exceeds 4 MiB.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/,limits.rows+3);
 if(lines.at(-1)==='')lines.pop();
 if(lines.length>limits.rows+1)throw Error('CSV exceeds 50,000 samples.');
 const header=fields(lines[0]??'').join(','),withOwner=header===ownerHeader;
 if(!withOwner&&header!==TWIN_HEADER)throw Error('Use the eight columns in the synthetic drive example, optionally followed by steering_owner.');
 if(lines.length<3)throw Error('Include at least two drive samples.');
 const rows=[];
 for(let i=1;i<lines.length;i++){
  const fail=reason=>{throw Error('Row '+(i+1)+' · '+reason)};
  const cells=fields(lines[i]);
  if(cells.length!==names.length+Number(withOwner))fail(withOwner?'Expected nine columns including steering_owner.':'Expected eight columns.');
  const owner=withOwner?cells.pop():'driver';
  if(owner!=='driver'&&owner!=='system')fail('Use driver or system for steering_owner.');
  const [t,angle,left,right,gas,brake,foot,speed]=cells.map((token,k)=>{
   const n=Number(token),min=k===1?-10:0;
   if(!decimal.test(token)||!Number.isFinite(n))fail('Enter a finite number for '+names[k]+'.');
   if(n<min||n>maxima[k])fail(names[k]+' must be between '+min+' and '+maxima[k]+'.');
   return n;
  });
  const a=rows.at(-1);
  if(!a&&t!==0)fail('Start time_s at zero.');
  if(a&&t<=a.t)fail('time_s must increase on every row.');
  if(a&&t-a.t>limits.gap+1e-12)fail('Gap exceeds 0.25 s. Supply the missing samples.');
  if(gas&&brake)fail('Release the accelerator before applying the brake.');
  if((gas&&foot!==0)||(brake&&foot!==100))fail('The right foot must be on the pressed pedal.');
  // A transfer cannot start under load. Otherwise interpolation would
  // show a pedal moving when neither shoe was in contact with it.
  if(a&&a.foot!==foot&&(a.gas||a.brake||gas||brake))fail('Both pedals must be at zero at both ends of a foot transfer step.');
  const row={t,angle,left,right,gas,brake,foot,speed,owner};
  // Authority changes exactly at each capture. Check the preceding open
  // interval against its owner and the new capture against its own owner.
  if((a?.owner==='driver'&&(a.angle||angle)&&bothFree(a,row))||
     (owner==='driver'&&angle&&bothFree(row,row)))fail('Center the wheel before releasing both hands during driver steering.');
  const dt=a?t-a.t:0;
  row.slope=a?(speed-a.speed)/(3.6*dt):0;
  if(!Number.isFinite(row.slope))fail('The speed change is too fast to represent.');
  row.distance=a?a.distance+dt*(a.speed+speed)/7.2:0;
  // Contact counts change on landing, regardless of pedal pressure.
  row.acceleratorCount=(a?.acceleratorCount??0)+Number(foot===0&&a?.foot!==0);
  row.brakeCount=(a?.brakeCount??0)+Number(foot===100&&a?.foot!==100);
  row.pedalTarget=foot===0?'gas':foot===100?'brake':
    a&&foot!==a.foot?(foot>a.foot?'brake':'gas'):a?.pedalTarget??(foot>=50?'brake':'gas');
  rows.push(row);
 }
 const duration=rows.at(-1).t,times=Object.freeze(rows.map(row=>row.t));
 function sample(seconds){
  if(!Number.isFinite(seconds))throw Error('Expected finite elapsed seconds.');
  const t=Math.max(0,Math.min(seconds,duration));
  // Last capture at or before t. No persistent cursor, so a seek, a slow
  // frame and the corresponding first pass produce identical poses.
  let lo=0,hi=rows.length;
  while(lo+1<hi){
   const mid=(lo+hi)>>>1;
   if(rows[mid].t<=t)lo=mid;else hi=mid;
  }
  const a=rows[lo],b=rows[hi]??a,dt=t-a.t,u=a===b?0:dt/(b.t-a.t);
  const read=key=>lerp(a[key],b[key],u);
  const speed=read('speed'),transfer=read('foot')/100,throttle=read('gas')/100,brake=read('brake')/100;
  const state=transfer===0?'Accelerator':transfer===1?'Brake':'In transit';
  const pedalTarget=dt>0&&a.foot!==b.foot?b.pedalTarget:a.pedalTarget;
  const {acceleratorCount,brakeCount}=a;
  const action=state==='In transit'?(pedalTarget==='brake'?'Moving to brake':'Back to gas'):
    !speed?'Stopped':brake?'Braking':!throttle?'Coasting':b.slope>.05?'Accelerating':b.slope<-.05?'Easing off':'Cruising';
  return {t,speed,acceleration:b.slope,distance:a.distance+dt*(a.speed+speed)/7.2,action,steeringOwner:a.owner,
    steer:read('angle')*Math.PI/180,leftRelease:read('left')/100,rightRelease:read('right')/100,
    throttle,brake,transfer,pedalTarget,lift:state==='In transit'?Math.sin(Math.PI*transfer):0,
    feet:{left:{state:'Footrest',contacts:0},right:{state,contacts:acceleratorCount+brakeCount},acceleratorCount,brakeCount}};
 }
 return {duration,count:rows.length,times,sample};
}

// Author a reproducible 20 Hz demonstration. Only this generator uses a
// longitudinal model. Once loaded, the speed column is authoritative.
export function exampleTwinCSV(example='manual'){
 const assisted=example==='one-hand';
 const steering=[[0,0],[2,9],[3.25,.8],[5,-9],[6.5,1.1],[7,2],[8.6,-1.7],[10.5,1.2],[12.6,4.6],[14.5,-3],[16.4,.7],[17.8,5.5],[19.9,-2.8],[21,.6],[22.75,0]];
 const left=assisted?[[0,0]]:[[0,0],[13.2,0],[14.25,100],[15.1,100],[16.25,0]];
 const right=assisted?
  [[0,0],[1,0],[2,100],[5.5,100],[6.5,0],[8.5,0],[9.5,100],[12.5,100],[13.5,0],[15.5,0],[16.5,100],[20,100],[21,0]]:
  [[0,0],[5.85,0],[6.85,100],[7.4,100],[8.4,0]];
 const gas=[[0,31],[1.6,46],[4.3,25],[6.4,36],[7.5,31],[8.4,0],[12.6,0],[13.7,50],[14.9,50],[16.4,38],[17.6,32],[18.8,0]];
 const brake=[[0,0],[9.6,0],[10.35,24],[10.65,24],[11.4,0],[20.1,0],[20.95,56],[22.6,56],[23.6,32]];
 const foot=[[0,0],[8.5,0],[9.5,100],[11.5,100],[12.5,0],[19,0],[20,100]];
 function at(keys,t){
  const i=keys.findIndex(([end])=>end>t);
  if(i<0)return keys.at(-1)[1];
  const [a,start]=keys[i-1],[b,end]=keys[i],u=(t-a)/(b-a);
  return lerp(start,end,u**3*(10+u*(-15+6*u)));
 }
 const rows=[assisted?ownerHeader:TWIN_HEADER],hz=20;
 let v=10; // m/s
 for(let i=0;i<=24*hz;i++){
  const t=i/hz;
  const data=[steering,left,right,gas,brake,foot].map(track=>at(track,t));
  rows.push([t,...data,3.6*v].map(value=>Number(value.toFixed(3))).join(',')+(assisted?',system':''));
  const mid=(i+.5)/hz;
  const acceleration=.032*at(gas,mid)-.75-.00146*v*v-.035*at(brake,mid);
  v=Math.max(0,v+acceleration/hz);
 }
 return rows.join('\n')+'\n';
}
