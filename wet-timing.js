// Diagnostic only. Neither model changes study anchors, samples or playback.
import {fitClock,parseTime,timingOrder} from './wet-time.js'

const finite=Number.isFinite
const text=x=>typeof x==='string' && !!x.trim()
const requireThat=(ok,message)=>{if(!ok)throw new Error(message)}
const versions=['SIMULATED','RECORDED','LIVE','ESTIMATED','UNKNOWN']
const units=['s','ms','us','ns','iso','clock','excel','frame']
const methods=['offset','affine']

export function timingExample(){
  return {
    source:{id:'timing-example',label:'Fictional camera',provenance:'SIMULATED',timeUnit:'s',rateHz:null,
      anchors:[{local:0.25,study:0},{local:120.274,study:120}]},
    event:{label:'Foot movement on camera',local:90.268,reference:90.010,referenceLabel:'Brake onset',referenceId:null,
      row:null,raw:null,sourceUncertaintyMs:6,referenceUncertaintyMs:6},
    check:{local:60.262,study:60}
  }
}

function inspect(source,event,check){
  requireThat(text(source?.id)&&text(source.label)&&versions.includes(source.provenance),'Choose a timing source with its provenance.')
  requireThat(units.includes(source.timeUnit) && (source.rateHz===null && source.timeUnit!=='frame' || finite(source.rateHz)&&source.rateHz>0),'Check the timing unit and sampling rate.')
  requireThat(Array.isArray(source.anchors),'Use clock pairs or an empty list for an unknown clock.')
  const fit=fitClock(source.anchors)
  requireThat(text(event?.label)&&text(event.referenceLabel)&&(event.referenceId===null||text(event.referenceId)),'Name the two events.')
  requireThat(finite(event.local)&&finite(event.reference),'Enter the source event and the reference event in seconds.')
  requireThat([event.sourceUncertaintyMs,event.referenceUncertaintyMs].every(x=>x===null||finite(x)&&x>=0),'Use nonnegative bounds in ms or leave them blank for unknown.')
  if(event.row===null)requireThat(event.raw===null,'A raw time needs a source data row.')
  else requireThat(Number.isSafeInteger(event.row)&&event.row>0 && (text(event.raw)||finite(event.raw))
    && parseTime(event.raw,source.timeUnit,source.rateHz)===event.local,'Check the source row and raw timestamp.')
  if(check!==null){
    requireThat(finite(check?.local)&&finite(check.study),'Enter both times for the check event, or leave both blank.')
    requireThat(!source.anchors.some(a=>a.local===check.local||a.study===check.study),'Use a check event separate from the fitted clock pairs.')
  }
  return fit
}

// Inputs may carry large raw arrays. Keep only the selected evidence in the
// snapshot. Capture entered values, including unknown bounds, without defaults.
export function timingComparison({source,event,check=null}){
  const fit=inspect(source,event,check)
  const {id,label,provenance,timeUnit,rateHz}=source
  const anchors=source.anchors.map(({local,study})=>({local,study}))
  const ordered=anchors.slice().sort((a,b)=>a.local-b.local)
  const offset=fitClock(ordered.slice(0,1))
  const results=methods.map(method=>{
    const model=method==='offset'?offset:fit
    const usable=model.known && (method==='offset'||ordered.length>1)
    const map=t=>{
      if(!usable)return null
      const value=model.intercept+(t-model.origin)*model.slope
      requireThat(finite(value),'Check the clock scale and event magnitudes.')
      return value
    }
    const corrected=map(event.local)
    const order=timingOrder(corrected,event.reference,event.sourceUncertaintyMs,event.referenceUncertaintyMs)
    const nominal=timingOrder(corrected,event.reference,0,0).status
    const checkResidualMs=check?timingOrder(map(check.local),check.study).deltaMs:null
    return {method,corrected,nominal,...order,
      anchorCount:usable?(method==='offset'?1:ordered.length):0,
      offsetSeconds:usable?model.offset:null,slope:usable?model.slope:null,
      driftPpm:usable?model.driftPpm:null,fitRmsMs:usable?model.residualMs:null,checkResidualMs}
  })
  const {local,reference,referenceLabel,referenceId,row,raw,sourceUncertaintyMs,referenceUncertaintyMs}=event
  const span=ordered.length<2?'unknown':local<ordered[0].local||local>ordered.at(-1).local?'outside':'inside'
  return {source:{id,label,provenance,timeUnit,rateHz,anchors},
    event:{label:event.label,local,reference,referenceLabel,referenceId,row,raw,sourceUncertaintyMs,referenceUncertaintyMs},
    check:check&&{local:check.local,study:check.study},span,results}
}

// Validate saved snapshots against their own anchor history, never against
// subsequently edited clocks. Floating-point comparisons use a tiny tolerance.
export function validateTiming(data){
  if(data===undefined)return
  requireThat(data?.version===1&&Array.isArray(data.comparisons),'Unsupported timing comparison format.')
  for(const c of data.comparisons){
    requireThat(c?.check!==undefined&&Array.isArray(c.results)&&c.results.length===2,'Incomplete timing comparison.')
    const actual=timingComparison(c)
    requireThat(actual.span===c.span,'Incorrect event span.')
    actual.results.forEach((result,i)=>{
      const saved=c.results[i]
      for(const [key,value] of Object.entries(result)){
        const got=saved?.[key]
        requireThat(value===got||finite(value)&&finite(got)&&Math.abs(value-got)<=1e-12*Math.max(1,Math.abs(value)),
          'Saved timing result differs from its inputs ('+key+').')
      }
    })
  }
  return data
}

export function timingRows(data){
  validateTiming(data)
  const rows=[['Comparison','Source ID','Source','Provenance','Time unit','Rate Hz','Data row (1-based)','Raw timestamp',
    'Source event','Source s','Reference event','Annotation ID','Reference study s','Source bound ms','Reference bound ms',
    'Clock pairs in seconds (JSON)','Event in anchor span','Method','Fit pairs','Offset s','Slope','Drift ppm','Fit RMS ms',
    'Check source s','Check study s','Check residual ms','Corrected study s','Source minus reference ms','Nominal order',
    'Lower ms','Upper ms','Status']]
  for(const [index,c] of (data?.comparisons||[]).entries()){
    const {source:s,event:e,check}=c
    for(const r of c.results){
      rows.push([index+1,s.id,s.label,s.provenance,s.timeUnit,s.rateHz,e.row,e.raw,e.label,e.local,e.referenceLabel,
        e.referenceId,e.reference,e.sourceUncertaintyMs,e.referenceUncertaintyMs,JSON.stringify(s.anchors),c.span,
        r.method,r.anchorCount,r.offsetSeconds,r.slope,r.driftPpm,r.fitRmsMs,check?.local??null,check?.study??null,
        r.checkResidualMs,r.corrected,r.deltaMs,r.nominal,r.lowerMs,r.upperMs,r.status])
    }
  }
  return rows
}
