import {mountBelief} from './wet-belief-ui.js'
import python from './workbench/reproduce.py'
import {makePack} from './wet-pack.js'
import {icon} from './icons.js'
import {blankStudy,example} from './wet-example.js'
import {qualityExample} from './wet-quality-example.js'
import {prepareSource} from './wet-time.js'
import {readTables,validateStudy,writeExcel,writeJSON} from './wet-io.js'
import {bounds,report,csv,caption} from './wet-report.js'
import {mountReview} from './wet-review.js'
import {mountCompare} from './wet-compare.js'
import {mapper} from './wet-mapping.js'
import {mountSync} from './wet-sync.js'
import {categories,preset,aggregateMapper,identityOf} from './wet-dictionary.js'
import {mountCamera} from './wet-camera.js'
import {mountCarla} from './wet-carla.js'
import {fullExample,vehicleOnly,bodyOnly} from './wet-replay-fixtures.js'
import {mountEpisodes} from './wet-episodes.js'
import {mountFreeze,digest} from './wet-freeze.js'
import {mountPlan,exposureNote} from './wet-plan.js'
import {mountDesign} from './wet-design.js'
import {mountPlots,summary} from './wet-plots.js'
import {mountMeasurement} from './wet-measurement.js'
import {evidenceStudy} from './wet-rules.js'
import {mountEvidence} from './wet-evidence.js'
import {catalogue} from './wet-catalogue.js'
import {createDrafts} from './wet-drafts.js'
import {toolGroups} from './tool-groups.js'

const el=s=>document.querySelector(s)
const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const steps={study:['Study','flask'],sources:['Import','upload'],sync:['Synchronize','time'],review:['Review','pulse'],analyze:['Analyze','compareData'],compare:['Compare','split'],export:['Export','save'],protocols:['Protocols','panel']}
const ctx={python,study:blankStudy(),prepared:[],escape:e,time:0,videos:new Map(),render,go,notice,refresh,save,openFiles,ingest,addSummaries,videoInput,download}
let category='other'
let step='study',dirty=false,cleanup,pending=[],entries=[],active=false,timer,reading=false
const drafts=createDrafts(ctx,{hasStudy:()=>active,restore(study){
 if(reading||pending.length||entries.length){notice('Finish the current import first.',true);return false}
 if(!replace(study,{fromDraft:true}))return false
 render()
 return true
}})
const ask=()=>!dirty||confirm('Discard unsaved study changes? Save a study file first to keep them.')
function save(){active=true;el('#saveStudy').hidden=false;dirty=true;el('#saveStudy').textContent='Save study •';drafts.changed()}
function notice(msg,problem=false){
 const n=el('#notice')
 n.hidden=false;n.classList.toggle('error',problem);n.textContent=msg
 clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,problem?10000:3900)
}
el('#notice').onclick=()=>el('#notice').hidden=true
function refresh(){
 ctx.lastAnalysis=null
 ctx.prepared=ctx.study.sources.map(prepareSource)
 Object.assign(ctx,bounds(ctx.prepared))
 if(ctx.start!=null&&!(ctx.time>=ctx.start&&ctx.time<ctx.end))ctx.time=ctx.start
}
function replace(study,{fromDraft=false}={}){
 if(drafts.busy&&!fromDraft){notice('Wait for browser recovery to finish before changing studies.',true);return false}
 validateStudy(study)
 const checked=study.sources.map(prepareSource)
 if(!ask())return false
 drafts.release()
 for(const url of ctx.videos.values())URL.revokeObjectURL(url)
 ctx.videos.clear();ctx.lastAnalysis=null
 ctx.theoryFocus=null;ctx.study=study;dirty=fromDraft;active=true;ctx.prepared=checked;Object.assign(ctx,bounds(checked));ctx.time=ctx.start??0
 return true
}
function go(next){
 el('#notice').hidden=true
 if(entries.length&&next!=='sources'){
   if(!confirm('Leave the remaining unmapped files out of this study?'))return
   entries=[];pending=[]
 }
 step=next;render();window.scrollTo(0,0)
}
function download(name,data,type){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)
}
async function output(kind){
 const s=ctx.study,base=(s.code||s.name).replace(/[^a-z0-9_-]+/gi,'-').slice(0,68)
 try{
  if(kind==='pack'){
   notice('Preparing study pack…')
   const result=await makePack(s,ctx.prepared,ctx.lastAnalysis,python)
   download(base+'-study.zip',result,'application/zip')
   notice('Study pack ready. Keep original media separately.')
  }else if(kind==='xlsx'){
   notice('Preparing workbook…')
   const result=await writeExcel(s,report(s,ctx.prepared))
   download(base+'.xlsx',result,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
   notice('Workbook ready. Keep the original video files separately.')
  }else if(kind==='report'){
   download(base+'-analysis.csv',csv(report(s,ctx.prepared)),'text/csv')
  }else{
   download(base+'.json',writeJSON(s),'application/json')
   dirty=false;el('#saveStudy').textContent='Save study';notice('Study JSON ready. Videos remain separate.')
  }
 }catch(err){notice(err.message,true)}
}
function openFiles(kind='other'){category=typeof kind==='string'?kind:'other';el('#files').click()}
async function nextFile(){
 if(reading||entries.length)return
 while(pending.length){
  const file=pending.shift()
  reading=true
  try{
   notice('Checking '+file.name+'…')
   const result=await readTables(file)
   el('#notice').hidden=true
   if(result.study){
    if(result.study.freeze && await digest(result.study.freeze.text)!==result.study.freeze.digest)throw Error('Frozen plan digest mismatch. Check the original file.')
    if(replace(result.study)){
     go(ctx.start==null?'sources':'review')
     notice('Restored embedded study. Reattach any videos in Sources.')
    }
   }else{
    entries.push({...result,file,category})
    go('sources')
    return
   }
  }catch(err){notice(err.message,true);pending=[]}
  finally{reading=false}
 }
}
el('#files').onchange=event=>{
 const files=[...event.target.files];event.target.value=''
 if(!files.length)return
 if(reading||entries.length)return notice('Finish the current import first.',true)
 pending=files;nextFile()
}
function ingest(source){
 validateStudy({...ctx.study,sources:[...ctx.study.sources,source]})
 prepareSource(source)
 ctx.study.sources.push(source);active=true;save();refresh()
 entries.shift();go('sources');nextFile()
}
function addSummaries(rows){
 const aggregates=[...(ctx.study.aggregates||[]),...rows]
 validateStudy({...ctx.study,aggregates})
 ctx.study.aggregates=aggregates;active=true;save()
 entries.shift();go('compare');nextFile()
}
function videoInput(){
 const input=document.createElement('input')
 input.type='file';input.accept='video/*'
 input.onchange=()=>{
  if(!input.files.length)return
  const file=input.files[0],url=URL.createObjectURL(file),video=document.createElement('video')
  video.preload='metadata';video.muted=true
  video.onerror=()=>{URL.revokeObjectURL(url);notice('This clip could not be read. Check the video format.',true)}
  const current=ctx.study
  video.onloadedmetadata=()=>{
   if(current!==ctx.study){URL.revokeObjectURL(url);return}
   const id=crypto.randomUUID()
   try{
    if(!Number.isFinite(video.duration)||video.duration<=0)throw Error('Choose a clip with known duration.')
    ctx.videos.set(id,url)
    ingest({id,label:file.name,filename:file.name,category:'video',provenance:'UNKNOWN',sheet:'Local media',videoStart:0,
     timeIndex:0,timeUnit:'s',rateHz:null,anchors:[],headers:['elapsed_s','media_boundary'],rows:[[0,'start'],[video.duration,'end']],
     channels:[{column:1,key:'media_boundary',type:'event',unit:'label',validityIndex:null}]})
    notice('Video attached. Align its time in Synchronize.')
   }catch(err){URL.revokeObjectURL(url);ctx.videos.delete(id);notice(err.message,true)}
  }
  video.src=url
 }
 input.click()
}
function preview(){
 const control=example().sources[0]
 const path=(key,mid,scale)=>control.rows.filter((_,i)=>i%5===0).map((row,i)=>(i?'L':'M')+(i*480/287).toFixed(1)+' '+(mid-row[key]*scale).toFixed(1)).join('')
 return '<svg class="traces" viewBox="0 0 480 156" aria-label="Synthetic wheel and pedal signals across four conditions" role="img"><path d="M0 49H480M0 96H480M120 0V133M240 0V133M360 0V133M0 132H480" stroke="#cfdee3" stroke-dasharray="3 4"/><g stroke-linejoin="round" stroke-width="2.2" fill="none"><path stroke="#00877d" d="'+path(2,49,.55)+'"/><path stroke="#4c7fc5" d="'+path(3,126,1.04)+'"/><path stroke="#cd752c" d="'+path(4,131,2.4)+'"/></g><path d="M180 2V133" stroke="#365569"/><circle cx="180" cy="'+(49-control.rows[540][2]*.55)+'" r="4" fill="#00877d" stroke="white"/><g fill="#4a6678" font-size="12">'+[0,6,12,18,24].map((s,i)=>'<text y="151" x="'+(i*117-(i===4?15:0))+'">'+s+' s</text>').join('')+'</g></svg>'
}
function studyPage(host){
 const s=ctx.study
 host.innerHTML='<div class="start"><div class="panel intro"><span class="overline">'+(active?'Study details':'Local study')+'</span><h2>'+(active?'Study settings':'Start a study')+'</h2>'+
 '<p>Bring driver, vehicle and eye data onto one timeline. Add observations and compare control conditions.</p>'+
 '<form class="stack"><label>Study name<input id="name" maxlength="160" required placeholder="e.g. Steering transitions" value="'+(active?e(s.name):'')+'"></label><label>Study code (optional)<input id="code" maxlength="80" placeholder="Use a de-identified code" value="'+e(s.code)+'"></label>'+
 '<div class="actions"><button class="primary">'+(active?'Update study':'New study')+' →</button><button type="button" id="openStudy">Open study</button></div></form><small>Excel, CSV, TSV or JSON · Use authorized files only.</small></div>'+
 '<div class="panel demo"><div class="line"><span class="badge">SIMULATED</span><small>24 seconds</small></div><h2>Shared control study</h2><p>Explore a steering handover and a half-second gap in the eye samples.</p>'+preview()+
 '<div class="legend"><span>Steering</span><span>Throttle</span><span>Brake</span></div><div class="actions"><button id="sample">Explore sample →</button><a href="./examples/workbench/fictional.xlsx" download>Example Excel</a></div></div></div>'+
 '<details class="panel"><summary>About these workspaces</summary><p>Illustration opens the 360° simulation and its simulation tools. Its Pedal Support demo also corrects the lane. Here, pedal-only assigns longitudinal control to the machine and lateral control to the human. Unknown logs stay unknown.</p><p>Studies stay in memory unless you enable browser recovery or export a file. Save JSON to resume on another device. Video files stay separate.</p><a rel="noopener noreferrer" target="_blank" href="./index.html?experiment=visibility&study=gaze&time=5.45&visit=1&fixation=2">Explore simulated gaze in Illustration</a></details>'
 el('#sample').closest('.start').insertAdjacentHTML('afterend','<div class="panel line"><div><h2>Driver workload</h2><small>One fictional driver · 38 seconds · No study data used</small></div><a href="./index.html?workload=1">Open workload layer →</a></div>')
 el('#sample').onclick=()=>{if(replace(fullExample()))go('review')}
 const demos=toolGroups.map(({name,items})=>[e(name),...items.map(([id,label,query])=>
  [e(label),e(query+(id==='gaze'?'&time=5.45&visit=1&fixation=2':''))])])
 host.insertAdjacentHTML('beforeend','<details class="panel" id="demos"><summary>Illustration demonstrations by topic</summary><p>These links open the simulation. Use Import for recorded channels and Synchronize for measured clocks.</p>'+demos.map(([title,...links])=>'<div class="actions"><b>'+title+'</b>'+links.map(([name,params])=>'<a rel="noopener noreferrer" target="_blank" href="./index.html?'+params+'">'+name+'</a>').join('')+'</div>').join('')+'</details>')
 if(location.search.includes('guide=1')){el('#demos').open=true;el('#demos').scrollIntoView()}
 host.querySelector('details').insertAdjacentHTML('beforebegin','<div class="panel line"><div><h2>Try a partial dataset</h2><p class="hint">Synthetic examples · Inspect which movements each file can reconstruct.</p></div><div class="actions"><button id="onlyVehicle">Vehicle only</button><button id="onlyBody">Body and gaze</button></div></div>')
 el('#onlyVehicle').onclick=()=>{if(replace(vehicleOnly()))go('review')}
 el('#onlyBody').onclick=()=>{if(replace(bodyOnly()))go('review')}
 el('#openStudy').onclick=openFiles
 if(active){
  el('#openStudy').insertAdjacentHTML('afterend','<button type="button" class="phoneNew">New study</button>')
  el('.phoneNew').onclick=()=>el('#newStudy').click()
 }
 host.querySelector('form').onsubmit=event=>{
  event.preventDefault()
  const name=el('#name').value.trim(),code=el('#code').value.trim()
  if(!name)return notice('Enter a study name.',true)
  active=true;Object.assign(s,{name,code});save();go('sources')
 }
 drafts.mount(host)
}
function sourcePage(host){
 if(entries.length){
  const skip=()=>{entries.shift();render();nextFile()}
  if(entries[0].category==='summary')return aggregateMapper(host,entries[0],ctx,skip)
  return mapper(host,entries[0],ctx,ingest,skip)
 }
 host.innerHTML='<div class="panel line"><div><h2>Import data</h2><p>Excel, CSV, TSV or JSON · One clock per source</p></div><div class="actions">'+(ctx.prepared.length?'<button id="alignNext">Synchronize →</button>':'')+'</div></div>'+
 ctx.prepared.map(({source:s,clock:c,quality:q,series},i)=>'<section class="panel source" data-id="'+i+'"><div class="line"><h2>'+e(s.label)+'</h2><span class="badge">'+e(s.provenance)+'</span></div><p>'+s.rows.length.toLocaleString()+' rows · '+s.channels.length+' channels · '+(s.rateHz?+s.rateHz.toFixed(5)+' Hz':'Rate unknown')+' · '+(c.known?'Aligned':'Unknown clock')+' · '+(q.gaps??'Unknown')+' gaps</p>'+
  '<details><summary>Channels and raw values</summary><p>'+e(s.filename)+' · '+e(s.sheet)+' · '+e(s.timeUnit)+'</p><p>'+series.map(ch=>e(ch.key)+' ('+e(ch.unit||'unknown unit')+', '+ch.validCount+' valid)').join(' · ')+'</p><div class="table-scroll"><table><thead><tr>'+s.headers.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+s.rows.slice(0,6).map(row=>'<tr>'+row.map(v=>'<td>'+e(v??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>'+
  '<details><summary>Attach local video'+(ctx.videos.has(s.id)?' · attached':'')+'</summary><p>Attach road or cabin footage on this source clock. Default start is the first source timestamp. Files stay local and must be reattached on reopening.</p><div class="grid"><label>Video<input type="file" accept="video/*"></label><label>Start on source clock (s)<input type="number" step="any" placeholder="First capture" value="'+(s.videoStart??'')+'"></label><button class="detach">Detach</button></div></details>'+
  '<div class="line"><button class="raw">Raw CSV</button><button class="remove">Remove source</button></div></section>').join('')+
  '<details class="panel"><summary>Import guide</summary><p>Use a header row and one timestamp column. Choose a clock format, explicit units and any validity flags. Map each rate or time base in a separate import. A study workbook restores its embedded snapshot, independent of edits to visible report sheets.</p><p>Files up to 48 MiB for text or 16 MiB for Excel. Split larger studies. Use JSON for lossless raw cells. CSV exports escape spreadsheet formulas.</p><a href="./examples/workbench/controls.csv" download>Download fictional controls</a></details>'
 const panel=host.firstElementChild
 panel.insertAdjacentHTML('afterend',catalogue())
 panel.classList.remove('line')
 panel.insertAdjacentHTML('beforeend','<div class="categories">'+Object.entries(categories).map(([k,label])=>'<button data-kind="'+k+'">'+icon(({eye:'eye',body:'body',vehicle:'wheel',video:'video',event:'time',summary:'compareData',other:'upload'})[k])+label+'</button>').join('')+'<button id="carla">'+icon('road')+'CARLA log</button><button id="camera">'+icon('camera')+'Camera</button></div><p class="hint">Choose a category to start mapping. Keep one participant and run per study. Video uses a local file and needs a clock anchor. Summaries go directly to Compare.</p>')
 panel.querySelector('h2').textContent='Import by category'

 panel.querySelector('#camera').onclick=()=>go('camera')
 panel.querySelector('#carla').onclick=()=>go('carla')
 for(const button of panel.querySelectorAll('[data-kind]'))button.onclick=()=>button.dataset.kind==='video'?videoInput():openFiles(button.dataset.kind)
 if(ctx.study.aggregates?.length){
  panel.insertAdjacentHTML('afterend','<div class="panel line"><h2>'+ctx.study.aggregates.length+' summary measurements</h2><button id="summaryCompare">Compare</button><button id="clearSummary">Remove summaries</button></div>')
  el('#summaryCompare').onclick=()=>go('compare')
  el('#clearSummary').onclick=()=>{if(confirm('Remove all summary measurements?')){ctx.study.aggregates=[];save();render()}}
 }
 if(el('#alignNext'))el('#alignNext').onclick=()=>go('sync')
 host.querySelectorAll('.source').forEach((section,i)=>{
  const s=ctx.study.sources[i],file=section.querySelector('[type=file]'),time=section.querySelector('[type=number]')
  const profile=summary(ctx.prepared[i])
  const flags=profile.channels.reduce((n,c)=>n+c.invalid+c.missing+c.unknown,0)
  section.querySelector('p').insertAdjacentHTML('afterend','<p class="hint">'+profile.columns+' columns · '+(Number.isFinite(profile.actualHz)?+profile.actualHz.toFixed(3)+' Hz typical':'Observed rate unknown')+' · '+flags.toLocaleString()+' missing, invalid or unknown values · '+profile.duplicates+' duplicate times · '+profile.outOfOrder+' out of order</p>')
  section.querySelector('.raw').insertAdjacentHTML('afterend','<button class="preset">Save mapping</button>')
  section.querySelector('.preset').onclick=()=>download('mapping-'+(i+1)+'.json',JSON.stringify(preset(s),null,2),'application/json')
  const origin=document.createElement('select')
  origin.setAttribute('aria-label','Provenance for '+s.label)
  for(const name of ['UNKNOWN','SIMULATED','RECORDED','ESTIMATED'])origin.add(new Option(name,name))
  if(s.category==='video'){
   origin.value=s.provenance;section.querySelector('.badge').replaceWith(origin)
   origin.onchange=()=>{s.provenance=origin.value;save()}
  }
  function detach(){if(ctx.videos.has(s.id))URL.revokeObjectURL(ctx.videos.get(s.id));ctx.videos.delete(s.id)}
  section.querySelector('.detach').onclick=()=>{detach();render()}
  time.onchange=()=>{if(time.value==='')delete s.videoStart;else if(Number.isFinite(time.valueAsNumber))s.videoStart=time.valueAsNumber;save()}
  file.onchange=()=>{if(file.files[0]){detach();ctx.videos.set(s.id,URL.createObjectURL(file.files[0]));render();notice('Video linked to '+s.label)}}
  section.querySelector('.remove').onclick=()=>{if(confirm('Remove this source? Existing event times stay on the study clock.')){detach();ctx.study.sources.splice(i,1);refresh();save();render()}}
  section.querySelector('.raw').onclick=()=>download('source-'+(i+1)+'.csv',csv([s.headers,...s.rows]),'text/csv')
 })
}
function protocols(host){
 host.innerHTML='<div class="bd-links"><button id="openPlan">Experimental Design Planner →</button><button id="openHunter">'+icon('focus')+'Confusion Hunter</button><button id="openDuel">'+icon('compareData')+'Theory Duel</button></div><div id="protocolBody"></div><div class="stack" id="protocolFreeze"></div>'
 el('#openHunter').onclick=()=>go('hunter')
 el('#openDuel').onclick=()=>go('duel')
 el('#openPlan').onclick=()=>go('plan')
 mountFreeze(el('#protocolFreeze'),ctx)
 return mountDesign(el('#protocolBody'),ctx)
}
function outputPage(host){
 host.innerHTML='<div class="panel"><h2>Study files</h2><p>JSON and Excel include raw rows, clocks, mappings, conditions, annotations and edit history. Local video files stay separate.</p><div class="actions"><button class="primary" id="pack">Study pack ZIP</button><button id="json">Study JSON</button><button id="excel">Excel workbook</button><button id="report">Analysis CSV</button></div></div>'+
 '<div class="panel"><h2>Analysis method</h2><p>'+caption+'</p><p>Unknown clocks are excluded from aligned windows. Derived channels use mapped units. The final window may be shorter. CSV escapes formulas. Use the embedded study snapshot to restore exact values.</p><p>'+ctx.prepared.map(p=>e(p.source.label)+' · '+e(p.source.provenance)+' · '+(p.clock.known?'aligned':'unknown clock')).join('<br>')+'</p></div>'
 host.querySelector('.panel').insertAdjacentHTML('beforeend','<p class="hint">The study pack includes file hashes, a report and any saved timing, measurement, scenario and event checks. '+(ctx.lastAnalysis?'It includes the last analysis recipe, selected rows and charts.':'Open Analyze first to include a recipe and charts.')+'</p>')
 el('#pack').onclick=()=>output('pack')
 el('#json').onclick=()=>output('json');el('#excel').onclick=()=>output('xlsx');el('#report').onclick=()=>output('report')
}
function render(){
 cleanup?.();cleanup=null
 el('#rail').innerHTML='<div class="railTitle"><small>Study</small><b>'+e(ctx.study.name)+'</b></div><nav aria-label="Study workflow">'+Object.entries(steps).map(([id,[label,key]])=>'<button data-step="'+id+'" '+(step===id?'aria-current="step"':'')+'>'+icon(key)+label+'</button>').join('')+'</nav><div class="railFoot"><button id="newStudy">'+icon('plus')+'New study</button><button id="openFiles">'+icon('upload')+'Open file</button></div>'
 el('#rail').querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>go(btn.dataset.step))
 el('#newStudy').onclick=()=>{if(replace(blankStudy())){active=false;pending=[];entries=[];go('study')}}
 el('#openFiles').onclick=openFiles
 el('#bench').innerHTML='<div class="line heading"><div><small>'+e(ctx.study.code||'DriverScope')+'</small><h1>'+(step==='study'?'Analytical Workbench':step==='carla'?'CARLA log':step==='camera'?'Camera':step==='hunter'?'Confusion Hunter':step==='duel'?'Theory Duel':step==='plan'?'Experimental Design Planner':step==='episodes'?'Interaction episodes':['scenarios','evidence'].includes(step)?'Evidence review':steps[step][0])+'</h1></div><button id="saveStudy" '+(!active?'hidden':'')+'>'+(dirty?'Save study •':'Save study')+'</button></div><div id="step"></div>'
 el('#saveStudy').onclick=()=>output('json')
 if(step!=='study')drafts.status(el('.heading>div'))
 const host=el('#step')
 if(['compare','protocols','episodes'].includes(step)){
   const fromCompare=step==='compare'
   el('#saveStudy').insertAdjacentHTML('beforebegin','<button id="openEvidence">'+(fromCompare?'Scenario matching':'Event rules')+'</button>')
   el('#openEvidence').onclick=()=>go(fromCompare?'scenarios':'evidence')
 }
 if((['sync','analyze'].includes(step)&&!ctx.prepared.length)||((step==='review'||(step==='compare'&&!ctx.study.aggregates?.length))&&ctx.start==null)){
  const have=ctx.prepared.length
  host.innerHTML='<div class="panel"><h2>'+(have?'Align a source clock first':'Add a source to begin')+'</h2><p>'+(have?'Unknown clocks are kept out of synchronized playback.':'Choose a local file or try the fictional study.')+'</p><div class="actions"><button class="primary">'+(have?'Synchronize':'Choose files')+'</button><button id="demoQuick">Explore sample</button></div></div>'
  host.querySelector('.primary').onclick=have?()=>go('sync'):openFiles
  el('#demoQuick').onclick=()=>{if(replace(example()))render()}
 }else{
  const mounts={hunter:(h,c)=>mountBelief(h,c,false),duel:(h,c)=>mountBelief(h,c,true),study:studyPage,sources:sourcePage,sync:mountSync,review:mountReview,analyze:mountPlots,compare:mountCompare,export:outputPage,carla:mountCarla,camera:mountCamera,protocols,plan:mountPlan,episodes:mountEpisodes,evidence:mountEvidence,scenarios:(h,c)=>mountEvidence(h,c,true)}
  const unmount=mounts[step](host,ctx)
  if(step==='sources'&&!entries.length&&ctx.study.sources.some(s=>s.provenance!=='SIMULATED'&&(!identityOf(s).participant||!identityOf(s).session)))
   host.querySelector('.panel')?.insertAdjacentHTML('afterend','<p class="hint">Identity unverified. A participant or session code is missing. Confirm that these files cover the same person and run before aligning.</p>')
  if(typeof unmount==='function')cleanup=unmount
  if(step==='analyze'){
   const section=document.createElement('section')
   host.append(section)
   const stop=mountMeasurement(section,ctx)
   cleanup=()=>{stop?.();unmount?.()}
  }
 }
 if(step==='analyze'||step==='compare'){
   const note=exposureNote(ctx.study.plan)
   if(note)host.insertAdjacentHTML('beforebegin','<section id="exposureWarning" class="panel caution"><b>First exposure</b><p>'+e(note)+'</p></section>')
 }
 if(step==='review'&&ctx.start!==null){
   el('#saveStudy').insertAdjacentHTML('beforebegin','<button id="openEpisodes">Explore episodes</button>')
   el('#openEpisodes').onclick=()=>go('episodes')
 }
 const parent={hunter:'protocols',duel:'protocols',camera:'sources',carla:'sources',plan:'protocols',episodes:'review',evidence:'protocols',scenarios:'compare'}[step]
 if(parent){
  el('[data-step="'+parent+'"]').setAttribute('aria-current','step')
  const back=document.createElement('button');back.textContent='← '+steps[parent][0];back.onclick=()=>go(parent)
  el('.heading').firstElementChild.appendChild(back)
 }
 const current=el('[aria-current=step]')
 if(current?.offsetParent&&innerWidth<=820)el('#rail nav').scrollLeft=Math.max(0,current.offsetLeft+current.offsetWidth/2-el('#rail nav').clientWidth/2)
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=''}})
window.addEventListener('pagehide',()=>{cleanup?.();cleanup=null})
window.addEventListener('pageshow',ev=>{if(ev.persisted)render()})
refresh()
const params=new URLSearchParams(location.search)
if(params.get('transitions')==='review'){
 try{
  const key='driverscope:transitions'
  const data=sessionStorage.getItem(key)
  if(!data)throw Error('Open the drive again from Control transitions or use its saved study JSON.')
  const study=JSON.parse(data)
  if(!study.transitions||!study.sources.every(s=>s.provenance==='SIMULATED'))throw Error('Invalid simulation study.')
  if(replace(study)){
   sessionStorage.removeItem(key)
   history.replaceState(null,'',location.pathname)
   step='review'
  }
 }catch(e){notice(e.message,true)}
}
const initial=params.get('example')
if(initial!=null){replace(initial==='body'?bodyOnly():initial==='vehicle'?vehicleOnly():initial==='evidence'?evidenceStudy():initial==='quality'?qualityExample():fullExample());step='review'}
if(['hunter','duel','protocols','plan','sources','carla','analyze','episodes','review','compare','sync','evidence','scenarios'].includes(params.get('step')))step=params.get('step')
render()
if(step==='plan'&&params.get('explore')==='1')el('#planExplore')?.click()
if(step==='analyze'&&params.get('measurement')==='1'){
 const panel=el('.wm-root')
 if(panel){panel.open=true;requestAnimationFrame(()=>panel.scrollIntoView({block:'start'}))}
}
