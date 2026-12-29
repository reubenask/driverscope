import {episodeLedger,episodeEvents,validateEpisodes} from './wet-episodes.js'
import {timingOrder,isPlaceholder} from './wet-time.js'
import {blankStudy} from './wet-example.js'
import {exampleScenarios} from './wet-scenario.js'

const check=(v,m)=>{if(!v)throw Error(m)}
const text=v=>typeof v==='string'&&v.trim()&&v.length<=160&&!isPlaceholder(v)
const finite=Number.isFinite
export function validateAssertions(rules){
 if(rules===undefined)return
 check(Array.isArray(rules)&&rules.length<=40,'Use at most 40 research rules.')
 const seen=new Set()
 for(const r of rules){
  check(r&&[r.id,r.name,r.incident].every(text)&&!seen.has(r.id),'Enter a rule name, unique ID and incident code.')
  seen.add(r.id)
  check(['SIMULATED','RECORDED'].includes(r.provenance),'Choose one evidence origin.')
  check(finite(r.startMs)&&finite(r.endMs)&&r.startMs>=0&&r.startMs<r.endMs&&r.endMs<=86400000,'Use a positive window within 24 hours, starting at or after 0 ms.')
  for(const s of [r.cue,r.response]){
   check(s&&Object.hasOwn(episodeEvents,s.event)&&text(s.key)&&text(s.unit)&&text(s.test)&&typeof s.value==='string','Enter both channel names and aligned units.')
   check(s.error===null||(finite(s.error)&&s.error>=0&&s.error<=86400000),'Use a nonnegative timing bound in ms, or leave it unknown.')
   check(s.source===null||text(s.source),'Check the selected source ID.')
   check(s.test==='change'||text(s.value),'Supply the required value or threshold.')
  }
  validateEpisodes([{id:'validate',incident:r.incident,mode:'unknown',anchor:0,run:'run',road:'road',from:0,to:1,
   rules:[r.cue,r.response].map(({event,key,test,value})=>({event,key,test,value,source:'expected',eligible:'yes'}))}])
 }
}
function observation(point,prepared){
 if(!point)return null
 const col=prepared.find(p=>p.source.id===point.source)?.series.find(c=>c.key===point.key)?.column
 return JSON.stringify([point.source,col,point.index])
}
function outcome(r,ledger,prepared){
 const pair=[r.cue,r.response].map(def=>ledger.rows.find(row=>row.rule.event===def.event))
 const [cue,action]=pair
 const result={id:r.id,episode:ledger.ep.id,run:ledger.ep.run,road:ledger.ep.road,mode:ledger.ep.mode,
  from:ledger.start,to:ledger.end,trigger:cue?.point??null,response:action?.point??null,
  evidence:pair.map(x=>x?{rule:x.rule,status:x.status,coverage:x.coverage??null,alternate:x.other?.point??null}:null),timing:null}
 const decide=(status,reason)=>({...result,status,reason})
 const unknown=reason=>decide('Unknown',reason)
 function guard(index){
  const row=pair[index],d=index?r.response:r.cue,stage=episodeEvents[d.event]
  if(!row||row.status==='unknown')return unknown(stage+' eligibility unestablished')
  if(row.status==='ineligible')return decide('Ineligible',stage+' out of scope')
  const s=row.rule
  if(s.annotation||!s.source)return unknown(stage+' needs a direct source')
  if(d.key!==s.key||d.test!==s.test||(d.test!=='change'&&s.value.trim()!==d.value.trim())||
     (d.source!==null&&s.source!==d.source))return unknown(stage+' differs from the declared definition')
  for(const id of [s.source,s.witness].filter(Boolean)){
   const p=prepared.find(p=>p.source.id===id)
   if(!p||p.source.provenance!==r.provenance)return unknown(stage+' source absent or different provenance')
   if(!p.clock.known)return unknown(stage+' clock unestablished')
   const c=p.series.find(c=>c.key===d.key)
   if(!c||c.error||c.unit!==d.unit)return unknown(stage+' unit or channel unavailable')
  }
  if(!['observed','none'].includes(row.status))return unknown(stage+' · '+row.reason)
 }
 const invalid=guard(0)
 if(invalid)return invalid
 if(cue.status==='none')return decide('Ineligible','No trigger in a fully observed episode')
 const missing=guard(1)
 if(missing)return missing
 if(observation(cue.point,prepared)===observation(action.point,prepared))return unknown('The same observation cannot establish both stages')
 const t=timingOrder(action.point?.time,cue.point.time,r.response.error,r.cue.error)
 result.timing=t
 if(r.cue.error===null||r.response.error===null)return unknown('Timing uncertainty unspecified')
 if(action.status==='none'){
  const furthest=cue.point.time+(r.endMs+r.cue.error+r.response.error)/1000
  if(furthest>ledger.end+1e-9)return unknown('Episode ends before the deadline is fully observed')
  return decide('Not met','No qualifying sample through the deadline')
 }
 const eps=4*Number.EPSILON*Math.max(1,Math.abs(cue.point.time),Math.abs(action.point.time))*1000
 if(t.status==='ambiguous')return unknown('Event order is ambiguous')
 if(t.lowerMs>=r.startMs-eps&&t.upperMs<r.endMs-eps)return decide('Met','First match falls inside the window')
 if(t.upperMs<r.startMs-eps||t.lowerMs>=r.endMs-eps)return decide('Not met','First match falls outside the window')
 return unknown('Timing uncertainty crosses a boundary')
}
export function ruleReport(study,prepared){
 const rules=study.assertions??[]
 validateAssertions(rules)
 const ledgers=(study.episodes||[]).filter(ep=>rules.some(r=>r.incident===ep.incident)).map(ep=>episodeLedger(ep,prepared,study.annotations))
 const results=rules.map(rule=>{
  const rows=ledgers.filter(x=>x.ep.incident===rule.incident).map(x=>outcome(rule,x,prepared))
  const grouped=new Map()
  for(const row of rows){
   if(!row.trigger||row.status==='Ineligible')continue
   const key=observation(row.trigger,prepared)
   if(!grouped.has(key))grouped.set(key,[])
   grouped.get(key).push(row)
  }
  for(const group of grouped.values())if(group.length>1)for(const row of group){
   row.reason='Trigger reused in '+group.length+' episodes · Review overlapping definitions'
   row.status='Unknown'
  }
  const count=s=>rows.filter(x=>x.status===s).length
  const met=count('Met'),unmet=count('Not met')
  return {rule,rows,total:rows.length,met,unmet,evaluable:met+unmet,unknown:count('Unknown'),ineligible:count('Ineligible')}
 })
 return {schema:'driverscope.temporal-rules/1',semantics:'First matching samples in a coded episode. [startMs, endMs) from trigger. Bounds sum absolute timestamp uncertainties. No safety or compliance judgment.',results}
}
export function exampleAssertion(){
 return {id:'demo-brake',name:'First brake command after cue',incident:'Pulse',startMs:0,endMs:2000,provenance:'SIMULATED',
  cue:{event:'request',key:'tor',test:'equals',value:'1',unit:'state',source:null,error:15},
  response:{event:'human',key:'human_brake',test:'above',value:'5',unit:'%',source:null,error:15}}
}
export function evidenceStudy(){
 const study=blankStudy('Event evidence demo','SIM-EVENTS')
 study.scenarios=exampleScenarios()
 const r=exampleAssertion()
 study.assertions=[r]
 const source={id:'signals',filename:'fictional-stream.csv',sheet:'Synthetic',label:'Fictional control log',provenance:'SIMULATED',category:'vehicle',
  headers:['time_s','tor','human_brake'],timeIndex:0,timeUnit:'s',rateHz:50,anchors:[{local:0,study:0}],
  channels:[{column:1,key:'tor',unit:'state',type:'event'},{column:2,key:'human_brake',unit:'%',type:'scalar'}],rows:[]}
 study.sources=[source]
 study.episodes=[30,105,45,99,null].map((delay,n)=>{
  const at=n*4,run='Block '+(n+1)
  for(let i=0;i<200;i++){
   const brake=n===2&&i===60?null:delay!=null&&i>=50+delay?10:0
   source.rows.push([at+i/50,i===50&&delay!=null?'1':'0',brake])
  }
  return {id:'demo-'+n,run,incident:r.incident,road:'Synthetic road',mode:'unknown',anchor:at,from:0,to:4,
   rules:[r.cue,r.response].map(({event,key,test,value})=>({event,key,test,value,eligible:'yes',source:source.id}))}
 })
 return study
}
