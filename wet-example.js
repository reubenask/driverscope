export const schema='driverscope.wet/1'
export const modes=['manual','steering','pedal','combined']
export function blankStudy(name='Untitled study', code='') {
  return {schema,name,code,sources:[],annotations:[],audit:[],conditions:[]}
}
const round=n=>Math.round(n*1e6)/1e6
const channel=(key,unit,i,validityIndex=null)=>({column:i+1,key,unit,validityIndex})
export function example() {
  const study=blankStudy('Shared control study','DEMO-01')
  const labels=['Manual','Steering only','Pedal only','Combined']
  study.conditions=modes.map((mode,i)=>({id:'c'+i,mode,label:labels[i],start:i*6,end:(i+1)*6}))
  const common={provenance:'SIMULATED',sheet:'Generated'}
  const channels=[['speed','km/h'],['applied_steer','deg'],['applied_throttle','%'],['applied_brake','%'],
    ['human_steer','deg'],['machine_steer','deg'],['human_throttle','%'],['machine_throttle','%'],['human_brake','%'],['machine_brake','%'],
    ['lateral_authority','label'],['longitudinal_authority','label'],['mode','label'],['override','state'],['frame','frame']]
  const control={...common,id:'vehicle',label:'Vehicle controls',filename:'controls.csv',rateHz:60,headers:['time_s',...channels.map(c=>c[0])],
    channels:channels.map(([k,u],i)=>channel(k,u,i)),timeIndex:0,timeUnit:'s',anchors:[{local:0,study:0},{local:24,study:24}],rows:[]}
  for(let i=0;i<1440;i++){
    const t=i/60, m=Math.floor(t/6), steering=m%2===1, pedals=m>=2
    const turn=round(73*Math.sin(1.05*t)*Math.sin(t*.51)+12*Math.cos(3*t)), assist=round(turn*.52)
    const gas=round(20+14*Math.cos(.83*t)), brake=round(35*Math.max(0,Math.sin(.83*t)-.72))
    control.rows.push([t,round(46+6*Math.sin(.83*t)),steering?assist:turn,pedals?gas*.8:gas,pedals?brake*.75:brake,
      steering?null:turn,steering?assist:null,pedals?null:gas,pedals?gas*.8:null,pedals?null:brake,pedals?brake*.75:null,
      steering?'machine':'human',pedals?'machine':'human',modes[m],'none',i])
  }
  const clock=t=>.25+1.0001*t
  const gaze={...common,id:'eyes',label:'Eye samples',filename:'eyes.csv',headers:['time_ms','gaze_x','gaze_y','pupil','aoi','fixation_id','valid'],
    timeIndex:0,timeUnit:'ms',rateHz:30/1.0001,channels:['normalized','normalized','mm','label','id'].map((u,i)=>channel(['gaze_x','gaze_y','pupil','aoi','fixation_id'][i],u,i,6)),
    anchors:[0,12,24].map(t=>({local:clock(t),study:t})),rows:[]}
  for(let i=0;i<720;i++){
    if(i>=225 && i<240)continue
    const t=i/30, j=i%180, side=j>=66&&j<90, down=j>=138&&j<151, valid=j<119||j>=123
    const target=side?'Mirror':down?'Instruments':'Road'
    gaze.rows.push([clock(t)*1000,round((side?.16:.51)+.036*Math.sin(t*5)),round((down?.84:.43)+.03*Math.cos(t*2)),round(3.2+.22*Math.sin(t*2.7)),target,
      j%15<12?target+'-'+Math.floor(i/15):null,valid?1:0])
  }
  study.sources=[control,gaze]
  study.annotations=[{id:'sample1',type:'point',start:6,end:null,rater:'Demo',label:'Steering handover',notes:'Simulated transition'},
    {id:'sample2',type:'state',start:7.5,end:8,rater:'Demo',label:'Eye data gap',notes:'15 absent frames'}]
  study.audit=study.annotations.map(a=>({at:'2000-01-01T00:00:00Z',action:'create',id:a.id,before:null,after:{...a}}))
  return study
}
