import {validateQuality} from './wet-quality.js'

export const categories={eye:'Eye tracking',body:'Body motion',vehicle:'Vehicle telemetry',video:'Video',summary:'Survey or summary',event:'Events',other:'Other'}
export const types=['auto','scalar','categorical','event','vector','pose']
export const frames=['unknown','vehicle','world','camera','image']
export const axes={unknown:'Unknown',xyz:'Right-handed · right, up, toward viewer',carla:'Left-handed · forward, right, up'}
export const presetSchema='driverscope.mapping/1'
export const spatialKeys=['head','neck','chest','pelvis','vehicle','gaze_origin','gaze_dir',...['left','right'].flatMap(side=>['shoulder','elbow','wrist','hand','hip','knee','ankle','heel','toe'].map(b=>side+'_'+b))]
 .flatMap(j=>['x','y','z',...(j.startsWith('gaze_')?[]:['qx','qy','qz','qw'])].map(a=>j+'_'+a))
export function preset(source){
 const {headers,timeIndex,timeUnit,rateHz,channels,category,spatial,epoch,headerRow}=source
 // Never carry timing anchors, validity results or calibration across trials.
 return {schema:presetSchema,headers,timeIndex,timeUnit,rateHz,channels,category,spatial:{...spatial,calibrated:false},epoch,headerRow}
}
export function checkPreset(p,headers){
 if(p.schema!==presetSchema||JSON.stringify(p.headers)!==JSON.stringify(headers))throw Error('Preset requires the same column names and order. Check the header row.')
 if(!Array.isArray(p.channels)||!p.channels.length||!Number.isInteger(p.timeIndex)||p.timeIndex<0||p.timeIndex>=headers.length)throw Error('Invalid mapping preset.')
 for(const c of p.channels){
  if(!c||!Number.isInteger(c.column)||c.column===p.timeIndex||!headers.hasOwnProperty(c.column)||typeof c.key!=='string'||typeof c.unit!=='string'||(c.validityIndex!=null&&(!Number.isInteger(c.validityIndex)||!headers.hasOwnProperty(c.validityIndex))))throw Error('Invalid channel in preset.')
  validateQuality(c,headers,p.timeIndex)
 }
 return p
}
// Compare identifiers as written. A study's planned trial code and the
// acquisition system's original run ID belong to separate namespaces.
const domain=header=>{
 const k=header.toLowerCase().replace(/[^a-z0-9]/g,'')
 if(/^(participant|driver|subject)(id|code)?$/.test(k))return 'participant'
 if(/^session(id|code)?$/.test(k))return 'session'
 if(/^(trial|run)(id|code)?$/.test(k))return 'run'
}
export function identityOf(s){
 const result={}
 const put=(key,value)=>{
  const code=String(value??'').trim()
  if(!code||/^(n\/?a|unknown|not recorded|null|unavailable)$/i.test(code))return
  if(result[key]&&result[key]!==code)throw Error('Multiple values in the '+key+' identifiers. Split the table by participant, session and run before import.')
  result[key]=code
 }
 for(const field of ['participantId','sessionId','trialId','runId','participantCode','sessionCode','participant_id','session_id','trial_id','run_id'])put(domain(field),s[field])
 s.headers.forEach((name,i)=>{
  const keys=new Set([domain(name),...s.channels.filter(c=>c.column===i).map(c=>domain(c.key))])
  keys.delete(undefined)
  for(const key of keys)for(const row of s.rows)put(key,row[i])
 })
 return result
}
export function validateTrial(study){
 const trials=new Set(study.sources.map(s=>s.trial?.trim()).filter(Boolean))
 if(trials.size>1)throw Error('Conflicting trial codes. Open a separate study for another participant or run.')
 const identity={}
 for(const s of study.sources){
  for(const [key,value] of Object.entries(identityOf(s))){
   if(identity[key]&&identity[key]!==value)throw Error('Conflicting '+key+' IDs across sources. Open a separate study for each participant, session and run.')
   identity[key]=value
  }
  if(s.spatial!=null){
   const f=s.spatial
   if(!frames.includes(f.frame)||!Object.hasOwn(axes,f.axes)||typeof f.calibrated!=='boolean'||[f.width,f.height].some(d=>d!=null&&!(Number.isFinite(d)&&d>0)))throw Error('Check calibration, reference frame, axes and image dimensions.')
  }
  for(const c of s.channels)if(c.type!=null&&!types.includes(c.type))throw Error('Unsupported channel type.')
 }
 if(study.aggregates!==undefined&&(!Array.isArray(study.aggregates)||study.aggregates.some(a=>!a||typeof a.label!=='string'||typeof a.key!=='string'||typeof a.unit!=='string'||!(a.value===null||Number.isFinite(a.value))||!['SIMULATED','RECORDED','UNKNOWN','ESTIMATED','LIVE'].includes(a.provenance))))throw Error('Check summary values and provenance.')
 if(study.protocol!==undefined&&(!study.protocol||['runs','observations','windows','evidence'].some(k=>!Array.isArray(study.protocol[k])||study.protocol[k].some(row=>!row||typeof row!=='object'||Array.isArray(row)))))throw Error('Invalid protocol records.')
}
export function aggregateMapper(host,entry,ctx,cancel){
 const {escape:e}=ctx, {tables,file}=entry
 const query=s=>host.querySelector(s)
 host.innerHTML='<form class="panel"><div class="line"><h2>Summary measurements</h2><button type="button" class="skip">Skip file</button></div><p>One result per row. Summaries appear in Compare without creating movements or timestamps.</p><div class="grid"><label>Sheet<select id="sheet">'+tables.map((t,i)=>'<option value="'+i+'">'+e(t.name)+'</option>').join('')+'</select></label><label>Header row<input id="row" type="number" value="1" min="1" required></label><label>Source type<select id="provenance"><option>UNKNOWN</option><option>SIMULATED</option><option>RECORDED</option><option>ESTIMATED</option></select></label></div><div class="grid" id="summaryFields"></div><button class="primary">Add summaries</button></form>'
 let headers,rows
 function fill(){
  const data=tables[+query('#sheet').value].rows
  const head=+query('#row').value-1
  query('#row').max=data.length-1
  headers=data[head]?.map(h=>String(h??''))||[];rows=data.slice(head+1)
  query('#summaryFields').innerHTML=['Metric','Value','Unit','Condition'].map((l,i)=>'<label>'+l+'<select id="sum'+i+'">'+(i>=2?'<option value="">Unknown</option>':'')+headers.map((h,n)=>'<option value="'+n+'" '+(h.toLowerCase()===l.toLowerCase()?'selected':'')+'>'+e(h)+'</option>').join('')+'</select></label>').join('')
 }
 fill()
 query('#sheet').onchange=query('#row').onchange=fill
 query('.skip').onclick=cancel
 query('form').onsubmit=event=>{
  event.preventDefault()
  const columns=[0,1,2,3].map(i=>query('#sum'+i).value)
  if(columns[0]===columns[1])return ctx.notice('Choose separate metric and value columns.',true)
  try{
   const batch=crypto.randomUUID()
   const added=rows.map((r,i)=>{
    const [key,v,unit,conditionLabel]=columns.map(n=>String(r[n]??'').trim())
    const value=v===''?null:Number(v)
    if(!key||(v!==''&&!Number.isFinite(value)))throw Error('Check metric and numerical value on row '+(i+ +query('#row').value+1))
    return {id:batch+'-'+i,label:key,key,unit,value,conditionLabel,conditionId:'',provenance:query('#provenance').value,filename:file.name,sheet:tables[+query('#sheet').value].name,headers,raw:r,columns}
   })
   ctx.addSummaries(added)
  }catch(err){ctx.notice(err.message,true)}
 }
}
