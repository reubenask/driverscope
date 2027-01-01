// Deterministic illustration on the simulator clock. The times and deceleration
// below are adjustable study assumptions, not approval or vehicle parameters.
import {styles} from './ar-styles.js'
import {modes as supportModes,systemControls} from './interaction-study.js'

export const roadLabels=Object.freeze({city:'City',highway:'Highway',country:'Country road',suburb:'Suburb'})
export const modes=Object.freeze({
 manual:'Manual',steering:'Steering support',pedal:'Pedal support',combined:'Combined support',
 conditional:'Conditional driving',automated:'Automated driving',future:'Fully automated driving'
})
export function defaults(){
 return {arStyle:'quiet',roads:['city','highway','country'],weather:['clear','rain'],minVisibility:100,maxSpeed:130,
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
 // This scripted residential segment is always reserved for the driver.
 if(env.road==='suburb')failures.push('Manual only in the suburb')
 if(mode!=='future'){
  const allowed=(key,list,values,name)=>{
   const v=typeof env[key]==='string'?env[key].toLowerCase():''
   check(values.includes(v),list.some(item=>item.toLowerCase()===v),name,name+' outside limits')
  }
  if(env.road!=='suburb')allowed('road',c.roads,['city','highway','country'],'Road type')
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

function validate(c,steps,inputs,end){
 if(!valid(end)||!Array.isArray(steps)||steps[0]?.t!==0||!Array.isArray(inputs))
  throw new RangeError('A drive must start at zero and have a finite review time.')
 if(![c.minVisibility,c.maxSpeed,c.lead,c.timeout].every(valid)||
  ![c.markings,c.mapped,c.workZones,c.night].every(known)||
  ![c.roads,c.weather].every(v=>Array.isArray(v)&&v.every(s=>typeof s==='string')))
  throw new RangeError('Check the operating limits and response times.')
 for(const [i,step] of steps.entries()){
  if(!valid(step?.t)||(i&&step.t<=steps[i-1].t)||!step.env||typeof step.env!=='object'||
   (step.mode!=null&&!Object.hasOwn(modes,step.mode)))throw new RangeError('Invalid transition step '+(i+1))
 }
 const display=key=>typeof key==='string'&&Object.hasOwn(styles,key)
 if(!display(c.arStyle))throw new RangeError('Choose a windscreen display.')
 for(const input of inputs)if(!valid(input?.t)||(input.type==='display'
  ?!display(input.arStyle)||input.mode!=null:!Object.hasOwn(modes,input.mode)))
  throw new RangeError('Check the driving input and its time.')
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
  if(step.planned){
   const at=Math.max(0,seconds(step.t-c.lead))
   if(at<=end)ticks.add(at)
  }
 }
 for(const input of inputs)if(input.t<=end){
  ticks.add(input.t)
  if(!commands.has(input.t))commands.set(input.t,[])
  commands.get(input.t).push(input)
 }

 const events=[]
 const reset={phase:'driving',requestAt:null,deadline:null,requestReason:null,brakeStart:null,brakeSpeed:null,stopTime:null}
 const state={...allocation('manual'),...reset,since:0,modeSince:0,arStyle:c.arStyle}
 let env=steps[0].env,t=0,driverOverride=false
 function eligibility(mode){
  const current=boundary(c,env,mode)
  if(current.odd==='inside'&&c.lead>0){
   for(const next of steps){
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
  if(state.phase==='braking')return state.brakeSpeed===null?null:Math.max(0,state.brakeSpeed-speedLoss*(t-state.brakeStart))
  const value=typeof c.speedAt==='function'?c.speedAt(t):env.speed
  return valid(value)?value:null
 }
 function emit(type,detail,extra={}){
  events.push({t,type,...state,speed:speed(),source:'system',trigger:null,detail,...extra})
 }
 function brake(trigger,detail){
  const initial=speed()
  Object.assign(state,{phase:'braking',since:t,steering:'System',pedals:'System',monitoring:'System',fallback:'System',
   brakeStart:t,brakeSpeed:initial,stopTime:initial===null?null:seconds(t+initial/speedLoss)})
  emit('braking',detail,{trigger})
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
   // A zero-lead planned exit is already at the boundary. Only
   // unexpected loss starts a fresh response interval there.
   const limit=state.boundaryAt??(trigger==='planned'?t:Infinity)
   const deadline=Math.min(seconds(t+c.timeout),limit)
   Object.assign(state,{phase:'request',since:t,requestAt:t,requestReason:state.reason,deadline})
   emit('request','Take control · '+state.reason,{trigger})
  }
 }
 function change(mode,source,playback=null){
  const meta={source,requested:mode,playback},manual=mode==='manual'
  const deny=why=>emit('denied',modes[mode]+' unavailable · '+why,meta)
  if(driverOverride&&source==='schedule')return deny('Driver override remains active')
  if(state.phase!=='driving'&&source!=='driver')return deny('Explicit driver input required')
  if(!manual&&state.phase!=='driving')return deny('Confirm manual control first')
  const next=eligibility(mode)
  if(!manual&&next.odd!=='inside')
   return deny(next.odd==='approaching'?'Imminent boundary · '+next.reason:next.reason)
  if(state.mode===mode)return emit('unchanged',modes[mode]+' already active',meta)
  if(source==='driver')driverOverride=manual
  const missedDeadline=state.deadline!==null&&state.brakeStart!==null&&state.brakeStart>=state.deadline
  const prior=state.phase,latency=manual&&state.requestAt!==null?seconds(t-state.requestAt):null
  Object.assign(state,allocation(mode),reset,next,{since:t,modeSince:t})
  const trigger=prior==='stopped'?'resume':prior==='braking'?(missedDeadline?'late':'override'):prior==='request'?'response':'voluntary'
  if(manual)emit('takeover',trigger==='resume'?'Driver restarted':'Manual control confirmed',
   {...meta,trigger,missedDeadline,latency:trigger==='resume'?null:latency})
  else emit('mode',modes[mode]+' active',meta)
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
   if(state.phase==='request')brake('timeout','No response · system stop')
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
  // The road slows during the stop. Future scheduled clearances belong
  // to the original unbraked trajectory, so preserve the triggering limit
  // until a driver explicitly rejoins that trajectory.
  if(step)env=step.env
  const latched=state.phase==='braking'||state.phase==='stopped'
  if(!latched||commands.get(t)?.some(i=>i.mode==='manual')){
   state.road=env.road??null
   state.weather=env.weather??null
   state.scene=steps.findLast(row=>row.t<=t)?.scene??null
   if(!latched)refresh(step)
  }
  respond()
  if(step?.mode!=null&&!(time===0&&step.mode==='manual'))change(step.mode,'schedule')
  for(const input of commands.get(t)??[]){
   if(input.type==='display'){
    state.arStyle=input.arStyle
    const edit=valid(input.editedAfter)&&input.editedAfter>t?' · edited after viewing '+input.editedAfter.toFixed(2)+' s':''
    emit('display','Windscreen · '+styles[input.arStyle]+edit,{source:'driver',playback:input.playback??null})
   }else{
    change(input.mode,'driver',input.playback)
    if(Object.hasOwn(styles,input.arStyleAtInput)&&input.arStyleAtInput!==state.arStyle){
     events.at(-1).detail+=' · original AR setting at input · '+styles[input.arStyleAtInput]
    }
   }
  }
  respond()
  advance(time,true)
 }
 advance(end,true)
 t=end
 return {state:{...state,speed:speed()},events}
}
