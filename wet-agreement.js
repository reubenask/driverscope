import {prepareSource} from './wet-time.js'
import {channelType,reading} from './wet-analysis.js'

const finite=Number.isFinite
const before=(a,b)=>a<b-4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))
const check=(condition,message)=>{if(!condition)throw Error(message)}
const known=s=>typeof s==='string' && !!s.trim() && !/^(?:unknown|n\/a|none)$/i.test(s)
const fmt=n=>finite(n)?String(+n.toPrecision(5)):'—'
const pct=n=>finite(n)?fmt(n*100)+'%':'—'
const inTime=(t,a,b)=>!before(t,a)&&before(t,b)

export function agreementExample() {
  const sources=['Reference','Candidate'].map((name,k)=>{
    const rows=[]
    for(let i=0;i<40;i++) {
      if(k && i===9)continue
      const value=30+i*.25
      rows.push([i/10+(k ? .02 : 0),k && i===16?null:value+(k?[.5,-.5,1,2][i%4]:0)])
    }
    return prepareSource({id:'synthetic-'+k,label:name,trial:'SYNTHETIC-DEMO',provenance:'SIMULATED',headers:['time','speed'],
      timeIndex:0,timeUnit:'s',rateHz:10,rows,anchors:[{local:0,study:0}],channels:[{column:1,key:'speed',unit:'km/h'}]})
  })
  const conditions=[{label:'First half',start:0,end:2},{label:'Second half',start:2,end:4}]
  return {sources,conditions}
}

// Search actual capture timestamps, including invalid observations. A failed
// nearest observation is never replaced with a farther, more favorable pair.
function nearest(p,t) {
  const {order,times}=p
  let lo=0,hi=order.length
  while(lo<hi) {
    const mid=Math.floor((lo+hi)/2)
    if(times[order[mid]]<t)lo=mid+1
    else hi=mid
  }
  const i=order[lo-1], j=order[lo]
  if(i==null)return j
  if(j==null)return i
  const a=t-times[i],b=times[j]-t
  const error=4*Number.EPSILON*Math.max(1,Math.abs(t),Math.abs(times[i]),Math.abs(times[j]))
  return Math.abs(a-b)<=error ? null : a<b ? i : j
}

function allowed(s) {
  return s && !s.error && known(s.unit) && channelType(s)==='numeric' && s.values.some(finite)
}
function compatible(a,b) {
  return a.source.id!==b.source.id && a.source.provenance===b.source.provenance &&
    ['RECORDED','SIMULATED'].includes(a.source.provenance) &&
    (a.source.trial??'').trim()===(b.source.trial??'').trim()
}

function empty(label,start,end) {
  return {label,start,end,total:0,referenceValid:0,valid:0,within:0,coverage:null,withinFraction:null,bias:null,mae:null}
}
function account(stat,refOk,pair,condition=false) {
  stat.total++
  if(refOk)stat.referenceValid++
  if(pair && (!condition || inTime(pair.candidateTime,stat.start,stat.end))) {
    stat.valid++
    if(pair.within)stat.within++
    const delta=pair.difference
    stat.bias=stat.valid===1?delta:stat.bias+(delta-stat.bias)/stat.valid
    stat.mae=stat.valid===1?Math.abs(delta):stat.mae+(Math.abs(delta)-stat.mae)/stat.valid
    stat.withinFraction=stat.within/stat.valid
  }
  stat.coverage=stat.valid/stat.total
}

export function agreement(reference,candidate,options,conditions=[]) {
  const {key,maxLagMs,tolerance}=options
  check(compatible(reference,candidate),'Select different sources from one trial. Use two recorded streams or two simulated streams.')
  check(reference.start!=null && candidate.start!=null,'A clock or usable timestamp is unknown. Align both sources first.')
  check(finite(maxLagMs)&&maxLagMs>=0 && finite(tolerance)&&tolerance>=0,'Set nonnegative time and acceptance tolerances.')
  const r=reference.series.find(s=>s.key===key),c=candidate.series.find(s=>s.key===key)
  check(allowed(r)&&allowed(c)&&r.unit===c.unit,'Use the same numeric channel code and compatible known units with valid observations.')
  check(reference.source.provenance!=='RECORDED'||options.confirmed===true,
    'Confirm that the sources refer to the same trial, quantity and measurement frame.')
  const start=options.start??reference.start,end=options.end??reference.end
  check(finite(start)&&finite(end)&&before(start,end),'Choose an increasing study interval.')
  const stats=empty('All reference rows',start,end)
  const strata=conditions.map(s=>empty(s.label,s.start,s.end))
  const pairs=[]
  for(const i of reference.order) {
    const t=reference.times[i]
    if(!inTime(t,start,end))continue
    const a=reading(reference,r,i,'numeric')
    let pair=null
    if(finite(a)) {
      const j=nearest(candidate,t)
      if(j!=null) {
        const u=candidate.times[j],b=reading(candidate,c,j,'numeric')
        const slack=4*Number.EPSILON*Math.max(1,Math.abs(t),Math.abs(u))
        if(finite(b) && Math.abs(u-t)<=maxLagMs/1000+slack && nearest(reference,u)===i) {
          const difference=b-a
          check(finite(difference),'Check numeric scale and units.')
          pair={referenceRow:i,candidateRow:j,referenceTime:t,candidateTime:u,lagMs:1000*(u-t),
            reference:a,candidate:b,mean:a/2+b/2,difference,within:!before(tolerance,Math.abs(difference))}
          pairs.push(pair)
        }
      }
    }
    account(stats,finite(a),pair)
    for(const group of strata)if(inTime(t,group.start,group.end))account(group,finite(a),pair,true)
  }
  const meta=p=>({id:p.source.id,label:p.source.label,provenance:p.source.provenance,trial:p.source.trial??null,
    anchors:structuredClone(p.source.anchors??[]),missingTimes:p.quality.missingTimes})
  const report={version:1,fixture:options.fixture===true,confirmed:options.confirmed===true,reference:meta(reference),candidate:meta(candidate),
    key,unit:r.unit,maxLagMs,tolerance,stats,strata,algorithm:'Mutual nearest aligned timestamps, unique pairs, no interpolation'}
  validateAgreement(report)
  return {report,pairs}
}

export function validateAgreement(data) {
  if(data===undefined)return
  const valid=ok=>check(ok,'Invalid saved sensor comparison.')
  valid(data?.version===1 && known(data.key) && known(data.unit) && known(data.reference?.id) && known(data.candidate?.id))
  valid(compatible({source:data.reference},{source:data.candidate}))
  valid(finite(data.maxLagMs)&&data.maxLagMs>=0&&finite(data.tolerance)&&data.tolerance>=0&&Array.isArray(data.strata))
  for(const s of [data.stats,...data.strata]) {
    valid(s&&finite(s.start)&&finite(s.end)&&s.end>s.start&&[s.total,s.referenceValid,s.valid,s.within].every(Number.isSafeInteger))
    valid(s.total>=s.referenceValid&&s.referenceValid>=s.valid&&s.valid>=s.within&&s.within>=0)
    valid(s.coverage===(s.total?s.valid/s.total:null)&&s.withinFraction===(s.valid?s.within/s.valid:null))
    valid(s.valid?finite(s.bias)&&finite(s.mae)&&s.mae>=0:s.bias===null&&s.mae===null)
  }
}

// Plot candidate minus reference against each pair's mean. A visual tolerance
// band is supplied by the analyst. No population limits or confidence bounds.
function plot(report,pairs,e) {
  if(!pairs.length)return '<p class="caution">No valid timestamp pairs within tolerance. Check clock alignment and source coverage.</p>'
  let min=Infinity,max=-Infinity,span=report.tolerance
  for(const p of pairs) {
    min=Math.min(min,p.mean)
    max=Math.max(max,p.mean)
    span=Math.max(span,Math.abs(p.difference))
  }
  span=span||1
  const x=v=>max===min?365:72+586*(v-min)/(max-min)
  const y=v=>114-88*v/span
  const n=Math.min(1800,pairs.length)
  const points=Array.from({length:n},(_,i)=>{
    const p=pairs[n===1?0:Math.round(i*(pairs.length-1)/(n-1))]
    return '<circle cx="'+x(p.mean)+'" cy="'+y(p.difference)+'" r="3" fill="'+(p.within?'#00776f':'#aa5618')+'" opacity=".65"/>'
  }).join('')
  const tick=(x,y,v,align='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+e(v)+'</text>'
  return '<div class="wg-plot"><svg role="img" aria-label="Difference versus pair mean" viewBox="0 0 720 264">'+
    '<rect x="72" y="20" width="586" height="188" fill="#f3f6f8"/><rect x="72" y="'+y(report.tolerance)+'" width="586" height="'+
    (y(-report.tolerance)-y(report.tolerance))+'" fill="#d5efea"/><path d="M72 114H658" stroke="#8598a7"/>'+points+
    '<path d="M72 '+y(report.stats.bias)+'H658" stroke="#143951" stroke-dasharray="6 4" stroke-width="2"/>'+
    tick(72,13,'Candidate − reference ('+report.unit+')')+tick(65,30,fmt(span),'end')+tick(65,119,'0','end')+
    tick(65,207,fmt(-span),'end')+tick(72,228,fmt(min))+tick(658,228,fmt(max),'end')+tick(365,250,'Pair mean ('+report.unit+')','middle')+
    '</svg></div><p class="hint">The shaded band shows the chosen tolerance and the dashed line shows mean bias. '+n+' of '+pairs.length+' pairs plotted. Calculations use every valid pair.</p>'
}

export function mountAgreement(host,ctx) {
  const {study,prepared}=ctx
  const e=v=>ctx.escape(String(v??''))
  const find=s=>host.querySelector(s)
  const opt=(v,t)=>'<option value="'+e(v)+'">'+e(t)+'</option>'
  const help='Compare two recorded sources for the same trial, quantity and unit, or use a simulated pair. Confirm the same measurement frame and calibration before interpreting differences.'
  host.innerHTML='<details class="panel wg-root"><summary>Sensor agreement</summary><p class="hint">'+help+'</p>'+
    '<div class="actions"><button data-pair>Use synthetic pair</button>'+(study.agreement?'<button data-last>Saved comparison JSON</button>':'')+'</div><div class="wg-body"></div></details>'
  const root=find('details'),body=find('.wg-body')
  const download=report=>ctx.download('agreement.json',JSON.stringify(report,null,2),'application/json')
  if(find('[data-last]'))find('[data-last]').onclick=()=>download(study.agreement)
  let fixture=false
  const setup=()=>{
    const {sources,conditions}=fixture?agreementExample():{sources:prepared,conditions:study.conditions}
    const available=sources.filter(p=>p.start!=null && ['SIMULATED','RECORDED'].includes(p.source.provenance))
    const issues=sources.map(p=>p.start==null?e(p.source.label)+' · unknown clock or missing time':null).filter(Boolean)
    const sourceOptions=available.map((p,i)=>opt(i,p.source.label+' · '+p.source.provenance)).join('')
    body.innerHTML=issues.map(t=>'<p class="hint">'+t+'</p>').join('')+
      (available.length<2?'<p class="hint">Two aligned sources are required. The synthetic pair is available without adding study data.</p>':
        (fixture?'<p class="hint">SIMULATED · Two fictional 10 Hz streams, one missing capture and one invalid candidate value. Candidate capture timestamps are 20 ms later on the study clock.</p>':'')+
        '<form><div class="grid"><label>Reference<select name="reference">'+sourceOptions+'</select></label>'+
        '<label>Candidate<select name="candidate">'+sourceOptions+'</select></label><label>Matched signal<select name="key"></select></label>'+
        '<label>Max time difference (ms)<input required type="number" step="any" min="0" name="lag" value="'+(fixture?'25':'0')+'"></label>'+
        '<label>Absolute error tolerance<input required name="tolerance" type="number" min="0" step="any" value="'+(fixture?'1':'')+'"></label></div>'+
        (conditions.length?'<label class="wg-check"><input name="strata" type="checkbox" checked>Break down by condition</label>':'')+
        '<label class="wg-check" hidden><input name="confirmed" type="checkbox">I verified the same trial, quantity and measurement frame for these recorded sources.</label>'+
        '<p class="hint">Each match must be the unique nearest timestamp in both directions. No interpolation or sample reuse. Bias is candidate minus reference. Tolerances are analyst choices.</p>'+
        '<button class="primary">Compare sensors</button><p role="alert" hidden class="caution"></p></form><div class="wg-output"></div>')
    if(available.length<2)return
    const form=find('form'),out=find('.wg-output'),error=find('[role=alert]')
    const fields=form.elements
    fields.candidate.value='1'
    function fill(){
      const a=available[+fields.reference.value],b=available[+fields.candidate.value]
      const keys=compatible(a,b)?a.series.filter(s=>allowed(s)&&b.series.some(t=>t.key===s.key&&t.unit===s.unit&&allowed(t))):[]
      fields.key.innerHTML=keys.map(s=>opt(s.key,s.key+' · '+s.unit)).join('')
      fields.confirmed.checked=false
      fields.confirmed.closest('label').hidden=a.source.provenance!=='RECORDED'
      error.hidden=!!keys.length
      error.textContent='Select different sources with the same trial code, provenance, numeric key and compatible units.'
      find('.wg-root .primary').disabled=!keys.length
      out.innerHTML=''
    }
    fields.reference.onchange=fields.candidate.onchange=fill
    fields.key.onchange=()=>{fields.confirmed.checked=false}
    form.oninput=()=>{out.innerHTML=''}
    fill()
    form.onsubmit=event=>{
      event.preventDefault()
      try {
        const {report,pairs}=agreement(available[+fields.reference.value],available[+fields.candidate.value],{
          key:fields.key.value,maxLagMs:fields.lag.valueAsNumber,tolerance:fields.tolerance.valueAsNumber,fixture,confirmed:fields.confirmed.checked
        },fields.strata?.checked?conditions:[])
        error.hidden=true
        out.innerHTML='<h3>'+e(report.key)+' · '+e(report.unit)+' · '+e(report.reference.provenance)+'</h3>'+
          '<div class="table-scroll"><table><thead><tr><th>Interval</th><th>Pairs / rows</th><th>Coverage</th><th>Bias</th><th>Mean absolute error</th><th>Within ±'+fmt(report.tolerance)+'</th></tr></thead><tbody>'+
          [report.stats,...report.strata].map(s=>'<tr><td>'+e(s.label)+'</td><td>'+s.valid+' / '+s.total+'</td><td>'+pct(s.coverage)+'</td><td>'+fmt(s.bias)+'</td><td>'+fmt(s.mae)+'</td><td>'+
          (s.valid?s.within+' / '+s.valid:'—')+'</td></tr>').join('')+'</tbody></table></div>'+
          '<p class="hint">Coverage uses all timestamped reference rows. Rows missing time are excluded ('+report.reference.missingTimes+' reference, '+report.candidate.missingTimes+' candidate). Condition pairs must share an interval. Overlapping intervals can share pairs.</p>'+
          plot(report,pairs,e)+'<p class="hint">Descriptive only. Repeated samples do not establish population limits of agreement, independence or sensor accuracy.</p>'+
          '<div class="actions"><button data-store>Save comparison to study</button><button data-report>Results JSON</button><button data-pairs>Pairs CSV</button></div>'
        find('[data-store]').onclick=()=>{
          study.agreement=structuredClone(report)
          ctx.save()
          find('[data-store]').disabled=true
          find('[data-store]').textContent='Saved to study'
        }
        find('[data-report]').onclick=()=>download(report)
        find('[data-pairs]').onclick=()=>{
          const keys=['referenceRow','candidateRow','referenceTime','candidateTime','lagMs','reference','candidate','mean','difference','within']
          const csv=[keys.join(','),...pairs.map(v=>keys.map(k=>v[k]).join(','))].join('\r\n')
          ctx.download('agreement-pairs.csv',csv,'text/csv')
        }
      }catch(err){error.textContent=err.message;error.hidden=false}
    }
  }
  root.ontoggle=()=>{if(root.open && !body.childElementCount)setup()}
  find('[data-pair]').onclick=()=>{
    fixture=!fixture
    find('[data-pair]').textContent=fixture?'Use study sources':'Use synthetic pair'
    setup()
  }
  return ()=>{}
}
