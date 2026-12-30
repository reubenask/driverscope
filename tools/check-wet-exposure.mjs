import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compilePlan,validatePlan,auditPlan,planCsv,exposureNote,recordAttempt} from '../wet-plan.js';
import {compileFactorial,factorialDashboard} from '../wet-factorial.js';
import {teachingExample,exposureSummary} from '../wet-exposure.js';
import {blankStudy} from '../wet-example.js';
import {readTables,writeExcel,writeJSON} from '../wet-io.js';

const settings={firstPrimary:'yes',teaching:'yes',repeatGoal:'learning',assessment:'randomized',assessmentSeed:197};
const spec={seed:42,codes:['A','B','C','D','E','F','G','H'],events:[{seconds:8,label:'Cue'}],hypothesis:'Fictional difference',
  outcome:'First choice',unit:'points',inclusion:'First presentation',missingness:'Keep missing',contrasts:'B minus A on first presentation'};
function factorial(n=8){
  const {codes,...base}=spec;
  return {...base,method:'williams',question:'Is the first choice different?',confirmed:true,
    carryover:'uncertain',fatigue:'low',trialSeconds:120,restSeconds:30,washoutSeconds:60,
    sessionSeconds:1200,stations:2,instruments:'Simulator',population:'Fictional',constraints:'One per station',
    participants:Array.from({length:n},(_,i)=>({code:'P'+(i+1),expertise:'Unspecified'})),
    factors:[{name:'Cue',role:'within',levels:['A','B']},{name:'Training',role:'between',levels:['One','Two']}]};
}
const firsts=plan=>plan.trials.filter(t=>t.plannedExposure==='first');
const early=plan=>firsts(plan).filter(t=>t.day0).map(t=>t.code).sort();
const orders=plan=>plan.trials.map(t=>[t.code,t.period,t.mode]);

test('one marked first assignment per person, separate later learning, mixed design and persisted groups',()=>{
  const plan=compileFactorial({...factorial(51),exposure:settings});
  assert.equal(validatePlan(plan),plan);
  assert.equal(firsts(plan).length,51);
  assert.equal(early(plan).length,25);
  for(const {code} of plan.spec.participants){
    const [a,b]=plan.trials.filter(t=>t.code===code);
    assert.deepEqual([a.plannedExposure,a.analysisRole,a.firstCondition],['first','primary-first',a.mode]);
    assert.deepEqual([b.plannedExposure,b.analysisRole,b.firstCondition],['later','learning',a.mode]);
    assert.equal(a.day0,b.day0);
    assert.equal(a.day30&&b.day30,true);
    assert.equal(a.between,b.between);
    assert.notEqual(a.within,b.within);
  }
  const html=factorialDashboard(plan,String);
  assert.equal(html.match(/class="wp-first"/g).length,51);
  for(const phrase of ['between people','mixed design','Day 0','Day 30','B − A = +10','B − A = 0','Later 2'])assert.ok(html.includes(phrase),phrase);
  const parallel=compileFactorial({...factorial(),factors:[factorial().factors[1]],exposure:settings});
  assert.equal(firsts(parallel).length,parallel.trials.length);
  assert.doesNotMatch(exposureNote(parallel),/later learning/);
});

test('early allocation has an independent seed and stable identity across changed order, seed and roster sorting',()=>{
  const data=factorial(24);
  const base=compileFactorial({...data,exposure:settings});
  assert.equal(early(base).length,12);
  assert.deepEqual(compileFactorial({...data,exposure:settings}),base);
  const changed=compileFactorial({...data,exposure:{...settings,assessmentSeed:199}});
  assert.deepEqual(orders(changed),orders(base));
  assert.notDeepEqual(early(changed),early(base));
  for(const edit of [{seed:73},{method:'random'},{participants:data.participants.slice().reverse()}]){
    const other=compileFactorial({...data,...edit,exposure:settings});
    assert.notDeepEqual(orders(other),orders(base));
    assert.deepEqual(early(other),early(base));
  }
  const single=compilePlan({...spec,codes:['S'],exposure:settings});
  assert.match(exposureSummary(single,String),/No early group/);
  const sparse=compilePlan({...spec,codes:['S1','S2'],exposure:settings});
  assert.match(exposureSummary(sparse,String),/Missing early or late-only group/);
  for(const assessment of ['none','late-only','all']){
    const plan=compilePlan({...spec,exposure:{...settings,assessment}});
    assert.ok(plan.trials.every(t=>t.day0===(assessment==='all') && t.day30===(assessment!=='none')));
    if(assessment==='all')assert.match(exposureNote(plan),/cannot be isolated/);
  }
});

test('AB 50 → 70 and BA 50 → 50 yield pooled +10, first-only 0 and a pre-analysis teaching warning',()=>{
  assert.deepEqual(teachingExample(),{ab:{A:50,B:70},ba:{B:50,A:50},pooled:10,first:0});
  assert.equal(exposureNote(undefined),'');
  const plan=compilePlan({...spec,exposure:settings});
  const note=exposureNote(plan);
  assert.ok(note.startsWith('Compare the first event between people'));
  assert.match(note,/Day 0 check can cue Day 30/);
  assert.match(note,/washout cannot undo learning/);
  assert.doesNotMatch(note,/[<>]/);
  const later=compilePlan({...spec,exposure:{...settings,firstPrimary:'no',teaching:'no',repeatGoal:'practice'}});
  assert.match(exposureNote(later),/practice/);
  assert.doesNotMatch(exposureNote(later),/Learning may persist/);
  assert.ok(later.trials.filter(t=>t.period>1).every(t=>t.analysisRole==='practice'));
});

test('a repeat after an abort is flagged, never promoted, and remains distinguishable in export',()=>{
  const plan=compilePlan({...spec,exposure:settings}),[t,u]=plan.trials;
  for(const status of ['aborted','completed'])recordAttempt(plan,{trialId:t.id,status,mode:t.mode,period:1,observed:['Cue']});
  recordAttempt(plan,{trialId:u.id,status:'completed',mode:u.mode,period:2,observed:['Cue']});
  const [a,b,c]=auditPlan(plan).rows;
  assert.ok([a,b].every(row=>row.issues.includes('Verify first exposure')));
  assert.ok(b.issues.includes('Repeat'));
  assert.equal(c.trial.plannedExposure,'later');
  assert.equal(firsts(plan).length,8);
  assert.match(planCsv(plan),/planned_day_0_check/);
  assert.match(planCsv(plan),/Verify first exposure/);
  assert.match(planCsv(plan),/primary-first/);
});

test('legacy schedules retain order and shape, reject malformed settings and forged assignments',()=>{
  for(const [fn,data] of [[compilePlan,spec],[compileFactorial,factorial()]]){
    const old=fn(data),plan=fn({...data,exposure:settings});
    assert.deepEqual(orders(old),orders(plan));
    assert.equal(validatePlan(old),old);
    assert.equal(Object.hasOwn(old.spec,'exposure'),false);
    assert.equal(Object.hasOwn(old.trials[0],'day0'),false);
    assert.doesNotMatch(planCsv(old),/planned_exposure/);
    assert.match(exposureNote(old),/does not specify/);
    for(const invalid of [{teaching:'maybe'},{firstPrimary:true},{repeatGoal:'fake'},{assessment:'unplanned'},
      {assessmentSeed:0},{assessmentSeed:1.5},{assessmentSeed:4294967296},{assessmentSeed:'123'},{other:true}]){
      assert.throws(()=>fn({...data,exposure:{...settings,...invalid}}),/first-exposure/);
    }
    for(const edit of [{firstCondition:'bad'},{day0:!plan.trials[0].day0},{day30:false},{analysisRole:'learning'},{plannedExposure:'later'}]){
      const bad=structuredClone(plan);
      Object.assign(bad.trials[0],edit);
      assert.throws(()=>validatePlan(bad),/schedule/);
    }
    delete plan.spec.exposure;
    assert.throws(()=>validatePlan(plan),/first-exposure/);
  }
});

test('Excel and JSON retain first-response controls, assessment allocation and audit',async()=>{
  const study={...blankStudy(),plan:compileFactorial({...factorial(),exposure:settings})};
  for(const [ext,data] of [['xlsx',await writeExcel(study)],['json',writeJSON(study)]]){
    const loaded=await readTables(new File([data],'synthetic.'+ext));
    assert.deepEqual(validatePlan(loaded.study.plan),study.plan);
    assert.equal(planCsv(loaded.study.plan),planCsv(study.plan));
  }
});

if(process.argv.includes('--integration'))test('built planner on phone and desktop → mark first trials, randomize, confirm and export',async()=>{
  const {studioBrowser}=await import('./studio.mjs');
  const browser=await studioBrowser();
  try{
    for(const width of [1440,375]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const errors=[];
      page.setDefaultTimeout(7500);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('dialog',dialog=>dialog.accept());
      const click=selector=>page.locator(selector).click();
      const noOverflow=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      const download=async selector=>{
        const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
        const stream=await file.createReadStream();
        stream.setEncoding('utf8');
        let data='';
        for await(const part of stream)data+=part;
        return data;
      };
      await page.goto(new URL('workbench.html?example=body&step=plan',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href);
      await click('#planExplore');
      assert.equal(await page.inputValue('#wpDesign [name=repeatGoal]'),'repeated-use');
      assert.ok(await page.locator('#wpDesign [name=assessmentSeed]').isHidden());
      for(const field of ['firstPrimary','teaching','repeatGoal','assessment'])
        await page.selectOption('#wpDesign [name='+field+']',settings[field]);
      assert.ok(await page.locator('#wpDesign [name=assessmentSeed]').isVisible());
      await click('#wpDesign [type=submit]');
      assert.equal(await page.locator('#wpPreview .wp-first').count(),12);
      assert.match(await page.textContent('#wpPreview'),/6 with check, 6 without/);
      assert.match(await page.textContent('#wpPreview'),/Day 0 check can cue Day 30/);
      await click('#wpPreview .wp-exposure-summary summary');
      assert.ok(await page.getByText('Synthetic scores',{exact:false}).isVisible());
      await page.locator('#wpPreview .wp-exposure-summary').screenshot({path:'tools/.checks/workbench/exposure-'+width+'.png'});
      assert.ok(await noOverflow());
      await click('#wpConfirm');await click('#wpAdopt');
      const saved=validatePlan(JSON.parse(await download('#planJSON')));
      assert.deepEqual(saved.spec.exposure,settings);
      assert.equal(early(saved).length,6);
      assert.match(await download('#planCSV'),/planned_exposure/);
      assert.ok(await noOverflow());
      await click('#planEdit');
      assert.equal(await page.inputValue('#wpDesign [name=teaching]'),'yes');
      assert.equal(await page.inputValue('#wpDesign [name=assessment]'),'randomized');
      for(const step of ['analyze','compare']){
        await click('[data-step="'+step+'"]');
        assert.equal(await page.textContent('#exposureWarning p'),exposureNote(saved));
        assert.ok(await page.locator('#exposureWarning').isVisible());
        assert.ok(await noOverflow());
      }
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
});
