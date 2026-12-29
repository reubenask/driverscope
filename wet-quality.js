// Screening in the original source scale. No inferred thresholds or unit conversion
// for quality. Store the raw observation and quality cell in source.rows unchanged.
import {numeric,readChannel,isPlaceholder,validFlag} from './wet-reading.js'
const blank=x=>x==null||typeof x==='string'&&!x.trim()
const operations={
 '>':(x,t)=>x>t,'>=':(x,t)=>x>=t,'<':(x,t)=>x<t,'<=':(x,t)=>x<=t,
 '=':(x,t)=>x===t,between:(x,t,u)=>x>=t&&x<=u
}
export function validateQuality(channel,headers,timeIndex){
 const {validityIndex:i,qualityRule:q}=channel
 if(i!=null&&(!Number.isInteger(i)||i<0||i>=headers.length))throw Error('Choose a quality column in the source.')
 if(q===undefined)return
 if(i==null||i===channel.column||i===timeIndex)throw Error('Select a separate quality column, distinct from the measurement and timestamp.')
 if(!q||q.kind!=='numeric'||!Object.hasOwn(operations,q.op)||typeof q.op!=='string')throw Error('Select an explicit numeric comparison.')
 if(typeof q.unit!=='string'||!q.unit.trim()||q.unit.length>64||isPlaceholder(q.unit)||/[\x00-\x1f]/.test(q.unit))throw Error('Enter the quality unit or write unitless.')
 if(!Number.isFinite(q.threshold))throw Error('Enter a finite quality threshold.')
 const range=q.op==='between'
 if(range&&(!Number.isFinite(q.upper)||q.upper<q.threshold))throw Error('Set an upper limit at or above the lower limit.')
 if(Object.keys(q).some(k=>!['kind','unit','op','threshold'].includes(k)&&!(range&&k==='upper')))throw Error('Unexpected quality rule parameter.')
}
export function passQuality(cell,q){
 if(q===undefined)return validFlag(cell)
 const n=numeric(cell)
 return n!==null&&q?.kind==='numeric'&&Object.hasOwn(operations,q.op)&&operations[q.op](n,q.threshold,q.upper)
}
export function qualityLabel(source,channel){
 const {validityIndex:i,qualityRule:q}=channel
 if(i==null)return 'No quality filter'
 const name=source.headers[i]||'Column '+(i+1)
 if(!q)return name+' · Boolean validity'
 const rule=q.op==='between'?'['+q.threshold+', '+q.upper+'] inclusive':q.op+' '+q.threshold
 return name+' '+rule+' '+q.unit
}
function classify(raw,parsed,flag,channel){
 if(blank(raw))return 'missing'
 if(isPlaceholder(raw))return /^invalid$/i.test(raw.trim())?'invalid':'unknown'
 if(parsed==null)return 'invalid'
 if(channel.validityIndex==null)return 'valid'
 if(blank(flag))return 'missing'
 if(passQuality(flag,channel.qualityRule))return 'valid'
 if(channel.qualityRule)return numeric(flag)===null?'unknown':'invalid'
 return /^(0|false|no|invalid|bad)$/i.test(String(flag).trim())?'invalid':'unknown'
}
// Use the original channel even when the caller provides a canonicalized series.
const original=(source,c)=>source.channels?.find(x=>x.key===c.key&&x.column===c.column)??c
export function qualityStatus(source,channel,rowIndex){
 const c=original(source,channel)
 const row=source.rows[rowIndex]
 if(!row)return 'missing'
 const raw=row[c.column]
 return classify(raw,readChannel(c).read?.(raw),row[c.validityIndex],c)
}
export function qualitySummary(source,channel,indices=source.rows.keys()){
 const c=original(source,channel)
 validateQuality(c,source.headers,source.timeIndex)
 const {read}=readChannel(c)
 const info={rule:qualityLabel(source,c),unit:c.unit,rawCount:0,rawMean:null,validCount:0,validMean:null,invalid:0,missing:0,unknown:0}
 function add(key,n){
  const k=key+'Mean',count=++info[key+'Count']
  if(count===1)info[k]=n
  else if(n===null||info[k]===null)info[k]=null
  else info[k]+=(n-info[k])/count
 }
 for(const i of indices){
  const row=source.rows[i],raw=row[c.column],v=read?.(raw)
  const status=classify(raw,v,row[c.validityIndex],c)
  const n=typeof v==='number'?numeric(raw):null
  if(v!=null)add('raw',n)
  if(status==='valid')add('valid',n)
  else info[status]++
 }
 return info
}
export function screeningRecords(prepared){
 const records=[]
 for(const p of prepared)for(const c of p.source.channels){
  if(c.validityIndex==null)continue
  records.push({source:p.source.id,provenance:p.source.provenance,channel:c.key,column:c.column,
   qualityColumn:c.validityIndex,qualityHeader:p.source.headers[c.validityIndex],
   predicate:c.qualityRule??{kind:'boolean'},...qualitySummary(p.source,c)})
 }
 return records
}
