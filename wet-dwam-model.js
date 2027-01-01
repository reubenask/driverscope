// Local replay fixture only. No participant observations enter this module.


export const modes = {Manual:'No support', ACC:'Pedal support', LKA:'Steering support', NOP:'Combined support'}
export const groups = {
  V: ['Fixation ratio','Display visit rate','Pupil score','Blink rate'],
  head: ['Head angular velocity','Head yaw activity','Head pitch activity'],
  upper: ['Left hand velocity','Right hand velocity','Left elbow activity','Right elbow activity','Left shoulder activity','Right shoulder activity'],
  lower: ['Right lower-leg velocity','Right foot velocity','Right ankle activity']
}
export const unitLabels={
  V:['ratio','/s','mm','/min'],head:['rad/s','°/s','°/s'],upper:['m/s','m/s','°/s','°/s','°/s','°/s'],lower:['m/s','m/s','°/s']
}
export const names = {V:'Visual', head:'Head', upper:'Upper body', lower:'Lower body'}
export const resources = Object.keys(groups)
export const body = resources.slice(1)
export const defaults = () => ({
  profile:'equal',weights:Object.fromEntries(resources.map(k=>[k,groups[k].map(()=>1)]))
})
const finite = Number.isFinite
const check=(test,msg)=>{if(!test)throw new Error(msg)}
const orient=(k,i)=>k==='V'&&(i===1||i===3)?-1:1
const measures=(row,k)=> k==='V'?[row.FR,row.VR,row.PS,row.BR]:row[k]
const checkArray=(a,n)=> Array.isArray(a)&&a.length===n&&Array.from(a).every(finite)
export function normalWeights(recipe){
  const weights={}
  for(const k of resources){
    const w=recipe.profile==='equal'?defaults().weights[k]:recipe.weights[k]
    check(checkArray(w,groups[k].length)&&w.every(v=>v>=0&&v<=100)&&w.some(v=>v>0),
      names[k]+' needs at least one positive weight. Use values from 0 to 100.')
    const total=w.reduce((a,b)=>a+b,0)
    weights[k]=w.map(v=>v/total)
  }
  return weights
}

// Illustrative scale widths only. Neither these values nor a driver's own
// four-mode SD are empirical estimates of the study's pooled dispersion.
export const demoScales={V:[.12,.18,.20,12],head:[.09,3,1.7],
  upper:[.004,.005,.43,.43,.42,.42],lower:[.007,.012,.65]}
export function fit(settings=defaults(),rows=[],scales=null){
  const recipe=settings.profile==='equal'?defaults():structuredClone(settings)
  const weights=normalWeights(recipe)
  const calibration={}
  for(const k of resources){
    const spread=scales===null?demoScales[k]:scales?.[k]
    check(checkArray(spread,groups[k].length)&&spread.every(v=>v>0),
      names[k]+' needs a positive pooled standard deviation for every indicator.')
    calibration[k]={signed:weights[k].map((w,i)=>w*orient(k,i)),spread:[...spread]}
  }
  return {recipe,weights,calibration,scaleSource:scales===null?'simulated':'entered',
    conditions:rows}
}
function recent(series,end,horizon,valid){
  let i=end
  while(i>Math.max(end-horizon,0)){
    const s=series[i-1]
    if(!s||s.t!==i-1||!valid(s))break
    i--
  }
  return series.slice(i,end)
}
// Structural checks only. A second of the native demo has 100 scheduled
// eye samples. Imports pass their own grid and apply study cutoffs upstream.
export function eyeConsistency(s,hz=100){
  if(!Number.isSafeInteger(hz)||hz<5)return 'Invalid eye sampling rate'
  if(s.pupilBins>s.coverage*hz+1e-9)return 'More pupil bins than valid eye samples'
  if(s.pupilBins===0&&s.pupil!=null)return 'Pupil value without valid bins'
  if(s.fixation!=null&&s.fixation>s.coverage+1e-9)return 'Fixation exceeds valid coverage'
  return null
}
const validEye=(s,hz)=>s.coverage>0&&s.coverage<=1&&finite(s.fixation)&&s.fixation>=0&&s.fixation<=1&&
  Number.isInteger(s.visits)&&s.visits>=0&&Number.isInteger(s.blinkEnds)&&s.blinkEnds>=0&&
  Number.isInteger(s.pupilBins)&&s.pupilBins>=0&&s.pupilBins<=5&&(!s.pupilBins||finite(s.pupil))&&!eyeConsistency(s,hz)
const validRegion=(s,k)=>checkArray(s.motion?.[k],groups[k].length)&&s.motion[k].every(v=>v>=0)
export function missingAt(time,gap,key){
  return (gap==='all'||gap===key)&&time>=14&&time<18
}
// Windows start at t=0 of a retained, constant-allocation clip. An odd
// second never moves the boundaries. It holds the last complete block.
function observe(row, elapsed, horizon,gap){
  check(finite(elapsed),'Elapsed time must be finite.')
  const t=Math.max(0,Math.min(row.series.length,Math.floor(elapsed)))
  check([2,6,10,38].includes(horizon),'Invalid window.')
  const eye=recent(row.series,t,horizon,s=>!missingAt(s.t,gap,'eye')&&validEye(s,row.eyeHz))
  const through=t-t%2
  const n=eye.length
  const bins=eye.reduce((s,e)=>s+e.pupilBins,0)
  const counts=k=>eye.reduce((s,e)=>s+e[k],0)
  const metrics={FR:n?counts('fixation')/n:null, VR:n?counts('visits')/n:null,
    PS:bins?eye.reduce((s,e)=>s+(e.pupilBins?e.pupil*e.pupilBins:0),0)/bins:null, BR:n?60*counts('blinkEnds')/n:null}
  const result={t,eyeSeconds:n,windowsByRegion:{},coverage:n?counts('coverage')/n:null,pupilBins:bins,
    ...metrics,visits:n?counts('visits'):null,blinks:n?counts('blinkEnds'):null,V:null,head:null,upper:null,lower:null,
    rawMotion:{},reasons:{},components:{}}
  if(n<2||!bins)result.reasons.V=!n?'No eye signal':!bins?'No pupil data':'Collecting eye data'
  for(const k of body){
    const valid=s=>!missingAt(s.t,gap,'body')&&validRegion(s,k)
    const last=row.series[t-1]
    const motion=t%2&&(!last||last.t!==t-1||!valid(last))?[]:recent(row.series,through,horizon,valid)
    const w=result.windowsByRegion[k]=Math.floor(motion.length/2)
    if(!w){
      result.reasons[k]=!motion.length?'No motion signal':'Collecting motion'
      continue
    }
    result.rawMotion[k]=groups[k].map((_,j)=>{
      let total=0
      for(let i=motion.length-1;i>0;i-=2){
        const avg=(motion[i].motion[k][j]+motion[i-1].motion[k][j])/2
        total+=Math.log1p(avg)
      }
      return total/w
    })
  }
  result.windows=Math.min(...Object.values(result.windowsByRegion))
  result.motionEnd=result.windows?through:null
  return result
}

// A condition score is the signed mean of its centered and scaled indicators.
// Never substitute a partial set of conditions or treat seconds as participants.
function calculate(row,elapsed,model,horizon,gap,final){
  const out=observe(row,elapsed,horizon,gap)
  const conditions=Object.keys(modes)
  const peers=conditions.map(mode=>mode===row.mode?row:model.conditions.find(r=>r.mode===mode))
  const ready=conditions.includes(row.mode)&&model.conditions.length===4&&
    new Set(model.conditions.map(d=>d.mode)).size===4&&model.conditions.every(d=>d.id===row.id&&conditions.includes(d.mode))&&
    peers.every(r=>r?.series.length>=out.t)
  const cells=ready?peers.map(r=>r===row?out:observe(r,out.t,horizon,gap)):[]
  out.provisional=!final
  out.delta={}
  for(const k of resources){
    out.delta[k]=null
    if(final&&k==='V'&&out.eyeSeconds!==38){
      out.FR=out.VR=out.PS=out.BR=out.visits=out.blinks=out.coverage=null
      out.reasons.V='Incomplete eye data'
    }
    if(final&&k!=='V'){
      // Check all aligned intervals, including valid blocks before a dropout.
      const valid=i=>row.series[i]?.t===i&&!missingAt(i,gap,'body')&&validRegion(row.series[i],k)
      let count=0
      for(let i=0;i<38;i+=2)if(valid(i)&&valid(i+1))count++
      out.windowsByRegion[k]=count
      if(count!==19){
        delete out.rawMotion[k]
        out.reasons[k]=count<10?'Fewer than ten complete windows':'Incomplete motion data'
      }
    }
    if(out.reasons[k])continue
    if(!ready){out.reasons[k]='Four matched conditions required';continue}
    const values=cells.map(cell=>k==='V'?measures(cell,k):cell.rawMotion[k])
    if(cells.some((cell,i)=>cell.reasons[k]||!checkArray(values[i],groups[k].length)||
      (k==='V'?cell.eyeSeconds!==out.eyeSeconds:cell.windowsByRegion[k]!==out.windowsByRegion[k]))){
      out.reasons[k]='Incomplete matched data'
      continue
    }
    const m=model.calibration[k],selected=values[conditions.indexOf(row.mode)]
    const components=selected.map((value,i)=>{
      const center=values.reduce((a,v)=>a+v[i],0)/4
      const z=(value-center)/m.spread[i]
      return {value,center,z,sd:m.spread[i],weight:m.signed[i],contribution:m.signed[i]*z,
        delta:m.signed[i]*(value-values[0][i])/m.spread[i]}
    })
    if(!components.every(v=>finite(v.contribution)&&finite(v.delta))){
      out.reasons[k]='Invalid scale'
      continue
    }
    out.components[k]=components
    out[k]=components.reduce((a,c)=>a+c.contribution,0)
    out.delta[k]=components.reduce((a,c)=>a+c.delta,0)
  }
  if(final)out.windows=Math.min(...Object.values(out.windowsByRegion))
  return out
}
export function estimate(row,elapsed,model,horizon=6,gap='none'){
  return calculate(row,elapsed,model,horizon,gap,false)
}
export function completeDrive(row,elapsed,model,gap='none'){
  if(!finite(elapsed)||elapsed<38||row.series.length!==38)return null
  return calculate(row,38,model,38,gap,true)
}
// Correlate at physical window endpoints only. Odd seconds hold a value.
export const regionalAssociation=(trace,k)=>association(trace.filter(p=>p.t%2===0),'V',k)
// Unweighted descriptive Pearson correlation of the selected paired timestamps.
// These repeated overlapping estimates never count as independent drivers.
export function association(trace,a,b){
  const pairs=trace.filter(q=>Number.isFinite(q?.[a])&&Number.isFinite(q?.[b]))
  const n=pairs.length
  if(n<3)return {n,r:null}
  // Pearson r is invariant to a shift and a positive change of units.
  // Scale each series independently before squaring, so tiny but varying
  // signals retain their correlation and only a constant series is rejected.
  function centered(k){
    const origin=pairs[0][k]
    let values=pairs.map(q=>q[k]-origin)
    const extent=vs=>vs.reduce((m,v)=>Math.max(m,Math.abs(v)),0)
    let scale=extent(values)
    if(!finite(scale)){ // differences between opposite finite extremes can overflow
      values=pairs.map(q=>q[k])
      scale=extent(values)
    }
    if(!scale)return null
    const mean=values.reduce((s,v)=>s+v/scale,0)/n
    return values.map(v=>v/scale-mean)
  }
  const x=centered(a),y=centered(b)
  if(!x||!y)return {n,r:null}
  let xy=0,xx=0,yy=0
  for(let i=0;i<n;i++){
    const u=x[i],v=y[i]
    xy+=u*v;xx+=u*u;yy+=v*v
  }
  return {n,r:Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)))}
}
