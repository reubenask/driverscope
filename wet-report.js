import {beliefRows} from './wet-belief.js'
import {iterateWindows} from './wet-time.js'
import {comparisonRows} from './wet-compare.js'
import {designRows} from './wet-design.js'
import {qualityLabel,screeningRecords} from './wet-quality.js'

export const caption='Aligned 2 s windows [start, end). Means use valid samples only. Coverage uses one nominal period at most. Blank means unavailable.'
export function bounds(prepared){
 const aligned=prepared.filter(p=>Number.isFinite(p.start)&&Number.isFinite(p.end))
 return aligned.length ? {start:Math.min(...aligned.map(p=>p.start)),end:Math.max(...aligned.map(p=>p.end))} : {start:null,end:null}
}
export function report(study,prepared){
 const {start,end}=bounds(prepared)
 const rows=[['Study',study.name,study.code,study.schema],['Method',caption],[],['Source','Provenance','Offset s','Drift ppm','Residual ms RMS','Missing times','Duplicates','Out of order','Gaps']]
 for(const {source:s,clock:c,quality:q} of prepared)rows.push([s.label,s.provenance,c.offset,c.driftPpm,c.residualMs,q.missingTimes,q.duplicates,q.outOfOrder,q.gaps])
 rows.push([],['Event','Type','Start s','End s','Rater','Notes'])
 for(const a of study.annotations)rows.push([a.label,a.type,a.start,a.end,a.rater??'',a.notes??''])
 rows.push([])
 for(const r of comparisonRows(study,prepared))rows.push(r)
 const records=screeningRecords(prepared)
 if(records.length){
  rows.push([],['Screening in original units before timestamp checks'],['Source ID','Channel','Measurement unit','Quality column','Screening rule','Raw n','Raw mean','Screened n','Screened mean','Invalid','Missing','Unknown'])
  for(const s of records)rows.push([s.source,s.channel,s.unit,s.qualityHeader,s.rule,s.rawCount,s.rawMean,s.validCount,s.validMean,s.invalid,s.missing,s.unknown])
 }
 rows.push([],['Source ID','Provenance','Start s','End s (exclusive)','Channel','Unit','Valid n','Coverage fraction','Mean','Quality rule','Invalid n','Missing n','Unknown n'])
 if(start!==null&&end>start){
   if(Math.ceil((end-start)/2)*prepared.reduce((n,p)=>n+p.series.length,0)>250000) throw Error('Large report. Check anchor alignment or save the full study as JSON.')
   for(const p of prepared) if(p.clock.known){
    for(const w of iterateWindows(p,start,end,2))for(const s of p.series){
      const metric=w.channels[s.key]
      rows.push([p.source.id,p.source.provenance,w.start,w.end,s.key,s.unit,metric.count,metric.coverage,metric.mean,qualityLabel(p.source,s),metric.quality?.invalid??null,metric.quality?.missing??null,metric.quality?.unknown??null])
    }
   }
 }
 if(study.belief)rows.push([], ...beliefRows(study.belief))
 if(study.protocol){rows.push([]);for(const r of designRows(study))rows.push(r)}
 return rows
}
export function csv(rows){
 return rows.map(row=>row.map(cell=>{
  const formatted=typeof cell==='string' && /^\s*[=+@-]|^[\t\r\n]/.test(cell)?"'"+cell:String(cell??'')
  return '"'+formatted.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n')+'\r\n'
}
