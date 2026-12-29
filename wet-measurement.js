import {prepareSource,windows} from './wet-time.js'
import {channelType,reading} from './wet-analysis.js'
import {digest} from './wet-freeze.js'

const schema='driverscope.measurement/1'
const finite=Number.isFinite
const before=(a,b)=>a<b-4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))
const inside=(t,a,b)=>!before(t,a)&&before(t,b)
const check=(ok,message)=>{if(!ok)throw Error(message)}
const label=s=>typeof s==='string'&&s.trim().length>0
const count=n=>Number.isSafeInteger(n)&&n>=0
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
function fmt(n,digits=4) {
  if(!finite(n))return '—'
  const rounded=+n.toFixed(digits)
  return String(rounded===0&&n!==0?+n.toPrecision(3):rounded)
}
const stamp=n=>fmt(n,9)
const pct=n=>finite(n)?fmt(n*100,2)+'%':'—'
const method='[start, end) in study seconds. Mask by original capture time, then drop every Nth originally valid capture, counting across the entire source. Overlap counts once as hidden. Shift the copy only. Use at most one nominal period of valid time per capture. No interpolation. Means and matches use in-window valid samples. Numeric rules use ≥, labels use exact equality. Row indices start at zero.'
const scope='Simulated measurement changes only. Observed behavior stays fixed. No prediction of driver response or actual sensor performance.'

function rules(r,type) {
  check(r&&label(r.sourceId)&&label(r.key),'Choose a source and mapped channel.')
  check(finite(r.start)&&finite(r.end)&&before(r.start,r.end)&&finite(r.end-r.start),'Choose an increasing study interval.')
  check(count(r.every),'Drop every N requires a whole number. Use 0 to keep all captures.')
  check(finite(r.shiftMs)&&Math.abs(r.shiftMs)<=86400000,'Choose a clock shift within ±24 hours.')
  check((r.hideStart===null&&r.hideEnd===null)||
    (finite(r.hideStart)&&finite(r.hideEnd)&&before(r.hideStart,r.hideEnd)),
    'Supply both ends of an increasing hidden interval, or leave both empty.')
  check((r.rule===null&&r.copyRule===null)||
    (type==='numeric'&&finite(r.rule)&&finite(r.copyRule))||
    (type==='categorical'&&label(r.rule)&&r.rule===r.copyRule),
    'Enter a baseline cutoff before varying it, or use one exact category for both copies.')
}

// Measure exactly the same interval on both timelines. The copy keeps the
// original support endpoint of each capture, even if a later row is hidden.
function assess(p,r,type,copy) {
  const offset=copy?r.shiftMs/1000:0
  const channel=p.series[0],rule=copy?r.copyRule:r.rule
  const values=channel.values.slice()
  let rows=0,invalid=0,hidden=0,dropped=0,ordinal=0,hits=0,first=null
  for(const i of p.order) {
    const t=p.times[i],observed=t+offset
    const inWindow=inside(observed,r.start,r.end)
    if(inWindow)rows++
    let v=reading(p,channel,i,type)
    if(v===null) {
      if(inWindow)invalid++
    } else {
      ordinal++
      if(copy&&r.hideStart!==null&&inside(t,r.hideStart,r.hideEnd)) {
        if(inWindow)hidden++
        v=null
      } else if(copy&&r.every&&ordinal%r.every===0) {
        if(inWindow)dropped++
        v=null
      }
    }
    values[i]=v
    if(!inWindow||v===null)continue
    if(rule===null||(type==='numeric'?v>=rule:v===rule)) {
      hits++
      if(!first)first={rowIndex:i,localSeconds:p.localTimes[i],studyTime:t,observedTime:observed}
    }
  }
  const shift=times=>offset?times.map(t=>t===null?null:t+offset):times
  const view={...p,times:shift(p.times),until:shift(p.until),series:[{...channel,values}]}
  const stat=windows(view,r.start,r.end,r.end-r.start)[0].channels[r.key]
  const valid=stat.count
  check(valid===rows-invalid-hidden-dropped,'Timestamp precision is insufficient for this interval. Use a relative clock.')
  return {rows,invalid,hidden,dropped,valid,coverage:stat.coverage,mean:type==='numeric'?stat.mean:null,
    matches:valid&&rule!==null?hits:null,first}
}

// Hash exact serialized input including raw cells, mappings and anchors.
// Exclude generated results so saving or reopening never changes the hashes.
async function fingerprints(study,source) {
  const sources=[]
  for(const s of study.sources)sources.push(await digest(JSON.stringify(s)))
  const {schema,name,code}=study
  return {sourceSha256:sources[study.sources.indexOf(source)],
    studySha256:await digest(JSON.stringify({schema,name,code,sources}))}
}

export async function runMeasurement(study,settings) {
  const s=study.sources.find(x=>x.id===settings?.sourceId)
  const c=s?.channels.find(x=>x.key===settings.key)
  check(c,'This source or channel is no longer available.')
  // Re-derive just one channel from immutable input. No cloned study is added
  // to the workspace and the simulated observations cannot feed replay.
  const p=prepareSource({...s,channels:[c]})
  const channel=p.series[0],type=channelType(channel)
  check(p.start!==null,'Align this source to study time before simulating a measurement.')
  check(!channel.error,channel.error)
  check(type==='numeric'||type==='categorical','There are no usable values to identify the channel type.')
  const {start=p.start,end=p.end,every=0,shiftMs=0,hideStart=null,hideEnd=null,rule=null,copyRule=rule}=settings
  const recipe={sourceId:s.id,key:c.key,start,end,every,shiftMs,hideStart,hideEnd,rule,copyRule}
  rules(recipe,type)
  check(!before(start,p.start)&&!before(p.end,end),'Keep the comparison interval inside this source range.')
  if(hideStart!==null)check(!before(hideStart,p.start)&&!before(p.end,hideEnd),'Keep the hidden interval inside this source range.')
  const baseline=assess(p,recipe,type,false)
  const simulated=assess(p,recipe,type,true)
  const report={schema,provenance:'SIMULATED',scope,method,recipe,
    source:{id:s.id,label:s.label,provenance:s.provenance,rows:s.rows.length,missingTimes:p.quality.missingTimes,
      type,unit:channel.unit,timeUnit:s.timeUnit,rateHz:s.rateHz??null,anchors:structuredClone(s.anchors)},
    baseline,simulated,...await fingerprints(study,s)}
  validateMeasurement(report)
  return report
}

export function validateMeasurement(d) {
  if(d===undefined)return
  const valid=ok=>check(ok,'Invalid saved measurement exercise.')
  valid(d?.schema===schema&&d.provenance==='SIMULATED'&&d.method===method&&d.scope===scope)
  valid(hash(d.sourceSha256)&&hash(d.studySha256))
  const s=d.source,r=d.recipe
  valid(s&&['numeric','categorical'].includes(s.type)&&label(s.label)&&typeof s.unit==='string'&&label(s.timeUnit))
  valid(['SIMULATED','RECORDED','ESTIMATED','UNKNOWN','LIVE'].includes(s.provenance))
  valid((s.rateHz===null||finite(s.rateHz)&&s.rateHz>0)&&count(s.rows)&&s.rows>0&&count(s.missingTimes)&&s.missingTimes<s.rows)
  valid(Array.isArray(s.anchors)&&s.anchors.length&&s.anchors.every(a=>finite(a?.local)&&finite(a.study)))
  rules(r,s.type)
  valid(r.sourceId===s.id)
  for(const [copy,b] of [d.baseline,d.simulated].entries()) {
    valid(b&&[b.rows,b.valid,b.invalid,b.dropped,b.hidden].every(count)&&b.rows<=s.rows-s.missingTimes)
    valid(b.valid+b.invalid+b.dropped+b.hidden===b.rows)
    valid((copy&&r.every||b.dropped===0)&&(copy&&r.hideStart!==null||b.hidden===0))
    valid(s.rateHz===null?b.coverage===null:finite(b.coverage)&&b.coverage>=0&&b.coverage<=1)
    valid(s.type==='numeric'&&b.valid?finite(b.mean):b.mean===null)
    valid(b.valid&&r.rule!==null?count(b.matches)&&b.matches<=b.valid:b.matches===null)
    if(b.matches??b.valid) {
      const f=b.first
      valid(f&&count(f.rowIndex)&&f.rowIndex<s.rows&&[f.localSeconds,f.studyTime,f.observedTime].every(finite))
      valid(inside(f.observedTime,r.start,r.end)&&f.observedTime===f.studyTime+(copy?r.shiftMs/1000:0))
    } else valid(b.first===null)
  }
}

export async function verifyMeasurement(study,report=study.measurement) {
  // A stale exercise remains exportable as historical evidence, even when
  // realignment or a rate edit puts its old interval outside the source.
  try {
    validateMeasurement(report)
    if(!report)return false
    const current=await runMeasurement(study,report.recipe)
    return JSON.stringify(current)===JSON.stringify(report)
  }catch{return false}
}

function comparison(d,e) {
  const {source:s,recipe:r,baseline:a,simulated:b}=d
  const heading=(name,stats,rule)=>{
    const f=stats.first
    const details=[
      ['Valid / timestamped',stats.valid+' / '+stats.rows],
      ['Already invalid or missing',stats.invalid],
      ['Hidden / dropped',stats.hidden+' / '+stats.dropped]
    ]
    if(s.type==='numeric')details.push(['Sample mean',stats.mean===null?'—':fmt(stats.mean)+' '+(s.unit||'')])
    if(rule!==null)details.push(['Match rule',s.type==='numeric'?'≥ '+rule+' '+s.unit:'= '+rule],
      ['Matches / valid',stats.matches===null?'—':stats.matches+' / '+stats.valid])
    details.push([rule===null?'First valid':'First match',f?stamp(f.observedTime)+' s':stats.valid?'None observed':'—'])
    return '<section><h3>'+name+'</h3><div class="wm-bar"><i style="width:'+(stats.coverage??0)*100+'%"></i></div>'+
      '<b>'+(stats.coverage===null?'Time coverage unknown':pct(stats.coverage)+' time coverage')+'</b>'+
      '<dl>'+details.map(([title,value])=>'<div><dt>'+title+'</dt><dd>'+e(value)+'</dd></div>').join('')+'</dl>'+
      (f?'<small>Data row '+(f.rowIndex+1)+' · '+stamp(f.localSeconds)+' s local → '+stamp(f.studyTime)+' s original study time</small>':'')+'</section>'
  }
  const delta=a.coverage===null?'Time coverage requires a sample rate.':'Coverage change '+(b.coverage>a.coverage?'+':'')+fmt(100*(b.coverage-a.coverage),2)+' percentage points.'
  const shift=a.first&&b.first?' First '+(r.rule===null?'valid capture':'match')+' shifted by '+fmt((b.first.observedTime-a.first.observedTime)*1000,3)+' ms.':''
  return '<div class="line"><h3>'+e(s.label)+' · '+e(r.key)+' · '+e(s.provenance)+'</h3><span class="badge">SIMULATED comparison</span></div>'+
    '<p class="hint">Study time ['+e(r.start)+', '+e(r.end)+') s · '+s.missingTimes+' source rows without time excluded. '+delta+shift+'</p>'+
    '<div class="wm-pair">'+heading('Original',a,r.rule)+heading('Simulated copy',b,r.copyRule)+'</div>'+
    '<p class="hint">Time coverage uses at most one nominal period per valid capture. Counts and means use capture times inside the interval. A dash means unavailable. A missing match cannot establish that an event did not occur.</p>'+
    '<details><summary>Input fingerprints · SHA-256</summary><small>Source '+e(d.sourceSha256)+'</small><small>Study inputs '+e(d.studySha256)+'</small></details>'
}

export function mountMeasurement(host,ctx) {
  const {prepared,study}=ctx
  const e=x=>ctx.escape(String(x??''))
  const find=s=>host.querySelector(s)
  const opt=(value,name)=>'<option value="'+e(value)+'">'+e(name)+'</option>'
  const input=(key,title,required=false,extra='')=>'<label>'+title+'<input name="'+key+'" type="number" step="any" '+(required?'required ':'')+extra+'></label>'
  const download=record=>ctx.download('measurement.json',JSON.stringify(record,null,2),'application/json')
  let disposed=false,revision=0
  host.innerHTML='<details class="panel wm-root"><summary>Measurement what-if</summary>'+
    '<p>Hide captures, change a clock or test a threshold on one channel. '+scope+'</p>'+
    '<div class="wm-saved"></div><div class="wm-form"></div><div class="wm-results" aria-live="polite"></div></details>'
  const root=find('.wm-root'),saved=find('.wm-saved'),body=find('.wm-form'),out=find('.wm-results')
  const sources=prepared.filter(p=>p.start!==null&&p.series.some(c=>!c.error&&c.key!=='media_boundary'))
  let restore
  function savedLink(verified) {
    saved.innerHTML='<p class="'+(verified?'hint':'caution')+'">'+(verified?'Saved result reproduced from current study inputs.':'Historical result only. Inputs or outputs no longer match. Run a fresh comparison before interpreting it.')+'</p>'+
      '<div class="actions">'+(verified?'<button data-wm-restore>Show saved comparison</button>':'')+'<button data-wm-archive>Saved JSON</button></div>'
    find('[data-wm-archive]').onclick=()=>download(study.measurement)
    if(verified)find('[data-wm-restore]').onclick=()=>restore(study.measurement)
  }
  function show(report,stored) {
    out.innerHTML=comparison(report,e)+'<div class="actions"><button data-wm-store '+(stored?'disabled':'')+'>'+
      (stored?'Saved to study':study.measurement?'Replace saved comparison':'Save comparison to study')+'</button><button data-wm-report>Results JSON</button></div>'
    find('[data-wm-report]').onclick=()=>download(report)
    find('[data-wm-store]').onclick=()=>{
      study.measurement=structuredClone(report)
      ctx.save()
      savedLink(true)
      show(report,true)
    }
  }
  function setup() {
    if(!sources.length) {
      body.innerHTML='<p class="hint">Import a channel and align its clock in Synchronize first.</p>'
      return
    }
    body.innerHTML='<form><div class="grid"><label>Source<select name="sourceId">'+sources.map(p=>opt(p.source.id,p.source.label+' · '+p.source.provenance)).join('')+'</select></label>'+
      '<label>Signal<select name="key"></select></label>'+input('start','Start (s)',true)+input('end','End, exclusive (s)',true)+'</div>'+
      '<p class="hint" data-range></p><div class="grid">'+
      input('every','Drop every Nth valid capture',true,'min="0" value="4"')+input('shiftMs','Clock shift (ms)',true,'value="0"')+
      input('hideStart','Hide from (s)')+input('hideEnd','Until, exclusive (s)')+'</div>'+
      '<p class="hint">Use 0 for no dropout. N counts valid captures from the start of the source. Optional hiding uses original study time. Positive shifts move the copy later. Overlapping losses count once.</p>'+
      '<div class="grid" data-rule></div><div class="actions"><button class="primary">Compare measurements</button><small>Blank rule uses the first valid reading.</small></div>'+
      '<p role="alert" hidden class="caution"></p></form>'
    const form=find('form'),fields=form.elements,button=find('.primary'),error=find('[role=alert]')
    const field=k=>fields.namedItem(k)
    const source=()=>sources[field('sourceId').selectedIndex]
    const signal=()=>source().series.find(c=>c.key===field('key').value)
    const reset=()=>{revision++;out.innerHTML='';error.hidden=true;button.disabled=false}
    const fillRule=()=>{
      const c=signal(),type=channelType(c),unit=c.unit?' ('+e(c.unit)+')':''
      find('[data-rule]').innerHTML=type==='numeric'?
        input('rule','Original ≥'+unit)+input('copyRule','Copy ≥'+unit,false,'placeholder="Same as original"'):
        '<label>Match exact label<input type="text" name="rule" maxlength="160" placeholder="Optional"></label>'
    }
    const fillSource=()=>{
      const p=source()
      field('key').innerHTML=p.series.filter(c=>!c.error&&c.key!=='media_boundary').map(c=>opt(c.key,c.key+(c.unit?' · '+c.unit:''))).join('')
      field('start').value=p.start;field('end').value=p.end
      field('hideStart').value='';field('hideEnd').value=''
      find('[data-range]').textContent='Source range ['+p.start+', '+p.end+') s. Uses all rows from this source, independent of filters above.'
      fillRule()
    }
    form.oninput=reset
    field('sourceId').onchange=()=>{reset();fillSource()}
    field('key').onchange=()=>{reset();fillRule()}
    const initial=ctx.lastAnalysis?.recipe
    if(initial&&sources.some(p=>p.source.id===initial.sourceId))field('sourceId').value=initial.sourceId
    fillSource()
    if(initial&&source().source.id===initial.sourceId&&Array.from(field('key').options).some(o=>o.value===initial.key)) {
      field('key').value=initial.key;fillRule()
    }
    restore=report=>{
      reset()
      const r=report.recipe
      field('sourceId').value=r.sourceId;fillSource()
      field('key').value=r.key;fillRule()
      for(const [key,value] of Object.entries(r))if(field(key))field(key).value=value??''
      show(report,true)
    }
    form.onsubmit=async ev=>{
      ev.preventDefault();reset()
      const request=revision
      button.disabled=true
      try {
        const numeric=k=>field(k).value===''?null:field(k).valueAsNumber
        const options={sourceId:field('sourceId').value,key:field('key').value}
        for(const key of ['start','end','hideStart','hideEnd','every','shiftMs'])options[key]=numeric(key)
        if(field('copyRule')) {
          options.rule=numeric('rule')
          options.copyRule=numeric('copyRule')??options.rule
        }else options.rule=field('rule').value.trim()||null
        const result=await runMeasurement(study,options)
        if(!disposed&&request===revision)show(result,false)
      }catch(err){
        if(!disposed&&request===revision){error.hidden=false;error.textContent=err.message}
      }finally{if(!disposed&&request===revision)button.disabled=false}
    }
  }
  root.ontoggle=async()=>{
    if(!root.open||body.childElementCount)return
    setup()
    const old=study.measurement
    if(!old)return
    const request=revision
    saved.innerHTML='<small>Checking saved measurements against study inputs…</small>'
    const verified=await verifyMeasurement(study,old).catch(()=>false)
    if(disposed||study.measurement!==old)return
    savedLink(verified)
    if(verified&&restore&&request===revision)restore(old)
  }
  return ()=>{disposed=true}
}
