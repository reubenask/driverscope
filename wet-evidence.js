import {episodeEvents} from './wet-episodes.js'
import {fieldNames,scenarioReport,validateScenarios} from './wet-scenario.js'
import {validateAssertions,ruleReport,exampleAssertion} from './wet-rules.js'
import {csv} from './wet-report.js'
import {isPlaceholder} from './wet-time.js'
import {evidenceChanges} from './wet-freeze.js'

const fmt=v=>Number.isFinite(v)?String(+v.toFixed(5)):'—'
const tag=(text,e)=>'<span class="ev-tag" data-state="'+e(text)+'">'+e(text)+'</span>'
const stat=(key,v)=>'<div><small>'+key+'</small><b>'+v+'</b></div>'
const safeCell=(value,e)=>e(value??'—')
function controls(e){
 const input=(key,label,value,kind='',required=true)=>'<label>'+e(label)+'<input name="'+key+'" value="'+e(value??'')+'" '+
  (kind==='number'?'type="number" step="any" min="0"':'maxlength="160"')+(required?' required':'')+'></label>'
 const select=(key,label,values,current)=>'<label>'+e(label)+'<select name="'+key+'">'+Object.entries(values).map(([v,s])=>
  '<option value="'+e(v)+'" '+(v===current?'selected':'')+'>'+e(s)+'</option>').join('')+'</select></label>'
 return {input,select}
}
function columns(headers,rows){
 return '<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
 rows.map(cells=>'<tr>'+cells.map((c,i)=>'<td data-label="'+headers[i]+'">'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function audit(ctx,key,after,action){
 const {study}=ctx
 // Only store the changed run or criterion. Thousands of complete ledger copies
 // would turn an otherwise small study into a quadratic export.
 let before=study[key]??null,updated=after
 if(action==='scenario.run'){
  const i=after.runs.findIndex((r,i)=>r!==before.runs[i])
  before=before.runs[i]??null;updated=after.runs[i]
 }else if(action==='scenario.criteria'){
  before=before?.plan??null;updated=after.plan
 }
 study.audit.push({action,at:new Date().toISOString(),before,after:updated})
 study[key]=after
 ctx.save()
}
function register(form,submit,cancel){
 form.querySelector('[data-cancel]').onclick=cancel
 form.onsubmit=event=>{
  event.preventDefault()
  const field=k=>form.elements.namedItem(k)
  const read=k=>field(k).type==='number'?(field(k).value===''?null:field(k).valueAsNumber):field(k).value.trim()
  try{submit(read)}catch(err){form.querySelector('[role=alert]').textContent=err.message}
 }
}
const buttons=label=>'<div class="actions"><button class="primary">'+label+'</button><button type="button" data-cancel>Cancel</button></div><p role="alert"></p>'
const textOrNull=s=>!s||isPlaceholder(s)?null:s
function resultHeading(ctx){
 if(!ctx.study.freeze)return 'Working definitions · No frozen analysis'
 const {status,changes}=evidenceChanges(ctx.study)
 return changes.length?'Check against frozen plan · '+changes.join(' · ')+' · Review deviations in Protocols':'Definitions and source settings match the local copy · '+status
}
export function mountEvidence(host,ctx,scenario=false){
 const e=ctx.escape,study=ctx.study
 host.innerHTML='<div class="panel ev-nav"><div class="line"><div class="actions"><button id="evRules" aria-pressed="'+!scenario+'">Event rules</button>'+
 '<button id="evScenes" aria-pressed="'+scenario+'">Scenario matching</button></div>'+
 '<a target="_blank" rel="noopener" href="./workbench.html?example=evidence&amp;step='+(scenario?'scenarios':'evidence')+'">Open fictional example ↗</a></div><small id="evFreeze"></small></div><div class="ev-body"></div>'
 const q=s=>host.querySelector(s)
 q('#evRules').onclick=()=>ctx.go('evidence')
 q('#evScenes').onclick=()=>ctx.go('scenarios')
 const render=()=>{
  q('#evFreeze').textContent=resultHeading(ctx)
  if(scenario)scenes(q('.ev-body'),ctx,render)
  else temporal(q('.ev-body'),ctx,render)
 }
 render()
}
function scenes(root,ctx,render){
 const {study,escape:e}=ctx,{input,select}=controls(e),q=s=>root.querySelector(s)
 const data=study.scenarios,p=data?.plan,keys=Object.keys(fieldNames)
 const context=(fields,required)=>keys.map(k=>input(k,fieldNames[k],fields?.[k],['cue','lux'].includes(k)?'number':'',required)).join('')
 function planEditor(){
  root.innerHTML='<form class="panel ev-form" id="evPlan"><h2>Define the common scenario</h2><p>Vary only the declared condition. Record the shared context and acceptable deviations before inspecting results. Use one ledger per context.</p>'+
    '<div class="grid">'+input('A','Condition A',p?.A)+input('B','Condition B',p?.B)+select('design','Allocation',{within:'Within person',parallel:'Parallel groups'},p?.design)+
    select('provenance','Required origin',{'':'Choose origin',SIMULATED:'Simulated',RECORDED:'Recorded'},p?.provenance)+'</div>'+
    '<h3>Expected in both conditions</h3><div class="grid">'+context(p,true)+input('timeTolerance','Cue tolerance (± ms)',p?.timeTolerance,'number')+
    input('lightTolerance','Light tolerance (± lx)',p?.lightTolerance,'number')+'</div><p class="hint">Use the same time origin for the cue in every run. Outdoor weather cannot supply a missing room measurement.'+
    (data?.runs.length?' Condition names are locked once runs exist. Changes to criteria recheck every run.':'')+'</p>'+buttons('Save criteria')+'</form>'
  if(data?.runs.length)for(const k of ['A','B'])q('form').elements.namedItem(k).readOnly=true
  register(q('form'),read=>{
   const plan=Object.fromEntries([...keys,'A','B','design','provenance','timeTolerance','lightTolerance'].map(k=>[k,read(k)]))
   if(data?.runs.length&&(p.A!==plan.A||p.B!==plan.B))throw Error('Use a new ledger to change condition names.')
   const next={schema:'driverscope.scenarios/1',plan,runs:data?.runs||[]}
   validateScenarios(next);audit(ctx,'scenarios',next,'scenario.criteria');render()
  },render)
 }
 function runEditor(idx=null){
  const r=data.runs[idx],trials=study.plan?.trials??[]
  const list=trials.map((t,i)=>'<option value="'+i+'">'+e(t.id+' · '+t.mode)+'</option>').join('')
  root.innerHTML='<form class="panel ev-form" id="evRun"><h2>Observed run</h2><p>Enter de-identified codes and the actual observations. Blank measurements remain unknown. No timed files are combined.</p>'+
   (list?'<label>Copy planned codes only<select id="evTrial"><option value="">Enter manually</option>'+list+'</select></label>':'')+
   '<div class="grid">'+input('run','Run code',r?.run)+input('person','Participant code',r?.person)+select('arm','Condition as run',{'':'Choose condition',A:p.A,B:p.B},r?.arm)+
   select('provenance','Origin',{UNKNOWN:'Unknown',RECORDED:'Recorded',SIMULATED:'Simulated',ESTIMATED:'Estimated',LIVE:'Live'},r?.provenance)+context(r,false)+input('timeError','Cue uncertainty (± ms)',r?.timeError,'number',false)+
   input('note','Evidence file / row',r?.note,'',false)+input('exclude','Exclude with reason (optional)',r?.exclude,'',false)+'</div>'+
   '<p class="hint">Zero is an observation. Enter 0 ms only for an exact time. A run without an evidence reference stays unverified.</p>'+buttons('Save run')+'</form>'
  if(list)q('#evTrial').onchange=event=>{
   const t=trials[event.target.value]
   if(t){q('[name=run]').value=t.id;q('[name=person]').value=t.code}
  }
  register(q('form'),read=>{
    const row=Object.fromEntries([...keys,'person','run','timeError','note','exclude','arm','provenance'].map(k=>{
     const v=read(k);return [k,k!=='provenance'&&typeof v==='string'?textOrNull(v):v]
    }))
    const runs=data.runs.slice();runs[idx??runs.length]=row
    const next={...data,runs}
    validateScenarios(next);audit(ctx,'scenarios',next,'scenario.run');render()
  },render)
 }
 if(!p){
  root.innerHTML='<section class="panel"><h2>Did the runs match?</h2><p>Declare a shared route, event, lighting and timing criteria. Check each observation before pairing people or comparing groups.</p><button id="evStart" class="primary">Define criteria</button></section>'
  q('#evStart').onclick=planEditor;return
 }
 const info=scenarioReport(data)
 const summary=info.rows.map((r,i)=>{
  const raw=data.runs[i]
  return ['<button data-run="'+i+'">'+e(r.run)+'</button><small>'+e(r.person)+'</small>',e(r.condition)+'<small>'+e(raw.provenance)+'</small>',tag(r.status,e),
   '<span>'+fmt(r.cueDelta==null?null:1000*r.cueDelta)+' ms</span><small>'+fmt(r.luxDelta)+' lx</small>',
   e(r.included?'Included':r.exclusion)+'<small>'+e([...r.differences,...r.unknown].join(' · '))+'</small>',
   '<details><summary>Inspect</summary>'+keys.map(k=>'<small>'+fieldNames[k]+' · '+safeCell(raw[k],e)+'</small>').join('')+
   '<small>± '+fmt(raw.timeError)+' ms · '+safeCell(raw.note,e)+'</small></details>']
 })
 root.innerHTML='<section class="panel"><div class="line"><h2>'+e(p.A)+' / '+e(p.B)+'</h2>'+tag(p.provenance,e)+'</div>'+
  '<p>'+e(p.route)+' · '+e(p.incident)+' · '+(p.design==='within'?'Within person':'Parallel groups')+'</p>'+
  '<details><summary>Matching criteria</summary><div class="numbers">'+keys.map(k=>stat(fieldNames[k],e(p[k]))).join('')+
  stat('Cue tolerance','± '+p.timeTolerance+' ms')+stat('Room light tolerance','± '+p.lightTolerance+' lx')+'</div><button id="evEditPlan">Edit criteria</button></details></section>'+
  '<section class="panel"><div class="line"><h2>Run ledger</h2><button class="primary" id="evAdd">Add run</button></div>'+
  '<div class="numbers">'+stat('Runs',info.total)+stat('Comparable',info.comparable)+stat('Mismatch',info.mismatch)+stat('Unknown',info.unknown)+'</div>'+
  '<p><b>'+info.matched+' included · '+info.people+(info.people===1?' participant':' participants')+'</b> &nbsp; A '+info.A+' · B '+info.B+'</p>'+
  '<p class="hint">Comparability describes the context. Inclusion also checks exclusions, repeated attempts and '+(p.design==='within'?'a matched counterpart per person.':'one assignment per participant.')+' Select a run to correct its record. This ledger never filters the raw timeline.</p>'+
  columns(['Run','Condition','Context','Cue / light Δ','Cohort','Record'],summary)+
  '<div class="actions"><button id="evJson">Ledger JSON</button><button id="evCsv">Cohort CSV</button></div></section>'
 q('#evEditPlan').onclick=planEditor;q('#evAdd').onclick=()=>runEditor()
 for(const b of root.querySelectorAll('[data-run]'))b.onclick=()=>runEditor(+b.dataset.run)
 q('#evJson').onclick=()=>ctx.download('scenarios.json',JSON.stringify({...data,review:info},null,2),'application/json')
 q('#evCsv').onclick=()=>ctx.download('cohort.csv',csv([['run','participant_code','arm','condition','status','included','reason','differences','unknown','cue_delta_s','light_delta_lx','provenance','evidence'],...info.rows.map((r,i)=>[r.run,r.person,r.arm,r.condition,r.status,r.included,r.exclusion,r.differences.join('|'),r.unknown.join('|'),r.cueDelta,r.luxDelta,data.runs[i].provenance,data.runs[i].note])]),'text/csv')
}

function temporal(root,ctx,render){
 const {study,escape:e,prepared}=ctx,{input,select}=controls(e),q=s=>root.querySelector(s)
 const rules=study.assertions??[],report=ruleReport(study,prepared)
 function edit(index=null){
  const current=rules[index]
  const config=current??{...exampleAssertion(),name:'',incident:'',provenance:'',cue:{...exampleAssertion().cue,error:null},response:{...exampleAssertion().response,error:null}}
  const sources={'':'Any matching source',...Object.fromEntries(prepared.map(p=>[p.source.id,p.source.label+' · '+p.source.provenance]))}
  const signal=k=>{
   const d=config[k]
   if(d.source&&!Object.hasOwn(sources,d.source))sources[d.source]='Missing source · '+d.source
   return '<fieldset><legend>'+(k==='cue'?'If · First trigger':'Then · First response')+'</legend><div class="grid">'+
    select(k+'Event','Episode stage',episodeEvents,d.event)+select(k+'Source','Permitted source',sources,d.source??'')+
    input(k+'Key','Channel key',d.key)+input(k+'Unit','Aligned unit',d.unit)+
    select(k+'Test','Match',{equals:'Equals',onset:'Enters value',change:'Changes',above:'Above',below:'Below',magnitude:'Absolute value above'},d.test)+
    input(k+'Value','Value or threshold',d.value,'',false)+input(k+'Error','Time uncertainty (± ms)',d.error,'number',false)+'</div></fieldset>'
  }
  root.innerHTML='<form class="panel ev-form" id="evRule"><h2>Define a time rule</h2><p>Match the first qualifying sample of each stage inside the same episode. Definitions and units must match the episode exactly. Use a direct signal for each stage.</p>'+
    '<div class="grid">'+input('name','Rule name',config.name)+input('incident','Incident code',config.incident)+
    select('provenance','Required origin',{'':'Choose origin',SIMULATED:'Simulated',RECORDED:'Recorded'},config.provenance)+'</div>'+
    (study.episodes?.length?'<label>Copy eligible definitions from an episode<select id="evCopy"><option value="">Select an episode</option>'+
     study.episodes.map((ep,i)=>'<option value="'+i+'">'+e(ep.incident+' · '+ep.run)+'</option>').join('')+'</select></label><p class="hint">Select the two stages, then copy. Time bounds must be specified separately.</p>':'')+
    '<div class="ev-sides">'+signal('cue')+signal('response')+'</div><div class="grid">'+input('startMs','From trigger (ms, inclusive)',config.startMs,'number')+
    input('endMs','Until (ms, exclusive)',config.endMs,'number')+'</div><p class="hint">A blank uncertainty leaves timing unknown. Use zero only for an exact time. A gap before a match can hide an earlier response.</p>'+
    buttons('Save rule')+'</form>'
  const field=k=>q('form').elements.namedItem(k)
  if(q('#evCopy'))q('#evCopy').onchange=event=>{
   const ep=study.episodes[event.target.value]
   if(!ep)return
   const info=['cue','response'].map(k=>{
    const d=ep.rules.find(r=>r.event===field(k+'Event').value&&r.eligible==='yes'&&r.key)
    const p=d&&prepared.find(p=>p.source.id===d.source)
    const c=p?.series.find(c=>c.key===d.key)
    return c?{d,c,p}:null
   })
   const error=q('[role=alert]')
   event.target.value=''
   if(info.some(x=>!x))return error.textContent='Choose two eligible stages with mapped signals in this episode.'
   if(info[0].p.source.provenance!==info[1].p.source.provenance||!['SIMULATED','RECORDED'].includes(info[0].p.source.provenance))
    return error.textContent='Choose two recorded or two simulated sources.'
   error.textContent=''
   field('incident').value=ep.incident
   field('provenance').value=info[0].p.source.provenance
   info.forEach(({d,c},i)=>{
    const k=i?'response':'cue'
    for(const [suffix,v] of Object.entries({Key:d.key,Source:d.source,Unit:c.unit,Test:d.test,Value:d.value??'',Error:''}))field(k+suffix).value=v
   })
  }
  register(q('form'),read=>{
   const def=k=>({event:read(k+'Event'),key:read(k+'Key'),source:read(k+'Source')||null,unit:read(k+'Unit'),test:read(k+'Test'),value:read(k+'Value'),error:read(k+'Error')})
   const next=rules.slice()
   next[index??next.length]={id:current?.id??crypto.randomUUID(),name:read('name'),incident:read('incident'),provenance:read('provenance'),startMs:read('startMs'),endMs:read('endMs'),cue:def('cue'),response:def('response')}
   validateAssertions(next);audit(ctx,'assertions',next,'assertion.save');render()
  },render)
 }
 function label(d){
  return e(d.key+' '+({above:'>',below:'<',magnitude:'absolute >',onset:'enters',change:'changes',equals:'='}[d.test])+' '+(d.test==='change'?'':d.value)+' '+d.unit)
 }
 function point(p){
  if(!p||!p.source)return '—'
  return '<button data-jump="'+p.time+'">'+fmt(p.time)+' s</button><small>'+e(p.name)+' · row '+(p.index+1)+'</small>'
 }
 function show(result,i){
  const {rule:r,rows}=result
  return '<section class="panel ev-rule"><div class="line"><div><small>'+e(r.incident)+' · '+e(r.provenance)+'</small><h2>'+e(r.name)+'</h2></div><button data-edit-rule="'+i+'">Edit rule</button></div>'+
   '<div class="ev-path"><span><small>First trigger</small>'+label(r.cue)+'</span><b>→</b><span><small>First response</small>'+label(r.response)+'</span><b>·</b><span><small>From trigger</small>['+r.startMs+', '+r.endMs+') ms</span></div>'+
   '<div class="numbers">'+stat('Episodes',result.total)+stat('Met',result.met)+stat('Not met',result.unmet)+stat('Unknown',result.unknown)+stat('Ineligible',result.ineligible)+'</div>'+
   '<p><b>'+result.evaluable+' of '+rows.length+' evaluable</b> · '+(r.cue.error==null||r.response.error==null?'Timing uncertainty missing':'Time bounds ±'+r.cue.error+' and ±'+r.response.error+' ms')+'</p>'+
   (rows.length?columns(['Episode','First trigger','First response','Delay (ms)','Assessment'],rows.map(row=>{
    const t=row.timing
    return ['<b>'+e(row.run)+'</b><small>'+e(row.road)+'</small>',point(row.trigger),point(row.response),
     t?.deltaMs!=null?'<b>'+fmt(t.deltaMs)+'</b><small>'+(t.lowerMs==null?'Bounds unknown':fmt(t.lowerMs)+' to '+fmt(t.upperMs))+'</small>':'—',
     tag(row.status,e)+'<small>'+e(row.reason)+'</small>']
   })):'<p class="hint">No coded episode for this incident. Add one under Review → Explore episodes.</p>')+
   '<div class="actions"><button data-drop-rule="'+i+'">Remove rule</button></div></section>'
 }
 root.innerHTML='<section class="panel"><div class="line"><h2>Time between events</h2><div class="actions"><button id="evEpisode">Explore episodes</button><button id="evAddRule" class="primary">New rule</button></div></div>'+
  '<p>Set the timing window for two first observations. Select a timestamp to inspect the source in Review. Unknown and ineligible episodes stay outside the result count.</p>'+
  '<p class="hint">Research criteria only. These checks do not establish cause, compliance or safe performance.</p></section>'+
  report.results.map(show).join('')+(rules.length?'<div class="actions"><button id="evDownload">Results JSON</button><button id="evExport">Study export →</button></div>':'')
 q('#evAddRule').onclick=()=>edit()
 q('#evEpisode').onclick=()=>ctx.go('episodes')
 if(rules.length){
  q('#evDownload').onclick=()=>ctx.download('evidence-rules.json',JSON.stringify(report,null,2),'application/json')
  q('#evExport').onclick=()=>ctx.go('export')
 }
 for(const b of root.querySelectorAll('[data-edit-rule]'))b.onclick=()=>edit(+b.dataset.editRule)
 for(const b of root.querySelectorAll('[data-drop-rule]'))b.onclick=()=>{
  if(confirm('Remove this rule? Its previous definition stays in the study history.')){
   audit(ctx,'assertions',rules.filter((_,i)=>i!==+b.dataset.dropRule),'assertion.remove');render()
  }
 }
 for(const b of root.querySelectorAll('[data-jump]'))b.onclick=()=>{ctx.time=+b.dataset.jump;ctx.go('review')}
}
