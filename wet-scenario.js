// Scenario matching is a ledger of researcher-supplied run metadata.
// It never joins signals across people or edits clocks/observations.
import {isPlaceholder} from './wet-time.js'
export const fieldNames={
 route:'Route',incident:'Incident',weather:'Outdoor weather',traffic:'Traffic',
 source:'Simulator / source',version:'Version',cue:'Cue time (s)',lux:'Room light (lx)'
}
const required=['route','incident','weather','traffic','source','version']
const num=x=>Number.isFinite(x)&&x>=0
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=160&&!isPlaceholder(x)
const assert=(ok,message)=>{if(!ok)throw Error(message)}
const equal=(a,b)=>a.trim()===b.trim()
function checkContext(c,planned){
 assert(c&&typeof c==='object','Describe the scenario.')
 for(const k of required)assert(!planned&&c[k]===null||text(c[k]),'Check '+fieldNames[k]+'. Leave unrecorded observations blank.')
 for(const k of ['cue','lux'])assert(!planned&&c[k]===null||num(c[k]),'Check '+fieldNames[k]+'. Blank means unrecorded.')
}
export function validateScenarios(data){
 if(data===undefined)return
 assert(data?.schema==='driverscope.scenarios/1'&&Array.isArray(data.runs)&&data.runs.length<=5000,'Invalid scenario ledger or more than 5,000 runs.')
 const {plan:p,runs}=data
 checkContext(p,true)
 assert(num(p.timeTolerance)&&num(p.lightTolerance),'Enter nonnegative timing and light tolerances.')
 assert(['within','parallel'].includes(p.design)&&['RECORDED','SIMULATED'].includes(p.provenance),'Choose a design and provenance.')
 assert(text(p.A)&&text(p.B)&&!equal(p.A,p.B),'Give the two conditions distinct names.')
 const ids=new Set()
 for(const r of runs){
  checkContext(r,false)
  assert(text(r.run)&&text(r.person)&&!ids.has(r.run.trim())&&['A','B'].includes(r.arm),'Use unique run codes, participant codes and a declared condition.')
  ids.add(r.run.trim())
  assert(['UNKNOWN','SIMULATED','RECORDED','ESTIMATED','LIVE'].includes(r.provenance),'Check run provenance.')
  assert((r.note===null||text(r.note))&&(r.exclude===null||text(r.exclude))&&(r.timeError===null||num(r.timeError)),'Check the evidence reference, time uncertainty and exclusion.')
 }
}
function compare(p,r){
 const differences=[],unknown=[]
 for(const k of required){
  if(r[k]===null)unknown.push(fieldNames[k])
  else if(!equal(r[k],p[k]))differences.push(fieldNames[k])
 }
 if(r.provenance==='UNKNOWN')unknown.push('Provenance')
 else if(r.provenance!==p.provenance)differences.push('Provenance')
 if(!r.note)unknown.push('Evidence reference')
 const cueDelta=r.cue==null?null:r.cue-p.cue
 const luxDelta=r.lux==null?null:r.lux-p.lux
 if(luxDelta==null)unknown.push(fieldNames.lux)
 else if(Math.abs(luxDelta)>p.lightTolerance+1e-10)differences.push(fieldNames.lux)
 if(cueDelta==null||r.timeError==null)unknown.push('Cue time or uncertainty')
 else {
  const d=Math.abs(cueDelta)*1000
  if(d-r.timeError>p.timeTolerance+1e-7)differences.push(fieldNames.cue)
  else if(d+r.timeError>p.timeTolerance+1e-7)unknown.push('Cue tolerance overlaps uncertainty')
 }
 const status=differences.length?'Mismatch':unknown.length?'Unknown':'Comparable'
 return {run:r.run,person:r.person.trim(),arm:r.arm,condition:p[r.arm],status,cueDelta,luxDelta,differences,unknown,
   exclusion:r.exclude||(status==='Comparable'?null:status),included:false}
}
export function scenarioReport(data){
 validateScenarios(data)
 const rows=data.runs.map(r=>compare(data.plan,r)),groups=new Map(),assignments=new Map()
 // Excluding an observation cannot undo a participant's exposure.
 for(const r of rows){
  if(!assignments.has(r.person))assignments.set(r.person,new Set())
  assignments.get(r.person).add(r.arm)
 }
 for(const r of rows){
  if(r.exclusion)continue
  if(data.plan.design==='parallel'&&assignments.get(r.person).size>1){
   r.exclusion='Both arms in parallel design';continue
  }
  if(!groups.has(r.person))groups.set(r.person,[])
  groups.get(r.person).push(r)
 }
 for(const runs of groups.values()){
  const repeated=new Set(runs.map(r=>r.arm)).size!==runs.length
  const reason=repeated?'Select one attempt per condition':data.plan.design==='within'?
   runs.length!==2?'No comparable partner':null:null
  for(const r of runs){r.exclusion=reason;r.included=!reason}
 }
 const kept=rows.filter(r=>r.included)
 return {schema:'driverscope.matching/1',rows,total:rows.length,matched:kept.length,people:new Set(kept.map(r=>r.person)).size,
  A:kept.filter(r=>r.arm==='A').length,B:kept.filter(r=>r.arm==='B').length,
  comparable:rows.filter(r=>r.status==='Comparable').length,unknown:rows.filter(r=>r.status==='Unknown').length,
  mismatch:rows.filter(r=>r.status==='Mismatch').length}
}
export function exampleScenarios(){
 const same={route:'Loop 1',incident:'Cue',weather:'Clear',traffic:'Light',source:'Fictional rig',version:'1.0',cue:1,lux:300,provenance:'SIMULATED'}
 const run=(run,person,arm,changes)=>({...same,run,person,arm,exclude:null,note:'Fictional log '+run,timeError:10,...changes})
 return {schema:'driverscope.scenarios/1',plan:{...same,A:'Display A',B:'Display B',design:'within',lightTolerance:20,timeTolerance:100},
  runs:[run('R01','S01','A'),run('R02','S01','B',{cue:1.04,lux:312}),run('R03','S02','A'),run('R04','S02','B',{traffic:'Heavy'}),
   run('R05','S03','A',{lux:null}),run('R06','S03','B',{cue:1.095})]}
}
