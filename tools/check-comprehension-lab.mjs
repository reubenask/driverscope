import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {assessmentOrder,policy,choices,questions,scenarios} from '../comprehension-study.js';

const url=new URL('../DriverScope.html?lab=comprehension',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/comprehension/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900},phone={width:390,height:844},small={width:320,height:690};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.setDefaultTimeout(15000);
const el=s=>page.locator(s),click=s=>el(s).click();
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const root='#comprehensionLab';
const fields=['ability','authority','action','response','confidence'];
const session=mode=>root+' [data-session="'+mode+'"]';
// The most confident response is entirely wrong. A perfect answer at 0%
// confidence verifies that confidence neither weights nor blocks the score.
const training=[['no','driver','both','monitor',0,4]];
const assessment=[
 ['yes','system','wheel','hold',100,0],
 ['yes','driver','both','defer',100,1],
 ['no','driver','both','hold',75,2],
 ['yes','system','neither','defer',25,3],
 ['no','driver','both','hold',75,4],
 ['yes','unsure','both','monitor',75,3]
];

async function capture(size,name,bottom=false){
 await page.setViewportSize(size);await paint();
 await el('#labBody').evaluate((body,bottom)=>body.scrollTop=bottom?body.scrollHeight:0,bottom);
 await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('#labStudio,#labBody,#comprehensionLab,#comprehensionLab :is(button,select,#feedback,.cqTable,.cqQuestions,.cqPolicy)');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.dataset.answer||n.className,r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' clipping');
}
async function noExport(){
 const button=el('#exportResponses');
 assert.ok(!await button.isVisible()||await button.isDisabled(),'Responses available before completion');
}
async function setup(mode,info,alerts){
 await click(session(mode));await noExport();
 assert.ok((await el('.cqPolicy').textContent()).includes(policy));
 if(mode==='training'){
  assert.ok(await el('#startTrial').isDisabled());
  await click('#cqExampleCodes');
  assert.ok(await el('#startTrial').isEnabled());
  await el('#cqRoster').fill('001 001');assert.ok(await el('#startTrial').isDisabled());
  await el('#cqRoster').fill('001, 01, 003, 004, 005, 006');
  await el('#cqParticipant').selectOption('001');
  await el('#cqSession').fill('S-A');await el('#cqCondition').fill('=NOW()');
  assert.ok(await el('#startTrial').isDisabled());
  await el('#cqCondition').fill('C01');assert.ok(await el('#startTrial').isEnabled());
 }
 assert.equal(await el('#trialIndex').isDisabled(),mode==='assessment');
 await el('#infoLevel').selectOption(info);
 await el('#showAlert').setChecked(alerts);
 assert.equal(await el('#exampleDetail').isVisible(),info==='detailed');
 assert.equal(await el('#exampleAlert').isVisible(),alerts);
 await capture(desktop,mode+'-setup');
 if(mode==='assessment')await capture(small,'phone-setup');
 await click('#startTrial');await paint();
}
async function respond(record,touch=false){
 assert.equal(await el('#feedback').isVisible(),false);
 assert.equal(await el(root+' [data-right]').count(),0);
 assert.equal(await el('#cqParticipant,#cqAttempt,#exportResponses,.cqPolicy').count(),0);
 assert.ok(!(await el(root).textContent()).includes('S-A'),'Session setup visible');
 assert.equal(await el('[data-choice=unsure]').count(),4);
 const colors=await el('#trialScene').evaluate(canvas=>{
  const ctx=canvas.getContext('2d');
  return new Set(ctx.getImageData(0,0,canvas.width,canvas.height).data).size;
 });
 assert.ok(colors>40,'Blank scenario frame');
 await noExport();
 const submit=el('#submitTrial');
 for(const [i,key] of fields.entries()){
  assert.ok(await submit.isDisabled(),'Submission enabled before '+key);
  const button=el(root+' [data-answer="'+key+'"][data-choice="'+record[i]+'"]');
  if(key==='ability'){
   const otherAnswer=record[i]==='yes'?'no':'yes';
   await click(root+' [data-answer="ability"][data-choice="'+otherAnswer+'"]');
  }
  if(touch)await button.tap();else await button.click();
  assert.equal(await button.getAttribute('aria-pressed'),'true');
 }
 assert.ok(await submit.isEnabled(),'Four answers plus confidence should enable submission');
 assert.equal(await el('#feedback').isVisible(),false);
 await noExport();
 if(touch)await submit.tap();else await submit.click();
 await paint();
}
async function feedback(score,accuracy,confidence){
 await el('#feedback').waitFor();
 const fields=await el('#feedback .cqScore b').allTextContents();
 assert.deepEqual(fields.slice(0,3),[score,accuracy,confidence]);
}

// Display and prompt fields may contain commas and escaped quote marks.
function cells(line){
 return line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s=>s.startsWith('"')?s.slice(1,-1).replaceAll('""','"'):s);
}
async function report(mode,records,info,alerts){
 const event=page.waitForEvent('download');await click('#exportResponses');
 const file=await event;
 assert.match(file.suggestedFilename(),/\.csv$/i);
 const csv=readFileSync(await file.path(),'utf8');
 const [head,...lines]=csv.trimEnd().split(/\r?\n/);
 const columns=cells(head);
 assert.equal(lines.length,records.length,mode+' history length');
 for(const [i,line] of lines.entries()){
  const values=cells(line),scenario=scenarios.find(s=>s.id===values[1]),answers=records[i];
  assert.equal(values.length,columns.length);
  const r=Object.fromEntries(columns.map((key,j)=>[key,values[j]]));
  assert.equal(r.mode,mode);assert.equal(r.scenario_id,scenario.id);
  assert.equal(r.participant_code,'001');assert.equal(r.session_code,'S-A');assert.equal(r.condition_code,'C01');
  assert.equal(r.trial_number,String(i+1));
  assert.equal(r.trial_id,r.attempt_id+'-'+(i+1));
  assert.equal(r.trial_status,'submitted');
  assert.ok(+r.first_answer_ms>=0&&+r.first_answer_ms<+r.submit_ms);
  assert.notEqual(r.ability_first_answer,r.ability_answer);
  assert.equal(r.submit_ms,r.response_ms);
  assert.equal(r.unsure,String(answers.filter(x=>x==='unsure').length));
  assert.equal(r.info,info);assert.equal(r.alerts_enabled,String(alerts));
  assert.equal(Boolean(r.detail),info==='detailed');
  assert.equal(Boolean(r.alert),alerts);
  assert.equal(r.exercise_policy,policy);
  assert.equal(r.authority_prompt,questions.authority);
  assert.equal(r.response_prompt,questions.response);
  assert.equal(r.response_label,choices.response[answers[3]]);
  for(const [j,key] of fields.slice(0,4).entries()){
   assert.equal(r[key+'_truth'],scenario.truth[key]);
   assert.equal(r[key+'_answer'],answers[j]);
   assert.equal(r[key+'_correct'],answers[j]==='unsure'?'':String(scenario.truth[key]===answers[j]));
  }
  assert.equal(r.confidence_pct,String(answers[4]));
  assert.equal(r.correct,String(answers[5]));
  assert.equal(+r.definite_answers,4-Number(r.unsure));
  assert.ok(Math.abs(+r.accuracy_pct-100*answers[5]/(4-Number(r.unsure)))<.051);
  assert.ok(Number.isFinite(+r.response_ms)&&+r.response_ms>0,'Missing response time');
 }
 return csv;
}

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] '+root).waitFor({timeout:90000});
 await setup('training','detailed',true);
 assert.ok(await el('#simAlert').isVisible());assert.ok(await el('#simDetail').isVisible());
 await capture(desktop,'training');
 await respond(training[0]);await feedback('4/4','100%','0.0%');
 await capture(desktop,'training-feedback');
 const practice=await report('training',training,'detailed',true);
 await click('#setupTrial');

 await setup('assessment','compact',false);
 assert.equal(scenarios.length,assessment.length);
 const order=assessmentOrder(1);
 const planned=order.map(s=>assessment[scenarios.indexOf(s)]);
 for(const [position,answers] of planned.entries()){
  const index=scenarios.indexOf(order[position]);
  assert.match(await el(root+' h1').innerText(),new RegExp('Scenario '+(position+1)+' of 6'));
  assert.equal(await el('.cqExample b').innerText(),order[position].display);
  assert.equal(await el('.cqPrompt p').innerText(),order[position].situation);
  assert.equal(await el('#simAlert,#simDetail').count(),0);
  assert.ok((await el(root+' h1').innerText()).includes(scenarios[index].title));
  assert.equal(await el('#simAlert').isVisible(),false);
  assert.equal(await el('#simDetail').isVisible(),false);
  if(index===0){
   await capture(phone,'phone-question');
   await capture(phone,'phone-answers',true);
  }
  if(index===1)await capture(desktop,'assessment');
  if(index===3){
   assert.ok(parseFloat(await el('#trialSpeed').innerText())>0);
   assert.equal(await el('[data-answer=action][data-choice=neither]').innerText(),'Neither control');
   await capture(desktop,'before-standstill');
  }
  if(index===4){
   assert.equal(await el('#trialSpeed').innerText(),'0.0 km/h');
   await capture(desktop,'at-standstill');
   await capture(small,'handover-phone',true);
  }
  await respond(answers,index===0||index===4);
 }
 assert.equal(await el('#feedback,#exportResponses,[data-right]').count(),0);
 await click('#setupTrial');await click('#cqReview');
 await feedback('13/24','57%','75.0%');
 assert.deepEqual(await el('.cqBreakdown b').allTextContents(),['3/6','2/6','10','1']);
 assert.equal(await el('[data-scenario=s04] [data-item=authority]').getAttribute('data-right'),'true');
 assert.equal(await el('[data-scenario=s04] [data-item=response]').getAttribute('data-right'),'false');
 assert.equal(await el('[data-scenario=s05] [data-item=response]').getAttribute('data-right'),'true');
 assert.match(await el('[data-scenario=s04]').innerText(),/monitors and may intervene/);
 assert.match(await el('[data-scenario=s05]').innerText(),/hold the brake/);
 await capture(desktop,'assessment-feedback');
 await capture(small,'small-feedback');await capture(phone,'phone-feedback',true);
 const scored=await report('assessment',planned,'compact',false);
 await click('#setupTrial');
 await click(session('training'));
 assert.ok(await report('training',training,'detailed',true)===practice,'Assessment altered training responses');
 await click(session('assessment'));
 assert.ok(await report('assessment',planned,'compact',false)===scored,'Training altered assessment responses');
 await click('#startTrial');await paint();
 await respond(assessment[0]);
 await click('[data-answer=authority][data-choice=unsure]');
 await click('#cancelTrial');await click('#setupTrial');
 assert.equal(await el('#cqAttempt option').count(),2);
 assert.match(await el('#cqAttempt option').first().innerText(),/Interrupted/);
 const event=page.waitForEvent('download');await click('#exportResponses');
 const partial=readFileSync(await (await event).path(),'utf8').trimEnd().split(/\r?\n/);
 assert.equal(partial.length,3);
 const partialHeader=cells(partial[0]),partialRow=cells(partial[2]);
 const last=Object.fromEntries(partialHeader.map((k,i)=>[k,partialRow[i]]));
 assert.equal(last.trial_status,'interrupted');assert.equal(last.stop_reason,'stopped');
 assert.equal(last.authority_answer,'unsure');assert.equal(last.correct,'');assert.equal(last.submit_ms,'');
 assert.ok(+last.interrupted_ms>=+last.first_answer_ms);
 await el('#cqAttempt').selectOption({index:1});
 assert.ok(await report('assessment',planned,'compact',false)===scored,'Partial session altered prior assessment');
 await el('#cqParticipant').selectOption('01');await noExport();
 await click('#startTrial');await paint();
 assert.ok((await el(root+' h1').innerText()).includes(assessmentOrder(2)[0].title));
 await click('#cancelTrial');await click('#setupTrial');
 await el('#cqParticipant').selectOption('001');
 await el('#cqSession').fill('S-B');await noExport();await el('#cqSession').fill('S-A');
 await el('#cqCondition').fill('C02');await noExport();await el('#cqCondition').fill('C01');
 await el('#cqAttempt').selectOption({index:1});
 assert.equal(await report('assessment',planned,'compact',false),scored);
 await click('#startTrial');await paint();
 for(const answers of planned)await respond(answers);
 await click('#setupTrial');assert.equal(await el('#cqAttempt option').count(),3);
 const repeated=await report('assessment',planned,'compact',false);
 assert.notEqual(repeated,scored);
 await el('#cqAttempt').selectOption({index:2});
 assert.equal(await report('assessment',planned,'compact',false),scored);
 await el('#labClose').tap();await el('#labStudio').waitFor({state:'hidden'});
 // The original viewer can still seek and play independently. Reopening
 // the lab must neither move the paused script nor mix stored answers.
 await page.setViewportSize(desktop);await paint();
 await el('#time').fill('9.5');await click('#play');
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>9.5);
 await click('#play');await el('#time').fill('13.6');await paint();
 await click('#toolsButton');await click('#group-interaction');await click('#tool-comprehension');await el(root).waitFor();
 await click(session('training'));await el('#trialIndex').selectOption('4');
 await click('#startTrial');await paint();
 assert.equal(await el('#trialSpeed').innerText(),'0.0 km/h');
 await click('#cancelTrial');await click('#setupTrial');
 await el('#cqAttempt').selectOption({index:1});
 assert.ok(await report('training',training,'detailed',true)===practice);
 await click('#labClose');await paint();
 assert.equal(await el('#time').inputValue(),'13.6');
 assert.ok(await el('#viewer').isVisible());
 assert.deepEqual(errors,[]);
 console.log('Comprehension lab passed. Training 4/4, assessment 13/24, isolated repeated and interrupted attempts, independent confidence, gated feedback, separate exports and mobile layouts.',dir);
}finally{await browser.close()}
