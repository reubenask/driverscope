// The first planned trial is an allocation, never evidence of a first-ever response.
const options={
  firstPrimary:['Is the first response the primary comparison?',{
    undecided:'Decide before collection',yes:'Yes · compare first responses',no:'No · compare repeated use'}],
  teaching:['Could an earlier condition or knowledge check teach the answer?',{
    unknown:'Unsure · check in pilot',yes:'Yes · learning may persist',no:'No teaching expected'}],
  repeatGoal:['Purpose of later trials',{
    'repeated-use':'Repeated use',practice:'Practice only',learning:'Learning over time'}],
  assessment:['Knowledge checks',{
    none:'No scheduled checks','late-only':'Day 30 only',all:'Day 0 and Day 30 for everyone',
    randomized:'Randomize Day 0 · Day 30 for all'}]
};
const seedMax=4294967295;

export function exposureFields(settings={}){
  const selects=Object.entries(options).map(([field,[label,choices]])=>
    '<label>'+label+'<select name="'+field+'">'+Object.entries(choices).map(([value,text])=>
      '<option value="'+value+'"'+(settings[field]===value?' selected':'')+'>'+text+'</option>').join('')+'</select></label>');
  return '<fieldset class="wp-wide wp-exposure"><legend>First exposure and learning</legend>'+
    '<div class="wp-exposure-fields">'+selects.join('')+
    '<label>Independent Day 0 seed<input type="number" name="assessmentSeed" min="1" max="'+seedMax+
      '" step="1" required value="'+(Number.isInteger(settings.assessmentSeed)?settings.assessmentSeed:197)+'"></label></div>'+
    '<small>Day 0 questions can cue Day 30 answers. The separate seed assigns an early check independently of trial order.</small></fieldset>';
}
export function bindExposureFields(form){
  const {assessment,assessmentSeed}=form.elements;
  const update=()=>{
    const active=assessment.value==='randomized';
    if(!active&&!assessmentSeed.validity.valid)assessmentSeed.value=197;
    assessmentSeed.readOnly=!active;
    assessmentSeed.parentElement.hidden=!active;
  };
  assessment.addEventListener('change',update);
  update();
}
export function readExposure(data){
  return {...Object.fromEntries(Object.keys(options).map(k=>[k,data.get(k)])),assessmentSeed:Number(data.get('assessmentSeed'))};
}

// Fixed-size assignment from sorted codes. Separate PRNG and seed so changed
// condition order, expertise strata or roster order cannot change probe allocation.
function earlyCodes(codes,settings){
  if(settings.assessment==='all')return new Set(codes);
  if(settings.assessment!=='randomized')return new Set();
  const bag=codes.slice().sort();
  let state=settings.assessmentSeed;
  for(let i=bag.length-1;i>0;i--){
    state=(state+0x6d2b79f5)>>>0;
    let x=Math.imul(state^(state>>>15),state|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    const j=Math.floor((i+1)*((x^(x>>>14))>>>0)/4294967296);
    [bag[i],bag[j]]=[bag[j],bag[i]];
  }
  return new Set(bag.slice(0,Math.floor(bag.length/2)));
}

export function assignExposure(plan,settings){
  if(settings===undefined)return plan; // Legacy plans retain their original manifest.
  if(!settings || typeof settings!=='object' || Array.isArray(settings) ||
      Object.keys(settings).length!==Object.keys(options).length+1 ||
      !Object.keys(options).every(k=>typeof settings[k]==='string'&&Object.hasOwn(options[k][1],settings[k])) ||
      !Number.isInteger(settings.assessmentSeed) || settings.assessmentSeed<1 || settings.assessmentSeed>seedMax)
    throw Error('Check the first-exposure choices and the Day 0 seed (1–4294967295).');
  plan.spec.exposure={...settings};
  const first=new Map(plan.trials.filter(t=>t.period===1).map(t=>[t.code,t.mode]));
  const early=earlyCodes([...first.keys()],settings);
  for(const t of plan.trials){
    t.firstCondition=first.get(t.code);
    t.plannedExposure=t.period===1?'first':'later';
    t.analysisRole=t.period===1?({yes:'primary-first',no:'initial',undecided:'undecided'})[settings.firstPrimary]:settings.repeatGoal;
    t.day0=early.has(t.code);
    t.day30=settings.assessment!=='none';
  }
  return plan;
}

export function exposureNote(plan){
  if(!plan)return '';
  const x=plan.spec?.exposure;
  if(!x)return 'This plan does not specify whether the first response is primary or whether earlier trials teach the answer. Check before pooling trials.';
  const repeated=plan.trials.some(t=>t.period>1);
  const notes=[{
    yes:'Compare the first event between people. Verify prior exposure, familiarization and aborted attempts before using a first response.',
    no:'First response is secondary. Keep it identifiable and account for order.',
    undecided:'Decide whether the first response is primary before pooling trials.'
  }[x.firstPrimary]];
  if(repeated)notes.push({
    practice:'Keep later practice separate from outcome trials.',
    learning:'Analyze later learning within each person separately from the first response.',
    'repeated-use':'Treat later use separately from first encounters.'
  }[x.repeatGoal]);
  if(x.teaching!=='no')notes.push((x.teaching==='yes'?'Learning may persist.':'Teaching risk is unknown.')+
    ' Assign any lasting training between people. For a mixed design, follow each person over time. Order balance and washout cannot undo learning.');
  if(x.assessment==='all'||x.assessment==='randomized')
    notes.push('A Day 0 check can cue Day 30 answers. '+(x.assessment==='all'?
      'Everyone receives the early check, so its effect cannot be isolated.':'Compare Day 30 across early-check and no-early-check groups.'));
  return notes.join(' ');
}

export function teachingExample(){
  const ab={A:50,B:70},ba={B:50,A:50};
  return {ab,ba,pooled:(ab.B+ba.B-ab.A-ba.A)/2,first:ba.B-ab.A};
}

export function exposureSummary(plan,e){
  const x=plan.spec.exposure,example=teachingExample();
  const first=plan.trials.filter(t=>t.period===1),early=first.filter(t=>t.day0).length;
  const modes=plan.conditions?.map(c=>c.id)??['manual','steering','pedal','combined'];
  const sizes=modes.map(mode=>first.filter(t=>t.mode===mode).length);
  const noOverlap=modes.filter(mode=>{
    const cohort=first.filter(t=>t.mode===mode);
    return !cohort.some(t=>t.day0)||!cohort.some(t=>!t.day0);
  });
  const label=plan.trials.length>first.length?'Later trials · '+(x?options.repeatGoal[1][x.repeatGoal]:'unspecified'):'One planned trial per person';
  return '<section class="wp-exposure-summary"><h3>First assignment · between people</h3>'+
    '<p>'+e(exposureNote(plan))+'</p>'+
    '<small>'+e(label)+' · First assignments '+modes.map((m,i)=>e(m)+' × '+sizes[i]).join(' / ')+
      (sizes.includes(0)?'. Some conditions have no first exposure.':new Set(sizes).size>1?'. Unequal first groups.':'')+'</small>'+
    (x&&x.assessment!=='none'?'<small>Day 0 · '+early+' with check, '+(first.length-early)+' without. Day 30 · all '+first.length+
      '. Checks are planned separately from timed trials.'+(x.assessment==='randomized'?
      ' Separate seed '+x.assessmentSeed+'. '+(!early?'No early group with one participant.':
        noOverlap.length?'Missing early or late-only group for '+noOverlap.map(m=>e(m)).join(', ')+'.':
        'Both groups present in each first assignment.'):'')+'</small>':'')+
    '<details><summary>Why separate first responses?</summary>'+
      '<p>Synthetic scores · AB '+example.ab.A+' → '+example.ab.B+' and BA '+example.ba.B+' → '+example.ba.A+
      '. Pooling periods gives B − A = +'+example.pooled+'. Comparing only first responses gives B − A = '+example.first+
      '. Balanced order can hide learning. This example does not predict an effect or establish sample size.</p></details></section>';
}

export function probeHeaders(plan){
  const x=plan.spec.exposure;
  return x&&x.assessment!=='none'?['Day 0','Day 30']:[];
}
export function probes(t){
  return t.day30?[t.day0?'Check':'No check','Check']:[];
}
export const exposureColumns=['planned_exposure','first_condition','planned_role','first_primary','teaching_risk','repeat_goal',
  'assessment','assessment_seed','planned_day_0_check','planned_day_30_check'];
export function exposureRow(x,t){
  return [t.plannedExposure,t.firstCondition,t.analysisRole,x.firstPrimary,x.teaching,x.repeatGoal,x.assessment,x.assessmentSeed,t.day0?'yes':'no',t.day30?'yes':'no'];
}
