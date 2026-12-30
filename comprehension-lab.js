import {PerspectiveCamera} from 'three';
import {scenarios,choices,score,responsesCSV,questions,policy,fields,assessmentOrder,rosterCodes} from './comprehension-study.js';
import {validCode} from './research-codes.js';
import {sample} from './motion.js';
import {renderFeeds} from './lab-feeds.js';
import {icon} from './icons.js';

const labels={ability:'Capability',authority:'Command source',action:'Manual controls',response:'Driver response'};
const confidence=Object.fromEntries([0,25,50,75,100].map(v=>[v,v+'%']));
function buttons(field,text,options){
 return `<fieldset data-question="${field}"><legend>${text}</legend><div>${Object.entries(options).map(([id,label])=>
  `<button data-answer="${field}" data-choice="${id}" aria-pressed="false" disabled>${label}</button>`).join('')}</div></fieldset>`;
}
const codeInput=(label,id)=>`<label>${label}<input type="text" id="${id}" maxlength="32" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`;
export function mountComprehension(host,{memory,stage,download,params}){
 const prefs=memory.comprehension??={mode:'training',index:0,info:'compact',alerts:true,
  roster:'',participant:'',session:'',condition:'',records:[]};
 const scenarioIndex=scenarios.findIndex(s=>s.id===params.get('scenario'));
 if(scenarioIndex>=0){prefs.mode='training';prefs.index=scenarioIndex}
 const $=s=>host.querySelector(s);
 const training=()=>prefs.mode==='training';
 const exportButton=`<button id="exportResponses">${icon('save')} Responses CSV</button>`;
 let run=null,trial=null,started=null,dirty=false;
 const cam=new PerspectiveCamera(35,16/9,.015,8);
 cam.position.set(-.97,1.031,1.116);cam.lookAt(0,.865,.188);cam.updateMatrixWorld();
 host.innerHTML='<div id="comprehensionLab"></div>';
 const root=$('#comprehensionLab');
 function header(title,subtitle,tools=''){
  return `<div class="labIntro"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="labActions">${tools}</div></div>`;
 }
 function bindExport(rows){
  const button=$('#exportResponses');
  button.disabled=!rows.length;
  button.onclick=()=>{
   const r=rows[0];
   download(['DriverScope',r.mode,r.participant,r.session,r.condition,r.attempt].join('-')+'.csv',responsesCSV(rows));
  };
 }
 function setup(){
  run=null;trial=null;started=null;dirty=false;
  root.innerHTML=header('Driver comprehension','Facilitator setup · Use anonymous codes only. Prepare the session before handing over the display.')+`
  <div class="cqGrid">
   <div class="labCard cqSetup">
    <h2>Session type</h2>
    <div class="cqModes"><button data-session="training">Training</button><button data-session="assessment">Assessment</button></div>
    <p>${training()?'Practise a single scene with feedback after submission.':'Roster position sets the order of six scenes. Scores appear only in facilitator review.'}</p>
    <label>Scenario<select id="trialIndex" ${training()?'':'disabled'}>${training()?scenarios.map((s,i)=>`<option value="${i}">${i+1} · ${s.title}${i===5?' (ready)':''}</option>`).join(''):'<option>All six scenarios</option>'}</select></label>
    <label>System information<select id="infoLevel"><option value="compact">Compact</option><option value="detailed">Detailed</option></select></label>
    <label>Visual alert<input type="checkbox" id="showAlert"></label>
    <div class="cqExample"><span>Display preview</span><b>System status</b><div id="exampleDetail">Additional information</div><div id="exampleAlert">◆ &nbsp; Scenario alert</div></div>
    <details class="cqPolicy"><summary>Facilitator notes</summary><p>${policy}</p>
    <p>Reuse one ordered roster across files. Each block of six participants balances scene position and immediate predecessors. Incomplete blocks may be uneven. Training can influence later answers.</p>
    <p>First answers and submission are timed from the browser render command. Leaving, hiding or stopping a trial records an interruption. Only submitted responses are scored.</p></details>
   </div>
   <div class="labCard cqSetup">
    <div class="cqRow"><h2>Assignment</h2><button id="cqExampleCodes">Use demo codes</button></div>
    <label class="cqRoster">Participant roster<textarea id="cqRoster" rows="2" placeholder="P01, P02, P03, P04, P05, P06" spellcheck="false" autocapitalize="off"></textarea></label>
    <label>Participant<select id="cqParticipant"></select></label>
    ${codeInput('Session code','cqSession')}${codeInput('Condition code','cqCondition')}
    <p id="cqStatus" aria-live="polite"></p>
    <button class="primary" id="startTrial" disabled>${icon('play')} Start ${prefs.mode}</button>
   </div>
  </div>
  <div class="cqHistory"><label>Saved attempts <select id="cqAttempt"></select></label>
   <div class="labActions"><button id="cqReview">Review</button>${exportButton}<button id="clearTrials">Clear attempt</button></div></div>
  <p class="labNote">History is filtered by session type and all three codes. Responses stay in memory while this page is open. Export each attempt before refreshing or closing the page.</p>`;
  host.scrollTop=0;
  for(const b of root.querySelectorAll('[data-session]')){
   b.setAttribute('aria-pressed',b.dataset.session===prefs.mode);
   b.onclick=()=>{prefs.mode=b.dataset.session;setup()};
  }
  const info=$('#infoLevel'),alerts=$('#showAlert');
  info.value=prefs.info;alerts.checked=prefs.alerts;
  function preview(){
   prefs.info=info.value;prefs.alerts=alerts.checked;
   $('#exampleDetail').hidden=prefs.info!=='detailed';$('#exampleAlert').hidden=!prefs.alerts;
  }
  info.onchange=alerts.onchange=preview;preview();
  if(training()){
   $('#trialIndex').value=prefs.index;
   $('#trialIndex').onchange=e=>prefs.index=+e.target.value;
  }
  const roster=$('#cqRoster'),person=$('#cqParticipant'),session=$('#cqSession'),condition=$('#cqCondition');
  roster.value=prefs.roster;session.value=prefs.session;condition.value=prefs.condition;
  let codes=[],error='';
  function updateRoster(){
   prefs.roster=roster.value;
   codes=[];error='';
   try{codes=rosterCodes(roster.value)}catch(e){error=roster.value.trim()?e.message:'Paste the ordered roster or try the demo codes.'}
   person.replaceChildren(new Option('Choose participant',''),...codes.map(c=>new Option(c,c)));
   person.disabled=!codes.length;
   if(codes.includes(prefs.participant))person.value=prefs.participant;
   update();
  }
  function update(){
   prefs.session=session.value.trim();prefs.condition=condition.value.trim();prefs.participant=person.value;
   const position=codes.indexOf(prefs.participant)+1;
   const message=error||(!position?'Choose a participant.':![prefs.session,prefs.condition].every(validCode)?
    'Enter session and condition codes. Use letters and digits, with optional internal dashes or underscores.':'');
   const start=$('#startTrial');start.disabled=!!message;
   const rows=message?[]:prefs.records.filter(r=>r.mode===prefs.mode&&r.participant===prefs.participant&&r.session===prefs.session&&r.condition===prefs.condition);
   const attempts=[...new Set(rows.map(r=>r.attempt))];
   const priorPractice=!training()&&prefs.records.some(r=>r.participant===prefs.participant&&r.mode==='training');
   const status=training()?'Single practice scene.':`Order ${(position-1)%6+1} of 6 · Roster slot ${position}. ${codes.length%6?'Partial block.':''}`;
   $('#cqStatus').textContent=message||status+(priorPractice?' This code has prior training in this tab.':'')+(attempts.length?' Starting again adds a separate attempt.':'');
   start.onclick=()=>{
    if(message)return;
    const order=(training()?[scenarios[prefs.index]]:assessmentOrder(position)).map(s=>s.id);
    run={participant:prefs.participant,session:prefs.session,condition:prefs.condition,position,
      mode:prefs.mode,info:prefs.info,alerts:prefs.alerts,attempt:crypto.randomUUID().replaceAll('-',''),order};
    begin(1);
   };
   const select=$('#cqAttempt');
   select.replaceChildren(...attempts.map((id,i)=>{
    const entries=rows.filter(r=>r.attempt===id);
    const last=entries.at(-1);
    return new Option(`#${i+1} · ${last.status==='interrupted'?'Interrupted':'Complete'} · ${entries.length}/${last.order.length}`,id);
   }).reverse());
   if(!attempts.length)select.add(new Option('No attempts',''));
   select.disabled=!attempts.length;
   function selectAttempt(){
    const records=rows.filter(r=>r.attempt===select.value);
    const clear=$('#clearTrials'),review=$('#cqReview');
    bindExport(records);
    review.disabled=!records.some(r=>r.status==='submitted');
    review.onclick=()=>feedback(records);
    clear.disabled=!records.length;clear.textContent='Clear attempt';
    clear.onclick=()=>{
     clear.textContent='Confirm clear';
     clear.onclick=()=>{prefs.records=prefs.records.filter(r=>r.attempt!==select.value);update()};
    };
   }
   select.onchange=selectAttempt;selectAttempt();
  }
  roster.oninput=updateRoster;person.onchange=session.oninput=condition.oninput=update;
  $('#cqExampleCodes').onclick=()=>{
   roster.value='DEMO01, DEMO02, DEMO03, DEMO04, DEMO05, DEMO06';
   prefs.participant='DEMO01';session.value='S01';condition.value='DEMO';
   updateRoster();
  };
  updateRoster();
 }
 function begin(number){
  const scenario=scenarios.find(s=>s.id===run.order[number-1]);
  trial={...run,scenario,number,answers:{},first:{}};
  const state=sample(scenario.time);
  const n=training()?'Practice':`Scenario ${number} of ${run.order.length}`;
  root.innerHTML=header(n+' · '+scenario.title,'Use the display and the driving event. Choose Unsure when needed.',
   '<button id="cancelTrial">Stop session</button>')+`
   <div class="cqGrid">
    <div class="labCard cqScene"><canvas id="trialScene" width="640" height="360" aria-label="Scripted pose at ${scenario.time} seconds"></canvas>
    <div class="cqPrompt"><h2>At ${scenario.time.toFixed(2)} s <span id="trialSpeed">${state.speed.toFixed(1)} km/h</span></h2><p>${scenario.situation}</p></div>
    <div class="cqExample"><span>System status</span><b>${scenario.display}</b>
    ${prefs.info==='detailed'?`<div id="simDetail">${scenario.detail}</div>`:''}
    ${prefs.alerts?`<div id="simAlert">◆ &nbsp;${scenario.alert}</div>`:''}</div>
    </div>
    <div class="labCard cqQuestions">
     ${fields.map(field=>buttons(field,field==='ability'?scenario.task:questions[field],choices[field])).join('')}
     ${buttons('confidence','How confident are you in these answers?',confidence)}
     <button class="primary" id="submitTrial" disabled>${training()?'Check answers':number===run.order.length?'Finish assessment':'Submit &amp; continue'}</button>
    </div>
   </div><p class="labNote">Fictional display · Simulated driving scene</p>`;
  host.scrollTop=0;started=null;dirty=true;
  $('#cancelTrial').onclick=()=>interrupt('stopped');
  for(const b of root.querySelectorAll('[data-answer]'))b.onclick=()=>{
   if(started===null||document.hidden)return;
   const {answer,choice}=b.dataset;
   if(answer!=='confidence')trial.first[answer]??={choice,ms:elapsed()};
   trial.answers[answer]=answer==='confidence'?Number(choice):choice;
   for(const item of root.querySelectorAll('[data-answer='+answer+']'))item.setAttribute('aria-pressed',item===b);
   $('#submitTrial').disabled=Object.keys(trial.answers).length!==fields.length+1;
  };
  $('#submitTrial').onclick=()=>{
   if(started===null||document.hidden)return;
   score(scenario,trial.answers);record('submitted','');
   if(number<run.order.length)return begin(number+1);
   if(training())feedback(runRows());else handoff(false);
  };
 }
 const elapsed=()=>started===null?null:Math.max(0,Math.round(performance.now()-started));
 const runRows=()=>prefs.records.filter(r=>r.attempt===run.attempt);
 function record(status,reason){
  prefs.records.push({...trial,status,reason,ms:elapsed()});
  trial=null;started=null;dirty=false;
 }
 function interrupt(reason){
  if(!trial)return;
  record('interrupted',reason);
  if(reason!=='closed')handoff(true);
 }
 function handoff(stopped){
  root.innerHTML=`<div class="cqFinish labCard"><h1>${stopped?'Session stopped':'Assessment complete'}</h1>
   <p>Responses retained in this tab. Please return the device to the facilitator.</p>
   <button id="setupTrial">Facilitator setup</button></div>`;
  $('#setupTrial').onclick=setup;host.scrollTop=0;
 }
 function feedback(rows){
  const draft=rows.filter(r=>r.status==='submitted');
  const results=draft.map(r=>score(r.scenario,r.answers));
  const correct=results.reduce((n,s)=>n+s.correct,0),total=fields.length*draft.length;
  const hits=key=>results.filter(r=>r.fields[key]).length;
  const avg=key=>draft.reduce((n,r)=>n+(key==='ms'?r.ms:r.answers.confidence),0)/draft.length;
  const unsure=results.reduce((n,s)=>n+s.unsure,0);
  root.innerHTML=header(training()?'Training feedback':'Assessment results',
   `${draft.length===rows.length?'Complete':'Interrupted'} · Accuracy excludes Unsure. The export includes interrupted responses.`,
   exportButton+'<button class="primary" id="setupTrial">Back to setup</button>')+`
   <div id="feedback"><div class="labCard cqScore"><span>Correct / asked<b>${correct}/${total}</b></span><span>Accuracy · definite<b>${total>unsure?Math.round(100*correct/(total-unsure))+'%':'—'}</b></span><span>Mean confidence<b>${avg('confidence').toFixed(1)}%</b></span><span>Mean to submit<b>${(avg('ms')/1000).toFixed(2)} s</b></span></div>
    <div class="cqBreakdown"><span>Command source <b>${hits('authority')}/${draft.length}</b></span>
     <span>Driver response <b>${hits('response')}/${draft.length}</b></span>
     <span>Incorrect <b>${total-correct-unsure}</b></span><span>Unsure <b>${unsure}</b></span></div>
    ${draft.map(({scenario:s,answers:a,ms,first},i)=>`<div class="labCard cqResult" data-scenario="${s.id}">
     <h2>${s.title} · ${s.id} · ${results[i].correct}/${fields.length}</h2>
     <p>${s.task} · Confidence ${a.confidence}% · First answer ${(Math.min(...fields.map(k=>first[k].ms))/1000).toFixed(2)} s · Submitted ${(ms/1000).toFixed(2)} s</p>
     <div class="cqTable"><b>Item</b><b>Answer</b><b>Expected</b>
     ${fields.map(k=>`<span>${labels[k]}</span><span data-item="${k}" data-right="${results[i].fields[k]}">${a[k]==='unsure'?'?':results[i].fields[k]?'✓':'×'} ${choices[k][a[k]]}</span><b>${choices[k][s.truth[k]]}</b>`).join('')}</div>
     <p>${s.rule}</p></div>`).join('')}
   </div>`;
  bindExport(rows);$('#setupTrial').onclick=setup;host.scrollTop=0;
 }
 const visibility=()=>{if(document.hidden)interrupt('hidden')};
 document.addEventListener('visibilitychange',visibility);
 setup();
 return {close(){document.removeEventListener('visibilitychange',visibility);interrupt('closed')},invalidate(){dirty=true},tick(){
  if(!trial||!dirty)return;
  dirty=false;stage.seat.visible=stage.belt.visible=true;stage.camModel.setVisibility(0);
  const state=sample(trial.scenario.time),pose=stage.driver.pose(state);
  stage.pedals.setPose(state);
  renderFeeds(stage,pose,[cam],[$('#trialScene')]);
  if(started===null){
   started=performance.now();
   for(const button of root.querySelectorAll('[data-answer]'))button.disabled=false;
  }
 }};
}
