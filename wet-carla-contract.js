import {fitClock} from './wet-time.js';

// A file contract for observer logs, not the native CARLA recorder binary.
const schema='driverscope.carla/1';
const fields={
  frame:['frame',0,Number.MAX_SAFE_INTEGER], elapsed_seconds:['s',0], arrival_seconds:['s'],
  vehicle_x:['m'],vehicle_y:['m'],vehicle_z:['m'],vehicle_yaw:['deg'],
  speed:['m/s',0],weather:['label'],cloudiness:['%',0,100],precipitation:['%',0,100],
  sun_altitude_angle:['deg',-90,90],sun_azimuth_angle:['deg',0,360],fog_density:['%',0,100],
  control_frame:['frame',0,Number.MAX_SAFE_INTEGER],
  applied_steer:['normalized',-1,1],applied_throttle:['normalized',0,1],applied_brake:['normalized',0,1],
  human_steer:['normalized',-1,1],human_throttle:['normalized',0,1],human_brake:['normalized',0,1],
  machine_steer:['normalized',-1,1],machine_throttle:['normalized',0,1],machine_brake:['normalized',0,1],
  lateral_authority:['authority'],longitudinal_authority:['authority'],mode:['label'],override:['label']
};
const columns=Object.keys(fields);
const keys=new Set(['schema','version','map','actor_id','rate_hz','provenance','anchors','frames']);
const object=v=>v && typeof v==='object' && !Array.isArray(v);
const text=v=>typeof v==='string' && v.trim().length && v.length<=160;
const integer=v=>Number.isSafeInteger(v) && v>=0;
function check(ok,msg){if(!ok) throw Error(msg)}
function checkRecord(r,i){
  const at='Record '+(i+1)+' — ';
  check(object(r) && integer(r.frame) && Number.isFinite(r.elapsed_seconds),at+'a capture frame and elapsed seconds are required.');
  for(const [key,value] of Object.entries(r)){
    check(Object.hasOwn(fields,key),at+'unrecognized field '+key+'. Use the column mapper for other channels.');
    if(value===null) continue;
    const [unit,min=-Infinity,max=Infinity]=fields[key];
    const valid=unit==='label'?text(value):unit==='authority'?['machine','human','unknown'].includes(value):
      unit==='frame'?integer(value):Number.isFinite(value) && value>=min && value<=max;
    check(valid,at+'check '+key+' ('+unit+').');
  }
  if(r.control_frame!=null || ['applied_steer','applied_throttle','applied_brake'].some(k=>r[k]!=null)){
    check(r.control_frame===r.frame,at+'applied commands require a matching control_frame.');
  }
}

// source.rows keeps packet order. prepareSource uses elapsed_seconds for aligned playback.
export function carlaSource(log,filename='carla.json',id=crypto.randomUUID()){
  check(object(log) && log.schema===schema && log.version==='0.9.16','Use a driverscope.carla/1 log for CARLA 0.9.16.');
  check(Object.keys(log).every(k=>keys.has(k)),'Unsupported metadata. Use the example schema or import flat data in Sources.');
  check(text(log.map) && integer(log.actor_id),'Map and numeric actor_id are required for one run.');
  check(['SIMULATED','RECORDED','UNKNOWN'].includes(log.provenance),'Declare SIMULATED, RECORDED or UNKNOWN provenance.');
  check(log.rate_hz===null || (Number.isFinite(log.rate_hz) && log.rate_hz>0),'Set rate_hz to a positive rate or null for unknown.');
  check(Array.isArray(log.anchors),'Use clock anchors in seconds, or [] for an unknown offset.');
  fitClock(log.anchors);
  check(Array.isArray(log.frames) && log.frames.length && log.frames.length<=100000,'Choose a log of 1–100,000 snapshots.');
  const seen=new Set(),available=new Set();
  for(const [i,record] of log.frames.entries()){
    checkRecord(record,i);
    check(!seen.has(record.frame),'Repeated snapshot frame '+record.frame+'. Split runs by session and actor.');
    seen.add(record.frame);
    for(const key of Object.keys(record)) available.add(key);
  }
  const headers=columns.filter(key=>available.has(key));
  const channels=headers.map((key,column)=>({column,key,unit:fields[key][0],validityIndex:null})).filter(c=>c.key!=='elapsed_seconds');
  return {
    id,label:'CARLA · '+log.map+' · Actor '+log.actor_id,category:'vehicle',provenance:log.provenance,filename,sheet:'Capture frames',
    headers,rows:log.frames.map(r=>headers.map(key=>r[key]??null)),timeIndex:headers.indexOf('elapsed_seconds'),
    timeUnit:'s',rateHz:log.rate_hz,channels,anchors:log.anchors.map(a=>({local:a.local,study:a.study})),
    spatial:{frame:'world',axes:'carla',calibrated:true,width:null,height:null},
    carla:{schema,version:log.version,map:log.map,actor_id:log.actor_id}
  };
}

export async function carlaDocument(file){
  check(file && /\.json$/i.test(file.name) && file.size>0 && file.size<=32*1024**2,'Select a local CARLA export in JSON up to 32 MiB.');
  let log;
  try {log=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))}
  catch {throw Error('Invalid export. Use UTF-8 JSON with the example schema.')}
  return log;
}
export async function readCarla(file){
  return carlaSource(await carlaDocument(file),file.name);
}

export function carlaFixture(){
  const frames=[];
  const round=n=>Math.round(n*1e5)/1e5;
  for(let f=90;f<150;f++){
    if(f===121) continue;
    const t=(f-90)/20,steer=round(.3*Math.sin(t*2)),available=f!==125;
    frames.push({
      frame:f,elapsed_seconds:f/20,arrival_seconds:round(f/20+(f===119?.09:.015)),
      vehicle_x:round(50+t*12),vehicle_y:round(-7+.3*Math.sin(2*t)),vehicle_z:.4,speed:12,
      weather:f<120?'Day':'Night',sun_altitude_angle:f<120?50:-15,precipitation:0,
      control_frame:available?f:null,applied_steer:available?steer:null,
      applied_throttle:available?.18:null,applied_brake:available?0:null,
      machine_steer:steer,human_throttle:.18,lateral_authority:'machine',longitudinal_authority:'human',
      mode:'steering',override:'none'
    });
  }
  frames.sort((a,b)=>a.arrival_seconds-b.arrival_seconds);
  return {schema,version:'0.9.16',map:'Synthetic route',actor_id:7,rate_hz:20,provenance:'SIMULATED',anchors:[{local:4.5,study:0}],frames};
}

// A synthetic, in-memory delivery exercise only. Never opens a socket or advances a simulator.
export function replayCarlaFixture(receive,finish,schedule=setTimeout,cancel=clearTimeout){
  const {frames,...metadata}=carlaFixture();
  const arrived=[];
  let timer,stopped=false;
  function step(){
    if(stopped) return;
    const record=frames[arrived.length];
    arrived.push(record);
    receive(record,arrived.length,frames.length);
    if(stopped) return;
    if(arrived.length===frames.length) finish({...metadata,frames:arrived});
    else timer=schedule(step,Math.round((frames[arrived.length].arrival_seconds-record.arrival_seconds)*1000));
  }
  timer=schedule(step,0);
  return ()=>{stopped=true;cancel(timer)};
}
