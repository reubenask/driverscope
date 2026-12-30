// A frozen plan is an exported, content-digested copy. No network registration,
// trusted timestamp or external identity is involved.
const finite=Number.isFinite
const check=(v,m)=>{if(!v)throw Error(m)}
export function dryRun(settings){
 const {n,seed,baseline,effect,sd,rho,missing,unit}=settings
 check(Number.isInteger(n)&&n>=2&&n<=5000&&Number.isInteger(seed)&&seed>0&&seed<=4294967295,'Use 2–5,000 fictional codes and a positive 32-bit integer seed.')
 check([baseline,effect,sd,rho,missing].every(finite)&&sd>0&&Math.abs(rho)<=1&&missing>=0&&missing<=100&&typeof unit==='string'&&unit.trim(),'Supply an outcome unit, positive SD, correlation from −1 to 1 and missing percentage from 0 to 100.')
 let state=seed
 function uniform(){state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296}
 function z(){return Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform())}
 const rows=[],deltas=[]
 for(let i=1;i<=n;i++){
  const a=z(),b=rho*a+Math.sqrt(1-rho*rho)*z()
  const A=uniform()<missing/100?null:baseline+sd*a
  const B=uniform()<missing/100?null:baseline+effect+sd*b
  const delta=A===null||B===null?null:B-A
  check([A,B,delta].every(v=>v==null||finite(v)),'Check the outcome scale.')
  if(delta!==null)deltas.push(delta)
  rows.push(['SIM-'+String(i).padStart(4,'0'),A,B,delta])
 }
 const mean=deltas.length?deltas.reduce((a,b)=>a+b/deltas.length,0):null
 return {schema:'driverscope.dry/1',provenance:'SIMULATED',assumptions:{...settings},rows,mean,complete:deltas.length}
}
export function validateFreeze(study){
 if(study.freeze!==undefined){
  const f=study.freeze
  check(f&&typeof f.text==='string'&&/^[a-f0-9]{64}$/.test(f.digest)&&Array.isArray(f.deviations)&&f.deviations.every(d=>typeof d?.at==='string'&&typeof d?.note==='string'),'Invalid frozen protocol.')
  const snap=JSON.parse(f.text)
  check(snap?.schema==='driverscope.freeze/1'&&typeof snap.at==='string'&&Number.isFinite(Date.parse(snap.at))&&typeof snap.analysis==='string','Invalid plan snapshot.')
 }
 if(study.dry!==undefined)dryRun(study.dry)
}
export async function digest(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
// Capture the original time basis, validity and provenance along with the channel mapping.
// The observation rows themselves are retained in the study, not copied into the plan.
const definitions=study=>({
 theoryCases:study.belief?.planned??[],theoryRules:study.belief?.rules??[],participantRoster:study.protocol?.roster??[],
 scenarioPlan:study.scenarios?.plan??null,assertions:study.assertions??[],
 episodeDefinitions:(study.episodes||[]).map(({verified,...ep})=>ep),
 expectedTables:study.sources.map(({rows,...mapping})=>mapping)
})
export function evidenceChanges(study){
 if(!study.freeze)return {status:'unfrozen',changes:[]}
 const frozen=JSON.parse(study.freeze.text),current=definitions(study)
 const names={theoryCases:'Theory cases',theoryRules:'Theory rules',participantRoster:'Participant allocation',scenarioPlan:'Scenario criteria',assertions:'Event rules',episodeDefinitions:'Episode definitions',expectedTables:'Sources, clocks or mappings'}
 const changes=Object.keys(names).filter(k=>JSON.stringify(current[k])!==JSON.stringify(frozen[k]??(k==='scenarioPlan'?null:[]))).map(k=>names[k])
 if(frozen.mappingVersion!==1)changes.push('Earlier snapshot lacks complete source metadata')
 return {status:frozen.status,changes}
}
export async function freeze(study,analysis,status,recipe=null,at=new Date().toISOString()){
 check(!study.freeze,'A plan is already frozen. Record deviations below.')
 check(typeof analysis==='string'&&analysis.trim()&&['planned','exploratory'].includes(status),'Confirm the analysis and its status.')
 const {runs,...plan}=study.plan??{}
 const snap={schema:'driverscope.freeze/1',at,status,analysis,plan,code:study.code,sourceCount:study.sources.length,recipe,
  mappingVersion:1,...definitions(study)}
 const text=JSON.stringify(snap)
 return {text,digest:await digest(text),deviations:[]}
}
export function mountFreeze(host,ctx){
 const {study,escape:e}=ctx
 const q=s=>host.querySelector(s)
 const inputs=[['n','Fictional pairs',2,5000,1],['seed','Seed',1,4294967295,1],['baseline','Mean of A'],['effect','Mean difference B − A'],['sd','Common SD',0],['rho','Within-pair correlation',-1,1],['missing','Missing per observation (%)',0,100]]
 const snap=study.freeze?JSON.parse(study.freeze.text):null
 const render=()=>{
  host.innerHTML='<details class="panel"><summary>Freeze analysis plan</summary><p class="hint">Save a timestamped local copy with a SHA-256 digest. The computer clock and authorship are unverified. Keep an independent copy. No registry receives this plan.</p>'+
    (snap?'<p><b>'+e(snap.status)+' · '+e(snap.at)+'</b></p><p>'+e(snap.analysis)+'</p><small>'+e(study.freeze.digest)+'</small><button id="frozenJSON">Download snapshot</button><form id="deviation" class="stack"><label>Deviation from plan<textarea required maxlength="2000"></textarea></label><button>Log deviation</button></form><div id="deviations"></div>':
    '<form id="freeze" class="stack"><label>Analysis status<select name="status"><option value="exploratory">Exploratory</option><option value="planned">Planned before examining outcomes</option></select></label><label>Primary contrast, exclusions, missing data and analysis rule<textarea required name="analysis" maxlength="5000"></textarea></label><p class="hint">'+(study.plan?'Includes the current compiled plan.':'No compiled schedule yet. Only the analysis specification will be frozen.')+' '+(study.sources.length?'Sources already loaded. Declare prior access to results.':'')+'</p><button>Freeze once and download</button></form>')+
    '</details><details class="panel"><summary>Dry run a paired outcome</summary><p>Simulate two paired normal observations per fictional code. Missingness is independent for each value. This separate illustration assumes equal standard deviations. It does not estimate power or predict real responses.</p>'+
    '<form id="dry"><div class="grid">'+inputs.map(([k,label,min,max,step])=>'<label>'+label+'<input required type="number" step="'+(step||'any')+'" name="'+k+'" '+(min==null?'':'min="'+min+'" ')+(max==null?'':'max="'+max+'" ')+'value="'+e(study.dry?.[k])+'"></label>').join('')+
    '<label>Outcome unit<input required maxlength="32" name="unit" value="'+e(study.dry?.unit)+'"></label></div><div class="actions"><button>Generate synthetic pairs</button><small>Sample size not established.</small></div></form><div id="hypothetical"></div></details>'
  const download=()=>ctx.download('frozen-plan.json',JSON.stringify(study.freeze,null,2),'application/json')
  if(snap){
   q('#frozenJSON').onclick=download
   const list=()=>{q('#deviations').innerHTML=study.freeze.deviations.map(d=>'<p>'+e(d.at)+' · '+e(d.note)+'</p>').join('')}
   list()
   q('#deviation').onsubmit=event=>{
    event.preventDefault()
    const field=q('textarea'),note=field.value.trim()
    if(note){study.freeze.deviations.push({at:new Date().toISOString(),note});field.value='';ctx.save();list()}
   }
  }else q('#freeze').onsubmit=async ev=>{
   ev.preventDefault()
   const f=ev.currentTarget,button=f.querySelector('button')
   if(button.disabled)return
   button.disabled=true
   try{
    const r=ctx.lastAnalysis?.recipe
    const {summary,groups,event,...recipe}=r||{}
    const record=await freeze(study,f.elements.analysis.value,f.elements.status.value,r?recipe:null)
    if(ctx.study!==study||!host.isConnected)return
    study.freeze=record;ctx.save();download();ctx.render()
   }catch(error){ctx.notice(error.message,true);button.disabled=false}
  }
  function show(settings){
   const result=dryRun(settings)
   const pairs=result.rows.filter(row=>row[3]!=null).slice(0,100)
   const all=pairs.flatMap(r=>[r[1],r[2]])
   const low=Math.min(...all),high=Math.max(...all)
   const y=v=>120-100*(v-low)/(high-low||1)
   q('#hypothetical').innerHTML='<p><span class="badge">SIMULATED</span> '+result.complete+' / '+settings.n+' complete pairs · Mean B − A '+(result.mean===null?'unavailable':e(+result.mean.toPrecision(5))+' '+e(settings.unit))+'</p>'+
    (!pairs.length?'':'<svg viewBox="0 0 360 150" style="width:100%;max-height:230px" role="img" aria-label="Synthetic pairs, first 100 complete"><text x="60" y="146">A</text><text x="294" y="146">B</text>'+pairs.map(r=>'<path stroke="#00776f" opacity=".38" d="M66 '+y(r[1])+'L300 '+y(r[2])+'"/>').join('')+'</svg>')+
    '<button id="dryOut">Download simulated pairs</button>'
   q('#dryOut').onclick=()=>ctx.download('simulated-pairs.json',JSON.stringify({...result,columns:['code','A','B','B_minus_A']},null,2),'application/json')
  }
  q('#dry').onsubmit=ev=>{
   ev.preventDefault()
   try{
    const values=Object.fromEntries(new FormData(ev.currentTarget))
    for(const [k] of inputs)values[k]=Number(values[k])
    show(values);study.dry=values;ctx.save()
   }catch(err){ctx.notice(err.message,true)}
  }
  if(study.dry)show(study.dry)
 }
 render()
}
