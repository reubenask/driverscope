// External devices keep running through pauses. Never align those timestamps
// to the clipped simulation timeline using a single offset.
export function clockStudy(run){
 const {manifest:m,capture:c,id,participant,session,condition}=run
 if(!m||!c?.frames?.length)throw Error('This run has no recorded frame timing.')
 const headers=['submitted_ms','submitted_frame','clip_s','callback_ms','next_callback_ms','interval_ms','clamped_ms','focused']
 const units=['ms','count','s','ms','ms','ms','ms','state']
 const annotations=[]
 const mark=(ms,label,details)=>{
  if(Number.isFinite(ms))annotations.push({id:'mark_'+annotations.length,type:'point',start:ms/1000,end:null,
   rater:'DriverScope',label,notes:details})
 }
 for(const e of c.events)mark(e.ms,e.type,'Browser event · frame '+e.frame)
 for(const [i,a] of run.stops.entries())mark(a.submittedMs,'Answer '+(i+1),'Submitted after freeze at clip '+a.t+' s.')
 if(c.onset)mark(c.onset.submitted_ms,'Target eligible','First forward frame meeting the task rule.')
 for(const q of c.inputs)mark(q.browser_ms,'Report · '+q.result,'Input '+q.method+' · last submitted frame '+q.frame)
 annotations.sort((a,b)=>a.start-b.start)
 return {schema:'driverscope.wet/1',name:'AR device alignment · '+participant+' · '+condition,code:id,conditions:[],annotations,audit:[],
  sources:[{id:'ar_frames',label:'Browser submissions · continuous clock',trial:id,participantId:participant,sessionId:session,
   runId:id,condition,setupID:m.setupId,filename:'ar-clock-'+id+'.json',sheet:'Frames',category:'event',
   provenance:run.synthetic?'SIMULATED':'RECORDED',epoch:'Elapsed',timeIndex:0,timeUnit:'ms',rateHz:null,anchors:[{local:0,study:0}],
   clockLabel:'Monotonic browser time from Begin, including questions. Frame times are instants. Align device clocks independently.',
   headers,channels:headers.slice(1).map((key,i)=>({key,unit:units[i+1],column:i+1,type:'scalar',validityIndex:null})),
   rows:c.frames.map(([n,s,raf,submitted,next,interval,clamp,focus])=>[submitted,n,s,raf,next,interval,clamp,focus])}],
  ar:{id,participant,session,condition,experiment:m,clock:'browser',hardwareAlignment:'UNKNOWN',
   provenance:'Frame timing is browser evidence. Clip positions, object states and detection are simulated.',
   responses:run.stops,inputs:c.inputs,events:c.events,decisions:c.decisions,onset:c.onset,workload:c.workload}}
}
