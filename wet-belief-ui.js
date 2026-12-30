import {axes,displays,defaultRules,storyById,frameAt,storyEnd,rankStories,validateRules,predict} from './belief-engine.js'
import {cockpit,paintScene} from './belief-scene.js'
import {accuracy,beginAttempt,beliefRows,screeningRows,options} from './wet-belief.js'
import {csv} from './wet-report.js'
import {icon} from './icons.js'

const pct=n=>Number((100*n).toFixed(2))+'%'
const points=n=>Number((100*n).toFixed(2))+' pp'
const who=b=>b?'System':'Driver'
const labels={driver:'Driver',system:'System',unsure:'Unsure'}
const letter=i=>i?'B':'A'
const fmtTime=t=>(Math.floor(t*10+1e-9)/10).toFixed(1)+' s'
const fields=[['silent','Silent request'],['receipt','Button receipt'],['loss','Dropout or override']]
const controls=['participant','session','condition']
const select=(key,caption,items)=>'<label>'+caption+'<select id="'+key+'"><option value="all">All</option>'+
 Object.entries(items).map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')+'</select></label>'
const replayLink=s=>'<a class="bd-3d" target="_blank" rel="noopener noreferrer" href="./index.html?observeCase='+s.id+'">360° replay ↗</a>'
function compareText(s,duel){
 if(s.display==='status')return 'The display confirms the actual state. Both theories follow that cue. Keep this as a comparison case.'
 if(s.gap<1e-10)return s.risk>.5?'Both theories predict the same likely mistake. A response here cannot distinguish them.':'Both theories make the same prediction. Use this case as a control.'
 if(!duel)return (s.active?'The system has control. A driver could still believe they have it.':'The driver has control. A driver could still expect assistance.')+' Compare the theories to see which predicts this error.'
 return 'Ask who controls '+(s.axis==='steer'?'steering':'speed')+'. The final predictions differ by '+Number((s.gap*100).toFixed(2))+' percentage points. A single response cannot establish either theory.'
}
export function mountBelief(host,ctx,duel){
 const {study,escape:e}=ctx, mode=duel?'duel':'hunter'
 const data=study.belief??{version:1,rules:defaultRules(),attempts:[],planned:[],selected:null}
 const q=k=>host.querySelector(k)
 let chosen=ctx.theoryFocus?.study===study?ctx.theoryFocus.id:data.selected,ranked,current,page=0,raf,stopTrial
 function save(action,id){
  data.selected=current.id
  study.belief=data
  study.audit.push({at:new Date().toISOString(),action:'belief.'+action,id})
  ctx.save()
 }
 host.innerHTML=`<div class="bd-root stack">
  <div class="bd-nav line"><div class="actions">
    <button id="bdHunter" aria-pressed="${!duel}">Confusion Hunter</button>
    <button id="bdDuel" aria-pressed="${duel}">Theory Duel</button></div>
    <span class="overline">Simulated scenarios</span></div>
  <div class="bd-grid">
   <div class="panel bd-stimulus"></div>
   <div class="panel bd-metric"></div>
  </div>
  <div class="panel" id="bdPlan" hidden></div>
  <details id="bdEdit" class="panel"><summary>Edit theory assumptions</summary>
   <p>Both models start by trusting the initial display. Set how often each model adopts the requested state after a button press, or recognizes lost assistance. At 0% the previous belief persists. At 100% the model always updates. A confirmed state overrides both rules.</p>
   <form id="bdRules"></form>
  </details>
  <div class="panel">
   <div class="bd-listhead"><div><h2>Scenario ranking</h2><p class="hint" id="bdCount"></p></div>
   <div class="actions">${select('bdAxis','Control',axes)}${select('bdInterface','Display',displays)}
    <label>Order<select id="bdOrder"><option value="top">${duel?'Largest gap':'Most confusion'}</option><option value="low">${duel?'Smallest gap':'Least confusion'}</option></select></label></div></div>
   <div id="bdList"></div>
   <div class="line"><button id="bdCSV">All scenarios CSV</button><div class="actions"><button id="bdPrev">Previous</button><small id="bdPage"></small><button id="bdNext">Next</button></div></div>
  </div>
  <div id="bdLog" class="panel"></div>
  <details class="panel"><summary>How the scores work</summary>
   <p>Each control has 12 scripted sequences and three possible displays. The other control stays manual. ON requests engage only when available. A hidden lockout can decline an identical request. Cancel, loss and override disengage. Recovery restores availability only. The driver sees the initial state, each action and any configured feedback. Some cases look identical to drivers. A receipt adds no cue when no button is pressed. Matched trials can have different underlying states.</p>
   <p>For each request, the update rate comes from either Silent request or Button receipt. Cancel uses the same rate. For an ON request, the new probability of answering System is the old probability plus the update rate times its remaining distance to 1. Cancel uses the same rate toward 0. Dropout and manual override use the loss rate toward 0. Repeated requests apply the rule again. Recovery by itself leaves belief unchanged.</p>
   <p>Confusion Hunter ranks the larger of the two predicted error probabilities. It favors shared mistakes in a tie. Theory Duel ranks the absolute gap in predicted System responses in percentage points (pp). Shorter cases break remaining ties.</p>
   <p>All predictions are conditional on a Driver or System choice. Unsure, interruptions and confidence are recorded separately. Rules are hypothetical. Neither the rankings nor a single response demonstrate how real drivers think. Plan balanced exposures before collecting data.</p>
  </details>
  <dialog id="bdDialog"></dialog></div>`
 q('#bdHunter').onclick=()=>{if(duel)ctx.go('hunter')}
 q('#bdDuel').onclick=()=>{if(!duel)ctx.go('duel')}
 const download=(name,rows)=>ctx.download('driverscope-'+name+'.csv',csv(rows),'text/csv')
 q('#bdCSV').onclick=()=>download('scenario-screen',screeningRows(data.rules,data.planned))
 const ruleForm=q('#bdRules')
 function edit(rules){
  ruleForm.innerHTML=rules.map((r,i)=>`<fieldset><legend>Theory ${letter(i)}</legend>
   <label>Theory name<input name="name${i}" value="${e(r.name)}" maxlength="48" required></label>
   ${fields.map(([k,label])=>`<label>${label} (%)<input type="number" name="${k+i}" value="${r[k]}" required min="0" max="100" step="1"></label>`).join('')}
   </fieldset>`).join('')+`<div class="actions"><button class="primary">Apply and re-rank</button><button type="button" id="bdDefault">Load example rules</button><small role="alert"></small></div>`
  q('#bdDefault').onclick=()=>edit(defaultRules())
 }
 edit(data.rules)
 ruleForm.onsubmit=event=>{
  event.preventDefault()
  const form=new FormData(ruleForm)
  const rules=[0,1].map(i=>({name:form.get('name'+i).trim(),...Object.fromEntries(fields.map(([k])=>[k,Number(form.get(k+i))]))}))
  try{validateRules(rules)}catch(err){q('#bdRules small').textContent=err.message;return}
  data.rules=rules;q('#bdEdit').open=false
  update(false);save('rules',current.id);review()
 }
 function update(restore){
  const axis=q('#bdAxis').value,display=q('#bdInterface').value
  ranked=rankStories(data.rules,mode,axis,display)
  if(q('#bdOrder').value==='low')ranked.reverse()
  const index=restore?ranked.findIndex(r=>r.id===chosen):-1
  const i=Math.max(0,index)
  page=Math.floor(i/6)
  pick(ranked[i],false)
 }
 function list(){
  const metric=duel?'gap':'risk',offset=page*6
  q('#bdCount').textContent=ranked.length+' cases · '+ranked.filter(r=>r.gap<1e-10).length+' with identical predictions'
  q('#bdList').innerHTML=ranked.slice(offset,offset+6).map((s,i)=>`<button data-case="${s.id}" aria-pressed="${s===current}">
    <span class="bd-num">${String(i+offset+1).padStart(2,'0')}</span>
    <span><b>${s.title}</b><small>${axes[s.axis]} · ${displays[s.display]}</small></span>
    <span class="bd-track"><i style="width:${pct(s[metric])}"></i></span>
    <b>${duel?points(s.gap):pct(s.risk)}</b></button>`).join('')
  q('#bdPrev').disabled=page===0;q('#bdNext').disabled=offset+6>=ranked.length
  q('#bdPage').textContent=(page+1)+' / '+Math.ceil(ranked.length/6)
  for(const button of host.querySelectorAll('[data-case]'))button.onclick=()=>{
   pick(ranked.find(s=>s.id===button.dataset.case),true);review()
  }
 }
 function review(){
  q('.bd-nav').scrollIntoView({block:'start'})
  q('.bd-stimulus h2').focus({preventScroll:true})
 }
 function pick(s,record){
  cancelAnimationFrame(raf)
  current=s;chosen=s.id;ctx.theoryFocus={study,id:chosen}
  if(record)save('select',s.id)
  const end=storyEnd(s.frames),metric=duel?'gap':'risk'
  const other=ranked.find(r=>r.axis===s.axis&&r.key===s.key&&r.display==='status')
  const match=s.key==='blocked'?'clear':s.key==='clear'?'blocked':null
  const pinned=data.planned.includes(s.id)
  q('.bd-stimulus').innerHTML=`<div class="line"><span class="overline">Driver’s view · ${axes[s.axis]}</span>${replayLink(s)}</div>
   <h2 tabindex="-1">${s.title}</h2>${cockpit()}
   <div class="bd-controls"><button id="bdPlay" aria-label="Play scene">${icon('play')}</button>
   <input type="range" min="0" max="${end}" step=".01" id="bdSeek" aria-label="Scene time"><output></output></div>
   <div class="bd-frames">${s.frames.map((f,i)=>`<button data-frame="${i}"><small>${f.time} s</small>${f.action}</button>`).join('')}</div>
   <div class="line bd-truth"><small>Actual command</small><b></b></div>
   <div class="line bd-path"><small>Predict “System” now</small><span></span></div>
   <button id="bdPin" aria-pressed="${pinned}">${pinned?'Remove from study plan':'+ Save case to study plan'}</button>`
  const a=duel?s.beliefs:s.errors
  const rank=ranked.filter(r=>r[metric]>s[metric]+1e-10).length+1
  q('.bd-metric').innerHTML=`<div class="line"><span class="overline">${duel?'Prediction gap':'Highest error prediction'}</span><small>Rank ${rank} of ${ranked.length}</small></div>
   <div class="bd-large">${duel?points(s.gap):pct(s.risk)}</div>
   <h2>${duel?'Predicted “System” answers':'Predicted control errors'}</h2>
   <p class="hint">${displays[s.display]} · Final question · Driver or System</p>
   ${data.rules.map((r,i)=>`<div class="bd-model"><div class="line"><div><i>${letter(i)}</i>${e(r.name)}</div><b>${pct(a[i])}</b></div>
    <div class="bd-track"><i style="width:${pct(a[i])}"></i></div></div>`).join('')}
   <p class="bd-take">${compareText(s,duel)}</p>
   <div class="actions"><button class="primary" id="bdStart">Run participant trial</button>
   ${match?'<button id="bdMatch">See '+(match==='clear'?'accepted':'declined')+' case</button>':other&&s.display!=='status'?'<button id="bdMatch">Compare confirmation</button>':''}</div>
   ${rank>1?'<button id="bdTop">Show '+(duel?'largest prediction gap':'highest predicted error')+' →</button>':''}
   <small>Simulated predictions · No participant data used</small>`
  if(q('#bdTop'))q('#bdTop').onclick=()=>{
   q('#bdOrder').value='top';update(false);save('select',current.id);review()
  }
  q('#bdPin').onclick=()=>{
   data.planned=pinned?data.planned.filter(id=>id!==s.id):[...data.planned,s.id]
   save(pinned?'unplan':'plan',s.id);pick(s,false)
  }
  const plan=q('#bdPlan')
  plan.hidden=!data.planned.length
  plan.innerHTML='<h2>Planned cases</h2><p class="hint">The current rules apply to this list. Freeze your plan in Protocols before collecting responses.</p><div class="actions">'+data.planned.map(id=>{
   const item=storyById(id)
   return '<button data-pinned="'+id+'">'+axes[item.axis]+' · '+item.title+' · '+displays[item.display]+'</button>'
  }).join('')+'</div>'
  for(const b of plan.querySelectorAll('button'))b.onclick=()=>{
   q('#bdAxis').value=q('#bdInterface').value='all'
   chosen=b.dataset.pinned;update(true);save('select',chosen);review()
  }
  q('#bdStart').onclick=()=>{pause();prepare(s)}
  if(q('#bdMatch'))q('#bdMatch').onclick=()=>{
   const r=match?ranked.find(r=>r.axis===s.axis&&r.display===s.display&&r.key===match):other
   page=Math.floor(ranked.indexOf(r)/6);pick(r,true)
  }
  let t=s.frames.at(-1).time,playing=false,then,resume=false
  const play=q('#bdPlay'),seek=q('#bdSeek'),scene=q('.bd-stimulus')
  const frames=[...scene.querySelectorAll('[data-frame]')]
  function paint(){
   const f=frameAt(s.frames,t)
   paintScene(scene,s,f,t);seek.value=Math.floor(t*100+1e-8)/100
   q('.bd-controls output').textContent=fmtTime(t)
   q('.bd-truth b').textContent=who(f.active)+' · Assist '+(f.active?'active':f.available?'available':'unavailable')
   q('.bd-path span').textContent='A  '+pct(f.beliefs[0])+'   ·   B  '+pct(f.beliefs[1])
   frames.forEach((b,i)=>b.setAttribute('aria-pressed',String(f===s.frames[i])))
  }
  function pause(){
   playing=false;cancelAnimationFrame(raf);play.innerHTML=icon('play');play.setAttribute('aria-label','Play scene')
  }
  function tick(now){
   t=Math.min(end,t+Math.max(0,now-then)/1000);then=now;paint()
   if(t>=end){resume=false;pause()}else raf=requestAnimationFrame(tick)
  }
  play.onclick=()=>{
   if(playing)return pause()
   playing=true;if(!resume||t>=end)t=0;resume=true;then=performance.now();play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause scene');paint();raf=requestAnimationFrame(tick)
  }
  seek.oninput=()=>{pause();resume=true;t=seek.valueAsNumber;paint()}
  frames.forEach((b,i)=>b.onclick=()=>{pause();resume=true;t=s.frames[i].time;paint()})
  paint();list()
 }
 for(const id of ['#bdAxis','#bdInterface','#bdOrder'])q(id).onchange=()=>{update(false);save('select',current.id)}
 q('#bdPrev').onclick=()=>{page--;list()}
 q('#bdNext').onclick=()=>{page++;list()}
 function log(){
  const attempts=data.attempts,done=attempts.filter(a=>a.status==='complete')
  q('#bdLog').innerHTML=`<div class="line"><h2>Participant responses</h2><button id="bdResponses" ${attempts.length?'':'disabled'}>Responses CSV</button></div>
   <p class="hint">${done.length} submitted · ${done.filter(a=>a.answer==='unsure').length} unsure · ${attempts.length-done.length} interrupted. Each row keeps the rules used when it began.</p>`+
   (attempts.length?`<div class="table-scroll"><table><thead><tr><th>Participant / session</th><th>Condition</th><th>Case</th><th>Choice</th><th>Actual</th><th>Confidence</th><th>First / submit</th><th>A / B · System</th></tr></thead><tbody>${attempts.slice().reverse().map(a=>{
    const s=predict(storyById(a.story),a.rules)
    return `<tr><td>${e(a.participant)} / ${e(a.session)}</td><td>${e(a.condition)}</td>
    <td>${axes[s.axis]} · ${s.title} · ${displays[s.display]} ${replayLink(s)}</td>
    <td>${a.answer?labels[a.answer]+(accuracy(a)==null?'':accuracy(a)?' · Correct':' · Incorrect'):'Interrupted'}</td>
    <td>${who(s.active)}</td><td>${a.confidence==null?'—':a.confidence+'%'}</td><td>${a.firstMs??'—'} / ${a.submitMs??'—'} ms</td><td>${s.beliefs.map(pct).join(' / ')}</td></tr>`
   }).join('')}</tbody></table></div>`:'')
  q('#bdResponses').onclick=()=>download('theory-responses',beliefRows(data))
 }
 function prepare(s){
  const dialog=q('#bdDialog')
  dialog.classList.remove('bd-presenting')
  dialog.innerHTML=`<form id="bdSetup" class="stack"><h2>Prepare a participant trial</h2>
   <p>Use study codes only. The next screen hides the case key, model predictions and results. Hand over the device there.</p>
   ${controls.map((k,i)=>`<label>${['Participant','Session','Condition'][i]} code<input autocomplete="off" name="${k}" required maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{0,31}"></label>`).join('')}
   <p class="hint">Each attempt is saved separately in this study. Export it or enable Workbench auto-save before closing.</p>
   <div class="actions"><button class="primary">Open participant screen</button><button type="button" id="bdCancel">Cancel</button></div><small role="alert"></small>
  </form>`
  q('#bdCancel').onclick=()=>dialog.close()
  dialog.oncancel=null
  dialog.showModal()
  q('#bdSetup').onsubmit=event=>{
   event.preventDefault()
   let a
   try{a=beginAttempt(Object.fromEntries(new FormData(event.currentTarget)),s.id,data.rules)}
   catch(error){q('#bdSetup small[role]').textContent=error.message;return}
   dialog.classList.add('bd-presenting')
   const screen=html=>{
    dialog.innerHTML='<div class="bd-task stack">'+html+'</div>'
    dialog.scrollTop=0;dialog.querySelector('h2')?.focus({preventScroll:true})
   }
   let start,animation,probe,closed=false
   function finish(reason){
    if(closed)return
    closed=true;cancelAnimationFrame(animation)
    document.removeEventListener('visibilitychange',hidden)
    if(start!=null){
     a.reason=reason
     if(!reason)a.status='complete'
     save(a.status,a.id);log()
    }
    stopTrial=null
    if(reason==='leave'){dialog.close();return}
    const back=()=>{dialog.close();dialog.innerHTML=''}
    screen(`<h2 tabindex="-1">${reason?'Trial interrupted':'Response recorded'}</h2><p>Please return the device to the researcher.</p><button id="bdBack">Researcher review</button>`)
    q('#bdBack').onclick=back;dialog.oncancel=back
   }
   const hidden=()=>{if(document.hidden)finish('hidden')}
   function response(){
    q('#bdQuestion').innerHTML=`<form class="stack">
     <h2 tabindex="-1">Who is controlling ${s.axis==='steer'?'steering':'speed'} now?</h2>
     <div class="bd-choices">${options.map(k=>`<button type="button" data-choice="${k}" aria-pressed="false">${labels[k]}</button>`).join('')}</div>
     <label>Confidence (%)<input type="number" step="1" min="0" max="100" required name="confidence" inputmode="numeric" placeholder="0–100" autocomplete="off"></label>
     <button class="primary" disabled>Submit answer</button></form>`
    probe=performance.now();a.probeMs=Math.round(probe-start)
    q('#bdQuestion h2').focus({preventScroll:true})
    let answer
    for(const b of dialog.querySelectorAll('[data-choice]'))b.onclick=()=>{
     answer=b.dataset.choice
     if(!a.first){a.first=answer;a.firstMs=Math.round(performance.now()-probe);ctx.save()}
     for(const btn of dialog.querySelectorAll('[data-choice]'))btn.setAttribute('aria-pressed',String(btn===b))
     q('#bdQuestion .primary').disabled=false
    }
    q('#bdQuestion form').onsubmit=ev=>{
     ev.preventDefault()
     if(!answer||closed)return
     a.answer=answer;a.confidence=ev.currentTarget.elements.confidence.valueAsNumber
     a.submitMs=Math.round(performance.now()-probe);finish(null)
    }
   }
   function animate(now){
    const t=Math.max(0,(now-start)/1000)
    // Keep every event on screen for two seconds even on a delayed animation frame.
    const ms=Math.round(t*1000)
    if(ms-a.exposures.at(-1)>=2000){
     if(a.exposures.length===s.frames.length)return response()
     a.exposures.push(ms)
    }
    const f=s.frames[a.exposures.length-1]
    paintScene(dialog,s,f,t)
    animation=requestAnimationFrame(animate)
   }
   stopTrial=()=>finish('leave')
   document.addEventListener('visibilitychange',hidden)
   dialog.oncancel=ev=>{ev.preventDefault();finish('cancel')}
   screen(`<h2 tabindex="-1">Observe the drive</h2><p>Watch the actions and the dashboard. When the scene pauses, choose who is controlling ${s.axis==='steer'?'steering':'speed'}. You may select Unsure.</p><button class="primary" id="bdBegin">Begin</button><button id="bdExit">End trial</button>`)
   q('#bdExit').onclick=()=>finish('cancel')
   q('#bdBegin').onclick=()=>{
    screen(`${cockpit()}<div id="bdQuestion" aria-live="polite"></div><button id="bdExit">End trial</button>`)
    q('#bdExit').onclick=()=>finish('cancel')
    start=performance.now();a.at=new Date().toISOString();a.exposures.push(0)
    data.attempts.push(a);save('start',a.id)
    animate(start)
   }
  }
 }
 update(true);log()
 return ()=>{cancelAnimationFrame(raf);stopTrial?.();q('#bdDialog')?.close()}
}
