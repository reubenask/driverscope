import {channelType,reading} from './wet-analysis.js'
import {prepareSource} from './wet-time.js'
import {passQuality,qualityLabel,validateQuality} from './wet-quality.js'

const finite=Number.isFinite
const before=(a,b)=>a<b-4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))
const check=(condition,message)=>{if(!condition)throw Error(message)}
const label=x=>typeof x==='string' && !!x.trim()
const fmt=x=>finite(x)?String(+x.toFixed(4)):'—'
const pct=x=>finite(x)?fmt(100*x)+'%':'—'
const defaults={window:2,offsetMs:0,driftPpm:0,quality:.8,rule:'logged'}
const factors=Object.keys(defaults)

// The user supplies an independent-unit confidence interval and sample SDs.
// Neither frames nor experimental time bins enter the scale calculation.
export function compareScales(settings) {
  const {groups,lower,upper,multiplier,unit,independent}=settings
  check(independent===true && label(unit),'Confirm independent groups and supply the outcome unit.')
  check(finite(lower)&&finite(upper)&&lower<upper&&finite(multiplier)&&multiplier>0,
    'Enter an ordered interval and a positive scale multiplier.')
  check(Array.isArray(groups)&&groups.length===4 && groups.every(g=>Number.isSafeInteger(g?.n)&&g.n>=2&&finite(g.sd)&&g.sd>=0),
    'Enter an independent count of at least two and a nonnegative sample SD for A, B, C and D.')
  return [2,4].map(count=>{
    const chosen=groups.slice(0,count)
    const df=chosen.reduce((sum,g)=>sum+g.n-1,0)
    const variance=chosen.reduce((sum,g)=>sum+(g.n-1)*g.sd*g.sd,0)/df
    const scale=Math.sqrt(variance)
    const margin=multiplier*scale
    check(finite(margin),'Check the magnitude of the group SDs and multiplier.')
    const inside=margin>0 ? lower> -margin && upper<margin : null
    return {groups:count===2?'A + B':'A + B + C + D',n:df+count,scale,margin,lower,upper,inside}
  })
}

const ruleKey=r=>r==null?'none':JSON.stringify([r.kind,r.unit,r.op,r.threshold,r.upper])
function screeningMap(source,key){
  const {headers,timeIndex,channels}=source
  const channel=channels.find(c=>c.key===key)
  return structuredClone({headers,timeIndex,channel})
}
function checkScreening(mapping,key){
  const {headers,timeIndex,channel}=mapping
  const column=n=>Number.isSafeInteger(n)&&n>=0&&n<headers.length
  check(Array.isArray(headers)&&headers.every(s=>typeof s==='string')&&column(timeIndex)&&
    channel?.key===key&&column(channel.column)&&(channel.validityIndex==null||column(channel.validityIndex)),
    'Check the saved signal quality mapping.')
  validateQuality(channel,headers,timeIndex)
}

// Signal screening changes which observations enter a window. The separate
// minimum coverage factor only governs how the window summary is interpreted.
function variants(plan,screening) {
  const base={...defaults,...plan.baseline}
  const choices=factors.map(key=>[...new Set([base[key],...(plan.alternatives?.[key]??[])])])
  check(choices[0].every(x=>finite(x)&&x>0&&x<=86400),'Choose window widths above zero and up to 86,400 s.')
  check(choices[1].every(x=>finite(x)&&Math.abs(x)<=86400000),'Use offsets within one day.')
  check(choices[2].every(x=>finite(x)&&Math.abs(x)<=100000),'Use drift within ±100,000 ppm.')
  check(choices[3].every(x=>finite(x)&&x>=0&&x<=1),'Use coverage thresholds between 0 and 100%.')
  check(choices[4].every(x=>x==='logged'||x==='rectangle'),'Unknown area rule.')
  const keys=factors.slice(),signal=screening?.channel,rule=signal?.qualityRule
  const alternatives=plan.alternatives?.qualityRule??[]
  check(Array.isArray(alternatives),'List the alternate signal quality rules.')
  if(rule)validateQuality({...signal,qualityRule:base.qualityRule},screening.headers,screening.timeIndex)
  check(ruleKey(base.qualityRule)===ruleKey(rule),'The saved baseline must use the original signal quality rule.')
  if(rule){
    const distinct=new Map([[ruleKey(rule),rule]])
    for(const alt of alternatives){
      check(alt?.kind==='numeric'&&alt.unit===rule.unit,'Use the same unit as the original numeric quality signal.')
      validateQuality({...signal,qualityRule:alt},screening.headers,screening.timeIndex)
      distinct.set(ruleKey(alt),alt)
    }
    keys.push('qualityRule')
    choices.push([...distinct.values()])
  }else check(!alternatives.length,'Map a numeric quality signal before comparing thresholds.')
  const factorial=plan.factorial===true
  const n=choices.reduce((a,v)=>factorial?a*v.length:a+v.length-1,1)
  check(n<=64,'Select at most 64 variants, including the baseline. No results have been omitted.')
  let rows=[base]
  keys.forEach((key,i)=>{
    const additions=choices[i].slice(1).flatMap(value=>(factorial?rows:[base]).map(v=>({...v,[key]:value})))
    rows.push(...additions)
  })
  return rows
}

function checkArea(rect,p,key) {
  const x=p.series.find(c=>c.key==='gaze_x'),y=p.series.find(c=>c.key==='gaze_y')
  check(key==='aoi' && x && y && ['px','normalized'].includes(x.unit) && x.unit===y.unit,
    'Area sensitivity needs supplied aoi labels and matching gaze X and Y in pixels or normalized units.')
  check(rect && rect.unit===x.unit && [rect.left,rect.right,rect.top,rect.bottom].every(finite) &&
    rect.left<rect.right && rect.top<rect.bottom,'Set an increasing rectangle in the gaze coordinate system.')
  if(rect.unit==='normalized')check(rect.left>=0 && rect.top>=0 && rect.right<=1 && rect.bottom<=1,'Normalized bounds must be within [0,1].')
  return {x:x.values,y:y.values}
}

// A chosen marker belongs to this source. The event is held on the study
// clock. Offset is additive and drift pivots at the first aligned timestamp.
function measure(p,recipe,plan,variant,observations) {
  const {window,offsetMs,driftPpm,quality,rule}=variant
  const time=plan.eventTime
  const start=Math.max(recipe.start,time-window),end=Math.min(recipe.end,time+window)
  const scale=1+driftPpm/1e6
  const shift=t=>t+offsetMs/1000+(t-p.start)*driftPpm/1e6
  const bins=[{start,end:time},{start:time,end}].map(b=>({...b,total:0,valid:0,mean:null,seconds:0,coverage:null}))
  const values=observations[rule]
  for(const i of p.order) {
    const t=shift(p.times[i])
    if(!before(t,end))break
    const until=shift(p.until[i])
    if(before(t,start)&&!before(start,until))continue
    const value=values[i]
    if(value===undefined)continue // explicitly filtered row
    if(!before(t,start)) {
      const b=bins[before(t,time)?0:1]
      b.total++
      if(value!==null) {
        b.valid++
        b.mean=b.valid===1 ? value : b.mean+(value-b.mean)/b.valid
      }
    }
    if(value!==null && p.period!==null) {
      for(const b of bins)b.seconds+=Math.max(0,Math.min(until,b.end)-Math.max(t,b.start))
    }
  }
  for(const b of bins) {
    if(p.period===null) b.seconds=null
    else if(before(b.start,b.end))b.coverage=Math.min(1,b.seconds/(b.end-b.start))
  }
  const [a,b]=bins
  const metric=a.valid && b.valid?b.mean-a.mean:null
  const supported=metric!==null && bins.every(v=>v.coverage!==null && v.coverage+1e-10>=quality)
  const decision=metric===null?'Unavailable':!supported?'Coverage insufficient':
    metric>0?'Higher':metric<0?'Lower':'Equal means'
  const marker=plan.markerRow
  const markerTime=marker!=null && finite(p.times[marker])?shift(p.times[marker]):null
  const lagMs=markerTime===null?null:1000*(markerTime-time)
  const ordering=lagMs===null?'Unknown':before(markerTime,time)?'Before':before(time,markerTime)?'After':'Same time'
  return {variant,before:a,after:b,metric,lagMs,ordering,supported,decision}
}

// Freeze the analytical choices without mutating study annotations, prepared
// timestamps, validity arrays, raw rows or the user's source recipe.
export function runSensitivity(p,original,settings) {
  const recipe=structuredClone(original),plan=structuredClone(settings)
  check(p?.start!=null && p.source.id===recipe.sourceId,'Choose an aligned source.')
  check([recipe.start,recipe.end,plan.eventTime].every(finite) &&
    before(recipe.start,plan.eventTime)&&before(plan.eventTime,recipe.end),
    'Pick a fixed event strictly inside the analysis interval.')
  check(plan.markerRow==null || (Number.isInteger(plan.markerRow) && plan.markerRow>=0 && plan.markerRow<p.source.rows.length),
    'Enter a zero-based source row index or leave it blank.')
  const channel=p.series.find(c=>c.key===recipe.key)
  check(channel && !channel.error,'Select a valid mapped channel.')
  const declared=channelType(channel)
  const type=declared==='unknown'?'numeric':declared
  const categorical=type==='categorical'
  if(categorical)check(label(plan.target),'Select a logged target label.')
  const by=p.series.find(s=>s.key===recipe.groupBy)
  check(!recipe.filterValue || by,'The selected group filter is unavailable.')
  const byType=by?channelType(by):null
  const screening=screeningMap(p.source,recipe.key)
  checkScreening(screening,recipe.key)
  const signal=screening.channel
  if(signal.qualityRule && !Object.hasOwn(plan.baseline??{},'qualityRule')){
    plan.baseline={...plan.baseline,qualityRule:structuredClone(signal.qualityRule)}
  }
  const cases=variants(plan,screening)
  const rect=plan.rectangle
  const gaze=cases.some(v=>v.rule==='rectangle')?checkArea(rect,p,recipe.key):null
  check(!(gaze&&recipe.groupBy==='aoi'&&recipe.filterValue),'Remove the source area filter before comparing area definitions.')
  // The quality factor is last, so crossed cases with a common predicate are
  // adjacent. Retain one copy at a time and share the untouched raw rows.
  let observed,previous,description
  const results=cases.map(c=>{
    const key=ruleKey(c.qualityRule)
    if(key!==previous){
      previous=key
      const baseline=key===ruleKey(signal.qualityRule)
      const mapped=baseline?signal:{...signal,qualityRule:c.qualityRule}
      const trial=baseline?channel:prepareSource({...p.source,channels:[mapped]}).series[0]
      description=qualityLabel(p.source,mapped)
      observed={logged:[],rectangle:[]}
      for(const i of p.order) {
        if(recipe.filterValue && reading(p,by,i,byType)!==recipe.filterValue)continue
        const v=reading(p,trial,i,type)
        observed.logged[i]=v===null?null:categorical?Number(v===plan.target)*100:v
        if(gaze) {
          const x=gaze.x[i],y=gaze.y[i]
          const passes=!mapped.qualityRule || passQuality(p.source.rows[i][mapped.validityIndex],mapped.qualityRule)
          observed.rectangle[i]=passes&&finite(x)&&finite(y)?Number(x>=rect.left&&x<rect.right&&y>=rect.top&&y<rect.bottom)*100:null
        }
      }
    }
    return {...measure(p,recipe,plan,c,observed),qualityLabel:description}
  })
  const source={id:p.source.id,label:p.source.label,provenance:p.source.provenance,rows:p.source.rows.length,
    anchors:structuredClone(p.source.anchors??[]),rateHz:p.source.rateHz??null,origin:p.start,screening}
  const scales=plan.scale?compareScales(plan.scale):[]
  const data={version:1,source,recipe,plan,results,scales,metric:categorical?'Change in target share':'Change in mean',
    unit:categorical?'pp':channel.unit,boundary:'[start, end)',correction:'t + offsetMs / 1000 + (t - origin) * driftPpm / 1e6'}
  validateSensitivity(data)
  return data
}

export function validateSensitivity(data) {
  if(data===undefined)return
  const valid=x=>check(x,'Invalid saved sensitivity analysis.')
  valid(data?.version===1 && label(data.source?.id) && data.source.id===data.recipe?.sourceId && label(data.recipe.key))
  valid(finite(data.plan?.eventTime)&&finite(data.recipe.start)&&finite(data.recipe.end) &&
    data.recipe.start<data.plan.eventTime && data.plan.eventTime<data.recipe.end)
  // Pre-screening snapshots did not include a mapping. Keep those readable
  // without assigning a quality predicate after the fact.
  const screening=data.source.screening
  if(screening!==undefined)checkScreening(screening,data.recipe.key)
  const cases=variants(data.plan,screening)
  valid(Array.isArray(data.results) && data.results.length===cases.length)
  data.results.forEach((r,i)=>{
    valid(r?.variant && factors.every(k=>r.variant[k]===cases[i][k]))
    valid(ruleKey(r.variant.qualityRule)===ruleKey(cases[i].qualityRule))
    if(screening){
      const mapped={...screening.channel}
      if(r.variant.qualityRule)mapped.qualityRule=r.variant.qualityRule
      validateQuality(mapped,screening.headers,screening.timeIndex)
      valid(r.qualityLabel===qualityLabel(screening,mapped))
    }
    valid([r.metric,r.lagMs].every(x=>x===null||finite(x)) && typeof r.supported==='boolean' && label(r.decision))
    for(const b of [r.before,r.after]) {
      valid(b && finite(b.start)&&finite(b.end)&&b.end>b.start && Number.isInteger(b.valid) && Number.isInteger(b.total) &&
        b.total>=b.valid && b.valid>=0 && (b.valid?finite(b.mean):b.mean===null) &&
        (b.coverage===null||finite(b.coverage)&&b.coverage>=0&&b.coverage<=1))
    }
  })
  const scales=data.plan.scale?compareScales(data.plan.scale):[]
  valid(Array.isArray(data.scales) && data.scales.length===scales.length &&
    scales.every((s,i)=>Object.entries(s).every(([k,v])=>v===data.scales[i]?.[k])))
}

function readList(text) {
  if(!text.trim())return []
  const values=text.split(',').map(s=>s.trim()===''?NaN:Number(s))
  check(values.every(finite),'Use comma-separated numbers for alternatives.')
  return values
}

function chart(data,e) {
  const max=Math.max(...data.results.map(r=>Math.abs(r.metric??0)))||1
  const headers=['Specification','After − before','Valid / rows','Time covered','Marker order','Description']
  const rows=data.results.map((r,i)=>{
    const a=r.before,b=r.after,v=r.variant
    const name=i===0?'Baseline':'Variant '+i
    const x=finite(r.metric)?r.metric/max*49:0
    const bar=r.metric===null?'<span class="ws-none">Unavailable</span>':
      '<div class="ws-range"><span style="left:'+(50+Math.min(0,x))+'%;width:'+Math.abs(x)+'%"></span></div><b>'+fmt(r.metric)+' '+e(data.unit)+'</b>'
    return '<tr><td><strong>'+name+'</strong><small>'+fmt(v.window)+' s · '+fmt(v.offsetMs)+' ms · '+fmt(v.driftPpm)+' ppm<br>'+
      pct(v.quality)+' coverage · '+e(v.rule)+'<br>'+e(r.qualityLabel??'Quality unspecified')+'</small></td><td>'+bar+'<small>'+fmt(a.mean)+' → '+fmt(b.mean)+'</small></td>'+
      '<td>'+a.valid+'/'+a.total+' → '+b.valid+'/'+b.total+'</td><td>'+pct(a.coverage)+' → '+pct(b.coverage)+'</td>'+
      '<td>'+e(r.ordering)+(r.lagMs===null?'':'<small>'+fmt(r.lagMs)+' ms</small>')+'</td><td>'+e(r.decision)+'</td></tr>'
  })
  let html='<div class="line"><h3>'+e(data.metric)+' · '+data.results.length+' specifications</h3></div>'+
    '<p class="hint">Each row shows before → after. Positive changes extend right. All selected variants are included in plan order. A dash means unavailable. Samples are repeated measurements.</p>'+
    '<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
  if(data.scales.length) {
    const span=Math.max(...data.scales.flatMap(v=>[v.margin,Math.abs(v.lower),Math.abs(v.upper)]))
    const pos=x=>50+48*x/span
    html+='<h3>Fixed A − B interval · '+e(data.plan.scale.unit)+'</h3><p class="hint">Teal bands show symmetric margins. The dark segment shows the same supplied interval on both rows. Strict containment is a descriptive check only.</p>'
    for(const s of data.scales) {
      html+='<div class="ws-scale"><div>'+s.groups+'<small>Reference n = '+s.n+'</small></div><div class="ws-range"><span style="left:'+pos(-s.margin)+'%;width:'+(pos(s.margin)-pos(-s.margin))+'%"></span>'+
        '<i style="left:'+pos(s.lower)+'%;width:'+(pos(s.upper)-pos(s.lower))+'%"></i></div><div>±'+fmt(s.margin)+' · '+(s.inside===null?'No scale':s.inside?'Inside':'Not inside')+'</div></div>'
    }
  }
  return html
}

export function mountSensitivity(host,ctx) {
  const {study,prepared,recipe}=ctx
  const e=x=>ctx.escape(String(x??''))
  const find=s=>host.querySelector(s)
  const p=prepared.find(p=>p.source.id===recipe?.sourceId)
  const s=p?.series.find(c=>c.key===recipe?.key)
  if(!s || p.start===null) {host.innerHTML='';return ()=>{}}
  const categorical=channelType(s)==='categorical'
  const targets=categorical?[...new Set(p.order.map(i=>reading(p,s,i,'categorical')).filter(v=>v!==null))]:[]
  const x=p.series.find(c=>c.key==='gaze_x'),y=p.series.find(c=>c.key==='gaze_y')
  const allowRect=s.key==='aoi' && ['px','normalized'].includes(x?.unit) && x.unit===y?.unit
  const input=(key,title,value='',type='number')=>'<label>'+title+'<input name="'+key+'" type="'+type+'" '+(type==='number'?'step="any" ':'')+'value="'+e(value)+'"></label>'
  const tick=(key,title)=>'<label class="ws-check"><input name="'+key+'" type="checkbox">'+title+'</label>'
  const suitable=t=>finite(t)&&t>recipe.start && t<recipe.end
  const time=[recipe.eventTime,...study.annotations.map(a=>a.start)].find(suitable)??(recipe.start+recipe.end)/2
  const saved=study.sensitivity
  const download=data=>ctx.download('sensitivity.json',JSON.stringify(data,null,2),'application/json')
  const signal=p.source.channels.find(c=>c.key===s.key),predicate=signal.qualityRule
  const screening='<div class="ws-screen"><div><h3>Signal quality · '+e(s.key)+'</h3>'+
    '<p class="hint" data-original-rule>'+e(qualityLabel(p.source,signal))+'</p></div>'+
    (predicate?'<button type="button" data-add-rule>+ Add quality rule</button>'+
      '<p class="hint">Each alternative filters a copy of this signal in the original quality unit. Other channels keep their mappings.'+
      (allowRect?' A rectangle also requires valid X and Y coordinates.':'')+'</p>'+
      '<div data-quality-rules></div>':'')+'</div>'
  const rectangle=allowRect?'<details><summary>Alternate area rule</summary>'+tick('area','Compare supplied area labels with a fixed rectangle')+
    '<p class="hint">Enter bounds in '+e(x.unit)+'. Confirm a common, fixed coordinate frame. The left and top edges are included. Missing gaze stays unknown.</p>'+
    '<div class="grid">'+['left','right','top','bottom'].map(k=>input(k,k[0].toUpperCase()+k.slice(1))).join('')+'</div></details>':''
  host.innerHTML='<details class="panel ws-root"><summary>Analysis sensitivity</summary>'+
    '<p class="hint">Test a copy of the current analysis. Choose defensible alternatives before running. The baseline keeps its source clock. This is a descriptive comparison with no joint inference or significance testing.</p>'+
    '<form><div class="grid">'+input('time','Fixed study event (s)',time)+input('marker','Source marker row (optional)')+
    input('window','Baseline seconds each side',recipe.eventWidth??2)+input('min','Minimum time covered (%)',80)+
    (categorical?'<label>Target label<select name="target">'+targets.map(v=>'<option>'+e(v)+'</option>').join('')+'</select></label>':'')+'</div>'+
    '<p class="hint">A marker is a zero-based source row with its own timestamp. Its order is relative to the fixed event. Leave blank for unknown. Each window is clipped to the selected interval.</p>'+
    screening+'<h3>Window and clock alternatives</h3><p class="hint">These examples are illustrative. Separate values with commas or clear a field to omit that change. Minimum coverage affects interpretation only.</p>'+
    '<div class="grid">'+input('windows','Window widths (s)','1','text')+input('offsets','Add to source (ms)','250','text')+
    input('drifts','Clock drift (ppm)','100','text')+input('quality','Minimum coverage (%)','90','text')+'</div>'+
    tick('cross','Cross all choices instead of changing one at a time')+rectangle+
    '<details><summary>Optional scale comparison</summary>'+tick('scale','Compare pair and pooled reference SDs')+
    '<p class="hint">Use an externally calculated A − B confidence interval and four independent groups. Keep the outcome, units and interval fixed. Repeated frames or repeated conditions on the same people cannot supply these counts.</p>'+
    '<div class="grid">'+input('lower','CI lower bound')+input('upper','CI upper bound')+input('unit','Outcome unit','','text')+
    input('multiplier','Margin in SDs')+['A','B','C','D'].map(k=>input(k+'n',k+' · independent n')+input(k+'sd',k+' · sample SD')).join('')+'</div>'+
    tick('independent','The supplied groups are independent')+'</details><div class="actions"><button class="primary">Run all variants</button>'+
    (saved?'<button type="button" data-previous>Last saved JSON</button>':'')+'</div><p role="alert" hidden class="caution"></p></form><div class="ws-output"></div></details>'
  if(saved)find('[data-previous]').onclick=()=>download(saved)
  const form=find('form'),output=find('.ws-output'),error=find('[role=alert]')
  form.oninput=()=>{output.innerHTML='';error.hidden=true}
  if(predicate)find('[data-add-rule]').onclick=()=>{
    const row=document.createElement('div')
    row.className='ws-rule grid'
    row.innerHTML='<label>Operator<select name="operator">'+['>','>=','<','<=','=','between'].map(op=>
      '<option value="'+e(op)+'">'+(op==='between'?'Between, inclusive':e(op))+'</option>').join('')+'</select></label>'+
      input('threshold','Threshold ('+e(predicate.unit)+')')+input('limit','Upper limit ('+e(predicate.unit)+')')+
      '<button type="button">Remove</button>'
    const op=row.querySelector('select'),limit=row.querySelector('[name="limit"]')
    op.value=predicate.op
    op.onchange=()=>{limit.disabled=limit.parentElement.hidden=op.value!=='between'}
    row.querySelector('button').onclick=()=>{row.remove();form.oninput()}
    find('[data-quality-rules]').append(row)
    op.onchange();form.oninput();op.focus()
  }
  function apply(ev) {
    ev.preventDefault()
    error.hidden=true
    output.innerHTML=''
    try {
      const values=new FormData(form)
      const num=k=>values.get(k)?.trim()?Number(values.get(k)):null
      const plan={eventTime:num('time'),markerRow:num('marker'),target:values.get('target'),factorial:values.has('cross'),
        baseline:{...defaults,window:num('window'),quality:num('min')===null?null:num('min')/100},
        alternatives:{window:readList(values.get('windows')),quality:readList(values.get('quality')).map(v=>v/100),
          offsetMs:readList(values.get('offsets')),driftPpm:readList(values.get('drifts')),rule:values.has('area')?['rectangle']:[]}}
      if(predicate)plan.alternatives.qualityRule=Array.from(form.querySelectorAll('.ws-rule'),row=>{
        const op=row.querySelector('select').value
        const bound=name=>{
          const value=row.querySelector('[name="'+name+'"]').valueAsNumber
          check(finite(value),'Enter a value for each quality bound or remove the unused rule.')
          return value
        }
        const rule={kind:'numeric',unit:predicate.unit,op,threshold:bound('threshold')}
        if(op==='between')rule.upper=bound('limit')
        return rule
      })
      if(values.has('area'))plan.rectangle={unit:x.unit,left:num('left'),right:num('right'),top:num('top'),bottom:num('bottom')}
      if(values.has('scale'))plan.scale={lower:num('lower'),upper:num('upper'),unit:values.get('unit'),multiplier:num('multiplier'),
        independent:values.has('independent'),groups:['A','B','C','D'].map(k=>({n:num(k+'n'),sd:num(k+'sd')}))}
      const data=runSensitivity(p,recipe,plan)
      output.innerHTML=chart(data,e)+'<div class="actions"><button data-save-test>Save test to study</button><button data-test-json>Recipe and results JSON</button></div>'+
        '<p class="hint">Export the study separately to preserve raw samples and mappings. Saving a test replaces the last saved test in this study.</p>'
      find('[data-test-json]').onclick=()=>download(data)
      find('[data-save-test]').onclick=()=>{
        study.sensitivity=structuredClone(data)
        ctx.save()
        const b=find('[data-save-test]')
        b.textContent='Saved to study'
        b.disabled=true
        if(find('[data-previous]'))find('[data-previous]').onclick=()=>download(study.sensitivity)
      }
    }catch(err){error.textContent=err.message;error.hidden=false}
  }
  form.onsubmit=apply
  return ()=>{}
}
