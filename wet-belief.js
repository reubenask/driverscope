import {validCode} from './research-codes.js'
import {axes,displays,storyById,validateRules,rankStories,predict} from './belief-engine.js'
const check=(v,m='Invalid theory experiment record.')=>{if(!v)throw Error(m)}
export const options=['driver','system','unsure']
const timing=t=>Number.isInteger(t)&&t>=0
export function validateBelief(data){
 if(data===undefined)return
 check(data?.version===1&&Array.isArray(data.attempts))
 validateRules(data.rules)
 check(storyById(data.selected))
 check(Array.isArray(data.planned)&&data.planned.every(id=>storyById(id))&&new Set(data.planned).size===data.planned.length)
 const ids=new Set()
 for(const a of data.attempts){
  check(a&&[a.participant,a.session,a.condition].every(validCode)&&storyById(a.story))
  check(typeof a.id==='string'&&/^[a-z0-9-]{1,60}$/i.test(a.id)&&!ids.has(a.id))
  ids.add(a.id)
  validateRules(a.rules)
  check(typeof a.at==='string'&&Number.isFinite(Date.parse(a.at)))
  check(['complete','interrupted'].includes(a.status))
  check(['cancel','hidden','leave','unfinished',null].includes(a.reason))
  check(Array.isArray(a.exposures)&&a.exposures.length&&a.exposures.every((ms,i)=>timing(ms)&&(i===0?ms===0:ms>=a.exposures[i-1]+2000)))
  const size=storyById(a.story).events.length+1
  check(a.exposures.length<=size)
  if(a.probeMs!=null)check(a.exposures.length===size&&timing(a.probeMs)&&a.probeMs>=a.exposures.at(-1)+2000)
  check(a.first==null?a.firstMs===null:options.includes(a.first)&&timing(a.firstMs)&&timing(a.probeMs))
  if(a.status==='complete'){
   check(a.reason===null&&options.includes(a.answer)&&options.includes(a.first)&&timing(a.submitMs)&&a.submitMs>=a.firstMs)
   check(Number.isInteger(a.confidence)&&a.confidence>=0&&a.confidence<=100)
  }else check(a.reason&&a.answer===null&&a.confidence===null&&a.submitMs===null)
 }
}
// Incomplete attempts remain interrupted even if the browser closed before a response.
export function beginAttempt(codes,story,rules){
 check([codes.participant,codes.session,codes.condition].every(validCode),'Use codes of 1–32 letters or digits. Hyphens and underscores are allowed after the first character.')
 check(storyById(story))
 validateRules(rules)
 const {participant,session,condition}=codes
 return {id:crypto.randomUUID(),participant,session,condition,story,rules:structuredClone(rules),
  at:new Date().toISOString(),status:'interrupted',reason:'unfinished',exposures:[],probeMs:null,
  first:null,firstMs:null,answer:null,confidence:null,submitMs:null}
}
export function accuracy(a){
 if(a.status!=='complete'||a.answer==='unsure')return null
 const s=predict(storyById(a.story),a.rules)
 return a.answer===(s.active?'system':'driver')
}
const settings=r=>r.flatMap(m=>[m.name,m.silent,m.receipt,m.loss])
const ruleHeader=['A','B'].flatMap(k=>['name','silent_pct','receipt_pct','loss_pct'].map(s=>k+'_'+s))
export function screeningRows(rules,planned=[]){
 const rows=[['version','source','case','planned','axis','interface','event_sequence','timeline_s','visible_actions','dashboard','actual_path','actual_final','A_system','B_system','A_error','B_error','max_error','absolute_gap',...ruleHeader]]
 for(const s of rankStories(rules,'duel')){
  rows.push([1,'SIMULATED',s.id,planned.includes(s.id),axes[s.axis],displays[s.display],s.events.join(' > '),
   s.frames.map(f=>f.time).join('|'),s.frames.map(f=>f.action).join('|'),s.frames.map(f=>f.screen).join('|'),
   s.frames.map(f=>f.active?'system':'driver').join('|'),s.active?'system':'driver',...s.beliefs,...s.errors,s.risk,s.gap,...settings(rules)])
 }
 return rows
}
export function beliefRows(data){
 return [['version','source','attempt_id','started_utc','participant','session','condition','case','status','interruption','frame_onsets_ms','probe_onset_ms','first_answer','first_choice_ms','final_answer','confidence_pct','submit_ms','correct_binary','actual_final','A_system','B_system',...ruleHeader],
 ...data.attempts.map(a=>{
  const s=predict(storyById(a.story),a.rules)
  return [1,'PARTICIPANT_INPUT',a.id,a.at,a.participant,a.session,a.condition,a.story,a.status,a.reason,
   a.exposures.join('|'),a.probeMs,a.first,a.firstMs,a.answer,a.confidence,a.submitMs,accuracy(a),s.active?'system':'driver',...s.beliefs,...settings(a.rules)]
 })]
}
