// A sample is the left edge of a half-open bin. Accumulate integer bin counts
// first, then convert boundaries to seconds. There is no extra sample at 38 s.
export const keys = Object.freeze(['leftEye','rightEye','leftHand','rightHand','leftFoot','rightFoot']);
const ids = ['A','B'];
const priority = ['visible','invalid','unknown','blocked','outside'];
const defaultReason = {
  visible:'Clear view', outside:'Outside frame', blocked:'Obstruction',
  invalid:'Invalid geometry', unknown:'No observation'
};

function reading(record){
  let status = typeof record === 'string' ? record : record?.status;
  if(status === 'occluded') status = 'blocked';
  if(status === 'out-of-frame') status = 'outside';
  if(!priority.includes(status)) status = 'unknown';
  return {status,reason:record?.reason || defaultReason[status]};
}

// A single clear view proves visibility. A blind interval requires known
// failures on every channel. When a view exists but is blocked, preserve
// the obstruction instead of classifying the union as out of frame.
export function union(records){
  if(!records?.length) return reading(null);
  const observations = Array.from(records,reading);
  const status = priority.find(s=>observations.some(o=>o.status===s));
  const reasons = observations.filter(o=>o.status===status).map(o=>o.reason);
  return {status,reason:[...new Set(reasons)].join(' + ')};
}

export function stats(records,hz){
  if(!Number.isFinite(hz) || hz<=0) throw new RangeError('Expected a positive sample rate in Hz');
  const counts = {visible:0, outside:0, blocked:0, invalid:0, unknown:0};
  let run=0, longest=0, start=null, end=null, first=null, reason='';
  for(let i=0;i<records.length;i++){
    const observation=reading(records[i]);
    counts[observation.status]++;
    if(observation.status!=='blocked' && observation.status!=='outside'){
      run=0;
      continue;
    }
    if(first===null){
      first=i/hz;
      reason=observation.reason;
    }
    if(++run>longest){
      longest=run;
      start=(i+1-run)/hz;
      end=(i+1)/hz;
    }
  }
  const known=records.length-counts.invalid-counts.unknown;
  const pct=known ? 100*counts.visible/records.length : null;
  const durations=Object.fromEntries(Object.entries(counts).map(([k,n])=>[k,n/hz]));
  return {...durations,pct,longest:longest/hz,start,end,first,reason};
}

function difference(a,b){
  if(a.invalid || a.unknown || b.invalid || b.unknown || a.pct===null || b.pct===null) return null;
  return a.pct-b.pct;
}

// Input frames contain A and B arrays, each with one six-key array per
// camera. Index by landmark identity so missing points cannot shift a row.
export function compare(frames,hz,setups){
  const result={A:{},B:{}};
  for(const id of ids){
    const n=setups?.[id]?.cameras?.length ??
      frames.reduce((max,frame)=>Math.max(max,frame?.[id]?.length || 0),1);
    for(const key of keys){
      const cameras=Array.from({length:n},(_,j)=>{
        const series=Array.from(frames,frame=>{
          const observed=frame?.[id]?.[j];
          const hit=Array.isArray(observed) ? observed.find(r=>r?.key===key) : null;
          return reading(hit);
        });
        return {...stats(series,hz),series};
      });
      const series=Array.from(frames,(_,i)=>union(cameras.map(camera=>camera.series[i])));
      const summary=stats(series,hz);
      const base=cameras[0] || summary;
      result[id][key]={...summary,series,cameras,base,
        gain:difference(summary,base),delta:difference(summary,result.A[key] || summary)};
    }
  }
  return result;
}

function cell(value){
  if(value==null) return '';
  // Keep numbers numeric and unrounded. Neutralize formula-like label text
  // when the file is opened directly in spreadsheet software.
  let text=String(value);
  if(typeof value==='string' && /^\s*[=+@-]/.test(text)) text="'"+text;
  return /[",\r\n]/.test(text) ? '"'+text.replaceAll('"','""')+'"' : text;
}

// A single rectangular CSV. Each row has a type, with stable setup,
// camera and landmark keys joining the detailed series to its metadata.
export function reportCSV({setups,frames,hz,version}){
  const result=compare(frames,hz,setups);
  const columns=[
    'row_type','setup','camera','landmark','required','bin_start_s','bin_end_s','status','reason',
    'visible_s','out_of_frame_s','occluded_s','invalid_s','unknown_s','coverage_pct',
    'first_failure_s','first_failure_cause','longest_blind_s','blind_start_s','blind_end_s',
    'gain_over_camera_1_pp','change_from_A_union_pp',
    'position_x_m','position_y_m','position_z_m','target_x_m','target_y_m','target_z_m',
    'quaternion_x','quaternion_y','quaternion_z','quaternion_w','vertical_fov_deg','aspect','near_m','far_m',
    'metadata_key','metadata_value'
  ];
  const rows=[columns.join(',')];
  const row=data=>rows.push(columns.map(k=>cell(data[k])).join(','));
  const metadata={
    report:'DriverScope Camera Coverage & Placement Lab v5',
    scenario_version:version, sample_hz:hz, bin_count:frames.length, duration_s:frames.length/hz,
    sampling:'Scripted poses at bin start, intervals [start,end), no sample at terminal endpoint',
    coordinates:'Vehicle coordinates in metres. +X driver left, +Y up, +Z forward. Quaternion XYZW, camera local -Z looks forward.',
    units:'Time in seconds, vertical FOV in degrees, coverage in percent, gain and change in percentage points',
    landmarks:'One geometric sightline per eye, palm and instep per camera. No body-area, detection or compliance inference.',
    geometry:'Near-plane to target segment. Neutral head, approximate limbs and modeled opaque equipment. Transparent cutaway shell excluded.',
    placement:'Optical centre at script start. Approximate enclosure by wheel, pedals, seat, belt, dashboard and console. No moving clearance or housing test.',
    statuses:'visible = clear sightline, outside = out of frame, blocked = occluded, invalid = unusable geometry, unknown = missing or indeterminate',
    union:'Per landmark and bin. Any visible wins, then invalid, unknown, blocked, outside in order.',
    coverage:'Visible bins divided by all bins. Lower bound when partially unknown or invalid. Blank if no known observations.',
    blind:'Continuous outside or blocked bins only. Earliest longest tie wins. Blank boundaries mean no blind interval.',
    comparisons:'Union minus camera 1 within setup, and union minus setup A union. Blank if either series has invalid or unknown bins.',
    required:'A required flag marks a selected point for that setup. All six landmarks are exported.'
  };
  for(const [metadata_key,metadata_value] of Object.entries(metadata))row({row_type:'metadata',metadata_key,metadata_value});
  for(const setup of ids){
    const config=setups[setup];
    config.cameras.forEach((camera,index)=>{
      const [position_x_m,position_y_m,position_z_m]=camera.position;
      const [target_x_m,target_y_m,target_z_m]=camera.target;
      const [quaternion_x,quaternion_y,quaternion_z,quaternion_w]=camera.quaternion;
      row({row_type:'camera',setup,camera:index+1,position_x_m,position_y_m,position_z_m,
        target_x_m,target_y_m,target_z_m,quaternion_x,quaternion_y,quaternion_z,quaternion_w,
        vertical_fov_deg:camera.fov,aspect:camera.aspect,near_m:camera.near,far_m:camera.far});
    });
    const required=new Set(config.required ?? keys);
    for(const landmark of keys){
      const summary=result[setup][landmark];
      const write=(s,camera)=>{
        const fields={setup,camera,landmark,required:required.has(landmark)};
        row({...fields,row_type:'summary',visible_s:s.visible,out_of_frame_s:s.outside,occluded_s:s.blocked,
          invalid_s:s.invalid,unknown_s:s.unknown,coverage_pct:s.pct,first_failure_s:s.first,
          first_failure_cause:s.reason,longest_blind_s:s.longest,blind_start_s:s.start,blind_end_s:s.end,
          gain_over_camera_1_pp:s.gain,change_from_A_union_pp:s.delta});
        s.series.forEach(({status,reason},i)=>{
          row({...fields,row_type:'sample',bin_start_s:i/hz,bin_end_s:(i+1)/hz,status,reason});
        });
      };
      summary.cameras.forEach((c,i)=>write(c,i+1));
      write(summary,'union');
    }
  }
  return rows.join('\r\n')+'\r\n';
}
