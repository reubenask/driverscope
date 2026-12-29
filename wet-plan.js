import {csv} from './wet-report.js';
import {assignExposure,exposureFields,bindExposureFields,readExposure,exposureSummary,probeHeaders,probes,exposureColumns,exposureRow} from './wet-exposure.js';
export {exposureNote} from './wet-exposure.js';
import {factorialSchema,checkFactorial,auditFactorial,mountFactorial,factorialDashboard} from './wet-factorial.js';

const schema='driverscope.plan/1';
const modes=['manual','steering','pedal','combined'];
const names={manual:'Manual',steering:'Steering only',pedal:'Pedal only',combined:'Combined',unknown:'Unknown'};
const factors={manual:['human','human'],steering:['machine','human'],pedal:['human','machine'],combined:['machine','machine']};
const statuses=['completed','aborted','missing'];
const required=['hypothesis','outcome','unit','inclusion','missingness','contrasts'];
const check=(condition,message)=>{if(!condition)throw Error(message)};
const text=value=>typeof value==='string' && value.trim() && value.length<=2000;
const epoch=()=>new Date().toISOString();
const validCount=(n,max)=>Number.isInteger(n) && n>0 && n<=max;

// Even-order Williams design. Relabel treatments once. Shuffle the four
// cyclic rows independently within each complete block of participants.
export function compilePlan(spec){
  check(spec && required.every(key=>text(spec[key])),'Complete the hypothesis, outcome, unit, exclusions and contrasts.');
  check(validCount(spec.seed,4294967295),'Use a whole seed from 1 to 4294967295.');
  const codes=spec.codes;
  check(Array.isArray(codes) && validCount(codes.length,256) && codes.every(c=>typeof c==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(c)),
    'Use 1–256 coded participants with short letters, numbers, underscores or hyphens.');
  check(new Set(codes.map(c=>c.toUpperCase())).size===codes.length,'Participant codes must be unique.');
  check(Array.isArray(spec.events) && validCount(spec.events.length,20) &&
    spec.events.every(e=>e && text(e.label) && e.label.length<=80 && Number.isFinite(e.seconds) && e.seconds>=0),
    'Enter up to 20 expected events with a nonnegative trial time in seconds.');
  check(new Set(spec.events.map(e=>e.label)).size===spec.events.length,'Use a unique label for each planned event.');
  let state=spec.seed;
  function shuffled(items){
    const copy=items.slice();
    for(let i=copy.length-1;i>0;i--){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const j=Math.floor((i+1)*state/4294967296);
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  const assignment=shuffled(modes),trials=[];
  let block;
  codes.forEach((code,i)=>{
    if(i%4===0)block=shuffled([0,1,2,3]);
    [0,1,3,2].forEach((base,j)=>{
      const mode=assignment[(base+block[i%4])%4], [steering,pedals]=factors[mode];
      trials.push({id:code+'-'+(j+1),code,period:j+1,mode,steering,pedals});
    });
  });
  const clean={seed:spec.seed,codes:[...codes],events:spec.events.map(({label,seconds})=>({label,seconds}))};
  for(const key of required) clean[key]=spec[key].trim();
  return assignExposure({schema,design:'Williams 4 · two axes within participant',spec:clean,trials,runs:[]},spec.exposure);
}

const trialModes=plan=>plan.schema===factorialSchema?plan.conditions.map(c=>c.id):modes;
function checkRun(run,ids,events,choices){
  check(run && ids.has(run.trialId) && statuses.includes(run.status),'Choose a planned trial and its status.');
  check(run.status==='missing'?run.period===null && run.mode==='unknown':
      validCount(run.period,10000) && [...choices,'unknown'].includes(run.mode),'Check actual order and condition.');
  check(typeof run.note==='string' && run.note.length<=1000 && typeof run.at==='string' && Number.isFinite(Date.parse(run.at)),'Check recording time or notes.');
  check(run.observed===null || (run.status!=='missing' && Array.isArray(run.observed) &&
      new Set(run.observed).size===run.observed.length && run.observed.every(label=>events.has(label))),'Check observed event labels.');
}
export function validatePlan(plan){
  if(plan===undefined)return;
  check(plan && [schema,factorialSchema].includes(plan.schema),'Unsupported protocol plan.');
  if(plan.schema===factorialSchema)checkFactorial(plan);
  else{
    const rebuilt=compilePlan(plan.spec);
    check(plan.design===rebuilt.design && Array.isArray(plan.trials) && plan.trials.length===rebuilt.trials.length &&
      rebuilt.trials.every((trial,i)=>Object.keys(trial).every(k=>plan.trials[i]?.[k]===trial[k])),'Trial schedule does not match the seed and participant order.');
  }
  if(plan.spec.exposure===undefined)check(!plan.trials.some(t=>
    ['plannedExposure','analysisRole','firstCondition','day0','day30'].some(k=>Object.hasOwn(t,k))),
    'Trial assignments lack first-exposure settings.');
  check(Array.isArray(plan.runs) && plan.runs.length<=10000,'Invalid as-run log.');
  const ids=new Set(plan.trials.map(t=>t.id)),events=new Set(plan.spec.events.map(e=>e.label)),choices=trialModes(plan);
  for(const run of plan.runs)checkRun(run,ids,events,choices);
  return plan;
}

export function recordAttempt(plan,data,at=epoch()){
  const run={trialId:data.trialId,status:data.status,period:data.period,mode:data.mode,
    observed:data.observed??null,note:data.note??'',at};
  checkRun(run,new Set(plan.trials.map(t=>t.id)),new Set(plan.spec.events.map(e=>e.label)),trialModes(plan));
  check(plan.runs.length<10000,'This log has reached 10,000 attempts.');
  plan.runs.push(run);
  return run;
}

export function auditPlan(plan){
  const position=modes.map(()=>modes.map(()=>0)),pairs=modes.map(()=>modes.map(()=>0));
  const attempts=new Map(plan.trials.map(t=>[t.id,[]]));
  const counts={completed:0,aborted:0,missing:0,unreported:0,repeated:0,orderMismatch:0,modeMismatch:0,unknownMode:0,eventMismatch:0};
  for(const run of plan.runs)attempts.get(run.trialId).push(run);
  const rows=[];
  plan.trials.forEach((trial,i)=>{
    if(plan.schema===schema){
      const col=modes.indexOf(trial.mode);
      position[trial.period-1][col]++;
      if(trial.period>1)pairs[modes.indexOf(plan.trials[i-1].mode)][col]++;
    }
    const list=attempts.get(trial.id);
    if(!list.length){counts.unreported++;rows.push({trial,run:null,attempt:null,issues:['Unreported']});return}
    const completed=list.some(r=>r.status==='completed');
    if(completed)counts.completed++;
    let actual=0;
    for(const [j,run] of list.entries()){
      const issues=[];
      if(run.status==='missing'){counts.missing++;issues.push('Missing')}
      else{
        if(actual++>0){counts.repeated++;issues.push('Repeat')}
        if(run.status==='aborted'){counts.aborted++;issues.push('Aborted')}
        if(run.period!==trial.period){counts.orderMismatch++;issues.push('Order differs')}
        if(run.mode==='unknown'){counts.unknownMode++;issues.push('Mode unknown')}
        else if(run.mode!==trial.mode){counts.modeMismatch++;issues.push(plan.schema===schema?'Mode differs':'Condition differs')}
        if(run.observed===null)issues.push('Events unchecked');
        else if(run.observed.length<plan.spec.events.length){
          counts.eventMismatch++;
          issues.push('Unseen events · '+plan.spec.events.filter(e=>!run.observed.includes(e.label)).map(e=>e.label).join(', '));
        }
      }
      if(trial.plannedExposure==='first' && (run.status!=='completed' || j>0 || run.period!==1 || run.mode!==trial.mode))
        issues.push('Verify first exposure');
      rows.push({trial,run,attempt:j+1,issues});
    }
  });
  return {...(plan.schema===schema?{position,pairs}:auditFactorial(plan)),counts,rows};
}

export function planCsv(plan){
  const events=plan.spec.events.map(e=>e.seconds+' s · '+e.label).join(' | ');
  const advanced=plan.schema===factorialSchema;
  const labels=new Map(plan.conditions?.map(c=>[c.id,c.label]));
  const exposure=plan.spec.exposure;
  const extra=advanced?['expertise','planned_condition','trial_start_s','trial_end_s','reported_condition']:[];
  return csv([['trial_id','participant_code','planned_period','planned_mode','planned_steering','planned_pedals','expected_events',
    'log_entry','recorded_at','status','actual_period','reported_mode','observed_events','review_flags','notes',...extra,
    ...(exposure?exposureColumns:[])],
    ...auditPlan(plan).rows.map(({trial:t,run:r,attempt,issues})=>[t.id,t.code,t.period,t.mode,t.steering,t.pedals,events,attempt,
      r?.at,r?.status??'unreported',r?.period,r?.mode,r?.observed?.join(' | ')??'Unreviewed',issues.join(' | '),r?.note,
      ...(advanced?[t.expertise,labels.get(t.mode),t.startSeconds,t.endSeconds,labels.get(r?.mode)]:[]),
      ...(exposure?exposureRow(exposure,t):[])])]);
}

const demo={
  codes:['S01','S02','S03','S04','S05','S06','S07','S08'],seed:42,
  hypothesis:'Mean speed in the 2 s after a cue differs with pedal assistance.',
  outcome:'Mean speed over [cue, cue + 2 s) per trial',unit:'km/h',
  inclusion:'Include completed trials with an independently logged cue.',
  missingness:'Require 90% valid speed coverage. Report excluded trials and retain the first eligible attempt.',
  contrasts:'Within participant, compare the mean of pedal only and combined with the mean of manual and steering only.',
  events:[{seconds:8,label:'Cue'}]
};

export function mountPlan(host,ctx){
  const q=selector=>host.querySelector(selector),e=ctx.escape;
  function explore(spec){
    mountFactorial(host,ctx,spec,show,plan=>{
      validatePlan(plan);
      ctx.study.audit.push({at:epoch(),action:'confirm experimental plan',before:ctx.study.plan??null,after:plan.spec});
      ctx.study.plan=plan;ctx.save();show();
    });
  }
  const options=values=>values.map(([k,label])=>'<option value="'+e(k)+'">'+e(label)+'</option>').join('');
  const table=(headers,rows,firstColumn=-1)=>'<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((v,i)=>(i===firstColumn?'<td class="wp-first">':'<td>')+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  function draft(spec=demo){
    const existed=!!ctx.study.plan;
    const field=(label,key)=>'<label class="wp-wide">'+label+'<textarea name="'+key+'" rows="2" required maxlength="2000">'+e(spec[key])+'</textarea></label>';
    host.innerHTML='<div class="panel line"><div><h2>Explore design options</h2><p>Compare factors, order, timing and resources before committing.</p></div><button id="planExplore" class="primary">Open what-if planner →</button></div>'+
      '<section class="panel wp"><div class="line"><h2>Four-mode crossover</h2><span class="badge">Within participant · 2 × 2</span></div>'+
      '<p class="hint">Each person receives all four combinations of steering and pedal authority. '+(existed?'Editing replaces the unrun draft.':'The prefilled example is fictional. Replace it with your design.')+'</p>'+
      '<form id="planForm">'+field('Hypothesis','hypothesis')+field('Primary outcome and analysis interval','outcome')+
      '<label>Outcome unit<input required name="unit" maxlength="64" value="'+e(spec.unit)+'"></label>'+
      '<label>Allocation seed<input required type="number" step="1" min="1" max="4294967295" name="seed" value="'+spec.seed+'"></label>'+
      '<label class="wp-wide">Participant codes · no names<input name="codes" required value="'+e(spec.codes.join(', '))+'"></label>'+
      '<label class="wp-wide">Expected events · one per line, seconds | label<textarea required name="events" rows="2">'+e(spec.events.map(v=>v.seconds+' | '+v.label).join('\n'))+'</textarea></label>'+
      exposureFields(spec.exposure)+field('Eligibility rules','inclusion')+field('Missing data and repeat policy','missingness')+field('Planned contrasts','contrasts')+
      '<div class="actions wp-wide"><button class="primary">Compile schedule</button>'+(existed?'<button type="button" class="wp-cancel">Cancel</button>':'')+'</div></form>'+
      '<small>A multiple of four participants balances the planned order. It does not determine the sample size required for your question.</small></section>';
    q('#planExplore').onclick=()=>explore();
    if(existed)q('.wp-cancel').onclick=show;
    bindExposureFields(q('#planForm'));
    q('#planForm').onsubmit=event=>{
      event.preventDefault();
      try{
        const fields=new FormData(event.currentTarget),data=Object.fromEntries(fields);
        data.exposure=readExposure(fields);
        data.seed=Number(data.seed);data.codes=data.codes.trim().split(/[\s,]+/);
        data.events=data.events.trim().split(/\r?\n/).map(line=>{
          const [time,...rest]=line.split('|');
          return {seconds:time.trim()?Number(time):NaN,label:rest.join('|').trim()};
        });
        const plan=compilePlan(data);
        ctx.study.audit.push({at:epoch(),action:'compile plan',before:ctx.study.plan??null,after:plan.spec});
        ctx.study.plan=plan;ctx.save();show();
      }catch(err){ctx.notice(err.message,true)}
    };
  }
  function show(){
    const plan=ctx.study.plan;
    if(!plan){draft();return}
    const {spec,trials,runs}=plan;
    const advanced=plan.schema===factorialSchema;
    const labels=advanced?Object.fromEntries([['unknown','Unknown'],...plan.conditions.map(c=>[c.id,c.id+' · '+c.label])]):names;
    const {position,pairs,counts:c,rows}=auditPlan(plan);
    const sequence=advanced?null:spec.codes.map((code,i)=>[code,...trials.slice(i*4,i*4+4).map(t=>names[t.mode]),...probes(trials[i*4])]);
    const n=advanced?spec.participants.length:spec.codes.length;
    const tested=rows.filter(r=>r.run);
    host.innerHTML='<section class="panel wp"><div class="line"><h2>Planned schedule</h2><span class="badge">Seed '+spec.seed+'</span></div>'+
      '<p>'+e(spec.hypothesis)+'</p><div class="actions"><button id="planJSON">Manifest JSON</button><button id="planCSV">Schedule and audit CSV</button>'+
      (!runs.length?'<button id="planEdit">Edit plan</button>':'')+'</div>'+
      (advanced?factorialDashboard(plan,e):
      '<small>'+n+' participants · '+trials.length+' trials · '+(n%4?'Incomplete block. Order balance is partial.':'Balanced position and preceding condition.')+'</small>'+
      exposureSummary(plan,e)+'<div class="wp-scroll">'+table(['Code','First','Later 2','Later 3','Later 4',...probeHeaders(plan)],sequence,1)+'</div>')+
      '<details><summary>Outcome and inclusion rules</summary>'+[['Outcome',spec.outcome+' · '+spec.unit],['Eligibility',spec.inclusion],['Missing data',spec.missingness],['Contrasts',spec.contrasts],['Expected events',spec.events.map(v=>v.seconds+' s · '+v.label).join(', ')]].map(([label,v])=>'<p><b>'+label+'</b> '+e(v)+'</p>').join('')+'</details>'+
      (advanced?'':'<details><summary>Verify allocation counts</summary><p>Rows show trial position, then preceding mode. Columns show the assigned mode.</p>'+
      table(['Position',...modes.map(m=>names[m])],position.map((r,i)=>[i+1,...r]))+
      table(['Preceding mode',...modes.map(m=>names[m])],pairs.map((r,i)=>[names[modes[i]],...r]))+'</details>')+
      '<small>The manifest is local. Register your final plan separately before collecting data. Recording a run locks the schedule in this view.</small></section>'+
      '<section class="panel wp"><h2>As-run audit</h2><p class="hint">Report what occurred using the trial ID. New entries append to the history. Repeat attempts remain separate.</p>'+
      '<form id="planRun"><label>Planned trial<select name="trialId">'+options(trials.map(t=>[t.id,t.id+' · '+labels[t.mode]]))+'</select></label>'+
      '<label>Status<select name="status">'+options([['completed','Completed'],['aborted','Aborted'],['missing','Missing']])+'</select></label>'+
      '<label>Actual order<input type="number" min="1" max="10000" required name="period"></label>'+
      '<label>Reported '+(advanced?'condition':'mode')+'<select name="mode">'+options(['unknown',...trialModes(plan)].map(m=>[m,labels[m]]))+'</select></label>'+
      '<label class="wp-wide">Deviation notes<input name="note" maxlength="1000"></label>'+
      '<div class="wp-wide"><label class="wp-check"><input type="checkbox" name="reviewed">Event log reviewed</label><div id="observations" hidden>'+
      spec.events.map((v,i)=>'<label class="wp-check"><input type="checkbox" name="event" value="'+i+'">Observed · '+e(v.label)+'</label>').join('')+
      '</div></div><div class="actions wp-wide"><button class="primary">Record attempt</button></div></form>'+
      '<p id="planTotals" role="status">'+c.completed+' of '+trials.length+' trials completed · '+c.unreported+' unreported · '+c.missing+' missing · '+c.aborted+' aborted · '+c.repeated+' repeats</p>'+
      (tested.length?table(['Trial','Planned','As run','Review'],tested.slice(-30).map(({trial,run,issues})=>[trial.id,labels[trial.mode],
        run.status+(run.period?' · '+run.period+' · '+labels[run.mode]:''),issues.join(' · ')||'Matched'])):'')+
      '<small>Completion counts unique trial IDs. Missing and aborted counts refer to entries. The table shows up to 30 entries in trial order. Export the full history for review.</small></section>';
    if(!runs.length)q('#planEdit').onclick=()=>advanced?explore(spec):draft(spec);
    q('#planJSON').onclick=()=>ctx.download('protocol-manifest.json',JSON.stringify(plan,null,2),'application/json');
    q('#planCSV').onclick=()=>ctx.download('protocol-audit.csv',planCsv(plan),'text/csv');
    const form=q('#planRun'),f=form.elements;
    f.trialId.value=rows.find(r=>!r.run)?.trial.id??trials.at(-1).id;
    function toggle(){
      const missing=f.status.value==='missing';
      f.period.disabled=f.mode.disabled=f.reviewed.disabled=missing;
      q('#observations').hidden=missing || !f.reviewed.checked;
    }
    f.status.onchange=f.reviewed.onchange=toggle;
    form.onsubmit=event=>{
      event.preventDefault();
      try{
        const data=new FormData(form),missing=f.status.value==='missing';
        const run=recordAttempt(plan,{trialId:f.trialId.value,status:f.status.value,period:missing?null:f.period.valueAsNumber,
          mode:missing?'unknown':f.mode.value,note:f.note.value.trim(),observed:missing||!f.reviewed.checked?null:data.getAll('event').map(i=>spec.events[+i].label)});
        ctx.study.audit.push({at:run.at,action:'record plan attempt',after:{...run}});
        ctx.save();show();ctx.notice('Attempt recorded. The original schedule is unchanged.');
      }catch(err){ctx.notice(err.message,true)}
    };
  }
  show();
}
