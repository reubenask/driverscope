import {compare} from './wet-compare.js'
import {makeRoster,validateRoster,orderLabel,startAssessment,validateAssessment,present,noteChoice,
  interrupt,submitAssessment} from './wet-comprehension.js'

const finite=Number.isFinite
// Version 1 answer keys are retained only to reproduce previously saved studies.
const choice=['human','machine']
const phases=['training','transfer']
const targets=[
  ['human','human','Manual is active.','Combined support has ended. Both controls return to manual.'],
  ['machine','human','Steering support only is active.','Combined support was active. Speed support has ended while steering support continues.'],
  ['human','machine','Pedal support only is active.','Combined support was active. Steering support has ended while speed support continues.'],
  ['machine','machine','Combined steering and pedal support is active.','Steering support was active. Speed support now joins it.']
]
const now=()=>new Date().toISOString()
const id=()=>crypto.randomUUID()
const fmt=x=>finite(x)?String(+x.toFixed(3)):'—'
const ensure=(value,message)=>{if(!value)throw new Error(message)}
const required=(record,keys)=>ensure(keys.every(k=>typeof record[k]==='string' && record[k].trim()),'Complete the required fields.')
const templates=['Comprehension','Observability','Event windows','Evidence']
const referenceTasks={
  visibility:'Landmark visible · independent image label',
  area:'Area hit · aligned Tobii label',
  pose:'Pose criterion met · aligned Xsens label'
}
const origins=['UNKNOWN','SIMULATED','RECORDED','ESTIMATED']
const axes={lateral_authority:'Lateral',longitudinal_authority:'Longitudinal',mode:'Mode',override:'Override'}

// Randomize the training condition and stimulus order independently of
// responses. One balanced permutation per phase, no participant identifier.
export function planTrials(seed) {
  ensure(Number.isInteger(seed) && seed>0 && seed<=0xffffffff,'Use a seed between 1 and 4294967295.')
  let state=seed
  function random() {
    state=(Math.imul(state,1664525)+1013904223)>>>0
    return state/4294967296
  }
  const feedback=Boolean(Math.floor(random()*65536)%2)
  const trials=phases.flatMap((phase,index)=>{
    const pool=targets.map(([lateral,longitudinal,...prompts])=>({phase,lateral,longitudinal,prompt:prompts[index]}))
    for (let i=pool.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1))
      const temp=pool[i]
      pool[i]=pool[j]
      pool[j]=temp
    }
    return pool
  })
  return {feedback,trials}
}

export function startRun(seed,delaySeconds) {
  ensure(Number.isInteger(delaySeconds) && delaySeconds>=0 && delaySeconds<=604800,'Choose a delay of 0 to 604800 seconds.')
  const {feedback,trials}=planTrials(seed)
  return {id:id(),at:now(),version:1,seed,delaySeconds,feedback,trials,answers:[],releaseAt:null}
}

export function scoreTrial(run,answer,at=now()) {
  const index=run.answers.length
  const trial=run.trials[index]
  ensure(trial && finite(Date.parse(at)),'No trial is available.')
  if (trial.phase==='transfer') ensure(run.releaseAt && Date.parse(at)>=Date.parse(run.releaseAt),'The transfer delay is still active.')
  const {lateral,longitudinal,confidence,rtMs}=answer
  ensure(choice.includes(lateral)&&choice.includes(longitudinal),'Choose the controller for both axes.')
  ensure(finite(confidence) && confidence>=0 && confidence<=100,'Enter confidence from 0 to 100%.')
  ensure(finite(rtMs) && rtMs>=0,'Response time is unavailable.')
  const row={...trial,at,trial:index+1,beliefLateral:lateral,beliefLongitudinal:longitudinal,
    lateralCorrect:lateral===trial.lateral,longitudinalCorrect:longitudinal===trial.longitudinal,
    correct:lateral===trial.lateral && longitudinal===trial.longitudinal,confidence,rtMs,
    trainingFeedback:trial.phase==='training' && run.feedback}
  run.answers.push(row)
  if (run.answers.length===4) run.releaseAt=new Date(Date.parse(at)+1000*run.delaySeconds).toISOString()
  return row
}

function checkPair(data) {
  required(data,['setup','target','criterion'])
  ensure(Object.hasOwn(referenceTasks,data.task),'Choose a reference method.')
  ensure(finite(data.time),'Enter the aligned capture time in seconds.')
  ensure(data.lux===null || (finite(data.lux)&&data.lux>=0),'Use measured nonnegative lux or leave blank.')
  ensure([data.prediction,data.reference].every(v=>['yes','no','unknown'].includes(v)),'Record both labels or select unknown.')
  ensure(origins.includes(data.provenance),'Choose the source type.')
}

export function addPair(data) {
  checkPair(data)
  return {...data,at:now(),id:id()}
}

// Denominator includes independently negative, paired observations only.
export function pairStats(pairs) {
  const groups=new Map()
  for (const p of pairs) {
    const key=JSON.stringify([p.task,p.criterion,p.target,p.setup,p.weather,p.lux,p.eyewear,p.occlusion,p.provenance])
    if (!groups.has(key)) groups.set(key,{pair:p,tp:0,tn:0,fp:0,fn:0,unknown:0})
    const row=groups.get(key)
    if (![p.prediction,p.reference].every(v=>v==='yes'||v==='no')) row.unknown++
    else if (p.reference==='yes') row[p.prediction==='yes'?'tp':'fn']++
    else row[p.prediction==='yes'?'fp':'tn']++
  }
  return [...groups.values()].map(g=>({...g,falsePositiveRate:g.fp+g.tn?g.fp/(g.fp+g.tn):null}))
}

// Store a reproducible snapshot of inputs used for each event analysis.
// A later correction to the session will not silently rewrite past results.
export function eventSnapshot(prepared,label,time,width) {
  ensure(label?.trim() && finite(time) && finite(width) && width>0 && time-width<time && time+width>time,
    'Enter an event name, study time and positive window length.')
  ensure(prepared.some(p=>p.start!==null && time>=p.start && time<p.end),'Choose an event within an aligned source.')
  const conditions=[{start:time-width,end:time},{start:time,end:time+width}].map(c=>({...c,mode:'unknown'}))
  const selected=prepared.map(p=>({...p,series:p.series.filter(s=>Object.hasOwn(axes,s.key)||s.key.startsWith('tlx_'))}))
    .filter(p=>p.series.length && p.start!==null)
  const metrics=[]
  for (const g of compare({conditions},selected)) {
    for (const row of g.rows) {
      const values=row.values.map(v=>({
        valid:v.valid,total:v.total,coverage:v.coverage,mean:v.mean??null,
        labels:v.samples?[...v.samples].map(([label,s])=>[label,s.n]):[]
      }))
      metrics.push({source:g.source.id,name:g.source.label,provenance:g.source.provenance,
        key:row.key,unit:row.unit,before:values[0],after:values[1]})
    }
  }
  ensure(metrics.length,'Map authority, mode, override or individual TLX items first.')
  const clocks=selected.map(p=>({source:p.source.id,anchors:p.source.anchors.map(a=>({...a})),rateHz:p.source.rateHz??null}))
  return {id:id(),at:now(),label:label.trim(),time,width,metrics,clocks}
}

function checkEvidence(record) {
  required(record,['variant','software','market','document','clause','source'])
  ensure(['observed','unknown'].includes(record.status),'Select an evidence status.')
  if (record.status==='observed') required(record,['observation','artifact'])
}
export function evidenceEntry(record) {
  checkEvidence(record)
  return {...record,id:id(),at:now()}
}

// Check the protocol attachment independently of optional source files.
// In particular, never accept a changed answer key on resuming a saved run.
export function validateProtocol(protocol) {
  if(protocol==null)return
  const check=ok=>ensure(ok,'The study contains an invalid protocol record.')
  const text=v=>typeof v==='string' && v.trim()
  check(typeof protocol==='object' && !Array.isArray(protocol))
  const ids=new Set(),sessions=new Set()
  if(protocol.roster!==undefined){
    const roster=protocol.roster
    check(text(roster?.id)&&text(roster.at)&&finite(Date.parse(roster.at)))
    validateRoster(roster)
    ids.add(roster.id)
  }
  for(const key of ['runs','observations','windows','evidence']) {
    const records=protocol[key]??[]
    check(Array.isArray(records))
    for (const r of records) {
      check(text(r?.id) && !ids.has(r.id) && text(r.at) && finite(Date.parse(r.at)))
      ids.add(r.id)
      if (key==='runs') {
        if(r.version===2){
          validateAssessment(r,protocol.roster)
          const key=r.participant+'/'+r.session.toUpperCase()
          check(!sessions.has(key))
          sessions.add(key)
          continue
        }
        const {trials,feedback}=planTrials(r.seed)
        check(r.version===1 && r.feedback===feedback && Number.isInteger(r.delaySeconds) && r.delaySeconds>=0 && r.delaySeconds<=604800)
        check(Array.isArray(r.trials) && r.trials.length===8 && Array.isArray(r.answers) && r.answers.length<=8)
        const replay={...r,trials,answers:[],releaseAt:null}
        const matches=(a,b)=>a && Object.entries(b).every(([k,v])=>a[k]===v)
        check(trials.every((t,i)=>matches(r.trials[i],t)))
        for(const a of r.answers) {
          check(text(a?.at))
          const scored=scoreTrial(replay,{...a,lateral:a.beliefLateral,longitudinal:a.beliefLongitudinal},a.at)
          check(matches(a,scored))
        }
        check(r.releaseAt===replay.releaseAt)
      } else if (key==='windows') {
        check(text(r.label) && finite(r.time) && finite(r.width) && r.width>0 && Array.isArray(r.metrics))
        for(const m of r.metrics) {
          check(text(m?.source) && text(m.key) && text(m.name) && text(m.provenance))
          for(const s of [m.before,m.after]) {
            check(s && Number.isInteger(s.valid) && Number.isInteger(s.total) && s.valid>=0 && s.total>=s.valid)
            check((s.coverage===null || finite(s.coverage)) && (s.mean===null || finite(s.mean)))
            check(Array.isArray(s.labels) && s.labels.every(p=>Array.isArray(p) && text(p[0]) && Number.isInteger(p[1])))
          }
        }
      } else if (key==='observations') checkPair(r)
      else checkEvidence(r)
    }
  }
}

// Long-form fields leave timestamps, units and categorical values separate.
// The study JSON preserves the nested records and complete trial plan.
export function designRows(study) {
  const p=study.protocol
  if (!p) return []
  const rows=[['Protocol','Entry ID','Created UTC','Group','Field','Value']]
  function fields(kind,entry,group,values) {
    for(const [key,value] of Object.entries(values)) {
      if (value!==undefined && (value===null||typeof value!=='object')) rows.push([kind,entry.id,entry.at,group,key,value])
    }
  }
  if(p.roster) {
    fields('Comprehension',p.roster,'Roster',{version:2,seed:p.roster.seed,delaySeconds:p.roster.delaySeconds})
    for(const a of p.roster.assignments) fields('Comprehension',p.roster,'Allocation '+a.participant,
      {...a,training:orderLabel(a.training),transfer:orderLabel(a.transfer)})
  }
  for(const run of p.runs||[]) {
    if(run.version===2) {
      fields('Comprehension',run,'Session',{...run,stimulus:'SIMULATED',timing:'Browser presentation command to selection or submission (ms)'})
      run.trials.forEach((t,i)=>fields('Comprehension',run,'Stimulus '+(i+1),t))
      for(const a of run.attempts)fields('Comprehension',run,'Attempt '+a.attempt,a)
      for(const answer of run.answers)fields('Comprehension',run,'Trial '+answer.trial,answer)
      continue
    }
    fields('Comprehension',run,'Plan',{version:run.version,seed:run.seed,delaySeconds:run.delaySeconds,feedback:run.feedback,
      releaseAt:run.releaseAt,stimulus:'SIMULATED'})
    for(const answer of run.answers) fields('Comprehension',run,'Trial '+answer.trial,answer)
  }
  for(const pair of p.observations||[]) fields('Observability',pair,pair.task,pair)
  for(const window of p.windows||[]) {
    fields('Event windows',window,'Event',{label:window.label,timeSeconds:window.time,widthSeconds:window.width})
    for(const metric of window.metrics) {
      for (const side of ['before','after']) fields('Event windows',window,side+' · '+metric.source+' · '+metric.key,
        {...metric,...metric[side],counts:JSON.stringify(metric[side].labels)})
    }
  }
  for(const entry of p.evidence||[]) fields('Evidence',entry,entry.status,entry)
  return rows
}

export function mountDesign(host,ctx) {
  const {study,prepared,escape}=ctx
  const p=study.protocol??{}
  for(const key of ['runs','observations','windows','evidence']) p[key]??=[]
  const esc=v=>escape(String(v??''))
  const find=s=>host.querySelector(s)
  const input=(key,label,type='text',extra='required')=>'<label>'+label+'<input name="'+key+'" type="'+type+'" maxlength="180" '+extra+'></label>'
  const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>'
  const select=(key,label,items)=>'<label>'+label+'<select name="'+key+'" required>'+items.map(v=>Array.isArray(v)?option(...v):option(v,v)).join('')+'</select></label>'
  const submit=title=>'<div class="wd-wide"><button class="primary">'+title+'</button><span class="wd-alert" role="alert"></span></div>'
  const intro=(title,copy)=>'<h2>'+title+'</h2><p class="hint">'+copy+'</p>'
  const panel=(name,body)=>'<div class="panel"><h2>'+name+'</h2>'+body+'</div>'
  const table=(headers,rows)=>'<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
  const stamp=()=>finite(ctx.time)?' value="'+ctx.time+'"':''
  const decorate=label=>'<span class="wd-tag">'+esc(label)+'</span>'
  let active=0, timer, participant, frame
  function save(key,row,action='add') {
    if(key==='roster') p.roster=row
    else if(action==='add') p[key].push(row)
    study.protocol=p
    study.audit.push({at:now(),action:'protocol.'+key+'.'+action,id:row.id})
    ctx.save()
  }
  function bind(fn) {
    const form=find('.wd-root form')
    form.onsubmit=event=>{
      event.preventDefault()
      const fields=Object.fromEntries(new FormData(form))
      for(const field of form.querySelectorAll('input[type=number]')) fields[field.name]=field.value===''?null:field.valueAsNumber
      try {fn(fields)}
      catch(err) {form.querySelector('[role=alert]').textContent=err.message}
    }
  }
  host.innerHTML='<div class="wd-root"><div class="wd-tabs" role="group" aria-label="Study protocol">'+
    templates.map((name,i)=>'<button data-protocol="'+i+'">'+name+'</button>').join('')+'</div><div class="wd-stage"></div></div>'
  const stage=find('.wd-stage')
  for(const b of host.querySelectorAll('[data-protocol]')) b.onclick=()=>{active=Number(b.dataset.protocol);render()}
  function render() {
    clearInterval(timer)
    for(const b of host.querySelectorAll('[data-protocol]')) b.setAttribute('aria-pressed',String(Number(b.dataset.protocol)===active))
    ;[comprehension,observability,events,evidence][active]()
  }
  function results() {
    const rows=[],legacy=p.runs.filter(r=>r.version===1)
    for(const run of p.runs.filter(r=>r.version===2)) {
      for(const phase of phases) {
        const a=run.answers.filter(x=>x.phase===phase)
        if(!a.length)continue
        const mean=key=>fmt(a.reduce((sum,x)=>sum+x[key],0)/a.length)
        const correct=key=>a.filter(x=>x[key]).length+' / '+a.filter(x=>x[key]!==null).length
        const unsure=field=>a.filter(x=>x[field+'Belief']==='unsure').length
        rows.push([run.participant+' • '+run.session,run.feedback?'Feedback':'No feedback',phase,a.length,
          correct('correct'),correct('availabilityCorrect'),unsure('lateral'),unsure('longitudinal'),unsure('availability'),
          mean('confidence')+'%',mean('lateralFirstMs'),mean('longitudinalFirstMs'),mean('availabilityFirstMs'),mean('submissionMs')])
      }
    }
    const report=rows.length?panel('Session results','<p class="hint">Correct counts exclude Unsure for that item. Both axes require two definite answers. Times are means from browser presentation to first choice or submission, including reading time. Interrupted attempts stay in the export.</p>'+
      table(['Participant / session','Training','Phase','Answered','Both correct','Availability correct','Steering unsure','Speed unsure','Availability unsure',
        'Confidence','Steering (ms)','Speed (ms)','Availability (ms)','Submit (ms)'],rows)):''
    return report+(legacy.length?panel('Legacy sessions','<p class="hint">These read-only sessions predate participant codes and the revised prompts. Their original answers remain in the study export.</p>'+
      table(['Run','Seed','Training','Answered','Both correct'],legacy.map(r=>[r.at,r.seed,r.feedback?'Feedback':'No feedback',r.answers.length+' / 8',r.answers.filter(a=>a.correct).length]))):'')
  }

  function comprehension() {
    const roster=p.roster
    if(!roster){
      const seed=crypto.getRandomValues(new Uint32Array(1))[0]||1
      const codes=study.plan?.spec?.codes||[]
      stage.innerHTML='<div class="panel">'+intro('Comprehension study','Assign training feedback and case order before testing. Each person sees four training events and four delayed transfer events on a fictional dashboard.')+
        '<form><label class="wd-wide wd-roster">Participant codes<textarea name="codes" required rows="2" placeholder="P01, P02, P03, …">'+esc(codes.join(', '))+'</textarea></label>'+
        '<div class="wd-wide"><button type="button" data-example>Use 8 example codes</button><small>Use anonymous codes only, separated by commas or spaces.'+(codes.length?' Codes copied from the planner.':'')+'</small></div>'+
        input('seed','Allocation seed','number','required min="1" max="4294967295" value="'+seed+'"')+
        input('delay','Delay before transfer (s)','number','min="0" max="604800" required value="30"')+
        submit('Prepare roster')+'</form><p class="hint">Each block of eight balances case order within both feedback groups. Save the study and reuse its roster across sessions. A new study starts a separate allocation.</p></div>'+results()
      find('[data-example]').onclick=()=>{find('[name=codes]').value=Array.from({length:8},(_,i)=>'P0'+(i+1)).join(', ')}
      bind(data=>{
        const roster=makeRoster(data.codes.trim().split(/[\s,]+/),data.seed,data.delay)
        save('roster',{id:id(),at:now(),...roster})
        render()
      })
      return
    }
    const assigned=roster.assignments
    const partial=p.runs.filter(r=>r.version===2&&r.answers.length<8)
    const n=assigned.length
    const used=new Set(p.runs.map(r=>r.participant))
    stage.innerHTML='<div class="panel"><div class="line"><h2>Participant sessions</h2>'+decorate('RESEARCHER')+'</div>'+
      '<p class="hint">'+n+' assigned · '+assigned.filter(a=>a.feedback).length+' with training feedback · '+roster.delaySeconds+' s transfer delay · Seed '+roster.seed+'</p>'+
      (n%8?'<p class="caution">Partial block. Check feedback groups and first-case balance before collection.</p>':'')+
      '<form>'+select('participant','Participant',[['','Choose a code…'],...assigned.map(a=>[a.participant,a.participant+(used.has(a.participant)?' · previously started':'')])])+
      input('session','Session code','text','required placeholder="e.g. S01" autocomplete="off"')+submit('Open participant view')+'</form>'+
      '<p class="hint">Hand over the screen only after opening the participant view. Keep the researcher controls supervised. Each new session retains the assigned order and adds a separate record.</p>'+
      (partial.length?'<div class="wd-resumes"><h3>In progress</h3>'+partial.map((r,i)=>'<button data-resume="'+i+'">Resume '+esc(r.participant)+' • '+esc(r.session)+' ('+r.answers.length+'/8)</button>').join('')+'</div>':'')+
      '<details><summary>Allocation and display key</summary><p class="hint">Filled means engaged, an outline means available to engage and a dash means unavailable. When a function is not engaged, the driver controls that axis. Transfer has no feedback.</p>'+
      table(['Code','Training group','Training order','Transfer order','Seed'],assigned.map(a=>[a.participant,a.feedback?'Feedback':'No feedback',orderLabel(a.training),orderLabel(a.transfer),a.seed]))+'</details>'+
      (!p.runs.some(r=>r.version===2)?'<button data-edit-roster>Edit roster</button>':'')+'</div>'+results()
    bind(data=>{
      const run=startAssessment(roster,data.participant,data.session.trim(),p.runs)
      save('runs',run)
      openParticipant(run)
    })
    for(const b of stage.querySelectorAll('[data-resume]')) b.onclick=()=>openParticipant(partial[Number(b.dataset.resume)])
    const edit=find('[data-edit-roster]')
    if(edit)edit.onclick=()=>{
      delete p.roster
      study.audit.push({at:now(),action:'protocol.roster.remove',id:roster.id})
      ctx.save();render()
      find('[name=codes]').value=assigned.map(a=>a.participant).join(', ')
      find('[name=seed]').value=roster.seed
      find('[name=delay]').value=roster.delaySeconds
    }
  }

  // The participant sees only the event, cluster and response choices.
  // Never rely on a modal as an access control for sensitive local files.
  function openParticipant(run){
    if(interrupt(run,'restored',null))save('runs',run,'restored')
    stage.innerHTML='<dialog class="wd-participant" aria-label="Comprehension task"><div class="panel"><div data-case></div>'+
      '<button data-leave>Return to researcher</button></div></dialog>'
    const dialog=find('.wd-participant'),body=find('[data-case]')
    let started=null
    const elapsed=()=>Math.round(performance.now()-started)
    function show(html){
      body.innerHTML=html
      body.tabIndex=-1
      body.focus({preventScroll:true})
      dialog.scrollTop=0
    }
    function pause(reason){
      clearInterval(timer)
      cancelAnimationFrame(frame)
      if(started!==null&&interrupt(run,reason,elapsed()))save('runs',run,reason)
      started=null
    }
    function leave(){
      pause('left')
      dialog.close()
      participant=null
      render()
    }
    function ready(){
      const n=run.answers.length
      if(n===8){
        show(intro('Session complete','Thank you. Please return the device to the researcher.'))
        return
      }
      const remaining=()=>Math.ceil((Date.parse(run.releaseAt)-Date.now())/1000)
      if(run.releaseAt&&remaining()>0){
        show(intro('Transfer pending','The next cases will be available after the break.')+'<output></output>')
        const tick=()=>{if(remaining()>0)find('[data-case] output').textContent=remaining()+' s remaining';else {clearInterval(timer);ready()}}
        timer=setInterval(tick,500)
        tick()
        return
      }
      show(intro('Who is in control?','Compare the dashboard before and after each event. Pick who controls steering and speed now, then indicate whether lane support is available. You can choose Unsure.')+
        '<p>'+n+' / 8 answered</p><button class="primary" data-next>Show next case</button>')
      find('[data-next]').onclick=()=>{
        find('[data-next]').disabled=true
        frame=requestAnimationFrame(()=>{if(!document.hidden)pose();else ready()})
      }
    }
    function dashboard(title,lane,speed){
      const glyph=(name,value)=>'<span class="wd-signal"><i aria-hidden="true" class="wd-'+value+'"></i><span>'+name+'</span><span class="wd-hidden">'+(value==='solid'?'Filled circle':value==='outline'?'Open circle':'Dash')+'</span></span>'
      return '<div class="wd-cluster"><strong>'+title+'</strong>'+glyph('Lane',lane)+glyph('Speed',speed)+'</div>'
    }
    function pose(){
      const index=run.answers.length,trial=run.trials[index]
      const answers=[['','Choose…'],['human','Driver'],['machine','System'],['unsure','Unsure']]
      show('<div class="line">'+decorate('SIMULATED')+'<small>'+esc(trial.phase)+' · '+(index%4+1)+' / 4</small></div><h2>'+esc(trial.event)+'</h2>'+
        '<div class="wd-displays">'+dashboard('Before',trial.oldLane,trial.oldSpeed)+dashboard('Now',trial.lane,trial.speed)+'</div>'+
        '<form>'+select('lateral','Who controls steering now?',answers)+select('longitudinal','Who controls speed now?',answers)+
        select('availability','Is lane support available now?',[['','Choose…'],['yes','Yes'],['no','No'],['unsure','Unsure']])+
        input('confidence','Confidence (%)','number','required min="0" max="100" step="any"')+submit('Record answer')+'</form>')
      present(run)
      started=performance.now()
      save('runs',run,'present')
      for(const control of body.querySelectorAll('select'))control.onchange=()=>{
        if(control.value&&started!==null){
          noteChoice(run,control.name,control.value,elapsed())
          save('runs',run,'select')
        }
      }
      bind(data=>{
        if(started===null||document.hidden)return
        const result=submitAssessment(run,data.confidence,elapsed())
        started=null
        save('runs',run,'answer')
        if(!result.trainingFeedback){ready();return}
        show(intro('Training feedback','The '+(trial.lateral==='human'?'driver':'system')+' controls steering. The '+(trial.longitudinal==='human'?'driver':'system')+' controls speed. Lane support is '+(trial.availability==='yes'?'available.':'unavailable.'))+
          '<button class="primary" data-continue>Continue</button>')
        find('[data-continue]').onclick=ready
      })
    }
    participant={pause,hidden(){if(started!==null){pause('hidden');ready()}}}
    find('[data-leave]').onclick=leave
    dialog.oncancel=e=>{e.preventDefault();pause('left');ready()}
    dialog.showModal()
    ready()
  }
  function observability() {
    const labels=[['unknown','Unknown'],['yes','Yes'],['no','No']]
    const rows=pairStats(p.observations).map(({pair:s,tp,tn,fp,fn,unknown,falsePositiveRate})=>[
      s.setup+' · '+s.target,referenceTasks[s.task]+' · '+s.criterion,s.provenance,
      (s.weather||'—')+' / '+(s.lux===null?'—':s.lux+' lx'),(s.eyewear||'—')+' / '+(s.occlusion||'—'),
      tp,tn,fp,fn,unknown,falsePositiveRate===null?'—':fp+' / '+(fp+tn)])
    stage.innerHTML='<div class="panel">'+intro('Test what the sensor can observe','Enter paired labels for the same capture instant. Predefine the criterion and code the reference independently. Choose the reference appropriate to that criterion.')+
      '<form>'+select('task','Criterion and reference',Object.entries(referenceTasks))+input('criterion','Exact criterion')+
      input('setup','Camera placement')+input('target','Target')+input('time','Capture time (s)','number','required step="any"'+stamp())+
      select('provenance','Pair source',origins)+input('weather','Simulated outdoor weather','text','placeholder="Unknown"')+
      input('lux','Measured cabin light (lx)','number','min="0" step="any" placeholder="Unknown"')+
      input('eyewear','Eyewear','text','placeholder="Unknown"')+input('occlusion','Occlusion','text','placeholder="Unknown"')+
      select('reference','Independent reference',labels)+select('prediction','Prediction',labels)+submit('Add paired labels')+'</form>'+
      '<p class="hint">Each row represents one independent capture. Missing observations remain unknown. Positive predictions on negative references count as false positives.</p></div>'+
      (rows.length?panel('Paired observations',table(['Setup','Criterion','Source','Weather / light','Eyewear / occlusion','TP','TN','FP','FN','Unknown','FP / negatives'],rows)):'')
    bind(fields=>{
      const row=addPair(fields)
      if(p.observations.some(r=>['time','setup','target','task','criterion','provenance'].every(k=>r[k]===row[k]))) throw new Error('This capture is already registered for that setup and criterion.')
      save('observations',row);render()
    })
  }
  function events() {
    const options=[['','Custom time'],...study.annotations.map((a,i)=>[i,a.label+' · '+fmt(a.start)+' s'])]
    const previous=p.windows.slice().reverse().map(w=>{
      const metric=v=>v.valid ? (v.labels.length?v.labels.map(([k,n])=>k+' × '+n).join(', '):fmt(v.mean))+
        ' · '+v.valid+'/'+v.total+(v.coverage===null?'':' · '+fmt(100*v.coverage)+'% time'):'Unknown'
      return panel(esc(w.label)+' · '+fmt(w.time)+' s','<p class="hint">Saved '+esc(w.at)+' · '+fmt(w.width)+' s each side</p>'+
        table(['Source','Signal','Before','After'],w.metrics.map(m=>[m.name+' · '+m.provenance,
          axes[m.key]||m.key+' ('+m.unit+')',metric(m.before),metric(m.after)])))
    }).join('')
    stage.innerHTML='<div class="panel">'+intro('Align measurements to an event','Compare logged authority and individual TLX items before and after a handover or other marker. The event instant belongs to the after window. Untimed ratings are excluded.')+
      '<label>Annotation<select data-event>'+options.map(v=>option(...v)).join('')+'</select></label><form>'+input('label','Event label')+
      input('time','Event time (s)','number','required step="any"'+stamp())+input('width','Seconds on each side','number','required step="any" value="2" min="0.000001"')+
      submit('Save snapshot')+'</form><p class="hint">Values use known samples / available rows. Time indicates valid coverage. Saved results retain their original alignment.</p></div>'+previous
    find('[data-event]').onchange=e=>{
      const a=study.annotations[e.target.value]
      find('.wd-stage [name=label]').value=a?.label??''
      find('.wd-stage [name=time]').value=a?.start??ctx.time??''
    }
    bind(d=>{save('windows',eventSnapshot(prepared,d.label,d.time,d.width));render()})
  }
  function evidence() {
    const entries=p.evidence.slice().reverse().map(r=>[r.variant+' · '+r.software,r.market,r.document+' · '+r.clause,
      r.source,r.status,r.observation||'—',r.artifact||'—'])
    stage.innerHTML='<div class="panel">'+intro('Regulatory evidence checklist','Record a version-specific question and its evidence. Observed means the observation and artifact are documented. This checklist cannot establish compliance.')+
      '<form>'+input('variant','OEM, vehicle and variant')+input('software','Software version')+input('market','Market')+
      input('document','Document and edition')+input('clause','Clause')+input('source','Source URL or identifier')+
      select('status','Evidence status',['unknown','observed'])+input('observation','Observation or open question','text','')+
      input('artifact','Artifact ID and location','text','')+submit('Add evidence')+'</form><p class="hint">Observed entries require both a finding and an artifact reference. Keep unsupported claims unknown.</p></div>'+
      (entries.length?panel('Evidence register',table(['Vehicle / version','Market','Document / clause','Source','Status','Note','Artifact'],entries)):'')
    bind(d=>{save('evidence',evidenceEntry(d));render()})
  }
  function visibility(){if(document.hidden)participant?.hidden()}
  document.addEventListener('visibilitychange',visibility)
  render()
  return ()=>{participant?.pause('left');clearInterval(timer);document.removeEventListener('visibilitychange',visibility)}
}
