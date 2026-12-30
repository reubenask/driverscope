import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compilePlan,auditPlan,recordAttempt,validatePlan,planCsv} from '../wet-plan.js';
import {blankStudy} from '../wet-example.js';
import {readTables,writeExcel,writeJSON} from '../wet-io.js';

const spec={seed:42,codes:['A','B','C','D','E','F','G','H'],events:[{seconds:8,label:'Cue'}],hypothesis:'Fictional effect',
  outcome:'Average speed after cue',unit:'km/h',inclusion:'Completed trials',missingness:'No imputation',contrasts:'Combined minus manual'};
const now='2026-01-01T10:00:00Z';

test('8 × 4 Williams allocation balances all 16 positions and 12 distinct directed predecessor pairs',()=>{
  const plan=compilePlan(spec),{position,pairs}=auditPlan(plan);
  assert.equal(plan.trials.length,32);
  assert.equal(new Set(plan.trials.map(t=>t.id)).size,32);
  for(const code of spec.codes){
    const rows=plan.trials.filter(t=>t.code===code);
    assert.deepEqual(rows.map(t=>t.mode).sort(),['combined','manual','pedal','steering']);
    assert.equal(new Set(rows.map(t=>[t.steering,t.pedals].join('/'))).size,4);
    assert.deepEqual(rows.filter(t=>t.mode==='pedal').map(t=>[t.steering,t.pedals]),[['human','machine']]);
  }
  assert.ok(position.flat().every(n=>n===2));
  pairs.forEach((row,i)=>row.forEach((n,j)=>assert.equal(n,i===j?0:2)));
  assert.deepEqual(compilePlan(spec),plan);
  assert.notDeepEqual(compilePlan({...spec,seed:99}).trials,plan.trials);
  const partial=auditPlan(compilePlan({...spec,codes:spec.codes.slice(0,7)}));
  assert.equal(partial.position.flat().includes(1),true);
});

test('missing, aborted, repeated and wrong-mode runs retain original schedule and distinguish unchecked from unobserved',()=>{
  const plan=compilePlan(spec),[a,b,c]=plan.trials,original=JSON.stringify(plan.trials);
  recordAttempt(plan,{trialId:a.id,status:'aborted',mode:'unknown',period:1},now);
  recordAttempt(plan,{trialId:a.id,status:'completed',mode:a.mode,period:2,observed:['Cue']},now);
  recordAttempt(plan,{trialId:b.id,status:'missing',mode:'unknown',period:null},now);
  recordAttempt(plan,{trialId:c.id,status:'completed',mode:b.mode,period:3,observed:[]},now);
  assert.equal(JSON.stringify(plan.trials),original);
  const {counts,rows}=auditPlan(plan);
  assert.deepEqual(counts,{completed:2,aborted:1,missing:1,unreported:29,repeated:1,orderMismatch:1,modeMismatch:1,unknownMode:1,eventMismatch:1});
  assert.equal(rows.length,33);
  assert.ok(rows[0].issues.includes('Events unchecked'));
  assert.ok(rows[3].issues.includes('Unseen events · Cue'));
  assert.equal(validatePlan(plan),plan);
  assert.match(planCsv(plan),/Order differs/);
  assert.match(planCsv(plan),/Unseen events/);
});

test('invalid plans and attempts are rejected, earlier studies without plans are accepted',()=>{
  assert.equal(validatePlan(undefined),undefined);
  for(const invalid of [{codes:['A','a']},{seed:-1},{seed:1.5},{codes:[]},{events:[]},{events:[{seconds:-1,label:'Test'}]},{inclusion:''},{missingness:''}])
    assert.throws(()=>compilePlan({...spec,...invalid}));
  const plan=compilePlan(spec);
  assert.throws(()=>recordAttempt(plan,{trialId:'Missing',status:'missing',mode:'unknown',period:null}));
  assert.throws(()=>recordAttempt(plan,{trialId:'A-1',status:'completed',mode:'manual',period:1,observed:['Other']}));
  assert.throws(()=>recordAttempt(plan,{trialId:'A-1',status:'unknown',mode:'manual',period:1}));
  assert.equal(plan.runs.length,0);
  plan.trials[0].period=5;
  assert.throws(()=>validatePlan(plan),/schedule/);
});

test('manifest and history survive study JSON and real Excel reopening',async()=>{
  const study={...blankStudy(),plan:compilePlan(spec)};
  recordAttempt(study.plan,{trialId:'A-1',status:'aborted',mode:'manual',period:1,note:'Fictional case'},now);
  for(const [ext,data] of [['xlsx',await writeExcel(study)],['json',writeJSON(study)]]){
    const loaded=await readTables(new File([data],'synthetic.'+ext));
    assert.deepEqual(validatePlan(loaded.study.plan),study.plan);
    assert.equal(auditPlan(loaded.study.plan).counts.aborted,1);
  }
});

if(process.argv.includes('--browser'))test('schedule creation and repeat logging work at desktop and mobile widths',async()=>{
  const {build}=await import('esbuild');
  const {readFileSync}=await import('node:fs');
  const {studioBrowser}=await import('./studio.mjs');
  const {outputFiles:[bundle]}=await build({entryPoints:['wet-plan.js'],bundle:true,write:false,target:'es2021',format:'iife',globalName:'fixture'});
  const browser=await studioBrowser();
  try{
    for(const width of [1440,375]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.setContent('<main id="bench"><div class="wd-root"><div class="wd-stage"></div></div></main>');
      for(const path of ['workbench.css','wet-design-lab.css','wet-plan-lab.css'])await page.addStyleTag({content:readFileSync(path,'utf8')});
      await page.addScriptTag({content:bundle.text});
      await page.evaluate(()=>{
        window.testState={study:{audit:[]},downloads:[],escape:v=>String(v),save(){},notice(msg,err){if(err)throw Error(msg)},
          download(name){this.downloads.push(name)}};
        window.fixture.mountPlan(document.querySelector('.wd-stage'),window.testState);
      });
      const click=sel=>page.locator(sel).click({timeout:1500});
      const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      assert.ok(await noOverflow());
      await click('#planForm .primary');
      assert.ok(await noOverflow());
      await click('#planJSON');await click('#planCSV');
      await page.selectOption('#planRun [name=status]','aborted');
      await page.fill('#planRun [name=period]','1');
      await click('#planRun .primary');
      await page.selectOption('#planRun [name=trialId]','S01-1');
      await page.fill('#planRun [name=period]','2');
      await click('#planRun [name=reviewed]');await click('#planRun [name=event]');
      await click('#planRun .primary');
      await page.selectOption('#planRun [name=status]','missing');
      await click('#planRun .primary');
      assert.match(await page.textContent('#planTotals'),/1 of 32.*1 missing.*1 aborted.*1 repeats/);
      assert.ok(await noOverflow());
      assert.equal(await page.locator('#planEdit').count(),0);
      assert.deepEqual(await page.evaluate(()=>window.testState.downloads),['protocol-manifest.json','protocol-audit.csv']);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
});

if(process.argv.includes('--integration'))test('built Analytical Workbench → Protocols → Study plan and order, local exports and study restore',async()=>{
  const {studioBrowser}=await import('./studio.mjs');
  const browser=await studioBrowser();
  try{
    for(const width of [1440,375]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const errors=[];
      page.setDefaultTimeout(4500);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('dialog',dialog=>dialog.accept());
      const click=selector=>page.locator(selector).click();
      const plan=async()=>{await click('[data-step="protocols"]');await click('#openPlan')};
      const download=async selector=>{
        const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
        const stream=await file.createReadStream();
        let data='';
        stream.setEncoding('utf8');
        for await(const part of stream)data+=part;
        return data;
      };
      const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      await page.goto(new URL('workbench.html',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href);
      await plan();
      assert.ok(await noOverflow());
      await click('#planForm .primary');
      assert.ok(await noOverflow());
      assert.equal(JSON.parse(await download('#planJSON')).trials.length,32);
      await page.selectOption('#planRun [name=status]','aborted');
      await page.fill('#planRun [name=period]','1');
      await click('#planRun .primary');
      await page.selectOption('#planRun [name=trialId]','S01-1');
      await page.fill('#planRun [name=period]','2');
      await click('#planRun [name=reviewed]');await click('#planRun [name=event]');
      await click('#planRun .primary');
      await page.selectOption('#planRun [name=status]','missing');
      await click('#planRun .primary');
      assert.match(await download('#planCSV'),/Order differs/);
      const data=await download('#saveStudy');
      assert.equal(validatePlan(JSON.parse(data).plan).runs.length,3);
      await page.reload();
      await page.locator('#files').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(data)});
      await page.waitForSelector('[data-step="sources"][aria-current]');
      await plan();
      assert.match(await page.textContent('#planTotals'),/1 of 32.*1 missing.*1 aborted.*1 repeats/);
      assert.ok(await noOverflow());
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
});

import {sequences,compileFactorial,auditFactorial} from '../wet-factorial.js';
function whatIf(n=8,k=4){
  const {codes,...base}=spec;
  return {...base,method:'williams',question:'Fictional test?',confirmed:true,
    carryover:'uncertain',fatigue:'low',trialSeconds:120,restSeconds:30,washoutSeconds:60,
    sessionSeconds:1200,stations:2,instruments:'Simulator',population:'Fictional',constraints:'One per station',
    participants:Array.from({length:n},(_,i)=>({code:'P'+(i+1),expertise:'Unspecified'})),
    factors:[{name:'Factor',role:'within',levels:Array.from({length:k},(_,i)=>'Level '+i)}]};
}
test('Williams orders from 2 through 12 balance period and all directed pairs with k or 2k sequences',()=>{
  for(let k=2;k<=12;k++){
    const expected=k%2?2*k:k;
    const plan=compileFactorial(whatIf(expected,k));
    const a=auditFactorial(plan);
    assert.equal(a.sequenceCount,expected);
    assert.equal(sequences(k,'williams').length,expected);
    assert.ok(a.position.flat().every(n=>n===expected/k));
    a.pairs.forEach((row,i)=>row.forEach((n,j)=>assert.equal(n,i===j?0:expected/k)));
  }
});
test('N=51 partial block flags imbalance, cyclic Latin balances periods only, simple and blocked methods repeat by seed',()=>{
  const plan=compileFactorial(whatIf(51)),a=auditFactorial(plan);
  assert.equal(plan.trials.length,204);
  assert.equal(a.groups[0].partial,true);
  assert.match(a.warnings.join(' '),/Incomplete sequence block/);
  assert.deepEqual([...new Set(a.position.flat())].sort(),[12,13]);
  assert.equal(a.pairs.flat().reduce((sum,n)=>sum+n,0),153);
  const latin=auditFactorial(compileFactorial({...whatIf(),method:'latin'}));
  assert.equal(latin.groups[0].periodBalanced,true);
  assert.equal(latin.groups[0].pairBalanced,false);
  for(const method of ['random','blocked']){
    const s={...whatIf(51),method};
    assert.deepEqual(compileFactorial(s),compileFactorial(s));
    assert.notDeepEqual(compileFactorial(s).trials,compileFactorial({...s,seed:123}).trials);
  }
});
test('mixed assignments keep expertise observed, preserve within-arm repetitions and show rest, washout and resource limits',()=>{
  const s=whatIf(24,3);
  s.factors.push({name:'Display',role:'between',levels:['A','B']});
  s.participants.forEach((p,i)=>p.expertise=i%2?'Novice':'Experienced');
  s.sessionSeconds=500;
  const plan=compileFactorial(s),audit=auditFactorial(plan);
  assert.equal(plan.design,'Mixed');
  assert.equal(audit.groups.length,4);
  assert.ok(audit.groups.every(g=>g.n===6&&g.periodBalanced&&g.pairBalanced));
  for(const person of s.participants){
    const t=plan.trials.filter(t=>t.code===person.code);
    assert.deepEqual(t.map(t=>t.startSeconds),[0,210,420]);
    assert.ok(t.every(t=>t.expertise===person.expertise));
    assert.equal(new Set(t.map(t=>t.within)).size,3);
    assert.equal(new Set(t.map(t=>t.between)).size,1);
  }
  assert.equal(audit.seconds,540);
  assert.equal(audit.stationSeconds,6480);
  const practice=compileFactorial({...s,familiarizationSeconds:45});
  assert.deepEqual(practice.trials.slice(0,3).map(t=>t.startSeconds),[45,255,465]);
  assert.equal(auditFactorial(practice).seconds,585);
  assert.equal(auditFactorial(practice).stationSeconds,7020);
  assert.match(audit.warnings.join(' '),/exceeds/);
  const split=structuredClone(s);
  split.factors[0].role='between';
  const single=compileFactorial(split);
  assert.equal(single.design,'Parallel');
  assert.equal(single.trials.length,24);
  assert.equal(auditFactorial(single).seconds,120);
  assert.throws(()=>compileFactorial({...s,factors:[{...s.factors[0],name:'Driver expertise'}]}));
});
test('confirmed factorial schedule exports to a study with as-run deviations and rejects tampering',async()=>{
  const settings=whatIf(51);
  const plan=compileFactorial(settings),first=plan.trials[0];
  assert.throws(()=>validatePlan(compileFactorial({...settings,confirmed:false})));
  recordAttempt(plan,{trialId:first.id,status:'aborted',period:1,mode:first.mode},now);
  recordAttempt(plan,{trialId:first.id,status:'completed',period:2,mode:plan.trials[1].mode,observed:['Cue']},now);
  assert.equal(auditPlan(plan).counts.repeated,1);
  assert.equal(auditPlan(plan).counts.modeMismatch,1);
  assert.match(planCsv(plan),/Condition differs/);
  const study={...blankStudy(),plan};
  const restored=await readTables(new File([await writeExcel(study)],'fixture.xlsx'));
  assert.deepEqual(validatePlan(restored.study.plan),plan);
  plan.trials[0].mode='bogus';
  assert.throws(()=>validatePlan(plan),/schedule/);
});
if(process.argv.includes('--integration'))test('built what-if planner → N=51, four modes and mixed roster, adopt and audit on desktop and phone',async()=>{
  const {studioBrowser}=await import('./studio.mjs');
  const browser=await studioBrowser();
  try{
    for(const width of [1440,375]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const errors=[];
      page.setDefaultTimeout(5000);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('dialog',dialog=>dialog.accept());
      const click=selector=>page.locator(selector).click();
      const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      await page.goto(new URL('workbench.html?step=plan',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href);
      await click('#planExplore');
      assert.ok(await noOverflow());
      assert.match(await page.textContent('#wpPreview'),/Mixed/);
      await click('#wpModes');
      await page.fill('#wpDesign [name=n]','51');
      await click('#wpDesign [type=submit]');
      assert.match(await page.textContent('#wpPreview'),/Incomplete sequence block/);
      assert.match(await page.textContent('#wpPreview'),/204/);
      await click('#wpWeather');
      await page.fill('#wpDesign [name=n]','24');
      await click('#wpDesign details:first-of-type summary');
      await page.fill('#wpDesign [name=roster]',Array.from({length:24},(_,i)=>'Y'+i+' | '+(i%2?'Expert':'Novice')).join('\n'));
      await click('#wpDesign [type=submit]');
      assert.match(await page.textContent('#wpPreview'),/Novice/);
      assert.ok(await noOverflow());
      assert.equal(await page.locator('#wpAdopt').isDisabled(),true);
      await click('#wpConfirm');await click('#wpAdopt');
      await page.selectOption('#planRun [name=status]','aborted');
      await page.fill('#planRun [name=period]','1');
      await click('#planRun .primary');
      assert.match(await page.textContent('#planTotals'),/0 of 72.*1 aborted/);
      const [file]=await Promise.all([page.waitForEvent('download'),click('#saveStudy')]);
      const input=await file.createReadStream();
      input.setEncoding('utf8');
      let raw='';for await(const chunk of input)raw+=chunk;
      const saved=validatePlan(JSON.parse(raw).plan);
      assert.equal(saved.spec.participants.length,24);
      assert.equal(saved.runs.length,1);
      assert.ok(await noOverflow());
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
});
