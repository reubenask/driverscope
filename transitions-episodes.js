// Half-open comparison intervals on the simulation clock. Only an explicit
// request opens an episode. The deadline and predicted stop time are plans:
// only journal events can establish a response, braking or standstill.
export function episodes(run,width=5){
 const {events,elapsed}=run
 if(!Number.isFinite(width)||width<=0)throw new RangeError('Choose a positive comparison window.')
 if(!Number.isFinite(elapsed)||elapsed<0||!Array.isArray(events)||
  events.some((e,i)=>!Number.isFinite(e?.t)||e.t<0||e.t>elapsed||(i&&e.t<events[i-1].t)))
  throw new RangeError('Check the order and extent of the simulated event times.')

 const requests=[]
 events.forEach((e,i)=>{if(e.type==='request')requests.push(i)})
 let availableFrom=0
 return requests.map((position,index)=>{
  const {t:request,deadline=null}=events[position]
  const next=requests[index+1]??events.length
  let until=events[next]?.t??elapsed
  let response=null,braking=null,stopped=null,outcome='pending'
  for(let i=position+1;i<next;i++){
   const e=events[i]
   if(e.type==='braking'&&braking===null){
    braking=e.t
    outcome=e.trigger==='timeout'?'timeout':'interrupted'
   }
   if(e.type==='stopped'&&braking!==null&&stopped===null)stopped=e.t
   if(e.type!=='takeover'||e.source!=='driver')continue
   if(braking===null){
    // The engine processes a confirmation exactly on the deadline first.
    if(e.trigger!=='response')continue
    response=e.t
    outcome='responded'
   }else{
    // A restart after standstill cannot answer the previous request.
    until=e.t
    if(stopped===null&&(e.trigger==='late'||e.trigger==='override')){
     response=e.t
     if(outcome==='timeout')outcome='late'
    }
   }
   break
  }
  const start=Math.max(availableFrom,request-width)
  const end=braking??response??until
  const resolved=outcome!=='pending'
  const before={start,end:request,complete:start===request-width}
  const during={start:request,end,complete:resolved}
  const after=resolved?{start:end,end:Math.min(end+width,until),complete:until>=end+width}:null
  // The next baseline must exclude the previous request and any subsequent
  // automatic stop. Its earliest usable instant is manual re-entry.
  availableFrom=braking===null?end:until
  return {index,request,deadline,response,braking,stopped,outcome,before,during,after}
 })
}

// Keep the input and the transfer separate. A driver may already own one
// axis, or touch a control without ever completing the handover. A button
// command records simulation time only. It gives no stabilization measure.
export function transferDetails(run,episode){
 const {request,index,outcome}=episode
 const events=run.events
 const initial=events.filter(e=>e.type==='request')[index]
 if(initial?.t!==request)throw Error('Check the request journal.')
 const time=e=>({t:e.t,delay:e.t-request})
 const axis=k=>({status:initial[k]==='Driver'?'retained':initial[k]!=='System'?'unknown':
  outcome==='pending'?'pending':'not-returned',t:null,delay:null})
 const detail={firstInput:null,steering:axis('steering'),pedals:axis('pedals'),complete:null,stabilization:'unmeasured'}
 for(let i=events.indexOf(initial)+1;i<events.length;i++){
  const e=events[i]
  if(e.type==='request'||e.type==='stopped')break
  if(e.source!=='driver')continue
  const takeover=e.type==='takeover'&&e.t===episode.response&&['response','late','override'].includes(e.trigger)
  if(!takeover&&!['steer','brake','accelerate'].includes(e.action))continue
  detail.firstInput??={...time(e),action:e.action??'manual',playback:e.playback??null,result:e.type}
  if(!takeover&&e.type!=='intervention')continue
  for(const k of ['steering','pedals']){
   if(initial[k]==='System'&&e[k]==='Driver'&&detail[k].t===null)detail[k]={status:'returned',...time(e)}
  }
  if(takeover){
   if(['steering','pedals','monitoring','fallback'].every(k=>e[k]==='Driver'))detail.complete=time(e)
   break
  }
 }
 return detail
}
