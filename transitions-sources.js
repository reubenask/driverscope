import {workloadSource,readSource,workloadData,example,derive,zero,defaultQuality} from './transitions-sources-model.js'
import {body,groups,names,unitLabels} from './wet-dwam-model.js'

const channel='driverscope:workload'
function download(name,value){
 const link=document.createElement('a')
 link.download=name+'.json'
 link.href=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
const indicators=[
 ['pupil','Pupil change','mm from rest'],['fixation','Fixation fraction','ratio'],['visits','Display visits','count'],
 ['blinkEnds','Completed blinks','count'],['coverage','Valid eye coverage','ratio'],['pupilBins','Usable pupil bins','count'],
 ...body.flatMap(k=>groups[k].map((v,i)=>[k+'.'+i,v,unitLabels[k][i]]))
]
const contrasts=['V',...body].map(k=>['reference.'+k,names[k]+' vs reference','weighted SD'])
const options=list=>list.map(([value,title])=>'<option value="'+value+'">'+title+'</option>').join('')
const gatePanel=`<div class="cts-gates">
 <label>Min. eye coverage (%) <input id="ct-source-coverage" type="number" min="0" max="100" required step="any" value="${defaultQuality.minCoverage*100}"></label>
 <label>Min. pupil bins (of 5) <input id="ct-source-bins" type="number" min="1" max="5" required step="1" value="${defaultQuality.minPupilBins}"></label>
 <small>Provisional defaults require four fifths of the eye samples and a majority of the 200 ms bins each second. Choose cutoffs for your protocol. They apply to the entire trace.</small>
 </div><p id="ct-source-invalid" role="alert"></p>
 <div class="cts-chart" hidden>
  <div class="cts-top"><label>Single trajectory <select id="ct-source-metric"></select></label><strong id="ct-source-current"></strong></div>
  <div id="ct-source-plot"></div><small id="ct-source-audit"></small>
 </div>`
const fmt=x=>Number.isFinite(x)?String(+x.toPrecision(4)):'—'
function valueOf(sample,key){
 const [field,i]=key.split('.')
 return field==='reference'?sample.reference?.[i]:i===undefined?sample.observed?.[field]:sample.observed?.motion[field]?.[i]
}
// Draw completed seconds only. A missing sample breaks the path. The raw
// trajectory remains inspectable, including flagged values excluded from VWI.
function trace(rows,key,units){
 const points=rows.map(s=>({t:s.t,v:valueOf(s,key),break:s.quality?.alignment||
  (!key.includes('.')&&s.quality?.eyeIssue)}))
 const current=points.at(-1)
 const usable=points.filter(p=>Number.isFinite(p.v))
 const values=usable.map(p=>p.v)
 const lo=Math.min(...values),hi=Math.max(...values)
 const y=v=>hi===lo?28:48-(v-lo)/(hi-lo)*40
 let path='',dots='',prev=false
 for(const [i,p] of points.entries()){
  if(!Number.isFinite(p.v)){prev=false;continue}
  const x=6+i*588/Math.max(1,points.length-1)
  const rowY=y(p.v)
  path+=(prev?'L':'M')+x+' '+rowY
  dots+='<circle cx="'+x+'" cy="'+rowY+'" r="3" fill="'+(p.break?'#a6531c':'currentColor')+'"><title>'+p.t+' s · '+fmt(p.v)+'</title></circle>'
  prev=true
 }
 return {
  value:fmt(current?.v)+' '+units,
  html:'<svg role="img" aria-label="Completed seconds, '+usable.length+' available" viewBox="0 0 600 56" preserveAspectRatio="none">'+
   '<path d="M0 28H600" stroke="#dbe7ed"/><path d="'+path+'" fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke"/>'+dots+'</svg>'+
   '<div><span>'+(points[0]?.t??0)+' s</span><span>'+(usable.length?'Range '+fmt(lo)+' to '+fmt(hi):'No values')+'</span><span>'+(current?.t??0)+' s</span></div>'
 }
}
function qualityText(s,info,contrast){
 const q=s?.quality
 if(!q)return 'Waiting for a completed second.'
 const reasons=[...new Set(Object.values(q.reasons))]
 const subject=info.provenance==='SIMULATED'?'Fictional':'Source'
 const coverage=q.coverage===null?'unknown':fmt(q.coverage*100)+'%'
 const label=contrast?'Independent reference contrast':subject+' indicators · amber marks excluded inputs'
 const context=info.reference&&info.scales?'Fixed reference available.':!info.scales?'No pooled scales. Raw inputs only.':'No independent reference.'
 return label+' · '+(q.allocation??'unknown allocation')+' · '+coverage+' eye coverage · '+(q.pupilBins??'—')+'/5 bins. '+
  'Retained in the current window · '+q.eyeSeconds+' eye seconds · '+body.map(k=>q.windowsByRegion[k]).join(' / ')+' complete head, upper and lower body blocks. '+
  (reasons.length?'Matched scores · '+reasons.join(' · ')+'. ':'')+context
}
const schemaHelp=`<details><summary>Input format and alignment</summary>
 <p>Start with the JSON example. The file covers one participant on the drive clock. Set provenance to RECORDED only for observed data. Each row starts at an integer second t and covers [t, t + 1). Align and check clocks before loading. Source identity and synchronization are not verified here.</p>
 <p>For one trajectory, put the metric packet in row.observation instead of row.conditions. Alternatively, keep one condition and set its three peers to null. Only four time-matched conditions can yield matched workload scores. Use Manual, ACC (pedals), LKA (steering) and NOP (both).</p>
 <p>Set allocation to the logged condition or null if unknown. “demo” follows the animation for fictional input only. Unknown or conflicting allocations prevent scoring. Raw indicators stay visible for the last 60 completed seconds. Higher modes use combined-support proxies for fictional input only.</p>
 <p>Supply whole-display fixation fraction, visit count, mean pupil change from rest in mm, count of usable 200 ms pupil bins, completed blink count and valid coverage fraction. Use null for missing data. Omit dropped seconds. A gap starts a new observation window. Coverage is the fraction of scheduled samples with a valid eye. The grid defaults to 100 Hz. Set eyeHz in the file header for a different rate. Each usable pupil bin needs at least one valid sample. The fixation fraction cannot exceed coverage.</p>
 ${body.map(k=>'<p><b>'+names[k]+'</b> · '+groups[k].map((v,i)=>v+' ('+unitLabels[k][i]+')').join(', ')+'.</p>').join('')}
 <p>Enter positive pooled standard deviations for V in fixation, visits/s, pupil and blinks/min order. Enter regional scales after the log(1 + two-second mean) transform. The fictional example uses illustrative scales. Use independently calibrated scales for recorded inputs.</p>
 <p>Optional fixed comparison · Supply reference.kind “independent”, a reference.provenance matching the input, and reference.centers in the same arrays, units and order as scales. Set centers to independent means and scales to positive pooled SDs before loading. This app holds them fixed and cannot verify their origin. It never creates missing conditions.</p>
 <p>Fixed contrasts average signed differences from these means, each divided by its indicator SD. Visits and blinks have reversed signs. These descriptive values are separate from four-condition VWI and PWR. Without independent calibration, inspect the raw trajectory.</p>
 <button type="button" id="ct-source-example">Download JSON example</button></details>`

export function mountSources(host,base,{onChange,clock,samples}){
 const model=workloadSource(base)
 const {signalAt}=model
 let generation=0,active=false,disposed=false,kind='demo',lastTime=0,synthetic=null
 const q=s=>host.querySelector(s)
 host.classList.add('ct-source')
 host.innerHTML=`<div class="cts-top"><label>Workload source <select id="ct-source-kind">
  <option value="demo">Fictional driver</option><option value="hypothetical">Test an AR assumption</option>
  <option value="recorded">Local metrics file</option><option value="live">Live input</option>
  </select></label><span id="ct-source-label"></span></div>
 <div class="cts-controls"></div>
 <p class="cts-status" role="status"></p><small class="cts-note"></small>`
 const label=q('#ct-source-label'),status=q('.cts-status'),note=q('.cts-note'),controls=q('.cts-controls')
 let drawn=null
 function plot(t){
  const end=Math.floor(t),chart=q('.cts-chart')
  if(!chart)return
  if(!model.data){chart.hidden=true;drawn=null;return}
  if(drawn===end||host.closest('[hidden]'))return
  drawn=end
  chart.hidden=false
  const info=signalAt.info(),selector=q('#ct-source-metric')
  const ref=info.reference&&info.scales
  if(!selector.options.length||!!ref!==!!selector.querySelector('optgroup[data-reference]')){
   const last=selector.value
   selector.innerHTML='<optgroup label="Raw indicators">'+options(indicators)+'</optgroup>'+
    (ref?'<optgroup data-reference label="Fixed reference contrasts">'+options(contrasts)+'</optgroup>':'')
   if([...selector.options].some(o=>o.value===last))selector.value=last
  }
  const key=selector.value
  const unit=[...indicators,...contrasts].find(m=>m[0]===key)[2]
  const values=samples().filter(s=>s.t>0&&s.t<=end).slice(-60)
  const scene=trace(values,key,unit)
  q('#ct-source-current').textContent=scene.value
  q('#ct-source-plot').innerHTML=scene.html
  q('#ct-source-audit').textContent=qualityText(values.at(-1),info,key.startsWith('reference.'))
 }
 const advance=signalAt.tick
 signalAt.tick=(t,s)=>{advance(t,s);if(model.data)plot(t)}
 function checkQuality(){
  const coverage=q('#ct-source-coverage'),bins=q('#ct-source-bins'),warning=q('#ct-source-invalid')
  if(!coverage.checkValidity()||!bins.checkValidity()){
   warning.textContent='Enter 0–100% and 1–5 whole bins. The last valid cutoffs still apply.'
   return
  }
  warning.textContent=''
  model.setQuality({minCoverage:coverage.valueAsNumber/100,minPupilBins:bins.valueAsNumber})
  refresh()
 }
 function refresh(){
  if(disposed)return
  const info=signalAt.info()
  label.textContent=info.provenance+(info.exportable?'':' · '+info.label)
  note.textContent=info.note
  const save=q('#ct-source-save')
  if(save)save.disabled=!info.seconds
  if(!model.data&&q('.cts-chart')){
   q('.cts-chart').hidden=true
   for(const id of ['plot','current','audit','metric'])q('#ct-source-'+id).replaceChildren()
  }
  drawn=null
  onChange()
 }
 function report(message,error=false){
  if(status.textContent!==message)status.textContent=message
  status.classList.toggle('cts-error',error)
 }
 const counts=()=>{
  const d=model.data
  if(!d)return 'Waiting for the local adapter.'
  return d.rows.size+' one-second records · '+(d.through-d.rows.size)+' missing seconds · through '+d.through+' s'
 }
 function stop(){
  active=false;synthetic=null
  window.removeEventListener(channel,receive)
  const button=q('#ct-source-stop')
  if(button)button.disabled=true
  for(const el of controls.querySelectorAll('[data-stream]'))el.disabled=false
 }
 function received(){
  report(counts())
  refresh()
 }
 function receive({detail}){
  if(!active||synthetic)return
  try{
   if(detail?.type==='start'&&!model.data){
    model.choose('live',{stream:tick,data:workloadData(detail.header)})
   }else if(detail?.type==='second'&&model.data){
    model.data.append(detail.row,clock())
   }else if(detail?.type==='end'){
    stop();report('Input closed. '+counts())
    return
   }else throw Error('Expected a start header followed by complete seconds.')
   received()
  }catch(e){
   stop()
   report('Input stopped. '+e.message,true)
  }
 }
 function tick(t){
  if(!active)return
  if(t<lastTime){
   stop();report('Rewinding stopped the input. Earlier seconds remain available for review.')
   return
  }
  lastTime=t
  if(synthetic){
   const n=model.data.through
   while(model.data.through<Math.floor(t)&&model.data.through<synthetic.length)
    model.data.append(synthetic[model.data.through])
   const finished=model.data.through===synthetic.length
   if(finished)stop()
   if(n!==model.data.through)received()
   if(finished)report('Example ended. '+counts())
  }else if(model.data&&t>=model.data.through+2){
   report('No recent input. Waiting for another completed second. '+counts())
  }
 }
 function start(demo){
  lastTime=clock()
  const fixture=demo?example(base):null
  synthetic=fixture?.rows??null
  model.choose('live',{data:fixture?workloadData(fixture):null,stream:tick})
  active=true
  for(const el of controls.querySelectorAll('[data-stream]'))el.disabled=true
  q('#ct-source-stop').disabled=false
  if(demo)tick(lastTime)
  else window.addEventListener(channel,receive)
  report(demo?'Play the drive to stream completed seconds. '+counts():'Listening for a local adapter in this tab.')
  refresh()
 }
 function hypothesis(){
  const inputs=[...controls.querySelectorAll('[data-assumption]')]
  if(inputs.some(input=>!input.checkValidity())){report('Enter a valid change in each field. The last valid settings remain active.',true);return}
  const settings=Object.fromEntries(inputs.map(i=>[i.dataset.assumption,Number(i.value)]))
  model.choose(kind,{settings})
  report('')
  refresh()
 }
 function select(next){
  stop()
  generation++
  kind=next
  q('#ct-source-kind').value=kind
  model.choose(kind)
  controls.innerHTML=''
  report('')
  if(kind==='hypothetical'){
   controls.innerHTML=`<div class="cts-fields">${Object.keys(zero).map(k=>{
    const pupil=k==='pupil',limit=pupil?1:100
    return '<label>'+(pupil?'Pupil shift (mm)':names[k]+' change (%)')+
     '<input type="number" required min="'+(-limit)+'" max="'+limit+'" step="'+(pupil?.01:1)+'" value="0" data-assumption="'+k+'"></label>'
   }).join('')}<button type="button" id="ct-source-clear">Reset changes</button></div>
    <small>Try a pupil shift from −1 to +1 mm and regional changes from −100% to +100%. The model changes the active condition’s indicators before centering them against all four conditions. Display changes restart the observation window when an assumption is active.</small>`
   for(const el of controls.querySelectorAll('[data-assumption]'))el.oninput=hypothesis
   q('#ct-source-clear').onclick=()=>{
    for(const el of controls.querySelectorAll('[data-assumption]'))el.value='0'
    hypothesis()
   }
  }else if(kind==='recorded'||kind==='live'){
   controls.innerHTML=`<div class="cts-operations">
    ${kind==='recorded'?`<label>Metrics JSON <input id="ct-source-file" type="file" accept=".json,application/json"></label>
      <button type="button" id="ct-source-try">Try fictional file</button>`:
     `<button type="button" data-stream="example">Stream example</button>
      <button type="button" data-stream="local">Listen in this tab</button>
      <button type="button" id="ct-source-stop" disabled>Stop input</button>`}
    <button type="button" id="ct-source-save" disabled>Save scores & audit</button></div>
    ${gatePanel}
    <small>Use only consented, de-identified metrics. The source stays in this tab. Saving includes completed one-second indicator summaries, quality checks, scores and calibration. Changing the source or loading a different drive clears the input.</small>
    ${kind==='live'?`<details><summary>Local adapter</summary>
     <p>Listen only when ready. An adapter on this page may dispatch window CustomEvent messages named ${channel}. The detail object starts with type “start” and a header matching the JSON example without rows. Next send type “second” and a row for each completed drive second. Finish with type “end”.</p>
     <p>Seconds must arrive in order, less than two seconds after completion. Invalid messages, rewinding or closing the drive stop input. Starting a new stream replaces its previous data. This page opens no hardware and makes no network connection.</p></details>`:''}
    ${schemaHelp}`
   for(const input of controls.querySelectorAll('.cts-gates input'))input.oninput=checkQuality
   q('#ct-source-metric').onchange=()=>{drawn=null;plot(clock())}
   q('#ct-source-example').onclick=()=>download('DriverScope-fictional-workload',example(base))
   q('#ct-source-save').onclick=()=>{
    try{download('DriverScope-workload-scores',derive(signalAt.info(),samples()))}
    catch(e){report(e.message,true)}
   }
   if(kind==='recorded'){
    const open=data=>{
     model.choose(kind,{data:readSource(data)})
     report(counts());refresh()
    }
    const input=q('#ct-source-file')
    q('#ct-source-try').onclick=()=>{generation++;input.value='';open(example(base))}
    input.onchange=async()=>{
     const file=input.files[0]
     if(!file)return
     const ticket=++generation
     model.choose(kind);report('Checking file…');refresh()
     try{
      const content=await file.text()
      if(ticket!==generation)return
      open(JSON.parse(content))
     }catch(e){
      if(ticket===generation)report(e instanceof SyntaxError?'The file is not valid JSON.':e.message,true)
     }finally{input.value=''}
    }
   }else{
    for(const b of controls.querySelectorAll('[data-stream]'))b.onclick=()=>start(b.dataset.stream==='example')
    q('#ct-source-stop').onclick=()=>{stop();report('Input stopped. '+counts())}
   }
  }
  refresh()
 }
 q('#ct-source-kind').onchange=e=>select(e.target.value)
 // The parent is still constructing the session at mount time.
 label.textContent='SIMULATED'
 note.textContent=signalAt.info().note
 return {signalAt,reset:()=>select('demo'),dispose(){
  disposed=true;generation++;stop();model.choose('demo');host.replaceChildren()
 }}
}
