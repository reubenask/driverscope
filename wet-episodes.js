import {snapshot} from './wet-time.js';
import {qualityLabel,qualityStatus} from './wet-quality.js';

export const episodeEvents=Object.freeze({
  request:'Request',alert:'Alert',road:'Road area',hand:'Hand readiness',foot:'Foot readiness',
  human:'Human command',machine:'Machine command',applied:'Applied control',stable:'Stabilization',mode:'Mode change'
});
const tests={equals:'Equals',above:'Above',below:'Below',magnitude:'Absolute value above',change:'Changes',onset:'Enters value'};
const statuses={unknown:'Eligibility unknown',ineligible:'Not applicable',missing:'Missing evidence',none:'No match',censored:'Censored',observed:'Observed',conflict:'Conflict'};
const modes={unknown:'Unspecified',manual:'Manual',steering:'Steering only',pedal:'Pedal only',combined:'Combined'};
// Only direct, named evidence is eligible. A coded annotation can carry an
// independently observed event when the instrument lacks that channel.
const allowed={
  request:/^(tor|takeover_request|request|request_event|event)$/,
  alert:/^(alert|warning|alert_event|event)$/,
  road:/^(aoi|road_aoi)$/,
  hand:/^((left|right)_)?hand_(ready|readiness)$/,
  foot:/^((left|right)_)?foot_(ready|readiness)$/,
  human:/^human_(steer|brake|throttle|command)$/,
  machine:/^machine_(steer|brake|throttle|command)$/,
  applied:/^applied_(steer|brake|throttle|control)$/,
  stable:/^(stabilized|stabilisation|stabilization|stable)$/,
  mode:/^mode$/
};
const finite=Number.isFinite;
const text=x=>typeof x==='string' && x.length<=512;
const filled=x=>text(x)&&x.trim().length>0;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fmt=x=>finite(x)?+x.toFixed(5):'—';
const signed=x=>finite(x)?(x>0?'+':'')+fmt(x)+' s':'—';
const EPS=1e-8;
const between=(t,start,end)=>t>=start-EPS&&t<end-EPS;

export function validateEpisodes(episodes){
  if(episodes===undefined)return;
  const check=(ok,message='Invalid episode record.')=>{if(!ok)throw Error(message);};
  check(Array.isArray(episodes));
  const ids=new Set();
  for(const ep of episodes){
    check(record(ep)&&[ep.id,ep.run,ep.road,ep.incident].every(filled)&&!ids.has(ep.id),'Use a unique ID, run code, incident and road condition.');
    ids.add(ep.id);
    check(Object.hasOwn(modes,ep.mode)&&[ep.anchor,ep.from,ep.to,ep.anchor+ep.from,ep.anchor+ep.to].every(finite)&&ep.from<ep.to,'Use an ordered, finite interval in seconds.');
    check(Array.isArray(ep.rules));
    if(ep.intended!==undefined)check(Array.isArray(ep.intended)&&new Set(ep.intended).size===ep.intended.length&&ep.intended.every(k=>Object.hasOwn(episodeEvents,k)),'Use distinct known stage names.');
    if(ep.verified!==undefined)check(Array.isArray(ep.verified)&&ep.verified.every(v=>record(v)&&Object.hasOwn(episodeEvents,v.event)&&filled(v.at)&&typeof v.signature==='string'),'Invalid verification record.');
    const seen=new Set();
    for(const rule of ep.rules){
      check(record(rule)&&Object.hasOwn(episodeEvents,rule.event)&&!seen.has(rule.event)&&['unknown','no','yes'].includes(rule.eligible),'Check event type and eligibility.');
      seen.add(rule.event);
      if(rule.eligible!=='yes')continue;
      if(rule.annotation!=null){check(filled(rule.annotation),'Select a coded annotation.');continue;}
      if(!rule.source&&!rule.key)continue;
      check(filled(rule.source)&&filled(rule.key)&&Object.hasOwn(tests,rule.test),'Choose the evidence and its test.');
      check(allowed[rule.event].test(rule.key),'Map a direct evidence channel or choose a coded observation.');
      if(rule.event==='mode')check(rule.test==='change','Use an observed transition for a mode change.');
      if(['road','hand','foot','stable'].includes(rule.event))check(['equals','onset'].includes(rule.test),'Choose an explicit state label for this observation.');
      if(rule.test!=='change')check(filled(rule.value),'Provide a value for '+episodeEvents[rule.event]+'.');
      if(['above','below','magnitude'].includes(rule.test))check(finite(Number(rule.value))&&(rule.test!=='magnitude'||Number(rule.value)>=0),'Use a finite threshold.');
      if(rule.witness!=null)check(filled(rule.witness)&&rule.witness!==rule.source,'Choose another source to cross-check the same channel.');
    }
    if(ep.belief!=null){
      const b=ep.belief;
      check(record(b)&&['lateral','longitudinal'].includes(b.axis)&&['responseSource','responseKey','confidenceKey','authoritySource'].every(k=>filled(b[k]))&&b.responseKey!==b.confidenceKey&&b.elicited===true,'Select a distinct elicited response, confidence and logged authority.');
    }
  }
}

function matches(value,rule){
  if(rule.test==='equals'||rule.test==='onset')return String(value).trim()===rule.value.trim();
  if(!finite(value))return false;
  const n=Number(rule.value);
  return rule.test==='above'?value>n:rule.test==='below'?value<n:Math.abs(value)>n;
}
function rawPoint(p,s,i){
  return {source:p.source.id,name:p.source.label,provenance:p.source.provenance,filename:p.source.filename,
    sheet:p.source.sheet,index:i,time:p.times[i],local:p.localTimes[i],key:s.key,unit:s.unit,value:s.values[i],
    raw:p.source.rows[i][s.column],flag:s.validityIndex==null?null:p.source.rows[i][s.validityIndex],
    // Keep old verification signatures intact. With a numeric threshold, a
    // changed quality definition requires review even if the same row passes.
    ...(s.qualityRule?{validityIndex:s.validityIndex,qualityRule:{...s.qualityRule}}:{})};
}
// For an event first observed in a gap-ridden window we retain the observation,
// but suppress latency. Never use a following row to fill a missing instant.
function search(p,rule,start,end) {
  const absent=reason=>({status:'missing',reason});
  if(!p)return absent('No matching source');
  if(!p.clock.known)return absent('Clock not aligned');
  const s=p.series.find(s=>s.key===rule.key);
  if(!s||s.error)return absent(s?.error||'Channel unavailable');
  const channel=p.source.channels.find(c=>c.key===s.key);
  const screening={label:qualityLabel(p.source,channel),mapped:s.validityIndex!=null,numeric:!!channel.qualityRule,excluded:{}};
  const transition=rule.test==='onset'||rule.test==='change';
  let previous=null,first=null,covered=0,front=start,completePrefix=false,ambiguous=null,available=0;
  let lo=0,hi=p.order.length;
  while(lo<hi){const j=(lo+hi)>>1;if(p.times[p.order[j]]<start-EPS)lo=j+1;else hi=j;}
  for(let n=Math.max(0,lo-1);n<p.order.length;n++){
    const i=p.order[n],t=p.times[i],until=p.until[i],v=s.values[i];
    if(t>=end-EPS)break;
    const inside=between(t,start,end);
    if(v==null || v==='' || (['above','below','magnitude'].includes(rule.test)&&!finite(v))){
      // Only a bounded diagnostic sample per reason. Exclusions never become
      // event points, verification targets or evidence for a transition.
      if(inside){
        const duplicate=p.times[p.order[n-1]]===t||p.times[p.order[n+1]]===t;
        const status=duplicate?'duplicate time':qualityStatus(p.source,channel,i);
        const reason=status==='valid'?'invalid':status;
        const group=screening.excluded[reason]??={count:0,first:rawPoint(p,s,i)};
        group.count++;
      }
      previous=null;
      continue;
    }
    const contiguous=previous!=null&&p.period!=null&&p.until[previous]>=t-EPS;
    if(inside){
      available++;
      const hit=transition ? contiguous&&(rule.test==='change' ? s.values[previous]!==v : !matches(s.values[previous],rule)&&matches(v,rule)) : matches(v,rule);
      if(transition&&!contiguous&&ambiguous==null)ambiguous=t;
      if(hit&&!first){
        first=rawPoint(p,s,i);
        completePrefix=front>=t-EPS&&p.period!=null&&ambiguous==null;
      }
    }
    const a=Math.max(start,t),b=Math.min(end,until);
    if(b>a) {
      covered+=b-a;
      if(a<=front+EPS)front=Math.max(front,b);
    }
    previous=i;
  }
  const coverage=p.period==null?null:Math.min(1,covered/(end-start));
  if(first)return {status:completePrefix?'observed':'censored',point:first,coverage,screening,
    reason:completePrefix?'First matching sample':'Match seen, earlier observations incomplete'};
  if(!available&&!covered)return {...absent('No valid samples in this interval'),screening};
  if(front<end-EPS || !available || ambiguous!=null || p.period==null)
    return {status:'censored',coverage,screening,reason:'Incomplete observation or missing prior state'};
  return {status:'none',coverage,screening,reason:'Observed throughout, no matching sample'};
}
function query(rule,prepared,annotations,start,end){
  if(rule.eligible!=='yes')return {status:rule.eligible==='no'?'ineligible':'unknown',reason:'Protocol eligibility'};
  if(rule.annotation){
    const a=annotations.find(a=>a.id===rule.annotation);
    if(!a||!between(a.start,start,end))return {status:'missing',reason:'Annotation absent or outside this window'};
    return {status:'observed',reason:'Coded event start',point:{time:a.start,key:'annotation',name:a.rater||'No rater code',value:a.label,provenance:'CODED',annotation:a.id}};
  }
  const find=id=>prepared.find(p=>p.source.id===id);
  const primary=find(rule.source);
  const result=search(primary,rule,start,end);
  if(!rule.witness)return result;
  const check=find(rule.witness),other=search(check,rule,start,end);
  const unit=p=>p?.series.find(s=>s.key===rule.key)?.unit;
  const disagree=unit(primary)!==unit(check) || (!!result.point!==!!other.point&&[result.status,other.status].includes('none')) ||
    (result.point&&other.point&&Math.abs(result.point.time-other.point.time)>EPS);
  if(disagree)return {...result,status:'conflict',reason:unit(primary)!==unit(check)?'Different units':'Different observation times or outcomes',other};
  if(result.status!==other.status)return {...result,status:'censored',reason:'Cross-check incomplete',other};
  return {...result,other};
}

function authorityProbe(ep,prepared,start,end){
  const b=ep.belief;
  if(!b?.elicited)return null;
  const answers=prepared.find(p=>p.source.id===b.responseSource),actual=prepared.find(p=>p.source.id===b.authoritySource);
  if(!answers?.clock.known)return null;
  const axis=b.axis+'_authority';
  const response=answers.series.find(s=>s.key===b.responseKey);
  const confidence=answers.series.find(s=>s.key===b.confidenceKey);
  if(!response||!confidence||!['%','percent','0-100'].includes(confidence.unit))return null;
  // Accept only declared elicited responses, never gaze, TLX or the logged
  // authority column itself. Training answers have no implied study clock.
  if(!/^belief_|^believed_|^response_/.test(response.key)||!/^confidence(?:_|$)/.test(confidence.key))return null;
  for(const i of answers.order){
    const t=answers.times[i],belief=response.values[i],rating=confidence.values[i];
    if(!between(t,start,end)||!['human','machine','unsure'].includes(belief)||!finite(rating)||rating<0||rating>100)continue;
    const frame=actual?.clock.known?snapshot(actual,t):null;
    const logged=frame?.values[axis]??'unknown';
    const loggedSeries=actual?.series.find(s=>s.key===axis);
    return {axis:b.axis,belief,confidence:rating,logged,answer:rawPoint(answers,response,i),
      actual:loggedSeries&&frame?.rowIndex!=null?rawPoint(actual,loggedSeries,frame.rowIndex):null};
  }
  return null;
}
export function episodeLedger(ep,prepared,annotations=[]){
  validateEpisodes([ep]);
  const start=ep.anchor+ep.from,end=ep.anchor+ep.to;
  const rows=ep.rules.map(rule=>{
    const found=query(rule,prepared,annotations,start,end);
    const signature=JSON.stringify([rule,found.point,found.other?.point,start,end]);
    const verified=found.status==='observed'&&ep.verified?.find(v=>v.event===rule.event&&v.signature===signature);
    return {rule,...found,signature,verifiedAt:verified?.at??null,relative:found.point?found.point.time-ep.anchor:null};
  });
  const sequence=rows.filter(r=>r.status==='observed').sort((a,b)=>a.relative-b.relative)
    .map((r,i,ordered)=>({event:r.rule.event,time:r.point.time,relative:r.relative,
      interval:i?r.point.time-ordered[i-1].point.time:null}));
  const intended=ep.intended||[];
  const outcomes=new Map(rows.map(r=>[r.rule.event,r.status]));
  const differences=intended.length?{
    missing:intended.filter(k=>outcomes.get(k)==='none'),
    extra:sequence.map(s=>s.event).filter(k=>!intended.includes(k)),
    unknown:intended.filter(k=>!['none','observed','ineligible'].includes(outcomes.get(k))),
    excluded:intended.filter(k=>outcomes.get(k)==='ineligible')
  }:null;
  return {ep,start,end,rows,sequence,differences,probe:authorityProbe(ep,prepared,start,end)};
}

export function opportunityCounts(ledgers){
  return Object.keys(episodeEvents).map(event=>{
    const entries=ledgers.map(({ep,rows})=>({run:ep.run,row:rows.find(r=>r.rule.event===event)}))
      .filter(x=>x.row?.rule.eligible==='yes');
    const count=status=>entries.filter(x=>x.row.status===status).length;
    const observable=entries.filter(x=>['observed','none'].includes(x.row.status));
    return {event,eligible:entries.length,observable:observable.length,runs:new Set(observable.map(x=>x.run)).size,
      candidates:count('observed'),verified:entries.filter(x=>x.row.verifiedAt).length,
      none:count('none'),censored:count('censored'),missing:count('missing'),conflict:count('conflict')};
  }).filter(c=>c.eligible);
}

// A filename, label or event code must not turn into a spreadsheet formula.
export function episodeCSV(ledgers){
  const data=[['run','incident','road','mode','anchor_s','from_s','to_exclusive_s','event','eligible','rule','target','status','reason','coverage_fraction','role','source','key','file','sheet','row_index_0','local_s','study_s','relative_s','raw','validity','mapped','unit','provenance','annotation_id','preceding_interval_s','probe_axis','belief','confidence_pct','actual_authority']];
  const numeric=ledgers.some(({rows})=>rows.some(r=>r.screening?.numeric||r.other?.screening?.numeric));
  data[0].push('intended_sequence','verified_at_utc');
  if(numeric)data[0].push('quality_rule','match_quality','excluded_invalid','excluded_missing','excluded_unknown','excluded_duplicate_time');
  for(const {ep,rows,sequence,probe} of ledgers) {
    for(const row of rows) {
      const r=row.rule;
      for(const [role,result] of [['primary',row],['check',row.other]]) {
        if(!result)continue;
        const p=result.point;
        data.push([ep.run,ep.incident,ep.road,ep.mode,ep.anchor,ep.from,ep.to,r.event,r.eligible,r.test,r.value,result.status,result.reason,result.coverage,role,
          p?.source??(role==='check'?r.witness:r.source),p?.key??r.key,p?.filename,p?.sheet,p?.index,p?.local,p?.time,p?p.time-ep.anchor:null,p?.raw,p?.flag,p?.value,p?.unit,p?.provenance,p?.annotation,
          role==='primary'?sequence.find(s=>s.event===r.event)?.interval:null,probe?.axis,probe?.belief,probe?.confidence,probe?.logged,
          (ep.intended||[]).join(' > '),role==='primary'?row.verifiedAt:null]);
        if(numeric){
          const screen=result.screening;
          data.at(-1).push(screen?.label,screen&&p?'valid':null,
            ...['invalid','missing','unknown','duplicate time'].map(k=>screen?screen.excluded[k]?.count??0:null));
        }
      }
    }
  }
  return data.map(line=>line.map(v=>'"'+String(typeof v==='string'&&/^\s*[=+@-]/.test(v)?"'"+v:v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
}

export function mountEpisodes(host,ctx) {
  const {study,prepared}=ctx,annotations=study.annotations;
  const e=x=>ctx.escape(String(x??'')), $=s=>host.querySelector(s), $$=s=>Array.from(host.querySelectorAll(s));
  const options=(list,current)=>list.map(([key,label])=>'<option value="'+e(key)+'" '+(key===current?'selected':'')+'>'+e(label)+'</option>').join('');
  const channels=prepared.flatMap(p=>p.series.map(s=>({source:p.source.id,name:p.source.label,key:s.key,unit:s.unit})));
  const channelOpts=(predicate,current)=>options([['','Select evidence'],...channels.flatMap((c,i)=>predicate(c)?[[String(i),c.name+' · '+c.key+(c.unit?' ('+c.unit+')':'')]]:[])],current);
  const position=(id,key)=>String(channels.findIndex(c=>c.source===id&&c.key===key));
  const jump=(t,label)=>'<button type="button" class="we-jump" data-time="'+t+'">'+e(label)+'</button>';
  const all=()=>study.episodes??[];
  let active=all().at(-1)?.id;
  const rawToken=x=>x==null||String(x).trim()===''?'(blank)':String(x);
  function showEvidence(point,reference,excluded=''){
    if(!point)return '';
    const raw=point.annotation?'Coded · '+point.name:point.name+' · '+point.provenance+' · '+point.filename+(point.sheet?' / '+point.sheet:'')+' · data row '+(point.index+1);
    const source=prepared.find(p=>p.source.id===point.source)?.source;
    const c=source?.channels.find(c=>c.key===point.key);
    const status=excluded||(c?qualityStatus(source,c,point.index):'');
    const token=c?.validityIndex==null?'':' · Quality '+e(rawToken(point.flag));
    const rule=c?'<p>Rule · '+e(qualityLabel(source,c))+(c.validityIndex!=null&&!c.qualityRule?' · Accept 1, true, yes, OK or valid':'')+'</p>':'';
    const value=point.value==null?'Unavailable':e(point.value)+' '+e(point.unit);
    return `<details class="we-proof" data-quality="${e(status)}"><summary>${e(reference)} · ${e(point.key)} · ${excluded?'First excluded row '+(point.index+1):value}</summary>
      <p>${e(raw)}</p>${point.annotation?'':'<p>Raw '+e(rawToken(point.raw))+' '+e(c?.unit)+token+' · '+e(status)+' · source '+e(fmt(point.local))+' s</p>'+rule}
      ${jump(point.time,'Review at '+fmt(point.time)+' s')}</details>`;
  }
  function showScreen(screening,reference,point){
    if(!screening)return '';
    const entries=Object.entries(screening.excluded);
    if(!entries.length)return !point&&screening.mapped?'<small>'+e(reference)+' · '+e(screening.label)+'</small>':'';
    return '<details class="we-proof we-excluded"><summary>'+e(reference)+' excluded · '+
      entries.map(([status,group])=>group.count+' '+e(status)).join(' · ')+'</summary>'+
      '<p>Excluded samples do not establish an event. Inspect the first row for each reason.</p>'+
      entries.map(([status,group])=>showEvidence(group.first,status,status)).join('')+'</details>';
  }
  function display(){
    const items=all(), current=items.find(a=>a.id===active)??items.at(-1);
    host.innerHTML=`<div class="we-root"><div class="panel">
      <div class="we-head"><div><h2>Matched incidents</h2><p>Compare a coded incident across runs using the same road condition.</p></div>
      <button class="primary" data-create>New episode</button></div>
      <div class="we-contents"></div></div></div>`;
    $('[data-create]').onclick=()=>editor();
    if(!current){
      $('.we-contents').innerHTML='<p class="hint">Choose a reference time or annotation. Set which observations apply and the evidence required for each. The order follows the source times.</p>';
      return;
    }
    const group=items.filter(a=>a.incident===current.incident&&a.road===current.road)
      .map(ep=>episodeLedger(ep,prepared,annotations));
    const {ep,rows,probe}=group.find(row=>row.ep.id===current.id);
    const counts=opportunityCounts(group);
    const stages=keys=>keys.map(k=>episodeEvents[k]).join(' → ')||'—';
    const diff=ledger=>ledger.differences?'<small>Intended · '+stages(ledger.ep.intended)+'</small>'+
      '<small>Missing · '+stages(ledger.differences.missing)+' &nbsp; Extra · '+stages(ledger.differences.extra)+
      ' &nbsp; Unknown · '+stages(ledger.differences.unknown)+' &nbsp; Ineligible · '+stages(ledger.differences.excluded)+'</small>':'';
    const unresolved=rows.filter(r=>r.status==='unknown');
    const span=ep.to-ep.from;
    const percent=x=>100*(x-ep.from)/span;
    const sequence=ledger=>ledger.sequence.map(s=>jump(s.time,episodeEvents[s.event]+' '+signed(s.relative))+
      (s.interval==null?'':'<small>Δ '+fmt(s.interval)+' s</small>')).join('') || '<span>No supported sequence</span>';
    $('.we-contents').innerHTML=`
      <div class="we-head"><label>Episode<select id="weEpisode">${options(items.map(a=>[a.id,a.run+' · '+a.incident+' · '+a.road+' · '+modes[a.mode]]),ep.id)}</select></label>
       <div class="actions"><button data-edit>Edit</button><button data-copy>Copy setup</button><button data-csv>Export group CSV</button></div></div>
      <div class="we-head"><h3>Event evidence ledger</h3>${jump(ep.anchor,'Reference '+fmt(ep.anchor)+' s')}</div>
      <p class="hint">Study time relative to the reference, in seconds. The right edge is excluded. Select a marker to review the sample.</p>
      <div class="we-grid we-heading"><span>Observation</span><div class="we-times"><span>${signed(ep.from)}</span><span>${signed(ep.to)}</span></div><span>Outcome</span></div>
      ${rows.filter(r=>r.status!=='unknown').map(({rule,status,reason,point,other,relative,coverage,verifiedAt,screening})=>{
        const position=relative==null?null:percent(relative);
        const marker=(p,x)=>p?'<button class="we-mark" title="Review '+e(episodeEvents[rule.event])+' at '+fmt(p.time)+' s" style="left:'+x+'%" data-time="'+p.time+'">'+e(signed(p.time-ep.anchor))+'</button>':'';
        const origin=percent(0);
        return `<div class="we-grid">
          <div><b>${e(episodeEvents[rule.event])}</b><small>${rule.source?e(rule.key)+' · '+e(tests[rule.test])+' '+e(rule.value??''):rule.annotation?'Coded observation':''}</small></div>
          <div class="we-strip" data-status="${status}">${origin>=0&&origin<=100?'<i style="left:'+origin+'%"></i>':''}
           ${marker(point,position)}${other?.point&&other.point.time!==point?.time?marker(other.point,percent(other.point.time-ep.anchor)):''}</div>
          <div><b class="we-result" data-status="${status}">${statuses[status]}</b><small>${point?signed(relative)+' · ':''}${coverage!=null?fmt(coverage*100)+'% observed':''}</small></div>
          <div class="we-reason">${e(reason)}${other?' · Check '+e(statuses[other.status]):''}
          ${showEvidence(point,'Source')}${showScreen(screening,'Source',point)}
          ${showEvidence(other?.point,'Check')}${showScreen(other?.screening,'Check',other?.point)}
          ${status==='observed'?'<button type="button" class="we-check" data-verify="'+rule.event+'">'+(verifiedAt?'Verified · undo':'Mark verified')+'</button>':''}</div>
        </div>`;
      }).join('')}
      ${unresolved.length?'<details><summary>Eligibility unknown · '+unresolved.length+'</summary><p>'+unresolved.map(r=>episodeEvents[r.rule.event]).join(', ')+'</p></details>':''}
      <p class="hint">An observed match is a sample or a coded event. Censored matches have incomplete evidence. Conflicts and censored matches stay out of intervals.</p>
      ${probe?`<div class="we-probe"><h3>Authority · ${e(probe.axis)}</h3><p>Logged ${e(probe.logged)} · Response ${e(probe.belief)} · Confidence ${e(probe.confidence)}%</p>${showEvidence(probe.answer,'Response')}${showEvidence(probe.actual,'Logged')}</div>`:ep.belief?'<p class="hint">No eligible timed response with confidence.</p>':''}
      <h3>Matched runs · ${e(ep.incident)} · ${e(ep.road)}</h3>
      <p class="hint">Each row follows its own eligibility rules and window. Δ is elapsed time from the previous observed event. The coded mode is a study label.</p>
      ${counts.length?`<details class="we-counts"><summary>Opportunities and exclusions</summary>
       <p>Each eligible rule contributes one opportunity. Observable runs have at least one supported match or fully observed absence. Verification is a reviewer decision.</p>
       ${counts.map(c=>`<div><b>${episodeEvents[c.event]}</b><span>${c.eligible} eligible · ${c.observable} observable in ${c.runs} ${c.runs===1?'run':'runs'} · ${c.candidates} matched · ${c.verified} verified</span>
       <small>${c.none} no match · ${c.censored} censored · ${c.missing} missing · ${c.conflict} conflict</small></div>`).join('')}</details>`:''}
      ${group.map(ledger=>`<div class="we-match"><b>${e(ledger.ep.run)} · ${modes[ledger.ep.mode]}</b><small>[${fmt(ledger.ep.from)}, ${fmt(ledger.ep.to)}) s</small>${diff(ledger)}<div>${sequence(ledger)}</div></div>`).join('')}`;
    $('#weEpisode').onchange=ev=>{active=ev.target.value;display();};
    $('[data-edit]').onclick=()=>editor(ep);
    $('[data-copy]').onclick=()=>editor({...ep,id:null,run:''});
    $('[data-csv]').onclick=()=>ctx.download('interaction-episodes.csv',episodeCSV(group),'text/csv');
    for(const button of $$('[data-verify]'))button.onclick=()=>{
      const event=button.dataset.verify,row=rows.find(r=>r.rule.event===event);
      const at=new Date().toISOString();
      const verified=(ep.verified||[]).filter(v=>v.event!==event);
      if(!row.verifiedAt)verified.push({event,at,signature:row.signature});
      const after={...ep,verified};
      study.episodes=items.map(item=>item===ep?after:item);
      study.audit.push({at,id:ep.id,action:row.verifiedAt?'episode.unverify':'episode.verify',before:ep,after});
      ctx.save();display();
    };
    for(const button of $$('[data-time]'))button.onclick=()=>{ctx.time=Number(button.dataset.time);ctx.go('review');};
  }
  function editor(previous){
    const ep=previous||{run:study.sources.find(s=>s.trial)?.trial||study.code,anchor:ctx.time,from:0,to:5,mode:'unknown',rules:[]};
    const input=(key,title,numeric=false)=>'<label>'+title+'<input name="'+key+'" required '+(numeric?'type="number" step="any"':'maxlength="128"')+' value="'+e(ep[key])+'"></label>';
    const b=ep.belief;
    const intended=[...(ep.intended||[])];
    const answerFields=channels.some(c=>/^(belief_|believed_|response_)/.test(c.key));
    host.innerHTML=`<div class="we-root"><form class="panel">
      <div class="we-head"><h2>${ep.id?'Edit':'New'} interaction episode</h2><button type="button" data-cancel>Cancel</button></div>
      <div class="we-fields">${input('run','Run code')}${input('incident','Incident code')}${input('road','Road condition')}
        <label>Coded mode<select name="mode">${options(Object.entries(modes),ep.mode)}</select></label>
        <label>Reference from<select id="weAnchor">${options([['','Study time'],...annotations.map((a,i)=>[String(i),a.label+' · '+fmt(a.start)+' s'])],'')}</select></label>
        ${input('anchor','Reference (s)',true)}${input('from','Start relative (s)',true)}${input('to','End relative (s)',true)}</div>
      <details class="we-plan" ${intended.length?'open':''}><summary>Intended stages · optional</summary><p>Select each stage in your protocol order. Click a stage to remove it.</p><select aria-label="Add intended stage"></select><div></div></details>
      <h3>Observation rules</h3><p class="hint">Set eligibility for this run. Select a direct signal or coded observation. “Equals” finds a matching sample. “Enters value” needs a change from a different valid sample. Numeric tests use aligned units. Edits clear verification.</p>
      ${Object.entries(episodeEvents).map(([event,name])=>{
        const rule=ep.rules.find(r=>r.event===event)??{};
        const annotation=annotations.findIndex(a=>a.id===rule.annotation);
        const opts=Object.entries(tests).filter(([k])=>event==='mode'?k==='change':['hand','foot','road','stable'].includes(event)?['equals','onset'].includes(k):true);
        return `<div data-event="${event}" class="we-rule">
          <div><b>${name}</b><select class="we-eligible" aria-label="${name} eligibility">${options([['unknown','Unknown'],['yes','Eligible'],['no','Not applicable']],rule.eligible??'unknown')}</select></div>
          <div class="we-fields we-criteria">
            <label>Evidence<select class="we-source">${channelOpts(c=>allowed[event].test(c.key),position(rule.source,rule.key))}${options(annotations.map((a,i)=>['a'+i,'Coded · '+a.label+' · '+fmt(a.start)+' s']),'a'+annotation)}</select></label>
            <label>Test<select class="we-test">${options(opts,rule.test)}</select></label>
            <label>Value<input class="we-value" value="${e(rule.value)}" maxlength="128"></label>
            <label>Check against<select class="we-witness"></select></label>
          </div></div>`;
      }).join('')}
      ${answerFields||b?`<details class="we-belief" ${b?'open':''}><summary>Authority response · optional</summary><p class="hint">Use only a directly elicited response with confidence on a 0–100 scale. Align the logged axis at the response timestamp.</p>
        <label><input type="checkbox" name="elicited" ${b?'checked':''}> I confirm these responses were elicited</label>
        <div class="we-fields"><label>Axis<select name="axis">${options([['lateral','Lateral'],['longitudinal','Longitudinal']],b?.axis)}</select></label>
        <label>Response<select name="answer">${channelOpts(c=>/^(belief_|believed_|response_)/.test(c.key),position(b?.responseSource,b?.responseKey))}</select></label>
        <label>Confidence<select name="confidence">${channelOpts(c=>/^confidence(?:_|$)/.test(c.key),position(b?.responseSource,b?.confidenceKey))}</select></label>
        <label>Authority source<select name="authority">${options(prepared.map(p=>[p.source.id,p.source.label]),b?.authoritySource)}</select></label></div></details>`:''}
      <p role="alert"></p>
      <div class="we-head"><button class="primary" type="submit">Save episode</button>${ep.id?'<button type="button" data-remove>Delete</button>':''}</div>
    </form></div>`;
    const form=$('form'),field=key=>form.elements.namedItem(key);
    function plan(){
      const select=$('.we-plan select');
      select.innerHTML=options([['','Add stage'],...Object.entries(episodeEvents).filter(([key])=>!intended.includes(key))],'');
      select.onchange=()=>{if(select.value)intended.push(select.value);plan();};
      $('.we-plan div').innerHTML=intended.map((k,i)=>'<button type="button">'+(i+1)+' · '+episodeEvents[k]+' ×</button>').join('');
      $$('.we-plan button').forEach((btn,i)=>btn.onclick=()=>{intended.splice(i,1);plan();});
    }
    plan();
    $('#weAnchor').onchange=ev=>{if(ev.target.value!=='')field('anchor').value=annotations[ev.target.value].start;};
    $('[data-cancel]').onclick=display;
    for(const div of $$('[data-event]')){
      const eligible=div.querySelector('.we-eligible'),evidence=div.querySelector('.we-source'),test=div.querySelector('.we-test'),value=div.querySelector('.we-value'),witness=div.querySelector('.we-witness');
      function update(){
        const c=channels[evidence.value];
        div.querySelector('.we-criteria').hidden=eligible.value!=='yes';
        value.parentElement.hidden=!c||test.value==='change';
        test.parentElement.hidden=!c;
        const alternatives=channels.filter(d=>d.key===c?.key && d.source!==c.source);
        witness.parentElement.hidden=!alternatives.length;
        witness.innerHTML=options([['','No check'],...alternatives.map(d=>[d.source,d.name])],witness.value||ep.rules.find(r=>r.event===div.dataset.event)?.witness);
      }
      eligible.onchange=test.onchange=evidence.onchange=update;update();
    }
    function commit(after) {
      const episodes=all().filter(a=>a.id!==ep.id);
      if(after)episodes.push(after);
      validateEpisodes(episodes);
      study.episodes=episodes;
      study.audit.push({id:after?.id||ep.id,at:new Date().toISOString(),action:after?ep.id?'episode.edit':'episode.create':'episode.delete',before:ep.id?ep:null,after});
      active=after?.id;
      ctx.save();display();
    }
    if(ep.id)$('[data-remove]').onclick=ev=>{
      if(ev.target.textContent==='Delete')ev.target.textContent='Confirm delete';else commit(null);
    };
    form.onsubmit=ev=>{
      ev.preventDefault();
      try{
        const val=k=>field(k).value.trim();
        const draft={id:ep.id||crypto.randomUUID(),run:val('run'),incident:val('incident'),road:val('road'),mode:val('mode'),
          anchor:field('anchor').valueAsNumber,from:field('from').valueAsNumber,to:field('to').valueAsNumber};
        draft.intended=intended;
        draft.rules=$$('[data-event]').map(div=>{
          const get=k=>div.querySelector('.we-'+k).value;
          const rule={event:div.dataset.event,eligible:get('eligible')};
          if(rule.eligible!=='yes')return rule;
          const selected=get('source'),c=channels[selected];
          if(selected.startsWith('a'))rule.annotation=annotations[Number(selected.slice(1))].id;
          else if(c)Object.assign(rule,{source:c.source,key:c.key,test:get('test'),value:get('value').trim(),witness:get('witness')||null});
          return rule;
        });
        if(field('elicited')?.checked){
          const a=channels[val('answer')],c=channels[val('confidence')];
          if(!a||!c||a.source!==c.source)throw Error('Use response and confidence from the same source.');
          draft.belief={elicited:true,axis:val('axis'),responseSource:a.source,responseKey:a.key,confidenceKey:c.key,authoritySource:val('authority')};
        }
        commit(draft);
      }catch(error){$('[role=alert]').textContent=error.message;}
    };
  }
  display();
  return ()=>{};
}
