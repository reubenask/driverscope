import {prepareSource} from './wet-time.js'
import {timingExample,timingComparison,validateTiming,timingRows} from './wet-timing.js'
import {csv} from './wet-report.js'
const fmt=(n,precision=4)=>Number.isFinite(n)?String(+n.toFixed(precision)):'Unknown'
function summary(p,e){
 const q=p.quality,c=p.clock
 const stats=[['Offset (s)',fmt(c.offset,6)],['Drift (ppm)',fmt(c.driftPpm,2)],['Fit RMS (ms)',fmt(c.residualMs,3)],['Gaps',fmt(q.gaps)],['Missing times',q.missingTimes],['Duplicates',q.duplicates],['Out of order',q.outOfOrder]]
 return '<div class="numbers">'+stats.map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('')+'</div>'+
 '<details><summary>Validity by channel</summary><div class="table-scroll"><table><thead><tr><th>Channel</th><th>Unit</th><th>Valid samples</th><th>Excluded</th></tr></thead><tbody>'+
 p.series.map(s=>'<tr><td>'+e(s.key)+'</td><td>'+e(s.unit||'Unknown')+'</td><td>'+s.validCount+'</td><td>'+(p.source.rows.length-s.validCount)+'</td></tr>').join('')+'</tbody></table></div></details>'+
 q.errors.map(error=>'<p class="caution">'+e(error)+'</p>').join('')
}
function pair(a={}){
 return '<div class="anchor"><input aria-label="Source seconds" type="number" step="any" value="'+(a.local??'')+'" required placeholder="Source s"> → <input aria-label="Study seconds" type="number" step="any" value="'+(a.study??'')+'" required placeholder="Study s"><button type="button" class="erase" aria-label="Remove anchor">×</button></div>'
}
export function mountSync(host,ctx){
 const {prepared,escape:e}=ctx
 const aligned=prepared.filter(p=>p.start!=null)
 const overlap=aligned.length<2?'':Math.min(...aligned.map(p=>p.end))-Math.max(...aligned.map(p=>p.start))
 host.innerHTML='<div class="line"><p class="hint">Enter matched events in seconds. One pair sets the offset, two fit drift and three or more give a fit residual.</p><button id="reviewNow" class="primary">Review timeline →</button></div>'+
 '<p class="hint">'+aligned.length+' of '+prepared.length+' clocks aligned'+(overlap===''?'':overlap>0?' · '+fmt(overlap,3)+' s shared time range':' · No shared time range')+'. A fit residual does not establish sensor accuracy.</p>'+
 '<details class="panel wt-root"><summary>Compare clocks · Offset vs affine</summary></details>'+
 prepared.map((p,i)=>{
  const s=p.source, k=p.order[0]
  return '<form class="panel clock" data-index="'+i+'"><div class="line"><h2>'+e(s.label)+'</h2><span class="badge">'+(p.clock.known?'Aligned':'Unknown clock')+'</span></div>'+
   '<p>First raw time <b>'+e(k==null?'Unknown':s.rows[k][s.timeIndex])+' '+e(s.timeUnit)+'</b> · <b>'+fmt(p.localTimes[k],8)+' s</b> on source clock · <b>'+fmt(p.times[k],8)+'</b> in study seconds</p>'+
   '<div class="anchors">'+s.anchors.map(pair).join('')+'</div>'+
   '<div class="actions"><button type="button" class="plus">+ Add pair</button><button type="button" class="zero" '+(k==null?'disabled':'')+'>Set first sample to 0 s</button><button class="primary">Apply alignment</button><button type="button" data-timing-source="'+i+'">Compare clocks</button></div>'+
   '<p hidden class="caution" role="alert"></p>'+summary(p,e)+'</form>'
 }).join('')
 host.querySelector('#reviewNow').onclick=()=>ctx.go('review')
 host.querySelectorAll('form.clock').forEach((form,i)=>{
  const p=prepared[i],list=form.querySelector('.anchors')
  form.querySelector('.plus').onclick=()=>list.insertAdjacentHTML('beforeend',pair())
  form.querySelector('.zero').onclick=()=>{list.innerHTML=pair({local:p.localTimes[p.order[0]],study:0})}
  list.onclick=event=>{if(event.target.matches('.erase'))event.target.parentElement.remove()}
  form.onsubmit=event=>{
   event.preventDefault()
   try{
    const anchors=[...list.querySelectorAll('.anchor')].map(row=>({local:row.firstElementChild.valueAsNumber,study:row.querySelectorAll('input')[1].valueAsNumber}))
    const check=prepareSource({...p.source,anchors})
    if(!check.clock.known&&p.clock.known&&!confirm('Remove this alignment and exclude this clock from playback?'))return
    ctx.study.sources[i].anchors=anchors
    ctx.save();ctx.refresh();ctx.render();ctx.notice('Alignment updated. Annotation times remain on the study clock.')
   }catch(err){const el=form.querySelector('[role=alert]');el.hidden=false;el.textContent=err.message}
  }
 })
 mountTiming(host,ctx)
}

const signed=x=>Number.isFinite(x)?(x>0?'+':'')+(x!==0&&Math.abs(x)<0.00005?x.toExponential(2):fmt(x))+' ms':'Unknown'
const labels={before:'Before',after:'After',simultaneous:'Simultaneous',ambiguous:'Ambiguous',unknown:'Bounds unknown',unestablished:'Unestablished'}
function timingCards(c){
 const [a,b]=c.results
 const flip=a.nominal==='before'&&b.nominal==='after'||a.nominal==='after'&&b.nominal==='before'
 const max=Math.max(1,...c.results.flatMap(r=>[r.lowerMs,r.upperMs,r.deltaMs].map(Math.abs)))*1.1
 const x=n=>50+50*(n/max)
 const cards=c.results.map(r=>{
   const offset=r.method==='offset',known=r.deltaMs!==null,bounded=r.lowerMs!==null
   return `<article data-method="${r.method}">
     <div class="line"><h3>${offset?'Offset only':'Affine'}</h3><span data-status="${r.status}">${labels[r.status]}</span></div>
     <small>${offset?'Earliest pair · unit slope':'All pairs · fitted slope'}</small>
     ${known?`<strong>${signed(r.deltaMs)}</strong> <span>· nominally ${r.nominal}</span>
       <div class="wt-scale" aria-hidden="true">${bounded?`<i style="left:${x(r.lowerMs)}%;width:${x(r.upperMs)-x(r.lowerMs)}%"></i>`:''}
         <b style="left:${x(r.deltaMs)}%"></b></div>
       <small>${bounded?signed(r.lowerMs)+' to '+signed(r.upperMs):'Both bounds needed to assess order'}</small>
       <small>Study time ${fmt(r.corrected,9)} s · Offset ${fmt(r.offsetSeconds,9)} s</small>
       <small>${offset?'Drift excluded':('Drift '+fmt(r.driftPpm,3)+' ppm · Fit RMS '+(r.fitRmsMs===null?'unavailable':fmt(r.fitRmsMs,5)+' ms'))}</small>
       ${c.check?'<small>Check residual '+signed(r.checkResidualMs)+'</small>':''}`:
       `<p>Requires ${offset?'one clock pair':'two or more pairs'}.</p>`}
   </article>`
 }).join('')
 return `<div class="wt-cards">${cards}</div>
   ${flip?'<p class="wt-flag">The nominal order reverses with drift correction.</p>':''}
   ${c.span==='outside'?'<p class="caution">The event lies outside the clock pairs. The affine estimate extrapolates.</p>':''}
   ${a.corrected!==null?'<small>Source minus reference. Left of zero means earlier. The bar spans both uncertainty bounds added together. Touching or crossing zero leaves order ambiguous unless both times are exact.</small>':''}`
}
function mountTiming(host,ctx){
 const {prepared,study,escape:e}=ctx,root=host.querySelector('.wt-root')
 const annotationOptions=study.annotations.map((a,i)=>`<option value="${i}">${e(a.label)} · ${fmt(a.start,6)} s</option>`).join('')
 root.insertAdjacentHTML('beforeend',`
   <p>Would correcting drift change which event happened first? Compare the applied clock pairs here. Replay and raw samples stay unchanged.</p>
   <div class="wt-choice"><label>Clock source<select id="wt-source"><option value="">Fictional example · Foot vs brake</option>
     ${prepared.map(({source:s},i)=>`<option value="${i}">${e(s.label)}</option>`).join('')}</select></label>
     <div id="wt-pairs"></div></div>
   <form class="wt-inputs">
     <div class="wt-groups">
       <div><label>Source event<input name="eventLabel" required></label>
         <label id="wt-row">Data row <small>Starts at 1, excluding the header</small><input type="number" name="row" min="1" placeholder="Or enter source time"></label>
         <label>Source time (s)<input name="local" type="number" step="any" required></label>
         <small id="wt-raw"></small>
         <label>Source bound (± ms)<input type="number" min="0" name="sourceBound" step="any" placeholder="Unknown"></label>
       </div>
       <div><label>Reference event<input name="referenceLabel" required></label>
         <label id="wt-ref">Use annotation <small>Start time on the study clock</small><select name="annotation"><option value="">Enter manually</option>${annotationOptions}</select></label>
         <label>Study time (s)<input name="reference" type="number" step="any" required></label>
         <small></small>
         <label>Reference bound (± ms)<input type="number" min="0" name="referenceBound" step="any" placeholder="Unknown"></label>
       </div>
     </div>
     <small>Use total time uncertainty for each event, including clock and capture errors. Blank means unknown. Zero asserts an exact time.</small>
     <details id="wt-check"><summary>Optional check event</summary>
       <p>Use a separate paired event withheld from the fit. Check residual is mapped time minus expected time. A fit residual alone cannot validate timing.</p>
       <div class="grid"><label>Check source (s)<input type="number" name="checkLocal" step="any"></label>
       <label>Expected study (s)<input type="number" name="checkStudy" step="any"></label></div>
     </details>
     <p hidden class="caution" role="alert"></p>
     <div id="wt-result" aria-live="polite"></div>
     <div class="actions"><button type="submit" class="primary">Save comparison</button><button type="button" id="wt-csv">Export comparison CSV</button></div>
   </form>
   <div id="wt-history"></div>`)
 const q=s=>root.querySelector(s), form=q('form'), f=form.elements, picker=q('#wt-source')
 const number=field=>field.value===''?null:field.valueAsNumber
 const rawTime=()=>p?.source.rows[number(f.row)-1]?.[source.timeIndex]
 let p,source,current
 function show(){
   q('#wt-raw').textContent=f.row.value===''?'':'Raw time '+(rawTime()??'Unknown')+' '+source.timeUnit
   current=null
   try{
     if(!form.checkValidity())throw Error('Complete both event times and use nonnegative bounds. A data row must contain a source time.')
     const row=number(f.row), check={local:number(f.checkLocal),study:number(f.checkStudy)}
     const event={label:f.eventLabel.value.trim(),referenceLabel:f.referenceLabel.value.trim(),
       referenceId:study.annotations[f.annotation.value]?.id??null,
       local:number(f.local),reference:number(f.reference),sourceUncertaintyMs:number(f.sourceBound),referenceUncertaintyMs:number(f.referenceBound),
       row,raw:row===null?null:rawTime()}
     current=timingComparison({source,event,check:check.local===null&&check.study===null?null:check})
     q('#wt-result').innerHTML=timingCards(current)
     q('[role="alert"]').hidden=true
   }catch(err){
     q('#wt-result').replaceChildren()
     q('[role="alert"]').hidden=false
     q('[role="alert"]').textContent=err.message
   }
   q('button[type="submit"]').disabled=q('#wt-csv').disabled=!current
 }
 function choose(){
   p=prepared[picker.value]
   const sample=timingExample(),first=p?.order[0]
   source=p?{...p.source,rateHz:p.source.rateHz??null}:sample.source
   const pairs=source.anchors
   q('#wt-pairs').innerHTML=`<span class="badge">${e(source.provenance)}</span>
     <small>${pairs.length?pairs.slice(0,3).map(a=>fmt(a.local,9)+' → '+fmt(a.study,9)).join(' · ')+(pairs.length>3?' · +'+(pairs.length-3)+' more':'')+' s':'No clock pairs · alignment unestablished'}</small>`
   q('#wt-row').hidden=q('#wt-ref').hidden=!p
   f.annotation.value=''
   f.row.max=source.rows?.length??''
   f.row.value=first==null?'':first+1
   f.local.value=p?p.localTimes[first]??'':sample.event.local
   f.eventLabel.value=p?'Source sample':sample.event.label
   f.referenceLabel.value=p?'Reference':sample.event.referenceLabel
   f.reference.value=p?'':sample.event.reference.toFixed(3)
   f.reference.placeholder='Enter or select an annotation'
   f.sourceBound.value=p?'':sample.event.sourceUncertaintyMs
   f.referenceBound.value=p?'':sample.event.referenceUncertaintyMs
   f.checkLocal.value=p?'':sample.check.local
   f.checkStudy.value=p?'':sample.check.study
   q('#wt-check summary').textContent=p?'Optional check event':'Check event · '+sample.check.local+' → '+sample.check.study+' s'
   show()
   if(p)q('[role="alert"]').hidden=true
 }
 function history(){
   const saved=study.timing?.comparisons||[]
   q('#wt-history').innerHTML=saved.length?`<div class="line"><h3>Saved comparisons · ${saved.length}</h3><button id="wt-all">Export all CSV</button></div>
     <small>These snapshots keep the original clock pairs, even after editing an alignment. Save the study to keep them on disk.</small>
     ${saved.map((c,i)=>`<details><summary>${i+1}. ${e(c.source.label)} · ${e(c.event.label)} vs ${e(c.event.referenceLabel)}</summary>
       <p>${e(c.source.provenance)} · ${fmt(c.event.local,9)} source s vs ${fmt(c.event.reference,9)} study s · ${c.source.anchors.length} clock pairs</p>
       ${timingCards(c)}<button type="button" data-delete="${i}">Remove comparison</button></details>`).join('')}`:''
   if(saved.length)q('#wt-all').onclick=()=>download(study.timing)
   root.querySelectorAll('[data-delete]').forEach(button=>button.onclick=()=>{
     if(!confirm('Remove this saved comparison?'))return
     saved.splice(Number(button.dataset.delete),1)
     if(!saved.length)delete study.timing
     ctx.save();history()
   })
 }
 function download(data){ctx.download('timing.csv',csv(timingRows(data)),'text/csv')}
 picker.onchange=choose
 form.oninput=({target})=>{
   if(target===f.row)f.local.value=p?.localTimes[number(f.row)-1]??''
   if(target===f.local)f.row.value=''
   if(target===f.annotation){
     const annotation=study.annotations[f.annotation.value]
     f.reference.value=annotation?.start??''
     f.referenceLabel.value=annotation?.label??'Reference'
   }
   if(target===f.reference||target===f.referenceLabel)f.annotation.value=''
   if(target===f.checkLocal||target===f.checkStudy)q('#wt-check summary').textContent='Optional check event'
   show()
 }
 form.onsubmit=event=>{
   event.preventDefault()
   if(!current)return
   const next={version:1,comparisons:[...(study.timing?.comparisons||[]),current]}
   study.timing=validateTiming(next)
   ctx.save();history();ctx.notice('Timing comparison added to the study.')
 }
 q('#wt-csv').onclick=()=>download({version:1,comparisons:[current]})
 host.querySelectorAll('[data-timing-source]').forEach(button=>button.onclick=()=>{
   picker.value=button.dataset.timingSource
   choose();root.open=true
   root.scrollIntoView({block:'start'});picker.focus({preventScroll:true})
 })
 choose();history()
 if(new URLSearchParams(location.search).get('timing')==='1')root.open=true
}
