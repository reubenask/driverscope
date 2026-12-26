import {duration,pedalsAt} from './motion.js';

export const header='channel,timestamp_s,clock,offset_ms,rate_hz,unit,value,status,source';
export const limits=Object.freeze({bytes:2*1024*1024,rows:32000});
const gravity=9.80665;
// Input bounds for this local experiment, in canonical units. These are
// parser limits, not assumptions about safe driving or sensor accuracy.
const travel={unit:'%',max:100,scale:{'%':1,fraction:100}};
const formats={
  foot:travel,brake:travel,
  speed:{unit:'km/h',max:1000,scale:{'km/h':1,'m/s':3.6}},
  decel:{unit:'m/s2',max:100,scale:{'m/s2':1,g:gravity}}
};
const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

// All allowed fields are single-line ASCII tokens. Quoting a token is
// fine, but no valid field can contain a comma, quote or embedded newline.
// Errors name the row and field without reflecting untrusted file contents.
export function parseSignals(csv){
  if(typeof csv!=='string')throw new TypeError('Expected CSV text');
  if(csv.length>limits.bytes||new TextEncoder().encode(csv).length>limits.bytes){
    throw new Error('CSV exceeds 2 MiB');
  }
  const lines=csv.replace(/^\uFEFF/,'').split(/\r?\n/,limits.rows+3);
  if(lines.at(-1)==='')lines.pop();
  if(lines[0]!==header)throw new Error('Expected CSV header '+header);
  if(lines.length<2)throw new Error('CSV contains no samples');
  if(lines.length>limits.rows+1)throw new Error('CSV exceeds 32,000 data rows');
  const channels=new Map();
  for(let i=1;i<lines.length;i++){
    const fail=message=>{throw new Error('Row '+(i+1)+' · '+message)};
    function number(text,label,min,max){
      const n=Number(text);
      if(!decimal.test(text)||!Number.isFinite(n))fail('Expected a finite number for '+label);
      if(n<min||n>max)fail(label+' must be between '+min+' and '+max);
      return n;
    }
    const fields=lines[i].split(',',10);
    if(fields.length!==9)fail('Expected nine fields');
    const [id,time,clock,offset,rate,sourceUnit,raw,status,source]=fields.map(token=>
      token.length>=2&&token.startsWith('"')&&token.endsWith('"')?token.slice(1,-1):token);
    if(!Object.hasOwn(formats,id))fail('Unknown channel');
    const {unit,max,scale}=formats[id];
    if(!Object.hasOwn(scale,sourceUnit))fail('Unsupported unit for '+id);
    if(clock!=='scenario'&&clock!=='device')fail('Clock must be scenario or device');
    if(source!=='synthetic'&&source!=='user')fail('Source must be synthetic or user');
    if(!['ok','missing','unavailable'].includes(status))fail('Unknown sample status');
    const t=number(time,'timestamp_s',0,86400);
    const hz=number(rate,'rate_hz',.1,1000);
    const offsetMs=offset===''?null:number(offset,'offset_ms',-86400000,86400000);
    if(clock==='scenario'&&offsetMs!==0)fail('Scenario clock requires offset_ms of 0');
    let value=null;
    if(status==='ok'){
      const factor=scale[sourceUnit];
      value=number(raw,'value',0,max/factor)*factor;
    }else if(raw!=='')fail('Leave value blank for missing or unavailable samples');

    // Keep the original clock and any surrounding samples. The resampler
    // selects [30,38) after alignment, never by clipping raw device time.
    if(!channels.has(id))channels.set(id,{id,unit,sourceUnit,hz,clock,offsetMs,source,samples:[]});
    const c=channels.get(id);
    if(c.sourceUnit!==sourceUnit||c.hz!==hz||c.clock!==clock||c.offsetMs!==offsetMs||c.source!==source){
      fail('Inconsistent metadata for '+id);
    }
    const last=c.samples.at(-1);
    if(last&&t===last.t)fail('Duplicate timestamp for '+id);
    if(last&&t<last.t)fail('Out-of-order timestamp for '+id);
    c.samples.push({t,value,status});
  }
  return Object.keys(formats).filter(id=>channels.has(id)).map(id=>channels.get(id));
}

// Same transfer, brake travel, speed and 1 ms forward difference as Twin
// Signals. Integer millisecond ticks avoid cumulative drift at mixed rates.
const examples=[
  {id:'foot',hz:20,alt:'fraction',read:s=>s.transfer*100},
  {id:'brake',hz:40,alt:'fraction',shiftMs:250,read:s=>s.brake*100},
  {id:'speed',hz:10,alt:'m/s',read:s=>s.speed},
  {id:'decel',hz:20,alt:'g',shiftMs:375,
    read:(s,t)=>Math.max(0,(s.speed-pedalsAt(Math.min(t+.001,duration)).speed)/.0036)}
];
export function syntheticCSV(example='clean'){
  if(example!=='clean'&&example!=='gaps')throw new Error('Unknown synthetic example');
  const gaps=example==='gaps';
  const rows=[header];
  for(const {id,hz,read,alt,shiftMs=0} of examples){
    const {unit,scale}=formats[id];
    const sourceUnit=gaps?alt:unit;
    const shift=gaps?shiftMs:0;
    // Deliberately withhold the deceleration clock offset in the gaps file.
    const offset=gaps&&id==='decel'?'':shift;
    for(let ms=30000;ms<duration*1000;ms+=1000/hz){
      const t=ms/1000;
      let status='ok';
      if(gaps&&id==='foot'&&ms>=31250&&ms<31700)status='missing';
      if(gaps&&id==='speed'&&ms>=33000&&ms<33800)status='unavailable';
      const value=status==='ok'?read(pedalsAt(t),t)/scale[sourceUnit]:'';
      rows.push([id,(ms+shift)/1000,shift?'device':'scenario',offset,hz,sourceUnit,value,status,'synthetic'].join(','));
    }
  }
  return rows.join('\n')+'\n';
}
