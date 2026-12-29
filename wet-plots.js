import {profile,analyze,analysisRows} from './wet-analysis.js'
import {mountAgreement} from './wet-agreement.js'
import {mountSensitivity} from './wet-sensitivity.js'
import {csv} from './wet-report.js'
const finite=Number.isFinite
const fmt=n=>finite(n)?String(+n.toPrecision(6)):'—'
const percent=n=>finite(n)?fmt(n*100)+'%':'—'
const cache=new WeakMap()
export function summary(p){
 if(!cache.has(p))cache.set(p,profile(p))
 return cache.get(p)
}
const selected=(value,v)=>String(value??'')===String(v??'')
const svg=(name,body,e,height=216)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 '+height+'" role="img" aria-label="'+e(name)+'" font-family="sans-serif" font-size="12" fill="#435e72"><title>'+e(name)+'</title><rect width="100%" height="100%" fill="white"/>'+body+'</svg>'
const text=(x,y,label,e,align='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+e(label)+'</text>'
function bars(result,e){
 const numeric=result.histogram.length>0
 const rows=numeric?result.histogram:result.counts.slice(0,12)
 const peak=Math.max(1,...rows.map(v=>v.count))
 if(!rows.length)return ''
 if(!numeric)return svg('Category counts',rows.map((r,i)=>text(2,20+i*24,r.label.slice(0,20),e)+'<rect x="160" y="'+(7+i*24)+'" width="'+(415*r.count/peak)+'" height="16" fill="#348c87" rx="3"/>'+text(636,20+i*24,r.count,e,'end')).join(''),e,rows.length*24+5)
 const w=590/rows.length
 return svg('Distribution of valid values',rows.map((r,i)=>{
  const y=178-145*r.count/peak
  return '<rect fill="#168a80" rx="2" x="'+(25+w*i)+'" y="'+y+'" width="'+Math.max(1,w-2)+'" height="'+(178-y)+'"/>'+text(25+w*(i+.5),y-6,r.count,e,'middle')
 }).join('')+text(25,202,fmt(rows[0].start),e)+text(615,202,fmt(rows.at(-1).end),e,'end'),e)
}
function scatter(result,e){
 const pairs=result.scatter
 if(!pairs.length)return ''
 const x=pairs.map(v=>v.x),y=pairs.map(v=>v.y)
 const xmin=Math.min(...x),xmax=Math.max(...x),ymin=Math.min(...y),ymax=Math.max(...y)
 return svg('Valid paired observations',text(2,18,fmt(ymax),e)+text(2,176,fmt(ymin),e)+text(76,204,fmt(xmin),e)+text(630,204,fmt(xmax),e,'end')+
 pairs.map(pt=>'<circle fill="#4579b8" fill-opacity=".52" r="2.4" cx="'+(76+(pt.x-xmin)*548/(xmax-xmin||1))+'" cy="'+(175-(pt.y-ymin)*155/(ymax-ymin||1))+'"/>').join(''),e)
}
function paired(groups,e,within){
 const valid=groups.filter(g=>finite(g.summary.mean)).slice(0,20)
 if(valid.length<2)return ''
 const v=valid.map(g=>g.summary.mean),min=Math.min(...v),max=Math.max(...v)
 const x=n=>210+300*(max===min?.5:(n-min)/(max-min))
 return svg('Group means',valid.map((g,i)=>{
  const y=17+i*24
  return text(3,y+4,String(g.label).slice(0,25),e)+'<path d="M210 '+y+'h300" stroke="#cfdee3"/>'+
    (within&&i?'<path stroke="#6b8eb2" d="M'+x(v[i-1])+' '+(y-24)+'L'+x(v[i])+' '+y+'"/>':'')+
    '<circle cx="'+x(v[i])+'" cy="'+y+'" r="5" fill="#00887e"/>'+text(636,y+4,fmt(v[i]),e,'end')
 }).join(''),e,valid.length*24+10)
}
export function outputRows(p,r){return analysisRows(null,p,r)}
export function linePlot(rows,summary,r,annotations,p,time,e){
 if(!finite(summary.max))return ''
 const tx=t=>74+550*(t-r.start)/(r.end-r.start)
 const ty=v=>173-(summary.min===summary.max?.5:(v-summary.min)/(summary.max-summary.min))*146
 let last=null,d='',dots=''
 // Sampling by raw row number can miss every point under periodic dropout.
 // Thin usable observations and break the line on every gap.
 const step=Math.ceil(summary.valid/1800)||1
 let run=0,ordinal=0
 for(let j=1;j<rows.length;j++){
  const [t,,valid,y]=rows[j]
  if(!valid||!finite(y)){last=null;continue}
  if(!p.period||last==null||t-last>p.period*1.001)run=0
  if(ordinal++%step===0){
   const x=tx(t).toFixed(2),py=ty(y).toFixed(2)
   if(run)d+='L'+x+' '+py
   else{d+='M'+x+' '+py;dots+='<circle cx="'+x+'" cy="'+py+'" r="1.7" fill="#00867a"/>'}
   run++
  }
  last=t
 }
 let a=annotations.filter(o=>o.start>=r.start&&o.start<r.end).slice(0,100).map(o=>'<path d="M'+tx(o.start)+' 16V179" stroke="#bc731c" stroke-dasharray="3 3"><title>'+e(o.label)+'</title></path>').join('')
 if(time>=r.start&&time<r.end)a+='<path stroke="#142f48" stroke-width="1.5" d="M'+tx(time)+' 15V182"/>'
 return svg('Study time trace of '+r.key,text(2,28,fmt(summary.max),e)+text(2,178,fmt(summary.min),e)+text(74,204,fmt(r.start)+' s',e)+text(625,204,fmt(r.end)+' s',e,'end')+
 '<path d="M74 24V180H624" fill="none" stroke="#cfdee3"/><path d="'+d+'" stroke="#00867a" fill="none" stroke-width="1.8"/>'+dots+a,e)
}
const metrics=s=>[['Valid samples',s.valid],['Missing',s.missing],['Invalid',s.invalid],['Unknown',s.unknown],['Mean',fmt(s.mean)],['Median',fmt(s.median)],['Sample SD',fmt(s.sd)],['IQR',fmt(s.iqr)],['Minimum',fmt(s.min)],['Maximum',fmt(s.max)],['Flagged',s.outliers],['Time covered',percent(s.coverage)]]
function qualityCard(s,e){
 const q=s.screening
 if(!q)return ''
 const item=(name,n,mean)=>'<div><small>'+name+'</small><b>'+n+' samples</b><span>Mean '+(finite(mean)?e(Number(mean.toPrecision(10))+' '+(q.unit||'')):'—')+'</span></div>'
 return '<div class="wq-summary"><div class="line"><h3>Quality screening</h3><span class="badge">'+e(q.rule)+'</span></div>'+
   '<div class="wq-compare">'+item('Raw',q.rawCount,q.rawMean)+item('Screened',q.validCount,q.validMean)+'</div>'+
   '<small>Selected rows in source units before timestamp checks. Raw counts include all readable measurements. Screening excludes '+q.invalid+' invalid, '+q.missing+' missing and '+q.unknown+' unknown. Charts use valid times and aligned units. Numeric cutoffs are study choices.</small></div>'
}
function methods(s,study,grouped,pairs){
 const within=study.design?.withinSubject===true
 return [
 'Summaries describe the selected rows of one source. Each frame belongs to the same run. Sample count is not participant count.',
 s.valid<2?'Insufficient samples for a contrast. Inspect the raw observations.':finite(s.mean)?'Check the distribution and flagged rows before summarizing. Inspect changes around a marked event on the aligned clock.':'Compare counts with their valid denominators. A continuous run of labels is different from a count of supplied fixation IDs.',
 grouped?(within?'Compare matched condition means within this run. Repeated-measures or mixed models require independent participants, documented pairing and an appropriate design.':'Use descriptive group summaries. Pairing has not been declared.'):null,
 pairs?'The plot uses observations on the same row. Association can reflect time trends or common inputs. It cannot establish causation.':null,
 'Quartiles interpolate ranks at (n − 1) × p. Flags retain values outside the 1.5 IQR fences. No observations are deleted.'
 ].filter(Boolean).map(s=>'<p>'+s+'</p>').join('')
}
export function mountPlots(host,ctx){
 const {prepared,study,escape:e}=ctx
 const option=(v,n)=>'<option value="'+e(v)+'">'+e(n)+'</option>'
 const query=s=>host.querySelector(s)
 const stats=fields=>'<div class="numbers">'+fields.map(([name,v])=>'<div><small>'+e(name)+'</small><b>'+e(v??'—')+'</b></div>').join('')+'</div>'
 const table=(headers,rows)=>'<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+e(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 host.innerHTML='<section class="panel wa"><div class="line"><h2>Source profile</h2><select aria-label="Source" id="aSource">'+prepared.map((p,i)=>option(i,p.source.label+' · '+p.source.provenance)).join('')+'</select></div><div id="aData"></div></section><div id="aResults"></div>'
 let p,full,dispose
 function show(){
  ctx.lastAnalysis=null
  dispose?.()
  p=prepared[+query('#aSource').value];full=summary(p)
  const cats=full.channels.filter(s=>s.type==='categorical')
  const nums=full.channels.filter(s=>s.type==='numeric')
  query('#aData').innerHTML=stats([['Rows',full.rows],['Columns',full.columns],['Nominal Hz',fmt(full.nominalHz)],['Median rate Hz',fmt(full.actualHz)],['Effective Hz',fmt(full.effectiveHz)],['Gaps',full.gaps],['Missing times',full.missingTimes],['Duplicate times',full.duplicates],['Out of order',full.outOfOrder],['Fit RMS (ms)',fmt(p.clock.residualMs)]])+
   '<details><summary>All channels and data quality</summary><p>Gap intervals in source seconds · Median '+fmt(full.gapStats?.median)+' · Longest '+fmt(full.gapStats?.max)+'</p>'+
   table(['Channel','Unit','Type','Valid','Missing','Invalid','Unknown','Min','Max','Flagged rows (zero-based, first 100)'],full.channels.map(s=>[s.key,s.unit,s.type,s.valid,s.missing,s.invalid,s.unknown,fmt(s.min),fmt(s.max),s.outlierRows?.join(', ')]))+
   (full.channels.some(s=>s.screening)?'<h3>Screening before timestamp checks</h3>'+table(['Channel','Source unit','Rule','Raw n','Raw mean','Screened n','Screened mean'],full.channels.filter(s=>s.screening).map(({key,screening:q})=>[key,q.unit,q.rule,q.rawCount,fmt(q.rawMean),q.validCount,fmt(q.validMean)])):'')+'</details>'+
   (p.start==null?'<p class="caution">Align the source in Synchronize for timed analysis.</p>':
   '<form><div class="grid"><label>Channel<select id="aKey">'+full.channels.map(c=>option(c.key,c.key+(c.unit?' · '+c.unit:''))).join('')+'</select></label><label>Group by<select id="aGroup">'+option('','None')+cats.map(c=>option(c.key,c.key)).join('')+'</select></label>'+
   '<label>Include<select id="aFilter"></select></label><label>Pair with<select id="aPair">'+option('','None')+nums.map(c=>option(c.key,c.key)).join('')+'</select></label>'+
   '<label>Start (s)<input type="number" step="any" id="aStart" value="'+p.start+'" required></label><label>End, exclusive (s)<input type="number" step="any" id="aEnd" value="'+p.end+'" required></label>'+
   '<label>Align to event<select id="aEvent">'+option('','None')+study.annotations.map((a,i)=>option(i,a.label+' · '+fmt(a.start)+' s')).join('')+'</select></label><button class="primary">Update charts</button></div></form>')
  query('#aResults').innerHTML=''
  if(p.start==null)return
  const filter=()=>{
    const by=p.series.find(c=>c.key===query('#aGroup').value)
    const labels=by?[...new Set(by.values.filter(v=>v!=null))]:[]
    query('#aFilter').innerHTML=option('','All samples')+labels.slice(0,500).map(v=>option(v,v)).join('')
    query('#aFilter').disabled=!by
  }
  filter()
  query('#aGroup').onchange=()=>{filter();draw()}
  query('form').onsubmit=ev=>{ev.preventDefault();draw()}
  for(const id of ['aKey','aFilter','aPair','aEvent'])query('#'+id).onchange=draw
  draw()
 }
 function draw(){
  ctx.lastAnalysis=null
  dispose?.()
  const target=query('#aResults')
  try{
   const get=k=>query('#a'+k).value
   const channel=full.channels.find(c=>c.key===get('Key'))
   const recipe={version:1,sourceId:p.source.id,provenance:p.source.provenance,key:channel.key,unit:channel.unit,start:query('#aStart').valueAsNumber,end:query('#aEnd').valueAsNumber,groupBy:get('Group'),filterValue:get('Filter'),pairKey:get('Pair'),eventTime:study.annotations[get('Event')]?.start??null,eventWidth:2,
     clock:p.clock,anchors:p.source.anchors,timeUnit:p.source.timeUnit,rateHz:p.source.rateHz,columns:p.source.channels,windowSeconds:2,boundary:'[start,end)',transformation:'Use study JSON mappings and valid rows. Convert to canonical units, align by fitted clock, apply filter. No interpolation. SD n-1, quartiles R7.'}
   if(!(recipe.start>=p.start&&recipe.end<=p.end&&recipe.end>recipe.start))throw Error('Choose increasing times inside this source range.')
   const result=analyze(study,p,recipe),s=result.summary
   const rows=outputRows(p,recipe)
   const plots=[['Time trace',linePlot(rows,s,recipe,study.annotations,p,ctx.time,e)], [result.histogram.length?'Distribution':'Category counts',bars(result,e)],
     ['X '+recipe.key+' · Y '+recipe.pairKey+' · '+result.pairCount+' pairs',scatter(result,e)],['Group means',paired(result.groups,e,study.design?.withinSubject===true)]].filter(([,data])=>data)
   const data=result.histogram.length?result.histogram.map(b=>[fmt(b.start),fmt(b.end),b.count]):result.counts.map(c=>[c.label,c.count])
   const event=result.event
   target.innerHTML='<section class="panel wa"><div class="line"><h2>'+e(channel.key)+' · '+e(channel.unit||'Unknown unit')+'</h2><button id="reviewAt">Review at '+fmt(ctx.time)+' s →</button></div>'+qualityCard(s,e)+stats(metrics(s))+
    '<div class="wa-plots">'+plots.map(([name,svg],i)=>'<figure><figcaption>'+e(name)+'<button data-svg="'+i+'">Save SVG</button></figcaption>'+svg+'</figure>').join('')+'</div>'+
    '<p class="hint">Orange marks show event starts. The dark line marks the review cursor. Click a trace to inspect a time in Review. Charts may be thinned for display. Statistics use all selected rows.</p>'+
    (recipe.groupBy?'<h3>Group breakdown</h3>'+table(['Group','Valid','Mean','Median','Coverage'],result.groups.slice(0,100).map(g=>[g.label,g.summary.valid,fmt(g.summary.mean),fmt(g.summary.median),percent(g.summary.coverage)])):'')+
    (event?'<h3>Event window · up to 2 s on each side</h3>'+table(['Interval','Valid','Missing','Mean','Time covered'],['before','after'].map(k=>[k,event[k]?.valid,event[k]?.missing,fmt(event[k]?.mean),percent(event[k]?.coverage)])):'')+
    '<details><summary>Distribution values</summary>'+table(result.histogram.length?['From','To','Count']:['Label','Count'],data.slice(0,500))+'</details>'+
    '<details><summary>Two-second windows · '+result.windows.length+'</summary>'+(s.screening?'<p>'+e(s.screening.rule)+'</p>':'')+table(['Start (s)','End (s)','Valid','Mean','Coverage',...(result.windows[0]?.quality?['Invalid','Missing','Unknown']:[])],result.windows.slice(0,1000).map(w=>[fmt(w.start),fmt(w.end),w.count,fmt(w.mean),percent(w.coverage),...(w.quality?[w.quality.invalid,w.quality.missing,w.quality.unknown]:[])]))+'</details>'+
    '<h3>Analysis notes</h3>'+methods(s,study,result.groups.length>1,result.pairCount>0)+
    '<div class="actions"><button id="rowsCsv">Selected rows CSV</button><button id="windowCsv">Windows CSV</button><button id="recipe">Recipe JSON</button><button id="offlineScript">Offline Python script</button></div>'+
    '<p class="hint">The script checks numeric results from the selected rows and recipe. Save the full study separately to preserve raw data, source clocks and annotations.</p></section>'
   target.insertAdjacentHTML('beforeend','<div id="sensitivity"></div>')
   dispose=mountSensitivity(query('#sensitivity'),{...ctx,recipe})
   ctx.lastAnalysis={recipe:{...recipe,summary:s,groups:result.groups,event},plots}
   query('#offlineScript').onclick=()=>ctx.download('reproduce.py',ctx.python,'text/plain')
   query('#rowsCsv').onclick=()=>ctx.download('analysis.csv',csv(rows),'text/csv')
   query('#windowCsv').onclick=()=>ctx.download('windows.csv',csv([['start_s','end_exclusive_s','valid','mean','coverage','quality_rule','invalid','missing','unknown'],...result.windows.map(w=>[w.start,w.end,w.count,w.mean,w.coverage,s.screening?.rule??'No quality filter',w.quality?.invalid??null,w.quality?.missing??null,w.quality?.unknown??null])]),'text/csv')
   query('#recipe').onclick=()=>ctx.download('recipe.json',JSON.stringify({...recipe,summary:s,groups:result.groups,event},null,2),'application/json')
   query('#reviewAt').onclick=()=>ctx.go('review')
   for(const btn of target.querySelectorAll('[data-svg]'))btn.onclick=()=>ctx.download('chart-'+btn.dataset.svg+'.svg',plots[+btn.dataset.svg][1],'image/svg+xml')
   if(plots[0]?.[0]==='Time trace'){
    const chart=target.querySelector('svg')
    chart.style.cursor='crosshair'
    chart.onclick=ev=>{
     const x=(ev.clientX-chart.getBoundingClientRect().left)/chart.getBoundingClientRect().width
     ctx.time=recipe.start+Math.max(0,Math.min(.999999,(x*640-74)/550))*(recipe.end-recipe.start)
     ctx.go('review')
    }
   }
  }catch(err){target.innerHTML='<p class="caution">'+e(err.message)+'</p>'}
 }
 query('#aSource').onchange=show
 show()
 host.insertAdjacentHTML('beforeend','<div id="agreement"></div>')
 const clean=mountAgreement(query('#agreement'),ctx)
 return ()=>{dispose?.();clean?.()}
}
