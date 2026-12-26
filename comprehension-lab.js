import {PerspectiveCamera} from 'three';
import {scenarios,choices,score,responsesCSV,questions,policy,fields} from './comprehension-study.js';
import {sample} from './motion.js';
import {renderFeeds} from './lab-feeds.js';
import {icon} from './icons.js';

const labels={ability:'Capability',authority:'Command source',action:'Manual controls',response:'Driver response'};
const confidence=Object.fromEntries([0,25,50,75,100].map(v=>[v,v+'%']));
function buttons(field,text,options){
 return `<fieldset data-question="${field}"><legend>${text}</legend><div>${Object.entries(options).map(([id,label])=>
  `<button data-answer="${field}" data-choice="${id}" aria-pressed="false">${label}</button>`).join('')}</div></fieldset>`;
}
export function mountComprehension(host,{memory,stage,download,params}){
 const prefs=memory.comprehension??={mode:'training',index:0,info:'compact',alerts:true,training:[],assessment:[]};
 const scenarioIndex=scenarios.findIndex(s=>s.id===params.get('scenario'));
 if(scenarioIndex>=0){prefs.mode='training';prefs.index=scenarioIndex}
 const $=s=>host.querySelector(s);
 const training=()=>prefs.mode==='training';
 const exportButton=`<button id="exportResponses">${icon('save')} Responses CSV</button>`;
 let draft=[],trial=null,started=null,dirty=false;
 const cam=new PerspectiveCamera(35,16/9,.015,8);
 cam.position.set(-.97,1.031,1.116);cam.lookAt(0,.865,.188);cam.updateMatrixWorld();
 host.innerHTML='<div id="comprehensionLab"></div>';
 const root=$('#comprehensionLab');
 function header(title,subtitle,tools=''){
  return `<div class="labIntro"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="labActions">${tools}</div></div>`;
 }
 function bindExport(){
  const b=$('#exportResponses');if(!b)return;
  b.disabled=!prefs[prefs.mode].length;
  b.onclick=()=>download('DriverScope-'+prefs.mode+'.csv',responsesCSV(prefs[prefs.mode]));
 }
 function setup(){
  trial=null;draft=[];started=null;dirty=false;
  root.innerHTML=header('Driver comprehension','Configure a fictional display and record the participant’s own answers.',exportButton)+`
  <div class="cqGrid">
   <div class="labCard cqSetup">
    <h2>Session type</h2>
    <div class="cqModes"><button data-session="training">Training</button><button data-session="assessment">Assessment</button></div>
    <p>${training()?'Practise a single scenario. Each answer includes an explanation after submission.':'Complete five scenarios in order. Feedback appears at the end. A completed run replaces the previous assessment.'}</p>
    <label>Scenario<select id="trialIndex" ${training()?'':'disabled'}>${training()?scenarios.map((s,i)=>`<option value="${i}">${i+1} · ${s.title}</option>`).join(''):'<option>All five scenarios</option>'}</select></label>
    <label>System information<select id="infoLevel"><option value="compact">Compact</option><option value="detailed">Detailed</option></select></label>
    <label>Visual alert<input type="checkbox" id="showAlert"></label>
    <button class="primary" id="startTrial">${icon('play')} Start ${prefs.mode}</button>
   </div>
   <div class="labCard cqGuide"><h2>What to look for</h2>
    <div class="cqExample"><span>Display preview</span><b>System status</b><div id="exampleDetail">Additional information</div><div id="exampleAlert">◆ &nbsp; Scenario alert</div></div>
    <div class="cqPolicy"><b>Rules for this exercise</b><p>${policy}</p></div>
    <p>Who sends a command and who monitors the drive are separate questions. Each prompt earns one point. Confidence and time are recorded separately.</p>
    <p>Timing includes reading and interruptions until submission. Leaving the lab discards unfinished trials.</p>
   </div>
  </div>
  <div class="cqHistory"><span>${prefs[prefs.mode].length} ${prefs.mode} responses in this tab</span>
  <button id="clearTrials" ${prefs[prefs.mode].length?'':'disabled'}>Clear ${prefs.mode}</button></div>
  <p class="labNote">This fictional exercise scores only the answers given here. No recording, names or sensor data. Closing this page clears the session.</p>`;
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
  $('#startTrial').onclick=begin;
  $('#clearTrials').onclick=e=>{
   e.currentTarget.textContent='Confirm clear';
   e.currentTarget.onclick=()=>{prefs[prefs.mode]=[];setup()};
  };
  bindExport();
 }
 function begin(){
  const scenario=scenarios[training()?prefs.index:draft.length];
  trial={scenario,mode:prefs.mode,info:prefs.info,alerts:prefs.alerts,answers:{}};
  const state=sample(scenario.time);
  const n=training()?'Practice':`Scenario ${draft.length+1} of ${scenarios.length}`;
  root.innerHTML=header(n+' · '+scenario.title,`${training()?'Training':'Assessment'} · ${prefs.info} display · alerts ${prefs.alerts?'on':'off'}`,
   '<button id="cancelTrial">Discard &amp; exit</button>')+`
   <div class="cqGrid">
    <div class="labCard cqScene"><canvas id="trialScene" width="640" height="360" aria-label="Scripted pose at ${scenario.time} seconds"></canvas>
    <div class="cqPrompt"><h2>At ${scenario.time.toFixed(2)} s <span id="trialSpeed">${state.speed.toFixed(1)} km/h</span></h2><p>${scenario.situation}</p></div>
    <div class="cqExample"><span>System status</span><b>${scenario.display}</b>
    <div id="simDetail" ${prefs.info==='detailed'?'':'hidden'}>${scenario.detail}</div>
    <div id="simAlert" ${prefs.alerts?'':'hidden'}>◆ &nbsp;${scenario.alert}</div></div>
    </div>
    <div class="labCard cqQuestions">
     ${fields.map(field=>buttons(field,field==='ability'?scenario.task:questions[field],choices[field])).join('')}
     ${buttons('confidence','How confident are you in these answers?',confidence)}
     <button class="primary" id="submitTrial" disabled>${training()?'Check answers':draft.length===scenarios.length-1?'Finish assessment':'Submit &amp; continue'}</button>
    </div>
   </div><p class="labNote">Use the fictional display to judge control. Hand and foot positions alone cannot establish command authority.</p>`;
  host.scrollTop=0;started=null;dirty=true;
  $('#cancelTrial').onclick=setup;
  for(const b of root.querySelectorAll('[data-answer]'))b.onclick=()=>{
   if(started===null)return;
   const {answer,choice}=b.dataset;
   trial.answers[answer]=answer==='confidence'?Number(choice):choice;
   for(const item of root.querySelectorAll('[data-answer='+answer+']'))item.setAttribute('aria-pressed',item===b);
   $('#submitTrial').disabled=Object.keys(trial.answers).length!==fields.length+1;
  };
  $('#submitTrial').onclick=()=>{
   trial.ms=Math.max(0,Math.round(performance.now()-started));
   score(scenario,trial.answers);draft.push(trial);trial=null;
   if(!training()&&draft.length<scenarios.length)return begin();
   if(training())prefs.training.push(...draft);else prefs.assessment=draft;
   feedback();
  };
 }
 function feedback(){
  const results=draft.map(r=>score(r.scenario,r.answers));
  const correct=results.reduce((n,s)=>n+s.correct,0),total=fields.length*draft.length;
  const hits=key=>results.filter(r=>r.fields[key]).length;
  const avg=key=>draft.reduce((n,r)=>n+(key==='ms'?r.ms:r.answers.confidence),0)/draft.length;
  root.innerHTML=header(training()?'Training feedback':'Assessment results','Answers and timing for this completed run.',exportButton+'<button class="primary" id="setupTrial">Back to setup</button>')+`
   <div id="feedback"><div class="labCard cqScore"><span>Correct<b>${correct}/${total}</b></span><span>Accuracy<b>${Math.round(100*correct/total)}%</b></span><span>Mean confidence<b>${avg('confidence').toFixed(1)}%</b></span><span>Mean time<b>${(avg('ms')/1000).toFixed(2)} s</b></span></div>
    ${training()?'':`<div class="cqBreakdown"><span>Command source <b>${hits('authority')}/${draft.length}</b></span>
     <span>Driver response <b>${hits('response')}/${draft.length}</b></span></div>`}
    ${draft.map(({scenario:s,answers:a,ms},i)=>`<div class="labCard cqResult" data-scenario="${s.id}">
     <h2>${s.title} · ${results[i].correct}/${fields.length}</h2>
     <p>${s.task} · Confidence ${a.confidence}% · ${(ms/1000).toFixed(2)} s</p>
     <div class="cqTable"><b>Item</b><b>Answer</b><b>Expected</b>
     ${fields.map(k=>`<span>${labels[k]}</span><span data-item="${k}" data-right="${results[i].fields[k]}">${results[i].fields[k]?'✓':'×'} ${choices[k][a[k]]}</span><b>${choices[k][s.truth[k]]}</b>`).join('')}</div>
     <p>${s.rule}</p></div>`).join('')}
   </div>`;
  bindExport();$('#setupTrial').onclick=setup;host.scrollTop=0;
 }
 setup();
 return {invalidate(){dirty=true},tick(){
  if(!trial||!dirty)return;
  dirty=false;stage.seat.visible=stage.belt.visible=true;stage.camModel.setVisibility(0);
  const state=sample(trial.scenario.time),pose=stage.driver.pose(state);
  stage.pedals.setPose(state);
  renderFeeds(stage,pose,[cam],[$('#trialScene')]);
  started??=performance.now();
 }};
}
