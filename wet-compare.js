import {windows} from './wet-time.js'

// The research design has two independent axes. The Illustration's special
// pedal profile never enters this mapping. Only the assigned mode uses it.
const assignments = {
  manual:   ['Manual',        'human',   'human'],
  steering: ['Steering only', 'machine', 'human'],
  pedal:    ['Pedal only',    'human',   'machine'],
  combined: ['Combined',      'machine', 'machine'],
  unknown:  ['Unassigned',     null,      null]
}
const domains = {
  Authority:['lateral_authority','longitudinal_authority','mode','override'],
  Visual:['aoi','fixation_id','gaze_x','gaze_y','pupil','head_yaw','head_pitch'],
  Physical:['human_steer','machine_steer','applied_steer','human_throttle','machine_throttle','applied_throttle',
    'human_brake','machine_brake','applied_brake','wheel_angle','left_hand','right_hand','speed'],
  Perceived:['tlx_mental','tlx_physical','tlx_temporal','tlx_performance','tlx_effort','tlx_frustration']
}
const descriptions = {
  Authority:'Agreement compares the assigned condition with known labels only. Logged mode and override are separate from steering and pedal authority.',
  Visual:'Areas come from supplied labels. A visit is one continuous run in an area within this interval. A gap or invalid label ends it. Fixations count distinct supplied IDs, including any spanning a boundary. No gaze is inferred from head pose.',
  Physical:'Signed means of valid command samples, separated by source. Steering, pedal commands and hand labels do not measure physical effort.',
  Perceived:'Individual NASA-TLX ratings use their reported scales. Map an explicit response to its condition before comparison. No workload score is calculated.'
}
const names = {lateral_authority:'Lateral',longitudinal_authority:'Longitudinal',mode:'Logged mode',override:'Override',
  aoi:'Area',fixation_id:'Fixation IDs',gaze_x:'Gaze X',gaze_y:'Gaze Y',pupil:'Pupil diameter',head_yaw:'Head yaw',head_pitch:'Head pitch',
  human_steer:'Steering · human request',machine_steer:'Steering · machine request',applied_steer:'Steering · applied',
  human_throttle:'Throttle · human request',machine_throttle:'Throttle · machine request',applied_throttle:'Throttle · applied',
  human_brake:'Brake · human request',machine_brake:'Brake · machine request',applied_brake:'Brake · applied',
  left_hand:'Left hand',right_hand:'Right hand',speed:'Speed',wheel_angle:'Wheel angle',
  tlx_mental:'Mental demand',tlx_physical:'Physical demand',tlx_temporal:'Temporal demand',tlx_performance:'Performance',
  tlx_effort:'Effort',tlx_frustration:'Frustration'}
const finite = Number.isFinite
const before = (a,b) => a < b - 4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b))
const categorical = new Set([...domains.Authority,'aoi','fixation_id','left_hand','right_hand'])
const isKnown = value => value!=null && !/^(?:unknown|not recorded|missing|invalid|unavailable|n\/a|null|nan)$/i.test(value)

export function editCondition(study,draft,start,end,remove=false) {
  const idx=study.conditions.findIndex(c=>c.id===draft.id)
  if ((remove || draft.id!=null) && idx<0) throw new Error('Condition no longer exists.')
  const prior=idx<0 ? null : {...study.conditions[idx]}
  const id=prior?.id ?? crypto.randomUUID()
  let after=null
  if (!remove) {
    if (!draft.label?.trim() || !Object.hasOwn(assignments,draft.mode)) throw new Error('Name the condition and choose an assigned mode.')
    if (![start,end,draft.start,draft.end].every(finite) || draft.start<start || draft.end>end || !before(draft.start,draft.end)) {
      throw new Error('Choose an interval inside the study with end after start.')
    }
    after={id,label:draft.label.trim(),mode:draft.mode,start:draft.start,end:draft.end}
  }
  if (idx>=0) study.conditions.splice(idx,1)
  if (after) study.conditions.push({...after})
  study.conditions.sort((a,b)=>a.start-b.start)
  study.audit.push({at:new Date().toISOString(),action:remove?'condition.delete':prior?'condition.edit':'condition.create',id,before:prior,after})
}

function expectation(mode,key) {
  if (mode==='unknown') return null
  if (key==='mode') return mode
  if (key==='lateral_authority') return assignments[mode][1]
  if (key==='longitudinal_authority') return assignments[mode][2]
  return null
}

function lowerBound(p,t) {
  let lo=0, hi=p.order.length
  while (lo<hi) {
    const mid=Math.floor((lo+hi)/2)
    if (before(p.times[p.order[mid]],t)) lo=mid+1
    else hi=mid
  }
  return lo
}

// A category is observed only when explicitly logged. Unavailable samples
// contribute no agreement or area time. Distinct fixation IDs are counted
// independently of AOI residence, even when several occur within one visit.
function categories(p,series,condition,first,last) {
  const {start,end}=condition
  const samples=new Map()
  const tracksTime=p.period!==null
  const key=series.key
  const expected=expectation(condition.mode,key)
  let valid=0, seconds=0, previous=null, until=null
  for (let k=Math.max(0,first-1); k<last; k++) {
    const i=p.order[k]
    let value=series.values[i]
    if (key==='mode' && value!=null) value=value.toLowerCase()
    if (!isKnown(value) || (key==='mode' && !Object.hasOwn(assignments,value))) {
      previous=null
      continue
    }
    const duration=Math.max(0,Math.min(p.until[i],end)-Math.max(start,p.times[i]))
    if (k<first && !duration) continue
    let entry=samples.get(value)
    if (!entry) {
      entry={n:0,seconds:tracksTime?0:null,visits:tracksTime && key==='aoi'?0:null}
      samples.set(value,entry)
    }
    if (k>=first) {
      valid++
      entry.n++
    }
    if (tracksTime && duration>0) {
      entry.seconds+=duration
      seconds+=duration
      if (key==='aoi' && (value!==previous || before(until,p.times[i]))) entry.visits++
      previous=value
      until=p.until[i]
    }
  }
  return {samples,valid,expected,matched:expected && valid ? samples.get(expected)?.n ?? 0 : null,
    distinct:key==='fixation_id' && valid ? [...samples.values()].filter(v=>v.n>0).length : null,
    coverage:tracksTime ? Math.min(1,seconds/(end-start)) : null}
}

export function compare(study,prepared) {
  const groups=[]
  const conditions=study.conditions
  for (const p of prepared) {
    const mapped=new Map(p.series.map(s=>[s.key,s]))
    const bins=conditions.map(c=>{
      const first=p.start===null ? 0 : lowerBound(p,c.start)
      const last=p.start===null ? 0 : lowerBound(p,c.end)
      const stats=windows(p,c.start,c.end,c.end-c.start)[0]?.channels
      return {first,last,stats}
    })
    for (const [domain,keys] of Object.entries(domains)) {
      const rows=[]
      for (const key of keys) {
        const series=mapped.get(key)
        if (!series) continue
        const values=conditions.map((condition,index)=>{
          const {first,last,stats}=bins[index]
          const result={total:last-first,valid:0,coverage:null,expected:expectation(condition.mode,key)}
          if (p.start===null || series.error || !stats) return result
          if (categorical.has(key)) return {...result,...categories(p,series,condition,first,last)}
          const stat=stats[key]
          return {...result,valid:stat.count,mean:stat.mean,coverage:stat.coverage}
        })
        rows.push({key,unit:series.unit,values})
      }
      if (rows.length) groups.push({source:p.source,aligned:p.start!==null,domain,rows})
    }
  }
  return groups
}

// Summary-only inputs have no timestamp or sample count. A researcher may
// supply a group label or explicitly link a condition ID. A broken ID never
// falls back to text matching, even if an existing condition shares its name.
export function summaryGroups(study) {
  const conditions=new Map(study.conditions.map(c=>[c.id,c]))
  const columns=new Map(), metrics=new Map()
  for (const a of study.aggregates??[]) {
    const linked=conditions.get(a.conditionId)
    const column=a.conditionId ? 'id:'+a.conditionId : 'label:'+(a.conditionLabel||'')
    if (!columns.has(column)) {
      columns.set(column,{column,label:linked?.label??(a.conditionId?'Unlinked · '+a.conditionId:a.conditionLabel||'Unassigned'),
        kind:linked?'Condition':a.conditionId?'Missing condition':a.conditionLabel?'Study label':'No condition'})
    }
    const name=JSON.stringify([a.key,a.unit,a.provenance])
    if (!metrics.has(name)) metrics.set(name,{key:a.key,unit:a.unit,provenance:a.provenance,cells:new Map()})
    const cells=metrics.get(name).cells
    if (!cells.has(column)) cells.set(column,[])
    cells.get(column).push(a)
  }
  return {columns:[...columns.values()],metrics:[...metrics.values()]}
}

export function comparisonRows(study,prepared) {
  const rows=[['Condition','ID','Start s','End s (exclusive)','Assigned mode','Within subject','Order notes','Source ID','Provenance',
    'Domain','Channel','Unit','Valid n','Rows in interval','Valid time fraction','Sample mean','Expected','Matched n',
    'Distinct fixation IDs','Logged label','Label n','Label seconds','Visits','Summary ID','Summary label','Reported value']]
  const append=(condition,rest)=>rows.push([condition.label,condition.id,condition.start,condition.end,condition.mode,
    typeof study.design?.withinSubject==='boolean'?study.design.withinSubject:null,study.design?.order??null,...rest,
    ...Array(19-rest.length).fill(null)])
  const groups=compare(study,prepared)
  study.conditions.forEach((c,i)=>{
    if (!groups.length) append(c,[])
    for (const {source,domain,rows:metrics} of groups) for (const {key,unit,values} of metrics) {
      const v=values[i]
      const base=[source.id,source.provenance,domain,key,unit,v.valid,v.total,v.coverage,v.mean??null,
        v.expected,v.matched??null,v.distinct??null]
      if (v.samples?.size && key!=='fixation_id') {
        for (const [label,entry] of v.samples) append(c,[...base,label,entry.n,entry.seconds,entry.visits])
      } else append(c,[...base,null,null,null,null])
    }
  })
  const conditions=new Map(study.conditions.map(c=>[c.id,c]))
  for (const item of study.aggregates??[]) {
    const c=conditions.get(item.conditionId)
    append({label:c?.label??(item.conditionId?null:item.conditionLabel||null),id:item.conditionId||null,
      start:null,end:null,mode:c?.mode??null},
      [null,item.provenance,'Summary',item.key,item.unit,...Array(11).fill(null),item.id,item.label,item.value])
  }
  return rows
}

const fmt=n=>finite(n) ? String(+n.toFixed(3)) : '—'
const pct=n=>finite(n) ? String(+(100*n).toFixed(1))+'%' : '—'

export function mountCompare(host,ctx) {
  const {study,prepared,start,end,escape}=ctx
  const esc=value=>escape(String(value??''))
  const find=s=>host.querySelector(s)
  const all=s=>Array.from(host.querySelectorAll(s))
  const options=Object.entries(assignments).map(([id,[label]])=>'<option value="'+id+'">'+label+'</option>').join('')
  let selected='Authority',groups
  const usable=finite(start) && finite(end) && end>start
  function summaries() {
    const {columns,metrics}=summaryGroups(study)
    if (!metrics.length) return ''
    const headings=columns.map(({label,kind})=>'<th scope="col">'+esc(label)+'<small>'+kind+'</small></th>').join('')
    const body=metrics.map(m=>'<tr><th scope="row">'+esc(m.key)+'<small>'+esc(m.unit||'Unknown unit')+' · '+esc(m.provenance)+'</small></th>'+
      columns.map(({column})=>{
        const values=m.cells.get(column)
        const entries=values?.map(a=>'<span class="wc-entry"><b>'+esc(a.value??'Unknown')+'</b>'+
          (a.label!==a.key?' · '+esc(a.label):'')+(a.filename?'<small>'+esc(a.filename)+'</small>':'')+'</span>').join('')
        return '<td>'+(entries||'—')+'</td>'
      }).join('')+'</tr>').join('')
    return '<div class="panel"><h2>Reported summaries</h2><p class="hint">Each entry uses its supplied condition or study label. These values have no sample time. They stay separate from the timeline and from each other.</p>'+
      '<div class="table-scroll wc-results"><table><thead><tr><th>Measure</th>'+headings+'</tr></thead><tbody>'+body+'</tbody></table></div></div>'
  }
  if (!usable && !study.conditions.length && !study.aggregates?.length) {
    host.innerHTML='<div class="panel">Import a source and align its clock before defining conditions.</div>'
    return ()=>{}
  }
  function save() {
    ctx.save()
    render()
  }
  function editor(condition) {
    const form=find('.wc-editor')
    const field=key=>form.elements.namedItem(key)
    form.hidden=false
    form.reset()
    form.querySelector('[role=alert]').textContent=''
    field('label').value=condition?.label??''
    field('mode').value=condition?.mode??'unknown'
    const a=condition?.start??(finite(ctx.time) && ctx.time>=start && ctx.time<end?ctx.time:start)
    field('start').value=a
    field('end').value=condition?.end??Math.min(end,a+2)
    const remove=find('[data-remove]')
    remove.hidden=!condition
    remove.textContent='Delete'
    function apply(deleting=false) {
      const draft={id:condition?.id,label:field('label').value,mode:field('mode').value,
        start:field('start').valueAsNumber,end:field('end').valueAsNumber}
      try {editCondition(study,draft,start,end,deleting)}
      catch(err) {form.querySelector('[role=alert]').textContent=err.message;return}
      save()
    }
    form.onsubmit=e=>{e.preventDefault();apply()}
    find('[data-cancel]').onclick=()=>{form.hidden=true;find('[data-add]').focus()}
    remove.onclick=()=>{if(remove.textContent==='Confirm delete')apply(true);else remove.textContent='Confirm delete'}
    field('label').focus()
  }

  function cell(key,v) {
    if (!v.valid && !(v.coverage>0)) return '<span class="wc-muted">Unknown</span>'+(v.total?'<small>0 / '+v.total+' samples</small>':'')
    let text=''
    if (v.matched!=null) text='<strong class="'+(v.matched<v.valid?'wc-diff':'wc-match')+'">'+
      (v.matched===v.valid?'Full match':v.matched+' / '+v.valid+' match')+'</strong>'
    if (v.distinct!=null) text='<strong>'+v.distinct+'</strong>'
    if (finite(v.mean)) text='<strong>'+fmt(v.mean)+'</strong>'
    if (v.samples && key!=='fixation_id') {
      const labels=[...v.samples].slice(0,6).map(([label,s])=>{
        const measurement=key==='aoi' && s.visits!=null ? fmt(s.seconds)+' s · '+s.visits+(s.visits===1?' visit':' visits') :
          v.samples.size===1 ? '' : '· '+s.n
        return '<span class="wc-entry">'+esc(label)+' <b>'+measurement+'</b></span>'
      })
      if (v.samples.size>6) labels.push('<small>+'+(v.samples.size-6)+' labels in export</small>')
      text+=labels.join('')
    }
    return text+'<small>'+v.valid+' / '+v.total+' samples'+(v.coverage==null?'':' · '+pct(v.coverage)+' time')+'</small>'
  }
  function show(domain) {
    selected=domain
    all('[data-domain]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.domain===domain)))
    const matching=groups.filter(g=>g.domain===domain)
    const tables=matching.map(g=>{
      const columns=study.conditions.map(c=>'<th scope="col">'+esc(c.label)+'</th>').join('')
      const body=g.rows.map(r=>'<tr><th scope="row">'+names[r.key]+(!categorical.has(r.key)?'<small>Mean · '+esc(r.unit)+'</small>':'')+'</th>'+
        r.values.map(v=>'<td>'+cell(r.key,v)+'</td>').join('')+'</tr>').join('')
      return '<div class="wc-source">'+esc(g.source.label)+' <span>'+esc(g.source.provenance)+'</span></div>'+
        (g.aligned ? '<div class="table-scroll"><table><thead><tr><th>Signal</th>'+columns+'</tr></thead><tbody>'+body+'</tbody></table></div>' :
          '<p class="hint">Study time unavailable. Align this source to include its readings.</p>')
    }).join('')
    const empty=domain==='Perceived'?'No NASA-TLX ratings mapped.':domain==='Authority'?
      'Authority is unknown. Map explicit lateral and longitudinal authority labels to compare assignments.':'No mapped '+domain.toLowerCase()+' signals.'
    find('.wc-timed').innerHTML='<p class="hint">'+descriptions[domain]+'</p>'+(tables || '<p>'+empty+'</p>')+
      (tables ? '<p class="hint">Samples show valid readings / rows in the interval. Time shows valid coverage at the declared rate. Missing intervals stay unknown.</p>' : '')
  }
  function render() {
    groups=compare(study,prepared)
    const cards=study.conditions.map((c,i)=>{
      const [name,lat,long]=assignments[c.mode]
      const pair=lat ? lat[0].toUpperCase()+lat.slice(1)+' / '+long : 'Unknown'
      const assignment=c.label.toLowerCase()===name.toLowerCase() ? pair : name+' · '+pair
      return '<button type="button" class="wc-card" data-edit="'+i+'" aria-label="Edit '+esc(c.label)+'"><span>'+fmt(c.start)+' – '+fmt(c.end)+' s</span>'+
        '<strong>'+esc(c.label)+'</strong><span>'+assignment+'</span></button>'
    }).join('')
    const sorted=study.conditions.slice().sort((a,b)=>a.start-b.start)
    const overlap=sorted.some((c,i)=>i>0 && c.start<sorted[i-1].end)
    const design=study.design
    host.innerHTML='<div class="wc-root"><div class="panel"><div class="line"><h2>'+(usable?'Conditions':'Study groups')+'</h2><button class="primary" data-add '+(!usable?'hidden':'')+'>Add condition</button></div>'+
      (usable?'<p class="hint">Each card shows steering / pedal authority. Select a condition to edit it. Intervals exclude the end time.</p>':'')+
      '<form class="wc-editor" hidden><label>Condition name<input name="label" required maxlength="100"></label><label>Assigned mode<select name="mode">'+options+'</select></label>'+
      '<label>Start (s)<input name="start" type="number" step="any" required></label><label>End (s)<input name="end" type="number" step="any" required></label>'+
      '<div class="wc-actions"><button class="primary">Save condition</button><button type="button" data-cancel>Cancel</button><button type="button" data-remove>Delete</button></div><div role="alert"></div></form>'+
      (usable && cards?'<div class="wc-cards">'+cards+'</div>':usable?'<p>Add a time interval to compare source measurements.</p>':'')+
      (overlap?'<p class="caution">Overlapping conditions include shared samples in each interval.</p>':'')+
      '<details><summary>Study design</summary><form class="wc-design"><label>Within subject<select name="within"><option value="">Unspecified</option><option value="yes">Yes</option><option value="no">No</option></select></label>'+
      '<label>Order or counterbalancing notes<input name="order" maxlength="160" placeholder="Optional" value="'+esc(design?.order)+'"></label><button>Save design</button></form></details></div>'+
      (usable && cards?'<div class="panel"><div class="wc-tabs" role="group" aria-label="Comparison domain">'+Object.keys(domains).map(domain=>'<button data-domain="'+domain+'">'+domain+'</button>').join('')+'</div><div class="wc-results wc-timed"></div></div>':'')+summaries()+'</div>'
    find('[data-add]').onclick=()=>editor(null)
    all('[data-edit]').forEach(b=>b.onclick=()=>editor(study.conditions[Number(b.dataset.edit)]))
    const form=find('.wc-design')
    form.elements.within.value=design?.withinSubject===true?'yes':design?.withinSubject===false?'no':''
    form.onsubmit=e=>{
      e.preventDefault()
      const choice=form.elements.within.value
      const after={withinSubject:choice?choice==='yes':null,order:form.elements.order.value.trim()}
      study.design=after
      study.audit.push({action:'design.edit',at:new Date().toISOString(),before:design??null,after:{...after}})
      save()
    }
    if (usable && cards) {
      all('[data-domain]').forEach(b=>b.onclick=()=>show(b.dataset.domain))
      show(selected)
    }
  }
  render()
  return ()=>{}
}
