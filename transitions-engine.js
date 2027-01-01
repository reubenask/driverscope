// Deterministic illustration on the simulator clock. The times and deceleration
// below are adjustable study assumptions, not approval or vehicle parameters.
import {styles} from './ar-styles.js'
import {modes as supportModes,systemControls} from './interaction-study.js'

export const roadLabels=Object.freeze({city:'City',highway:'Highway',country:'Country road',suburb:'Suburb',tunnel:'Tunnel'})
export const arFaults=Object.freeze({
 ok:'Working',off:'Unavailable',degraded:'Low contrast',stale:'Delayed cue',
 miss:'Missed detection',wrong:'Misplaced marker',conflict:'Conflicting status'
})
const actions={steer:'Steering input',accelerate:'Accelerator input',brake:'Brake input'}
export const modes=Object.freeze({
 manual:'Manual',steering:'Steering support',pedal:'Pedal support',combined:'Combined support',
 conditional:'Conditional driving',automated:'Automated driving',future:'Fully automated driving'
})
export function defaults(){
 return {arStyle:'quiet',arFault:'ok',roads:['city','highway','country'],weather:['clear','rain'],minVisibility:100,maxSpeed:130,
  markings:true,workZones:false,mapped:true,night:true,lead:10,timeout:10}
}

const control={manual:supportModes[0],steering:supportModes[1],pedal:supportModes[2],combined:supportModes[3]}
const owner=automated=>automated?'System':'Driver'
const systemFallback=mode=>mode==='automated'||mode==='future'
const valid=v=>Number.isFinite(v)&&v>=0
const known=b=>typeof b==='boolean'
const seconds=n=>Math.round(n*1e9)/1e9
const speedLoss=3*3.6 // km/h per second, linear controlled stop
function allocation(mode){
 const {steeringActive,pedalsActive}=systemControls(control[mode]??control.combined)
 return {mode,steering:owner(steeringActive),pedals:owner(pedalsActive),
  monitoring:owner(!Object.hasOwn(control,mode)),fallback:owner(systemFallback(mode))}
}

// In manual this reports the availability of the limited driving functions.
// Only check required criteria. A known hard exclusion wins over missing data.
function boundary(c,env,mode){
 const failures=[],missing=[]
 const check=(known,passes,name,why)=>{
  if(!known)missing.push(name)
  else if(!passes)failures.push(why)
 }
 if(env.emergency===true)return {odd:'outside',reason:'Immediate hazard'}
 check(env.sensor==='ok'||env.sensor==='fault',env.sensor==='ok','sensor status','Sensor fault')
 // A scripted manual-only zone applies even to the future concept.
 const suburb=typeof env.road==='string'&&env.road.toLowerCase()==='suburb'
 if(suburb||env.manualOnly===true)failures.push(suburb?'Manual only in the suburb':'Manual control required in this area')
 if(mode!=='future'){
  const allowed=(key,list,values,name)=>{
   const v=typeof env[key]==='string'?env[key].toLowerCase():''
   check(values.includes(v),list.some(item=>item.toLowerCase()===v),name,name+' outside limits')
  }
  if(!suburb)allowed('road',c.roads,['city','highway','country','tunnel'],'Road type')
  allowed('weather',c.weather,['clear','cloudy','windy','rain','snow','fog'],'Weather')
  check(valid(env.visibility),env.visibility>=c.minVisibility,'visibility','Visibility below '+c.minVisibility+' m')
  check(valid(env.speed),env.speed<=c.maxSpeed+1e-7,'speed','Speed above '+c.maxSpeed+' km/h')
  if(c.markings)check(known(env.markings),env.markings,'markings','Lane markings unavailable')
  if(c.mapped)check(known(env.mapped),env.mapped,'map coverage','Outside mapped area')
  if(!c.workZones)check(known(env.workZone),!env.workZone,'work zone','Roadworks ahead')
  if(!c.night)check(known(env.night),!env.night,'lighting','Night driving excluded')
 }
 if(failures.length)return {odd:'outside',reason:failures.join(' · ')}
 if(missing.length)return {odd:'unknown',reason:'Unknown '+missing.join(', ')}
 return {odd:'inside',reason:mode==='future'?'System available':'Within operating limits'}
}

const keyIn=(dict,key)=>typeof key==='string'&&Object.hasOwn(dict,key)
function validInput(input){
 if(!valid(input?.t))return false
 if(input.type==null||input.type==='mode')return keyIn(modes,input.mode)
 if(input.mode!=null)return false
 if(input.type==='display')return keyIn(styles,input.arStyle)&&input.arFault==null
 if(input.type==='fault')return keyIn(arFaults,input.arFault)&&input.arStyle==null
 if(input.type==='accept'||input.type==='decline')return input.offerAt==null||valid(input.offerAt)
 return keyIn(actions,input.type)
}
function validate(c,steps,inputs,end){
 if(!valid(end)||!Array.isArray(steps)||steps[0]?.t!==0||!Array.isArray(inputs))
  throw new RangeError('A drive must start at zero and have a finite review time.')
 if(![c.minVisibility,c.maxSpeed,c.lead,c.timeout].every(valid)||
  ![c.markings,c.mapped,c.workZones,c.night].every(known)||
  ![c.roads,c.weather].every(v=>Array.isArray(v)&&v.every(s=>typeof s==='string')))
  throw new RangeError('Check the operating limits and response times.')
 for(const [i,step] of steps.entries()){
  if(!valid(step?.t)||(i&&step.t<=steps[i-1].t)||!step.env||typeof step.env!=='object'||
   (step.mode!=null&&!keyIn(modes,step.mode))||(step.offer!=null&&!known(step.offer))||
   (step.offer&&(!step.mode||step.mode==='manual'))||(step.segment!=null&&(!Number.isInteger(step.segment)||step.segment<0))||
   (step.env.manualOnly!=null&&!known(step.env.manualOnly))||
   (step.arStyle!=null&&!keyIn(styles,step.arStyle))||(step.arFault!=null&&!keyIn(arFaults,step.arFault)))
   throw new RangeError('Invalid transition step '+(i+1))
 }
 if(!keyIn(styles,c.arStyle)||!keyIn(arFaults,c.arFault))throw new RangeError('Choose a windscreen display.')
 if(!inputs.every(validInput))throw new RangeError('Check the driving input and its time.')
}

// Replay scheduled checkpoints and explicit choices without accumulating frame
// deltas. No prediction is made from unscheduled events, driver pose or gaze.
// env.speed is the speed used for each ODD decision. An optional speedAt(t)
// samples the actual animation speed at an off-grid event, e.g. a timeout.
export function evaluate(config,steps,inputs,end){
 const c={...defaults(),...config}
 validate(c,steps,inputs,end)
 const ticks=new Set(),conditions=new Map(),commands=new Map()
 for(const step of steps){
  if(step.t<=end){ticks.add(step.t);conditions.set(step.t,step)}
 }
 // A later braking decision cannot move the forecast that caused it.
 // Keep each forecast until motion changes, then use the rebased route.
 let after=-1
 for(const row of [...(c.forecasts??[]),{steps,through:Infinity}]){
  for(const step of row.steps)if(step.planned){
   const at=Math.max(0,seconds(step.t-c.lead))
   if(at>after&&at<=row.through&&at<=end)ticks.add(at)
  }
  after=row.through
 }
 for(const input of inputs)if(input.t<=end){
  ticks.add(input.t)
  if(!commands.has(input.t))commands.set(input.t,[])
  commands.get(input.t).push(input)
 }

 const events=[]
 const reset={phase:'driving',requestAt:null,deadline:null,requestReason:null,partialAt:null,brakeStart:null,brakeSpeed:null,stopTime:null}
 const noOffer={offer:null,offerAt:null}
 const state={...allocation('manual'),...reset,...noOffer,segment:null,since:0,modeSince:0,
  arStyle:c.arStyle,arFault:c.arFault,arSince:0}
 let env=steps[0].env,t=0,driverOverride=false
 function eligibility(mode){
  const current=boundary(c,env,mode)
  if(current.odd==='inside'&&c.lead>0){
   for(const next of c.forecasts?.find(row=>t<=row.through)?.steps??steps){
    if(next.t<=t)continue
    if(seconds(next.t-c.lead)>t)break
    const predicted=boundary(c,next.env,mode)
    if(predicted.odd==='inside')continue
    // A later planned row may carry forward an earlier unannounced fault.
    // Do not use the later row to warn about the surprise in advance.
    if(!next.planned)break
    return {odd:'approaching',reason:predicted.reason,boundaryAt:next.t}
   }
  }
  return {...current,boundaryAt:null}
 }
 function speed(){
  if(state.phase==='stopped')return 0
  if(state.phase==='braking'&&!c.motion?.stops.has(state.brakeStart))
   return state.brakeSpeed===null?null:Math.max(0,state.brakeSpeed-speedLoss*(t-state.brakeStart))
  const value=typeof c.speedAt==='function'?c.speedAt(t):env.speed
  return valid(value)?value:null
 }
 function emit(type,detail,extra={}){
  events.push({t,type,...state,speed:speed(),source:'system',trigger:null,detail,...extra})
 }
 function expire(why){
  if(!state.offer)return
  const requested=state.offer
  Object.assign(state,noOffer)
  emit('expired',modes[requested]+' offer ended · '+why,{requested})
 }
 function offer(mode){
  const meta={requested:mode,source:'schedule'}
  if(state.phase!=='driving')return emit('denied','Offer unavailable · explicit manual control required',meta)
  if(state.mode===mode)return emit('unchanged',modes[mode]+' already active',meta)
  const next=eligibility(mode)
  if(next.odd!=='inside')return emit('denied',modes[mode]+' unavailable · '+next.reason,meta)
  state.offer=mode
  state.offerAt=t
  emit('offer',modes[mode]+' offered · current mode unchanged',meta)
 }
 function answer({type,playback,offerAt}){
  const requested=state.offer
  const meta={source:'driver',playback,requested,action:type}
  if(!requested||(offerAt!=null&&offerAt!==state.offerAt))
   return emit('denied','That offer is no longer available',meta)
  Object.assign(state,noOffer)
  if(type==='decline'){
   driverOverride=true
   return emit('declined',modes[requested]+' declined · current mode unchanged',meta)
  }
  emit('accepted',modes[requested]+' offer accepted',meta)
  change(requested,'driver',playback,type)
 }
 function brake(trigger,detail){
  expire('System stopping')
  const initial=speed(),motion=c.motion?.stops.get(t)
  Object.assign(state,{phase:'braking',since:t,steering:'System',pedals:'System',monitoring:'System',fallback:'System',
   brakeStart:t,brakeSpeed:initial,stopTime:initial===null?null:motion?.stopTime??seconds(t+initial/speedLoss)})
  emit('braking',detail,{trigger,...(motion?{brakeDeceleration:motion.deceleration}:{})})
 }
 function respond(){
  if(state.mode==='manual'||state.phase==='braking'||state.phase==='stopped')return
  if(env.emergency===true){
   brake('emergency','Immediate hazard · system stop')
   return
  }
  const forecast=state.odd==='approaching'
  if(state.odd==='inside')return
  const trigger=forecast||conditions.get(t)?.planned?'planned':'unexpected'
  if(systemFallback(state.mode)){
   if(!forecast)brake(trigger,'System-managed stop · '+state.reason)
   return
  }
  if(state.phase==='driving'){
   expire('Take control first')
   // A zero-lead planned exit is already at the boundary. Only
   // unexpected loss starts a fresh response interval there.
   const limit=state.boundaryAt??(trigger==='planned'?t:Infinity)
   const deadline=Math.min(seconds(t+c.timeout),limit)
   Object.assign(state,{phase:'request',since:t,requestAt:t,requestReason:state.reason,deadline})
   emit('request','Take control · '+state.reason,{trigger})
  }
 }
 function change(mode,source,playback=null,action=null){
  const meta={source,requested:mode,playback,...(action?{action}:{})},manual=mode==='manual'
  const deny=why=>emit('denied',modes[mode]+' unavailable · '+why,meta)
  if(driverOverride&&source==='schedule')return deny('Driver override remains active')
  if(state.phase!=='driving'&&source!=='driver')return deny('Explicit driver input required')
  if(state.segment!=null&&source==='schedule'&&manual&&state.mode!=='manual')
   return deny('Explicit driver confirmation required')
  if(!manual&&state.phase!=='driving')return deny('Confirm manual control first')
  const next=eligibility(mode)
  if(!manual&&next.odd!=='inside')
   return deny(next.odd==='approaching'?'Imminent boundary · '+next.reason:next.reason)
  if(state.mode===mode){
   if(source==='driver'&&manual&&state.segment!=null)driverOverride=true
   return emit('unchanged',modes[mode]+' already active',meta)
  }
  if(source==='driver')driverOverride=manual
  const missedDeadline=state.deadline!==null&&state.brakeStart!==null&&state.brakeStart>=state.deadline
  const prior=state.phase,latency=manual&&state.requestAt!==null?seconds(t-state.requestAt):null
  Object.assign(state,allocation(mode),reset,next,{since:t,modeSince:t})
  const trigger=prior==='stopped'?'resume':prior==='braking'?(missedDeadline?'late':'override'):prior==='request'?'response':'voluntary'
  if(manual)emit('takeover',trigger==='resume'?'Driver restarted':(actions[action]?actions[action]+' · ':'')+'Manual control confirmed',
   {...meta,trigger,missedDeadline,latency:trigger==='resume'?null:latency})
  else emit('mode',modes[mode]+' active',meta)
 }
 // These buttons simulate requesting one axis. The route still supplies
 // motion. Actual steering angles and pedal forces cannot be inferred.
 function intervene({type,playback}){
  const action=actions[type],axis=type==='steer'?'steering':'pedals'
  const meta={source:'driver',action:type,axis,playback}
  if(state.phase==='braking'||state.phase==='stopped')
   return emit('denied',action+' · select Take control to resume manual driving',meta)
  if(state[axis]==='Driver')return emit('input',action+' · already controlled by driver',meta)
  expire('Driver intervention')
  const retained=axis==='steering'?'pedal':'steering'
  if(state[axis==='steering'?'pedals':'steering']==='Driver')
   return change('manual','driver',playback,type)
  driverOverride=true
  Object.assign(state,allocation(retained),eligibility(retained),{modeSince:t})
  // A partial response cannot satisfy the request or restart its timer.
  if(state.phase==='request')state.partialAt??=t
  else state.since=t
  emit('intervention',action+' · '+modes[retained]+' remains active',meta)
 }
 function windscreen(row,source){
  const meta={source,playback:row.playback??null}
  const edit=valid(row.editedAfter)&&row.editedAfter>t?' · edited after viewing '+row.editedAfter.toFixed(2)+' s':''
  if(row.arStyle!=null&&(source==='driver'||row.arStyle!==state.arStyle)){
   if(state.arStyle!==row.arStyle)state.arSince=t
   state.arStyle=row.arStyle
   emit('display','Windscreen · '+styles[row.arStyle]+edit,meta)
  }
  if(row.arFault!=null&&(source==='driver'||row.arFault!==state.arFault)){
   if(state.arFault!==row.arFault)state.arSince=t
   state.arFault=row.arFault
   emit('fault','Windscreen · '+arFaults[row.arFault]+edit,meta)
  }
 }
 function refresh(step){
  const previous=state.odd,lastReason=state.reason
  Object.assign(state,eligibility(state.mode))
  if(t===0)emit('start','Manual control at start')
  else if(previous!==state.odd||state.reason!==lastReason){
   const available=state.odd==='inside'
   emit(available?'available':'boundary',state.reason,
    {trigger:env.emergency?'emergency':step?.planned||state.odd==='approaching'?'planned':'unexpected'})
  }else if(step)emit('environment',state.reason)
 }
 // Response at the exact deadline counts. A later response is a brake
 // override. The stopped state is latched until an explicit manual restart.
 function advance(limit,inclusive){
  for(;;){
   const due=state.phase==='request'?state.deadline:state.phase==='braking'?state.stopTime:null
   if(due===null||due>limit||(!inclusive&&due===limit&&state.phase==='request'))return
   t=due
   if(state.phase==='request')brake('timeout',state.partialAt==null?'No response · system stop':'Incomplete takeover · system stop')
   else{
    Object.assign(state,{phase:'stopped',since:t})
    emit('stopped','Stationary · explicit driver restart required')
   }
  }
 }
 for(const time of [...ticks].sort((a,b)=>a-b)){
  advance(time,false)
  t=time
  const step=conditions.get(t)
  // Only distance-based timelines know which later road changes were
  // physically reached. On a fixed clip keep the initiating limit latched.
  if(step)env=step.env
  const latched=state.phase==='braking'||state.phase==='stopped'
  const reached=!latched||c.motion?.stops.has(state.brakeStart)
  if(reached||commands.get(t)?.some(i=>i.mode==='manual')){
   const active=step??steps.findLast(row=>row.t<=t)
   const segment=active.segment??state.segment
   if(segment!==state.segment)expire('Segment ended')
   state.segment=segment
   state.road=env.road??null
   state.weather=env.weather??null
   state.scene=active.scene??null
   if(reached)refresh(step)
  }
  if(state.offer){
   const check=eligibility(state.offer)
   if(check.odd!=='inside')expire(check.reason)
  }
  if(reached&&step&&(step.arStyle!=null||step.arFault!=null))windscreen(step,'schedule')
  respond()
  if(step?.mode!=null&&!(time===0&&step.mode==='manual')){
   if(!step.offer||state.offer!==step.mode){
    expire('New mode request')
    if(step.offer)offer(step.mode)
    else change(step.mode,'schedule')
   }
  }
  for(const input of commands.get(t)??[]){
   if(input.type==='display'||input.type==='fault'){
    windscreen(input,'driver')
    continue
   }
   if(input.type==='accept'||input.type==='decline')answer(input)
   else if(keyIn(actions,input.type))intervene(input)
   else{
    expire('Driver mode request')
    change(input.mode,'driver',input.playback)
   }
   if(keyIn(styles,input.arStyleAtInput)&&input.arStyleAtInput!==state.arStyle){
    events.at(-1).detail+=' · original AR setting at input · '+styles[input.arStyleAtInput]
   }
  }
  respond()
  advance(time,true)
 }
 advance(end,true)
 t=end
 return {state:{...state,speed:speed()},events}
}
