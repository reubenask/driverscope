import {expectedUnits,windows} from './wet-time.js'
import {qualityLabel,qualityStatus,qualitySummary} from './wet-quality.js'

// Read-only descriptive statistics for a single prepared source. Every
// index below refers to an original input row. No session-wide resampling.
const finite=Number.isFinite
const before=(a,b)=>a<b-4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))
const blank=x=>x==null || (typeof x==='string' && !x.trim())
const reservedLabels=new Set(['lateral_authority','longitudinal_authority','mode','override','left_hand','right_hand','aoi','fixation_id','weather'])
const requireValue=(condition,message)=>{if(!condition)throw new Error(message)}

function channel(p,key) {
  const s=p.series.find(c=>c.key===key)
  requireValue(s,'Choose a channel mapped to this source.')
  return s
}

export function channelType(s) {
  if(s.type==='categorical' || s.type==='event' || reservedLabels.has(s.key))return 'categorical'
  if(s.type==='scalar'||expectedUnits(s.key).length)return 'numeric'
  let type='unknown'
  for(const v of s.values) {
    if(v==null)continue
    if(!finite(v))return 'categorical'
    type='numeric'
  }
  return type
}

// An explicit categorical mapping preserves labels such as "001". Use
// source cells only after the prepared validity and unit tests have passed.
export function reading(p,s,i,type) {
  const value=s.values[i]
  if(value==null)return null
  if(type==='numeric')return finite(value)?value:null
  if(s.type==='categorical' || s.type==='event')return String(p.source.rows[i][s.column]).trim()
  return String(value)
}

// Quantiles use linear interpolation at (n - 1) p. Welford's update yields
// sample SD with n - 1 degrees of freedom. A singleton has no sample SD.
function describe(numbers) {
  const n=numbers.length
  if(!n)return {min:null,q1:null,median:null,q3:null,max:null,iqr:null,mean:null,sd:null}
  let mean=0,m2=0
  for(let i=0;i<n;i++) {
    const d=numbers[i]-mean
    mean+=d/(i+1)
    m2+=d*(numbers[i]-mean)
  }
  numbers.sort((a,b)=>a-b)
  const quantile=q=>{
    const f=(n-1)*q, lo=Math.floor(f), hi=Math.ceil(f)
    return numbers[lo]+(numbers[hi]-numbers[lo])*(f-lo)
  }
  const q1=quantile(.25),q3=quantile(.75)
  requireValue(finite(q3-q1)&&finite(mean)&&finite(m2)&&finite(numbers[n-1]-numbers[0]),
    'Values exceed numerical precision. Check the source scale and units.')
  return {min:numbers[0],q1,median:quantile(.5),q3,max:numbers[n-1],iqr:q3-q1,mean,
    sd:n>1?Math.sqrt(Math.max(0,m2)/(n-1)):null}
}

function summarize(p,s,type,indices,values=null) {
  let total=0,missing=0,valid=0,outliers=0,unknown=0
  const numbers=[],outlierRows=[]
  for(const i of indices) {
    total++
    const v=values?values[i]:reading(p,s,i,type)
    if(v===null) {
      const state=s.validityIndex!=null?qualityStatus(p.source,s,i):null
      if(state==='missing'||blank(p.source.rows[i][s.column]))missing++
      else if(state==='unknown')unknown++
      continue
    }
    valid++
    if(type==='numeric')numbers.push(v)
  }
  const stats=describe(numbers)
  if(numbers.length) {
    const low=stats.q1-1.5*stats.iqr, high=stats.q3+1.5*stats.iqr
    for(const i of indices) {
      const v=values?values[i]:reading(p,s,i,type)
      if(v!==null && (v<low || v>high)) {
        outliers++
        if(outlierRows.length<100)outlierRows.push(i)
      }
    }
  }
  const screening=s.validityIndex==null?null:qualitySummary(p.source,s,indices)
  return {key:s.key,unit:s.unit,type,total,valid,invalid:total-valid-missing-unknown,missing,unknown,screening,...stats,outliers,outlierRows}
}

// Actual Hz uses the median positive native-clock spacing. Effective Hz
// includes interruptions across the full observed source span.
export function profile(p) {
  const {source,localTimes,order,quality}=p
  const deltas=[],gaps=[]
  for(let k=1;k<order.length;k++) {
    const a=localTimes[order[k-1]], b=localTimes[order[k]]
    if(b<=a)continue
    deltas.push(b-a)
    if(source.rateHz && before(a+1.5/source.rateHz,b))gaps.push(b-a)
  }
  const duration=deltas.length?localTimes[order.at(-1)]-localTimes[order[0]]:null
  const spacing=describe(deltas).median
  const rawRows=Array.from(source.rows.keys())
  return {rows:source.rows.length,columns:source.headers.length,nominalHz:source.rateHz??null,
    actualHz:spacing?1/spacing:null,effectiveHz:duration?deltas.length/duration:null,
    gaps:quality.gaps,duplicates:quality.duplicates,outOfOrder:quality.outOfOrder,missingTimes:quality.missingTimes,
    gapStats:{count:quality.gaps,...describe(gaps)},
    channels:p.series.map(s=>summarize(p,s,channelType(s),rawRows))}
}

function histogram(values,indices,stats) {
  if(stats.type!=='numeric'||!stats.valid)return []
  const {min,max,valid}=stats
  if(min===max)return [{start:min,end:max,count:valid}]
  const n=Math.min(30,Math.ceil(Math.sqrt(valid)))
  const width=(max-min)/n
  if(!width)return [{start:min,end:max,count:valid}]
  const bins=Array.from({length:n},(_,k)=>({start:min+width*k,end:k===n-1?max:min+width*(k+1),count:0}))
  for(const i of indices) {
    const v=values[i]
    if(v!==null) {
      let k=Math.min(n-1,Math.floor((v-min)/width))
      // Bins are left-closed, right-open except the last which includes max.
      while(k<n-1 && v>=bins[k].end)k++
      while(k>0 && v<bins[k].start)k--
      bins[k].count++
    }
  }
  return bins
}

function matchedPairs(p,indices,values,pairKey) {
  if(!pairKey)return {scatter:[],pairCount:0}
  const pair=channel(p,pairKey)
  const type=channelType(pair)
  requireValue(type!=='categorical','Pair two numeric channels from the same source.')
  const matches=[]
  for(const i of indices) {
    if(finite(values[i]) && finite(reading(p,pair,i,type)))matches.push(i)
  }
  const pairCount=matches.length
  const points=Math.min(pairCount,2000)
  const scatter=Array.from({length:points},(_,i)=>{
    const rowIndex=matches[points===1?0:Math.round(i*(pairCount-1)/(points-1))]
    return {x:values[rowIndex],y:pair.values[rowIndex],time:p.times[rowIndex],rowIndex}
  })
  return {scatter,pairCount}
}

function selectRows(p,recipe) {
  requireValue(p.start!==null && p.end!==null,'Align this source before analyzing a study interval.')
  const {key,groupBy,filterValue,pairKey}=recipe
  const start=recipe.start??p.start, end=recipe.end??p.end
  requireValue(finite(start)&&finite(end)&&before(start,end),'Choose a valid analysis interval.')
  requireValue(end-start<=500000,'Choose a shorter interval or check the source clock.')
  const s=channel(p,key), type=channelType(s)
  requireValue(!pairKey || type!=='categorical','Scatter requires two numeric channels.')
  const by=groupBy?channel(p,groupBy):null
  const byType=by?channelType(by):null
  requireValue(byType!=='numeric','Group by a categorical channel.')
  const filter=!blank(filterValue)
  requireValue(!filter||by,'Select a grouping channel before filtering by label.')
  const indices=[],values=Array(p.source.rows.length).fill(null)
  const counts=new Map(),groups=new Map()
  let ungrouped=0
  for(const i of p.order) {
    const time=p.times[i]
    if(!before(time,end))break
    const inRange=!before(time,start)
    if(!inRange && !before(start,p.until[i]))continue
    const label=by?reading(p,by,i,byType):null
    if(by && label===null && inRange)ungrouped++
    if(filter && label!==String(filterValue))continue
    const v=reading(p,s,i,type)
    values[i]=v
    if(inRange) {
      indices.push(i)
      if(v!==null && type==='categorical')counts.set(v,(counts.get(v)??0)+1)
    }
    if(label!==null) {
      if(!groups.has(label))groups.set(label,{indices:[],seconds:0})
      const g=groups.get(label)
      if(inRange)g.indices.push(i)
      if(v!==null)g.seconds+=Math.max(0,Math.min(end,p.until[i])-Math.max(start,time))
    }
  }

  return {s,type,by,byType,start,end,indices,values,groups,counts,ungrouped}
}

export function analysisRows(study,p,recipe) {
  const {s,by,byType,indices,values}=selectRows(p,recipe)
  const pair=recipe.pairKey?channel(p,recipe.pairKey):null
  const pairType=pair?channelType(pair):null
  requireValue(pairType!=='categorical','Pair two numeric channels from the same source.')
  const rows=[['time_s','row_index','valid','value','paired','group']]
  const label=qualityLabel(p.source,s)
  if(s.qualityRule)rows[0].push('raw_value','raw_quality','quality_status','quality_rule')
  for(const i of indices) {
    const record=[p.times[i],i,Number(values[i]!==null),values[i],pair?reading(p,pair,i,pairType):null,
      by?reading(p,by,i,byType):null]
    if(s.qualityRule)record.push(p.source.rows[i][s.column],p.source.rows[i][s.validityIndex],qualityStatus(p.source,s,i),label)
    rows.push(record)
  }
  return rows
}

export function analyze(study,p,recipe) {
  const {key,pairKey,eventTime}=recipe
  const {s,type,start,end,indices,values,groups,counts,ungrouped}=selectRows(p,recipe)
  // This view masks excluded values without deleting timestamps or changing
  // a held sample's endpoint. Coverage always uses full window duration.
  const selectedRows=s.qualityRule&&!blank(recipe.filterValue)?new Set(indices):null
  const masked={...p,series:[{...s,values,selectedRows}]}
  function summaryFor(rows,a,b) {
    const stats=summarize(p,s,type,rows,values)
    const w=before(a,b)?windows(masked,a,b,b-a)[0]:null
    return {...stats,start:a,end:b,coverage:w?.channels[key].coverage??null}
  }
  const summary=summaryFor(indices,start,end)
  const grouped=Array.from(groups,([label,g])=>({
    label,summary:{...summarize(p,s,type,g.indices,values),
      coverage:p.period===null||s.error?null:Math.min(1,g.seconds/(end-start))}
  }))
  const bins=windows(masked,start,end).map(w=>({start:w.start,end:w.end,...w.channels[key]}))
  let event=null
  if(eventTime!=null && eventTime!=='') {
    const width=recipe.eventWidth??2
    requireValue(finite(eventTime) && !before(eventTime,start) && before(eventTime,end) && finite(width) && width>0,
      'Choose an event within the analysis interval and a positive window width.')
    const left=Math.max(start,eventTime-width),right=Math.min(end,eventTime+width)
    const inBin=(a,b)=>indices.filter(i=>!before(p.times[i],a)&&before(p.times[i],b))
    event={before:summaryFor(inBin(left,eventTime),left,eventTime),after:summaryFor(inBin(eventTime,right),eventTime,right)}
  }
  return {summary,histogram:histogram(values,indices,summary),counts:Array.from(counts,([label,count])=>({label,count})),
    groups:grouped,ungrouped,...matchedPairs(p,indices,values,pairKey),windows:bins,event}
}
