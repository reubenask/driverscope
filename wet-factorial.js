import {storyboard} from './wet-storyboard.js';
import {assignExposure,exposureFields,bindExposureFields,readExposure,exposureSummary,probeHeaders,probes} from './wet-exposure.js';
export const factorialSchema='driverscope.factorial/1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg)};
const text=(v,n=2000)=>typeof v==='string' && v.trim() && v.length<=n;
const integer=(v,max)=>Number.isInteger(v) && v>0 && v<=max;
const distinct=list=>new Set(list.map(s=>s.trim().toLowerCase())).size===list.length;
const risk=['low','uncertain','high'];
const methodNames={williams:'Williams',latin:'Cyclic Latin',random:'Simple random',blocked:'Blocked random'};
const label=row=>row.join(' · ') || 'All';
const duration=(s,k)=>(s.familiarizationSeconds??0)+s.trialSeconds*k+(s.restSeconds+s.washoutSeconds)*(k-1);
const time=seconds=>Number((seconds/60).toFixed(2))+' min';

export function sequences(k,method){
  ensure(integer(k,12),'Use one to twelve repeated conditions.');
  if(k===1)return [[0]];
  if(!['latin','williams'].includes(method))return [];
  // A cyclic Latin order balances positions. Williams alternates the
  // low and high offsets. For odd order include the reversed sequences.
  const offsets=Array.from({length:k},(_,i)=>method==='latin'||i===0?i:i%2?(i+1)/2:k-i/2);
  const rows=offsets.map((_,i)=>offsets.map(v=>(v+i)%k));
  return method==='williams'&&k%2?[...rows,...rows.map(row=>row.slice().reverse())]:rows;
}
function validateSpec(spec){
  ensure(spec && integer(spec.seed,4294967295) && Object.hasOwn(methodNames,spec.method),'Choose an allocation method and a positive integer seed.');
  for(const field of ['question','hypothesis','outcome','unit','instruments','population','constraints','inclusion','missingness','contrasts']){
    ensure(text(spec[field]),'Complete the study details, including '+field+'.');
  }
  ensure(typeof spec.confirmed==='boolean' && risk.includes(spec.carryover) && risk.includes(spec.fatigue),'Check hypothesis and risk settings.');
  ensure(Array.isArray(spec.participants) && integer(spec.participants.length,256) &&
    spec.participants.every(p=>p && typeof p.code==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(p.code) && text(p.expertise,60)) &&
    distinct(spec.participants.map(p=>p.code)),'Use 1–256 unique participant codes and an observed expertise label, or Unspecified.');
  ensure(Array.isArray(spec.factors) && integer(spec.factors.length,4) && spec.factors.every(f=>
    f && text(f.name,50) && !/expertise|experience level/i.test(f.name) && ['within','between'].includes(f.role) &&
    Array.isArray(f.levels) && f.levels.length>=2 && f.levels.length<=12 &&
    f.levels.every(v=>text(v,60)) && distinct(f.levels)) && distinct(spec.factors.map(f=>f.name)),
    'Use 1–4 named factors, each with 2–12 distinct levels. Enter driver expertise in the observed roster.');
  ensure(integer(spec.trialSeconds,86400) && integer(spec.sessionSeconds,604800) && integer(spec.stations,256) &&
    [spec.restSeconds,spec.washoutSeconds,spec.familiarizationSeconds??0].every(n=>Number.isInteger(n) && n>=0 && n<=86400),'Use whole seconds and a positive number of stations.');
  ensure(Array.isArray(spec.events) && integer(spec.events.length,20) &&
    spec.events.every(e=>e && text(e.label,80) && Number.isFinite(e.seconds) && e.seconds>=0 && e.seconds<spec.trialSeconds) &&
    distinct(spec.events.map(e=>e.label)),'Use unique expected events within each trial, before the endpoint.');
  const count=spec.factors.reduce((a,f)=>a*f.levels.length,1);
  ensure(count<=48,'Use up to 48 condition combinations.');
}
function combinations(factors){
  return factors.reduce((rows,f)=>rows.flatMap(row=>f.levels.map(v=>[...row,v])),[[]]);
}
function dimensions(s){
  const within=combinations(s.factors.filter(f=>f.role==='within'));
  const between=combinations(s.factors.filter(f=>f.role==='between'));
  ensure(within.length<=12,'Use at most 12 repeated combinations per participant.');
  return {within,between};
}
export function compileFactorial(spec){
  validateSpec(spec);
  const {within,between}=dimensions(spec),k=within.length,b=between.length;
  const design=k===1?'Parallel':b===1?'Repeated measures':'Mixed';
  const base=sequences(k,spec.method);
  let seed=spec.seed;
  const draw=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296)};
  function shuffle(list){
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--){const j=draw(i+1);[copy[i],copy[j]]=[copy[j],copy[i]]}
    return copy;
  }
  const arms=between.map((_,i)=>i),columns=within.map((_,i)=>i),relabel=shuffle(columns);
  const conditions=between.flatMap((arm,g)=>within.map((row,j)=>({
    id:'C'+(g*k+j+1),within:j,between:g,label:label([...arm,...row]),levels:[...arm,...row]
  })));
  const strata=new Map(),assignments=new Map();
  for(const p of spec.participants){
    if(!strata.has(p.expertise))strata.set(p.expertise,[]);
    strata.get(p.expertise).push(p);
  }
  for(const people of strata.values()){
    const pools=arms.map(()=>[]);
    let permutation;
    shuffle(people).forEach((person,i)=>{
      if(i%b===0)permutation=shuffle(arms);
      const group=spec.method==='random'?draw(b):permutation[i%b];
      pools[group].push(person);
    });
    pools.forEach((pool,group)=>{
      let order;
      pool.forEach((person,i)=>{
        if(base.length && i%base.length===0)order=shuffle(base);
        const row=base.length?order[i%base.length].map(j=>relabel[j]):shuffle(columns);
        assignments.set(person.code,{group,row});
      });
    });
  }
  const trials=spec.participants.flatMap(({code,expertise})=>{
    const {group,row}=assignments.get(code);
    return row.map((j,i)=>{
      const condition=conditions[group*k+j];
      const startSeconds=(spec.familiarizationSeconds??0)+i*(spec.trialSeconds+spec.restSeconds+spec.washoutSeconds);
      return {id:code+'-'+(i+1),code,period:i+1,mode:condition.id,within:j,between:group,
        expertise,startSeconds,endSeconds:startSeconds+spec.trialSeconds};
    });
  });
  return assignExposure({schema:factorialSchema,design,spec:structuredClone(spec),conditions,trials,runs:[]},spec.exposure);
}

export function checkFactorial(plan){
  const built=compileFactorial(plan.spec);
  ensure(plan.schema===factorialSchema && plan.design===built.design && plan.spec.confirmed,'Confirm the final study hypothesis before adoption.');
  for(const key of ['trials','conditions']){
    ensure(Array.isArray(plan[key]) && plan[key].length===built[key].length &&
      built[key].every((item,i)=>Object.keys(item).every(k=>JSON.stringify(plan[key][i]?.[k])===JSON.stringify(item[k]))),
      'The experimental schedule does not match the confirmed plan.');
  }
}
function matrix(k){return Array.from({length:k},()=>Array(k).fill(0))}
function balance(m,omitSelf=false){
  const values=m.flatMap((row,i)=>row.filter((_,j)=>!omitSelf || i!==j));
  return !values.length || Math.max(...values)===Math.min(...values);
}
export function auditFactorial(plan){
  const {spec:s,trials}=plan;
  const {within,between}=dimensions(s),k=within.length,b=between.length;
  const position=matrix(k),pairs=matrix(k);
  const groups=[];
  for(const expertise of new Set(s.participants.map(p=>p.expertise))){
    between.forEach((arm,j)=>groups.push({expertise,arm:label(arm),between:j,n:0,position:matrix(k),pairs:matrix(k)}));
  }
  const byGroup=new Map(groups.map(g=>[g.expertise+'|'+g.between,g]));
  trials.forEach((t,i)=>{
    const g=byGroup.get(t.expertise+'|'+t.between);
    g.position[t.period-1][t.within]++;
    position[t.period-1][t.within]++;
    if(t.period===1)g.n++;
    else{
      const previous=trials[i-1].within;
      g.pairs[previous][t.within]++;pairs[previous][t.within]++;
    }
  });
  const sequenceCount=sequences(k,s.method).length;
  const warnings=[];
  for(const group of groups){
    group.periodBalanced=balance(group.position);
    group.pairBalanced=balance(group.pairs,true);
    group.partial=!!sequenceCount && group.n%sequenceCount!==0;
  }
  const totals=between.map((_,j)=>groups.reduce((n,g)=>n+(g.between===j?g.n:0),0));
  if(totals.includes(0))warnings.push('At least one between-participant arm has no assignments.');
  if(groups.some(g=>!g.n))warnings.push('Some expertise × arm cells are empty.');
  if(Math.max(...totals)!==Math.min(...totals))warnings.push('Between-participant arm sizes differ.');
  if(groups.some(g=>g.partial))warnings.push('Incomplete sequence block. A complete block needs '+sequenceCount+' people per expertise × arm cell.');
  if(groups.some(g=>!g.periodBalanced))warnings.push('Some conditions appear more often at certain positions.');
  if(groups.some(g=>!g.pairBalanced))warnings.push('Immediate preceding conditions are unbalanced in at least one group.');
  if(k>1 && s.carryover!=='low')warnings.push('Check carryover in a pilot. If effects persist, move the affected factor between participants.');
  if(k>1 && s.fatigue!=='low')warnings.push('Review fatigue and rest intervals before repeating conditions.');
  const seconds=duration(s,k);
  if(seconds>s.sessionSeconds)warnings.push('The schedule exceeds the session limit by '+time(seconds-s.sessionSeconds)+'.');
  if(k===1 && ['latin','williams'].includes(s.method))warnings.push('One trial per person. Only blocked assignment across arms applies.');
  const all=k*b, alternatives=[
    ['Repeated measures',all,'Suitable when effects are reversible and the session fits. Each person experiences all combinations.'],
    ['Parallel',1,'Reduces repeated exposure. Each person receives one combination, so individual differences matter more.'],
    ['Mixed',k,'Repeat reversible changes and put persistent changes between people. Review cell sizes separately.']
  ].map(([label,n,reason])=>({label,trials:n,seconds:duration(s,n),reason}));
  if(s.factors.length===1)alternatives.pop();
  else if(plan.design!=='Mixed'){
    const first=s.factors[0].levels.length;
    alternatives[2].trials=first;
    alternatives[2].seconds=duration(s,first);
    alternatives[2].reason='Example with '+s.factors[0].name+' repeated and all other factors between people.';
  }
  const recommendation=k===1?'Check allocation across arms and expertise. There is no within-person sequence to balance.':
    s.carryover==='high'?'Consider parallel groups if the first condition changes responses in later trials.':
    seconds>s.sessionSeconds || s.fatigue==='high'?'Reduce repeated conditions, split visits or move a factor between participants.':
    s.method==='williams'?'Review carryover beyond the immediately preceding trial. Balance alone cannot remove learning effects.':
    'Use Williams sequences when immediate predecessor balance matters. Latin orders target period balance.';
  return {within,between,position,pairs,groups,warnings,sequenceCount,seconds,
    stationSeconds:Math.ceil(s.participants.length/s.stations)*seconds,recommendation,alternatives};
}

export function factorialDashboard(plan,e){
  const a=auditFactorial(plan),s=plan.spec,n=s.participants.length,k=a.within.length;
  function table(headers,rows,firstColumn=-1){
    return '<div class="table-scroll"><table><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>(i===firstColumn?'<td class="wp-first">':'<td>')+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  const ids=a.within.map((_,j)=>'W'+(j+1)),period=a.within.map((_,j)=>j?'Later '+(j+1):'First');
  const conditionNames=new Map(plan.conditions.map(c=>[c.id,c.label]));
  const order=s.participants.map((p,i)=>{
    const row=plan.trials.slice(i*k,(i+1)*k);
    return [p.code,p.expertise,label(a.between[row[0].between]),
      ...row.map(t=>t.period===1?t.mode+' · '+conditionNames.get(t.mode):ids[t.within]),...probes(row[0])];
  });
  const first=plan.trials.slice(0,k);
  function bar(kind,seconds,name){
    return seconds?'<span class="'+kind+'" style="flex-grow:'+seconds+'" title="'+e(name)+' · '+seconds+' s">'+e(name)+'</span>':'';
  }
  const story=bar('wp-rest',s.familiarizationSeconds,'Practice')+first.map((t,i)=>bar('wp-trial',s.trialSeconds,t.mode)+(i<k-1?
    bar('wp-rest',s.restSeconds,'Rest')+bar('wp-wash',s.washoutSeconds,'Washout'):'')).join('');
  return '<div class="wp-results"><div class="line"><h2>'+plan.design+'</h2><span class="badge">'+methodNames[s.method]+'</span></div>'+
    '<div class="numbers">'+[['Participants',n],['Trials',plan.trials.length],['Per person',time(a.seconds)],['Station time',time(a.stationSeconds)]].map(([key,v])=>'<div><small>'+key+'</small><b>'+e(v)+'</b></div>').join('')+'</div>'+
    '<p>'+e(a.recommendation)+'</p>'+exposureSummary(plan,e)+
    (a.warnings.length?'<ul class="wp-warnings">'+a.warnings.map(w=>'<li>'+e(w)+'</li>').join('')+'</ul>':'')+
    storyboard(plan,e)+'<h3>Session timeline · '+e(first[0].code)+'</h3><div class="wp-story">'+story+'</div>'+
    '<small>Practice '+(s.familiarizationSeconds??0)+' s · Trial '+s.trialSeconds+' s · Rest '+s.restSeconds+' s · Washout '+s.washoutSeconds+' s · '+s.stations+' station(s). Station time assumes parallel batches with no setup delays.</small>'+
    '<details><summary>Trial times and events</summary>'+table(['Condition','Start (s)','End (s)','Expected event times (s)'],first.map(t=>[t.mode+' · '+plan.conditions.find(c=>c.id===t.mode).label,t.startSeconds,t.endSeconds,s.events.map(ev=>ev.label+' · '+(t.startSeconds+ev.seconds)).join(', ')]))+'</details>'+
    '<details open><summary>Assignment grid</summary><p class="hint">'+ids.map((id,j)=>id+' · '+e(label(a.within[j]))).join(' &nbsp; ')+'</p>'+
    '<div class="wp-scroll">'+table(['Code','Expertise','Arm',...period,...probeHeaders(plan)],order,3)+'</div></details>'+
    '<details><summary>Check position and preceding condition</summary>'+
    '<small>'+e(a.sequenceCount? a.sequenceCount+' sequences per complete block.':'Independent random orders.')+' Counts use planned assignments.</small>'+
    table(['Expertise','Arm','People','Position','Predecessor'],a.groups.map(g=>[g.expertise,g.arm,g.n,g.n?(g.periodBalanced?'Even':'Uneven'):'Empty',k===1?'N/A':g.n?(g.pairBalanced?'Even':'Uneven'):'Empty']))+
    table(['Period',...ids],a.position.map((r,j)=>[j+1,...r]))+
    (k===1?'':table(['Previous → next',...ids],a.pairs.map((r,j)=>[ids[j],...r])))+'</details>'+
    '<details><summary>Compare alternatives</summary>'+table(['Design','Trials per person','Time','Consideration'],a.alternatives.map(d=>[d.label,d.trials,time(d.seconds),d.reason]))+'</details>'+
    '<small>Planning estimates only. No sample size or power has been established.</small></div>';
}

const defaults={
  seed:42,method:'williams',question:'How does weather affect speed across two displays?',
  hypothesis:'Mean speed after a cue differs by weather condition.',outcome:'Mean speed in the 2 s after the cue',unit:'km/h',
  instruments:'Simulator event clock and vehicle telemetry',population:'Adults with driving experience',
  constraints:'One display per visit. Hold the route constant.',trialSeconds:120,restSeconds:30,washoutSeconds:60,sessionSeconds:1200,familiarizationSeconds:60,
  stations:1,carryover:'uncertain',fatigue:'uncertain',inclusion:'Completed trials with the cue logged.',
  missingness:'Require 90% valid speed coverage. Retain the first eligible attempt and report exclusions.',
  contrasts:'Within participant, compare rain and clear weather separately for each display.',
  events:[{seconds:8,label:'Cue'}],
  factors:[{name:'Weather',role:'within',levels:['Clear','Rain','Fog']},{name:'Display',role:'between',levels:['A','B']}]
};
export function mountFactorial(host,ctx,prior,back,adopt){
  const q=selector=>host.querySelector(selector),e=ctx.escape;
  const s=prior??defaults;
  const options=(values,current)=>Object.entries(values).map(([v,label])=>'<option value="'+e(v)+'" '+(current===v?'selected':'')+'>'+e(label)+'</option>').join('');
  const input=(key,title,value=s[key],number=false)=>'<label>'+title+'<input required name="'+key+'" value="'+e(value)+'" '+(number?'type="number" step="1" min="0"':'maxlength="2000"')+'></label>';
  const list=(key,title,value)=>'<label>'+title+'<textarea name="'+key+'" rows="2">'+e(value)+'</textarea></label>';
  const choose=(key,title,values)=>'<label>'+title+'<select name="'+key+'">'+options(values,s[key])+'</select></label>';
  const row=f=>'<div class="wp-factor">'+input('factor','Factor',f.name)+'<label>Assignment<select name="role">'+
    options({within:'Within person',between:'Between people'},f.role)+'</select></label>'+input('levels','Levels · comma separated',f.levels.join(', '))+
    '<button type="button" class="wp-remove" aria-label="Remove factor">×</button></div>';
  const ratings=Object.fromEntries(risk.map(v=>[v,v[0].toUpperCase()+v.slice(1)]));
  host.innerHTML='<div class="wp-planner"><section class="panel wp"><div class="line"><h2>What-if planner</h2><button type="button" id="wpBack">Back</button></div>'+
    '<p class="hint">Edit this fictional example. Only a confirmed design enters the study and its trial audit.</p>'+
    '<button id="wpJump" type="button" class="wp-jump">See schedule ↓</button>'+
    '<form id="wpDesign">'+list('question','Research question',s.question)+list('hypothesis','Hypothesis',s.hypothesis)+
    '<div class="line"><b>Factors</b><div class="actions"><button type="button" id="wpModes">Four modes</button><button type="button" id="wpWeather">Weather × display</button></div></div>'+
    '<div id="wpFactors">'+s.factors.map(row).join('')+'</div><button type="button" id="wpMore">Add factor</button>'+
    '<div class="grid">'+input('n','Participant count',s.participants?.length??12,true)+input('seed','Seed',s.seed,true)+choose('method','Order and allocation',methodNames)+'</div>'+
    exposureFields(s.exposure)+
    '<details><summary>Population and observed expertise</summary>'+input('population','Target population')+
    list('roster','Optional roster · one code | expertise per line',s.participants?.map(p=>p.code+' | '+p.expertise).join('\n')??'')+
    '<small>Expertise is an observed attribute. Enter one line per person, without names. Empty rosters use generated codes.</small></details>'+
    '<details open><summary>Timing and resources</summary><div class="grid">'+
      [['familiarizationSeconds','Familiarization (s)'],['trialSeconds','Trial (s)'],['restSeconds','Rest (s)'],['washoutSeconds','Washout (s)'],['sessionSeconds','Session limit (s)'],['stations','Stations']].map(([key,title])=>input(key,title,s[key]??0,true)).join('')+
      choose('carryover','Carryover risk',ratings)+choose('fatigue','Fatigue risk',ratings)+'</div>'+input('constraints','Resource constraints')+'</details>'+
    '<details><summary>Measures and trial rules</summary>'+input('outcome','Primary outcome')+input('unit','Unit')+input('instruments','Instruments')+
    list('events','Expected events · seconds | label',s.events.map(ev=>ev.seconds+' | '+ev.label).join('\n'))+
    input('inclusion','Eligibility')+input('missingness','Missing and repeated trials')+input('contrasts','Planned contrasts')+'</details>'+
    '<button class="primary" type="submit">Update preview</button></form></section>'+
    '<section class="panel wp"><button id="wpEdit" type="button" class="wp-jump">Edit design ↑</button><div id="wpPreview" tabindex="-1"></div><label class="wp-check"><input id="wpConfirm" type="checkbox">I confirm the hypothesis, factors and trial rules.</label>'+
    '<button id="wpAdopt" class="primary" disabled>Use this design</button></section></div>';
  q('#wpBack').onclick=back;
  q('#wpJump').onclick=()=>{q('#wpPreview').focus({preventScroll:true});q('#wpEdit').scrollIntoView({block:'start'})};
  q('#wpEdit').onclick=()=>{q('#wpBack').focus({preventScroll:true});q('#wpBack').scrollIntoView({block:'center'})};
  const form=q('#wpDesign'),factorArea=q('#wpFactors'),confirm=q('#wpConfirm'),use=q('#wpAdopt');
  bindExposureFields(form);
  let preview=null;
  function refresh(){
    confirm.checked=false;use.disabled=true;preview=null;
    try{
      const data=new FormData(form),spec={confirmed:false};
      for(const key of Object.keys(defaults))if(data.has(key))spec[key]=typeof defaults[key]==='number'?Number(data.get(key)):data.get(key).trim();
      const n=Number(data.get('n')),roster=data.get('roster').trim();
      ensure(integer(n,256),'Select 1–256 participants.');
      spec.participants=roster?roster.split(/\r?\n/).map(line=>{
        const [code,expertise]=line.split('|').map(v=>v.trim());
        return {code,expertise:expertise||'Unspecified'};
      }):Array.from({length:n},(_,i)=>({code:'S'+String(i+1).padStart(3,'0'),expertise:'Unspecified'}));
      ensure(n===spec.participants.length,'Match the participant count with the number of roster entries.');
      spec.events=data.get('events').trim().split(/\r?\n/).map(line=>{
        const [time,...rest]=line.split('|');
        return {seconds:time.trim()?Number(time):NaN,label:rest.join('|').trim()};
      });
      const roles=data.getAll('role'),levels=data.getAll('levels');
      spec.factors=data.getAll('factor').map((name,i)=>({name:name.trim(),role:roles[i],levels:levels[i].split(',').map(v=>v.trim())}));
      spec.exposure=readExposure(data);
      preview=compileFactorial(spec);
      const expanded=Array.from(host.querySelectorAll('#wpPreview details'),d=>d.open);
      q('#wpPreview').innerHTML=factorialDashboard(preview,e);
      host.querySelectorAll('#wpPreview details').forEach((d,i)=>{if(expanded[i]!=null)d.open=expanded[i]});
    }catch(error){q('#wpPreview').innerHTML='<p class="caution" role="alert">'+e(error.message)+'</p>'}
    confirm.disabled=!preview;
  }
  form.onchange=refresh;
  form.oninput=()=>{preview=null;confirm.checked=false;confirm.disabled=true;use.disabled=true};
  form.onsubmit=event=>{event.preventDefault();refresh();q('#wpPreview').scrollIntoView({block:'nearest'})};
  q('#wpMore').onclick=()=>{
    if(factorArea.childElementCount>=4)return ctx.notice('Use at most four factors.',true);
    factorArea.insertAdjacentHTML('beforeend',row({name:'Factor '+(factorArea.childElementCount+1),role:'within',levels:['A','B']}));refresh();
  };
  factorArea.onclick=event=>{if(event.target.matches('.wp-remove')){event.target.parentElement.remove();refresh()}};
  const modeExample={question:'How does control mode affect speed after a cue?',
    hypothesis:'Mean speed after a cue differs with pedal assistance.',
    constraints:'Hold the route, display and weather constant.',
    contrasts:'Within participant, compare pedal and combined against manual and steering.',
    factors:[{name:'Control',role:'within',levels:['Manual','Steering','Pedal','Combined']}]};
  function preset(template){
    factorArea.innerHTML=template.factors.map(row).join('');
    for(const key of ['question','hypothesis','constraints','contrasts']){
      const field=form.elements[key];
      if([defaults[key],modeExample[key]].includes(field.value))field.value=template[key];
    }
    refresh();
  }
  q('#wpWeather').onclick=()=>preset(defaults);
  q('#wpModes').onclick=()=>preset(modeExample);
  confirm.onchange=()=>{use.disabled=!preview || !confirm.checked};
  use.onclick=()=>{if(preview&&confirm.checked)adopt(compileFactorial({...preview.spec,confirmed:true}))};
  refresh();
}
