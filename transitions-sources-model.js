// The source adapter only replaces scores. The road, rig and simulated control
// history never consume observations. Calculations stay in wet-dwam-model.
import {body,demoScales,eyeConsistency,estimate,fit,groups,modes,resources,unitLabels} from './wet-dwam-model.js'

const keys=Object.keys(modes)
const check=(ok,message)=>{if(!ok)throw new Error(message)}
const fields=['fixation','visits','pupil','pupilBins','blinkEnds','coverage']
const units={fixation:'ratio',visits:'count',pupil:'mm from rest',pupilBins:'count',blinkEnds:'count',coverage:'ratio',
 ...Object.fromEntries(body.map(k=>[k,unitLabels[k]]))}
const format='driverscope.workload/1'
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const seriesByMode=fn=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
const packet=({fixation,visits,pupil,pupilBins,blinkEnds,coverage,motion})=>({fixation,visits,pupil,pupilBins,blinkEnds,coverage,motion})
const unitRange=n=>Number.isFinite(n)&&n>=0&&n<=1
const count=n=>Number.isSafeInteger(n)&&n>=0
const valid={fixation:unitRange,visits:count,pupil:Number.isFinite,pupilBins:n=>count(n)&&n<=5,blinkEnds:count,coverage:unitRange}
const indexModes={Manual:[false,false],ACC:[false,true],LKA:[true,false],NOP:[true,true]}
function templates(base){
 return seriesByMode(mode=>{
  const [lat,lon]=indexModes[mode]
  return base({steering:lat?'System':'Driver',pedals:lon?'System':'Driver',modeSince:0,phase:'driving'},0).row.series
 })
}

export function example(base,duration=380){
 const data=templates(base)
 return {schema:format,provenance:'SIMULATED',clock:'drive seconds',scope:'one participant',
  units:structuredClone(units),scales:structuredClone(demoScales),
  rows:Array.from({length:duration},(_,t)=>({t,allocation:'demo',
   conditions:seriesByMode(k=>structuredClone(packet(data[k][t%38])))}))}
}

// Null means unobserved. A missing value never becomes a measured zero.
// Preserve other body regions if one entire region or indicator is missing.
function checkedMetrics(s){
 if(s===null)return null
 check(isObject(s),'Supply one observation per condition, or null.')
 const copy={motion:{}}
 for(const key of fields){
  const value=s[key]
  check(value===null||valid[key](value),'Check '+key+' and its units. Use null for a missing value.')
  copy[key]=value
 }
 for(const key of body){
  const values=s.motion?.[key]
  if(values===null)continue
  check(Array.isArray(values)&&values.length===groups[key].length&&Array.from(values).every(x=>x===null||Number.isFinite(x)&&x>=0),
   'Check the '+key+' motion indicators and units. Use null for a missing region.')
  copy.motion[key]=[...values]
 }
 return copy
}

// A usable 200 ms bin needs at least one distinct valid sample. Coverage
// counts seconds on the existing 100 Hz grid unless another grid is declared.
// These are screening assumptions, not fitted parameters of the score.
export const defaultQuality=Object.freeze({minCoverage:.8,minPupilBins:3})
function checkedQuality(settings={}){
 const {minCoverage,minPupilBins}={...defaultQuality,...settings}
 check(unitRange(minCoverage)&&count(minPupilBins)&&minPupilBins>=1&&minPupilBins<=5,
  'Use 0–100% coverage and one to five whole pupil bins.')
 return {minCoverage,minPupilBins}
}
function eyeIssue(s,quality,hz){
 if(!s)return 'Missing eye observation'
 if(s.coverage===null)return 'Unknown eye coverage'
 if(s.pupilBins===null)return 'Unknown pupil bins'
 const issue=eyeConsistency(s,hz)
 if(issue)return issue
 if(!s.coverage||s.coverage<quality.minCoverage)return 'Insufficient eye coverage'
 if(s.pupilBins<quality.minPupilBins)return 'Too few usable pupil bins'
 if(fields.some(k=>s[k]===null))return 'Missing eye indicator'
 return null
}
function frozenReference(ref,provenance){
 if(ref==null)return null
 check(ref.kind==='independent'&&ref.provenance===provenance,'Use an independent reference with matching provenance.')
 const centers={}
 for(const k of resources){
  const v=ref.centers?.[k]
  check(Array.isArray(v)&&v.length===groups[k].length&&Array.from(v).every(Number.isFinite)&&
   (k==='V'?unitRange(v[0])&&v[1]>=0&&v[3]>=0:v.every(x=>x>=0)),'Check the independent reference means for '+k+'.')
  centers[k]=Object.freeze([...v])
 }
 return Object.freeze({kind:'independent',provenance,centers:Object.freeze(centers)})
}

export function workloadData(source){
 check(source?.schema===format&&['RECORDED','SIMULATED'].includes(source.provenance),'Choose a workload JSON file with declared provenance.')
 check(source.clock==='drive seconds'&&source.scope==='one participant','Align one participant to the drive clock first.')
 for(const [key,value] of Object.entries(units))check(JSON.stringify(source.units?.[key])===JSON.stringify(value),'Check units for '+key+'.')
 const provenance=source.provenance
 const eyeHz=source.eyeHz===undefined?100:source.eyeHz
 check(count(eyeHz)&&eyeHz>=5,'Supply the number of scheduled eye samples per second.')
 const model=source.scales==null?null:fit(undefined,[],source.scales)
 const reference=frozenReference(source.reference,provenance)
 const rows=new Map()
 let through=0
 function append(raw,now){
  check(count(raw?.t)&&raw.t<Number.MAX_SAFE_INTEGER&&raw.t>=through,'Seconds must be unique, increasing and begin at or after zero.')
  const t=raw.t
  if(now!==undefined)check(Number.isFinite(now)&&t+1<=now&&now<t+3,'The live second is incomplete or stale. Check drive-clock alignment.')
  check(keys.includes(raw.allocation)||raw.allocation===null||provenance==='SIMULATED'&&raw.allocation==='demo',
   'Specify the observed allocation or null. Only simulations can follow the animated mode.')
  if(Object.hasOwn(raw,'observation')){
   check(!Object.hasOwn(raw,'conditions'),'Choose one observation or a set of matched conditions.')
   rows.set(t,{allocation:raw.allocation,observation:checkedMetrics(raw.observation)})
  }else{
   check(isObject(raw.conditions)&&Object.keys(raw.conditions).length===4,'Supply four condition slots, or use observation for a single trajectory.')
   const conditions=seriesByMode(key=>checkedMetrics(raw.conditions[key]))
   rows.set(t,{allocation:raw.allocation,conditions})
  }
  through=t+1
 }
 return {model,rows,append,provenance,reference,eyeHz,get through(){return through}}
}

export function readSource(source){
 const data=workloadData(source)
 check(Array.isArray(source.rows)&&source.rows.length>0,'The file contains no complete one-second records.')
 for(const row of source.rows)data.append(row)
 return data
}

export const zero={pupil:0,head:0,upper:0,lower:0}
const blank=()=>({V:null,head:null,upper:null,lower:null,motionEnd:null})
const exposure=s=>s.arStyle!=='none'&&s.arFault!=='off'
function perturb(sample,settings){
 return {...sample,pupil:sample.pupil===null?null:sample.pupil+settings.pupil,
  motion:Object.fromEntries(body.map(k=>[k,sample.motion[k].map(x=>x*(1+settings[k]/100))]))}
}

// A bounded slice keeps long drives causal. The first included second
// remains on the two-second physical grid even when the end is odd.
function scoreWindow({proxy,model,first,end,horizon,at}){
 if(end-first<2)return blank()
 const conditions=keys.map(mode=>({id:'aligned',mode,
  series:Array.from({length:end-first},(_,i)=>({...at(mode,first+i),t:i}))}))
 const row=conditions.find(r=>r.mode===proxy)
 const result=estimate(row,end-first,{...model,conditions},horizon)
 const score=blank()
 for(const k of resources)if(Number.isFinite(result[k]))score[k]=result[k]
 if(body.some(k=>score[k]!==null))score.motionEnd=end-(end-first)%2
 return score
}

// An independent reference is a separate descriptive contrast. Never build
// a synthetic quartet from one trajectory or refit its center on the stream.
function referenceScores(r,model,reference){
 if(!reference||!model)return null
 const values={}
 for(const k of resources){
  values[k]=null
  const vector=k==='V'&&r.eyeSeconds>=2?[r.FR,r.VR,r.PS,r.BR]:r.rawMotion[k]
  if(!vector?.every(Number.isFinite))continue
  const {signed,spread}=model.calibration[k]
  const v=vector.reduce((sum,x,i)=>sum+signed[i]*(x-reference.centers[k][i])/spread[i],0)
  if(Number.isFinite(v))values[k]=v
 }
 return values
}
const unsupported=s=>['conditional','automated','future'].includes(s.mode)
function importedWindow(data,settings,state,proxy,first,end,horizon){
 const {model,reference,eyeHz,rows}=data
 const last=rows.get(end-1)
 const selected=row=>row?.allocation==='demo'?proxy:row?.allocation
 const observed=last?.observation??last?.conditions?.[selected(last)]??null
 const restriction=!proxy?'Automatic stop':data.provenance==='RECORDED'&&unsupported(state)?'Unsupported higher mode':null
 const mismatch=row=>!row?'Missing second':!selected(row)?'Unknown allocation':selected(row)!==proxy?'Conflicting allocation':null
 const current=restriction||mismatch(last)||(end<=first?'Waiting for a complete second':null)
 const badEye=eyeIssue(observed,settings,eyeHz)
 const quality={allocation:last?.allocation??null,trajectory:last?.conditions?'conditions':last?'single':null,
  coverage:observed?.coverage??null,pupilBins:observed?.pupilBins??null,eyeIssue:badEye,alignment:current,
  matchedInputs:last?.conditions?keys.filter(k=>last.conditions[k]).length:0,
  start:Math.min(first,end),end,eyeSeconds:0,windowCoverage:null,usablePupilBins:null,
  windowsByRegion:Object.fromEntries(body.map(k=>[k,0])),reasons:{}}
 const out={...blank(),quality,observed,reference:reference&&model?Object.fromEntries(resources.map(k=>[k,null])):null}
 if(current){
  for(const k of resources)quality.reasons[k]=current
  return out
 }
 const length=end-first
 const conditions=keys.map(mode=>({mode,id:'aligned',eyeHz,series:[]}))
 let recentIssue
 for(let i=0;i<length;i++){
  const row=rows.get(first+i),issue=mismatch(row)
  if(issue)recentIssue=issue
  for(const c of conditions){
   const packet=issue?null:row.conditions?row.conditions[c.mode]:proxy===c.mode?row.observation:null
   const reason=eyeIssue(packet,settings,eyeHz)
   if(!issue&&packet&&reason)recentIssue=c.mode+' · '+reason
   c.series.push(packet?{...packet,t:i,coverage:reason?null:packet.coverage}:{t:i})
  }
 }
 const row=conditions.find(c=>c.mode===proxy)
 // With no pooled scales observe the original indicators only. An empty
 // condition set disables all centering in the shared estimator.
 const r=estimate(row,length,model?{...model,conditions}:{conditions:[]},horizon)
 quality.eyeSeconds=r.eyeSeconds
 quality.usablePupilBins=r.eyeSeconds?r.pupilBins:null
 quality.windowCoverage=r.coverage
 quality.windowsByRegion=r.windowsByRegion
 const calibration=quality.matchedInputs<4?'Four matched conditions required':!model?'Missing pooled scales':null
 for(const k of resources){
  if(Number.isFinite(r[k]))out[k]=r[k]
  else quality.reasons[k]=(k==='V'&&(badEye||recentIssue))||calibration||r.reasons[k]||'Insufficient valid data'
 }
 if(body.some(k=>out[k]!==null))out.motionEnd=end-length%2
 out.reference=referenceScores(r,model,reference)
 return out
}

export function workloadSource(base){
 let quality=checkedQuality()
 let kind='demo',data,settings={...zero},fiction,stream
 const cache=new Map()
 const simulated=fit()
 const experiment=()=>kind==='hypothetical'&&Object.values(settings).some(v=>v!==0)
 const imported=()=>kind==='recorded'||kind==='live'
 function choose(next,opts={}){
  check(['demo','hypothetical','recorded','live'].includes(next),'Choose a workload source.')
  const values={...zero,...opts.settings}
  for(const k of Object.keys(zero))check(Number.isFinite(values[k])&&Math.abs(values[k])<=(k==='pupil'?1:100),'Check the input changes.')
  quality=checkedQuality(opts.quality??(kind===next?quality:defaultQuality))
  kind=next
  settings=values
  data=opts.data
  stream=opts.stream
  cache.clear()
 }
 function info(){
  const sample=data?.provenance==='SIMULATED'
  const unready=!data
  if(imported())return {
   kind,exportable:false,provenance:unready?'UNKNOWN':sample?'SIMULATED':kind==='live'?'LIVE':'RECORDED',
   label:unready?'Waiting for data':sample?'Fictional '+(kind==='live'?'stream':'file'):kind==='live'?'Local stream':'Recorded metrics',
   note:'The avatar and road stay simulated. Verify the source clock and logged allocation independently. Recorded scores exclude higher automation, conflicting control roles and automatic stops.',
   quality:{...quality},eyeHz:data?.eyeHz??null,reference:data?.reference??null,
   seconds:data?.rows.size??0,gaps:data?data.through-data.rows.size:0,
   scales:data?.model?Object.fromEntries(resources.map(k=>[k,[...data.model.calibration[k].spread]])):null
  }
  if(kind==='hypothetical')return {kind,label:'AR hypothesis',note:'Fictional changes apply only while AR is enabled and available. You set their size and direction.',
   provenance:'SIMULATED',exportable:true,settings:{...settings}}
  return {kind,label:'Fictional driver',provenance:'SIMULATED',exportable:true,note:'D01 uses four fictional control allocations. AR has no assigned effect.'}
 }
 function score(state,proxy,end,start=null){
  if(imported()){
   if(!data)return blank()
   const anchor=Math.ceil(state.modeSince)
   const first=start??Math.max(anchor,end-(end-anchor)%2-6)
   const key=[proxy,state.mode,first,end,start,Math.min(end,data.through)].join('/')
   if(!cache.has(key))cache.set(key,importedWindow(data,quality,state,proxy,first,end,start===null?6:2))
   return cache.get(key)
  }
  if(!proxy)return blank()
  const offset=Math.ceil(state.modeSince)
  const epoch=offset+38*Math.floor(((start??end)-offset)/38)
  const anchor=experiment()?Math.max(epoch,Math.ceil(state.arSince??0)):epoch
  if(end-anchor<2||start!==null&&start<anchor)return blank()
  const first=start??Math.max(anchor,end-(end-anchor)%2-6)
  const key=[proxy,first,end,start,experiment()&&exposure(state)].join('/')
  if(cache.has(key))return cache.get(key)
  const at=(mode,t)=>{
   const s=(fiction??=templates(base))[mode][t-epoch]
   return mode===proxy&&exposure(state)?perturb(s,settings):s
  }
  const value=scoreWindow({proxy,model:simulated,first,end,horizon:start===null?6:2,at})
  cache.set(key,value)
  return value
 }
 function signalAt(state,t){
  const result=base(state,t)
  if(!imported()&&!experiment())return result
  const {proxy}=result.score
  return {...result,score:{proxy,...score(state,proxy,Math.floor(t))}}
 }
 signalAt.block=(state,start,grid='mode')=>{
  if(!imported()&&!experiment())return base.block(state,start,grid)
  const offset=Math.ceil(state.modeSince)
  const anchor=grid==='request'&&state.phase==='request'?Math.ceil(state.requestAt):offset
  if(start<offset||start<anchor||(start-anchor)%2||(!imported()&&(start-offset)%38>36))return null
  const {proxy}=base(state,start).score
  if(!proxy)return null
  const result=score(state,proxy,start+2,start)
  if(resources.every(k=>result[k]===null))return null
  const {motionEnd,observed,reference,quality,...values}=result
  return {start,end:start+2,proxy,...values}
 }
 signalAt.info=info
 signalAt.checkAR=experiment
 signalAt.tick=(t,state)=>stream?.(t,state)
 return {signalAt,choose,setQuality(settings){quality=checkedQuality(settings);cache.clear()},invalidate:()=>cache.clear(),get data(){return data}}
}

export function derive(info,values){
 check(!info.exportable&&info.seconds>0,'Load aligned measurements first.')
 return {schema:'driverscope.workload-scores/1',source:info,clock:'drive seconds',status:'Provisional',
  method:'Equal-weight rolling VWI and regional PWR. Up to six completed seconds, anchored on mode change. PWR holds odd seconds. Missing data stays null.',
  units:structuredClone(units),
  screening:'Provisional per-second eye coverage and usable bin requirements. Invalid eyes do not suppress valid motion. Counts refer to the selected trajectory. Raw values describe the completed second before t.',
  contrast:'Independent reference differences use signed equal-weight standardized indicators. They are separate from matched VWI and PWR. Physical centers and scales use log(1 + two-second mean).',
  audit:values.map(({t,quality,observed,reference})=>({t,quality,observed,reference})),
  samples:values.map(({t,V,head,upper,lower,motionEnd})=>({t,V,head,upper,lower,motionEnd}))}
}
