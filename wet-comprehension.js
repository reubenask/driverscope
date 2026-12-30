import {validCode} from './research-codes.js'

const now=()=>new Date().toISOString()
const stamp=s=>typeof s==='string' && Number.isFinite(Date.parse(s))
const check=(v,m='Invalid comprehension record.')=>{if(!v)throw Error(m)}
const code=s=>validCode(s)?s.toUpperCase():''
const validTime=v=>Number.isInteger(v)&&v>=0
const fields=['lateral','longitudinal','availability']
const validChoice=(field,value)=>field==='availability'?['yes','no','unsure'].includes(value):['human','machine','unsure'].includes(value)
const same=(a,b)=>a && Object.entries(b).every(([k,v])=>a[k]===v)
const names=['manual','steering','pedal','combined']

// Rows 0..3 rotate a Williams square. In each block of 8, both training
// groups receive each row once. Sorting codes makes a pasted list reorder-safe.
export function makeRoster(codes,seed,delaySeconds){
  check(Number.isInteger(seed)&&seed>0&&seed<=0xffffffff,'Use a seed from 1 to 4294967295.')
  check(Number.isInteger(delaySeconds)&&delaySeconds>=0&&delaySeconds<=604800,'Choose a whole number of seconds from 0 to 604800.')
  check(Array.isArray(codes)&&codes.length&&codes.length<=1000&&codes.every(validCode),
    'Enter 1–1,000 codes. Start with a letter or digit and use up to 32 letters, digits, hyphens or underscores.')
  check(new Set(codes.map(code)).size===codes.length,'Each participant must have a unique code.')
  let state=seed
  function next(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state}
  function shuffle(items){
    const copy=items.slice()
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor((i+1)*next()/4294967296)
      ;[copy[i],copy[j]]=[copy[j],copy[i]]
    }
    return copy
  }
  const numbers=[0,1,2,3],order=shuffle(numbers)
  const sequence=row=>[0,1,3,2].map(offset=>order[(row+offset)%4]).join('')
  let rows,first,complements
  const assignments=shuffle(codes.slice().sort()).map((participant,i)=>{
    const perPerson=next()||next()
    if(i%8===0){rows=numbers.slice();first=perPerson>=2147483648;complements=[[],[]]}
    const feedback=(i%2===0)===first
    // Each participant's seed draws from the remaining eligible orders.
    // The second half of a block receives the other group's unused rows.
    const pool=i%8<4?rows:complements[Number(feedback)]
    const row=pool.splice(Math.floor(pool.length*perPerson/4294967296),1)[0]
    if(i%8<4)complements[Number(!feedback)].push(row)
    return {participant,seed:perPerson,feedback,condition:feedback?'FEEDBACK':'NO_FEEDBACK',
      training:sequence(row),transfer:sequence((row+1)%4)}
  })
  return {version:2,seed,delaySeconds,assignments}
}

export function validateRoster(roster){
  check(roster?.version===2&&Array.isArray(roster.assignments))
  const rebuilt=makeRoster(roster.assignments.map(a=>a.participant),roster.seed,roster.delaySeconds)
  check(rebuilt.assignments.every((a,i)=>same(roster.assignments[i],a)),'The participant allocation does not match the saved seed.')
}

export const orderLabel=s=>Array.from(s,n=>names[n]).join(' → ')

// Only display cues and events reach the participant. These fictional glyphs
// encode engaged (solid), available (outline) and unavailable (dash).
const scenes={
  training:[
    ['A vehicle merges ahead. You tap the brake.','solid','solid','outline','outline'],
    ['The road curves. You tap the lane button.','outline','outline','solid','outline'],
    ['You enter a section with faded lane markings.','solid','solid','dash','solid'],
    ['Traffic clears. You press the resume button.','outline','outline','solid','solid']
  ],
  transfer:[
    ['You approach a work zone with no lane markings.','solid','outline','dash','outline'],
    ['A truck slows ahead. You cancel the speed setting.','solid','solid','solid','outline'],
    ['You make a sharp correction on a bend.','solid','solid','outline','solid'],
    ['The lane markings return. You tap the lane button.','dash','solid','solid','solid']
  ]
}
function cases(assignment,id){
  return ['training','transfer'].flatMap((phase,p)=>Array.from(assignment[phase],(index,k)=>{
    const [event,oldLane,oldSpeed,lane,speed]=scenes[phase][index]
    return {trialId:id+'-'+(p*4+k+1),phase,event,oldLane,oldSpeed,lane,speed,mode:names[index],
      lateral:lane==='solid'?'machine':'human',longitudinal:speed==='solid'?'machine':'human',
      availability:lane==='dash'?'no':'yes'}
  }))
}

export function startAssessment(roster,participant,session,runs=[]){
  const a=roster.assignments.find(item=>item.participant===participant)
  check(a && validCode(session),'Select a roster code and enter a short session code using letters, digits, hyphens or underscores.')
  check(!runs.some(r=>r.participant===participant&&code(r.session)===code(session)),'This session already exists. Resume it below or use a new session code.')
  const id=crypto.randomUUID()
  return {version:2,id,at:now(),participant,session,condition:a.condition,feedback:a.feedback,seed:a.seed,
    delaySeconds:roster.delaySeconds,trials:cases(a,id),releaseAt:null,answers:[],attempts:[]}
}

function identity(run,t){
  return {participant:run.participant,session:run.session,condition:run.condition,trialId:t.trialId}
}

export function present(run,at=now()){
  const t=run.trials[run.answers.length]
  check(t&&stamp(at)&&run.attempts.at(-1)?.status!=='open','This trial is unavailable.')
  if(t.phase==='transfer')check(run.releaseAt&&Date.parse(at)>=Date.parse(run.releaseAt),'The transfer delay is still active.')
  const attempt={...identity(run,t),attempt:run.attempts.length+1,trial:run.answers.length+1,
    presentedAt:at,status:'open',endedAt:null,elapsedMs:null}
  run.attempts.push(attempt)
  return attempt
}

export function noteChoice(run,field,value,ms){
  const a=run.attempts.at(-1)
  check(a?.status==='open'&&fields.includes(field)&&validChoice(field,value)&&validTime(ms))
  if(a[field+'FirstMs']===undefined){
    a[field+'FirstMs']=ms
    a[field+'First']=value
  }
  a[field]=value
}

export function interrupt(run,reason,ms,at=now()){
  const a=run.attempts.at(-1)
  if(a?.status!=='open')return false
  check(['hidden','left','restored'].includes(reason)&&stamp(at)&&(reason==='restored'?ms===null:validTime(ms)))
  Object.assign(a,{status:reason,endedAt:at,elapsedMs:ms})
  return true
}

function score(run,t,a,confidence){
  const result={...identity(run,t),trial:a.trial,attempt:a.attempt,at:a.endedAt,phase:t.phase,mode:t.mode,
    confidence,submissionMs:a.elapsedMs,trainingFeedback:t.phase==='training'&&run.feedback}
  for(const field of fields){
    const value=a[field]
    result[field+'Belief']=value
    result[field+'FirstMs']=a[field+'FirstMs']
    result[field+'Correct']=value==='unsure'?null:value===t[field]
  }
  result.correct=[a.lateral,a.longitudinal].includes('unsure')?null:result.lateralCorrect&&result.longitudinalCorrect
  return result
}

export function submitAssessment(run,confidence,ms,at=now()){
  const a=run.attempts.at(-1),t=run.trials[run.answers.length]
  check(a?.status==='open'&&t&&stamp(at)&&validTime(ms))
  check(fields.every(f=>validChoice(f,a[f])&&a[f+'FirstMs']<=ms),'Choose an answer for each item.')
  check(Number.isFinite(confidence)&&confidence>=0&&confidence<=100,'Enter confidence from 0 to 100%.')
  Object.assign(a,{status:'submitted',endedAt:at,elapsedMs:ms})
  const result=score(run,t,a,confidence)
  run.answers.push(result)
  if(run.answers.length===4)run.releaseAt=new Date(Date.parse(at)+1000*run.delaySeconds).toISOString()
  return result
}

// Reconstruct the display, assignment, first responses, deadlines and scores.
// Interrupted attempts never advance the schedule or count as an answer.
export function validateAssessment(run,roster){
  const assignment=roster?.assignments.find(a=>a.participant===run.participant)
  check(assignment&&run.condition===assignment.condition&&run.seed===assignment.seed&&run.feedback===assignment.feedback&&
    run.delaySeconds===roster.delaySeconds&&validCode(run.session)&&Array.isArray(run.answers)&&Array.isArray(run.attempts))
  const trials=cases(assignment,run.id)
  check(Array.isArray(run.trials)&&run.trials.length===8&&trials.every((t,i)=>same(run.trials[i],t)))
  const replay={...run,trials,answers:[],attempts:[],releaseAt:null}
  for(const a of run.attempts){
    check(stamp(a?.presentedAt))
    const expected=present(replay,a.presentedAt)
    for(const f of fields){
      if(a[f]===undefined){check(a[f+'FirstMs']===undefined&&a[f+'First']===undefined);continue}
      const ms=a[f+'FirstMs']
      check(a.elapsedMs===null||ms<=a.elapsedMs)
      noteChoice(replay,f,a[f+'First'],ms)
      noteChoice(replay,f,a[f],ms)
    }
    if(a.status==='submitted'){
      const answer=run.answers[replay.answers.length]
      check(answer&&stamp(a.endedAt)&&same(answer,submitAssessment(replay,answer.confidence,a.elapsedMs,a.endedAt)))
    }else if(a.status!=='open'){
      check(stamp(a.endedAt)&&interrupt(replay,a.status,a.elapsedMs,a.endedAt))
    }
    check(same(a,expected))
  }
  check(run.releaseAt===replay.releaseAt&&run.answers.length===replay.answers.length)
}
