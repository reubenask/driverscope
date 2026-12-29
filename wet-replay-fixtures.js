// Entirely synthetic, unit-varied inputs for the review entry. No reference motion is injected at replay.
import {blankStudy,example} from './wet-example.js'
const round=n=>+n.toFixed(5)
const axes=['x','y','z']
function source(label,id,category,timeUnit,rateHz,spatial,anchors){
 return {label,id,filename:id+'.csv',sheet:'Generated',category,timeUnit,rateHz,spatial,anchors,provenance:'SIMULATED',headers:[],channels:[],rows:[],timeIndex:0}
}
function columns(s,time,fields){
 s.headers=[time,...fields.map(([name])=>name)]
 s.channels=fields.map(([,key,unit,type],i)=>({column:i+1,key,unit,type:type||'scalar',validityIndex:null}))
 return s
}
const anchor=(local,study)=>({local,study})
export function vehicleOnly(){
 const study=blankStudy('Vehicle replay','SYN-VEHICLE')
 const log=columns(source('Vehicle state','vehicle_state','vehicle','s',60,{calibrated:true,axes:'carla',frame:'world'},[anchor(0,0),anchor(12,12)]),'Elapsed seconds',[
  ['GPS velocity','speed','m/s'],['Steering sensor','wheel_angle','rad'],['Driver brake','human_brake','%'],['Driver accelerator','human_throttle','%'],
  ['Actual brake','applied_brake','%'],['Actual accelerator','applied_throttle','%'],['Lateral command','applied_steer','normalized'],
  ...axes.map(a=>['Location '+a,'vehicle_'+a,'m','vector']),['Road temp','surface_celsius','°C']
 ])
 for(let i=0;i<720;i++){
  const t=i/60,angle=Math.cos(t*1.14)*1.25,gas=14+6*Math.cos(t),brake=Math.max(0,13*Math.sin(t*1.4))
  log.rows.push([t,...[10+Math.cos(t),angle,brake,gas,brake,gas,angle/2,10*t+Math.sin(t),2*Math.sin(t*.6),0,17.2].map(round)])
 }
 study.sources=[log]
 return study
}
export function bodyOnly(duration=12){
 const study=blankStudy('Body and gaze','SYN-POSE')
 const pos={head:[0,690,0],neck:[0,547,0],chest:[0,365,45],pelvis:[0,0,110]}
 for(const [side,d] of [['left',-1],['right',1]])for(const [joint,xyz] of Object.entries({
  shoulder:[210*d,500,0],elbow:[250*d,265,-170],wrist:[180*d,395,-410],hand:[170*d,415,-455],
  hip:[105*d,0,90],knee:[165*d,15,-365],ankle:[150*d,-347,-575],heel:[150*d,-422,-590],toe:[150*d,-380,-775]
 }))pos[side+'_'+joint]=xyz
 const xyz=(name,unit)=>axes.map(a=>[name+' '+a.toUpperCase(),name+'_'+a,unit,'vector'])
 const body=columns(source('Body landmarks','pose','body','us',20,{calibrated:true,axes:'xyz',frame:'vehicle'},[anchor(3,0),anchor(duration+3,duration)]),'Device microseconds',[
  ...Object.keys(pos).flatMap(name=>xyz(name,'mm')),...['x','y','z','w'].map(a=>['Head orientation '+a,'head_q'+a,'unitless','pose']),
  ...xyz('gaze_origin','mm'),...xyz('gaze_dir','unitless')
 ])
 for(let i=0;i<duration*20;i++){
  const t=i/20,turn=.45*Math.sin(t*1.29),yaw=.7*Math.max(0,Math.sin(t*1.1)),row=[3000000+i*50000]
  for(const [key,[x,y,z]] of Object.entries(pos)){
   if(key==='right_wrist'&&t>=3&&t<3.5)row.push(null,null,null)
   else if(/_hand|_wrist/.test(key))row.push(x*Math.cos(turn)-(y-415)*Math.sin(turn),415+x*Math.sin(turn)+(y-415)*Math.cos(turn),z)
   else row.push(x,y,z)
  }
  row.push(0,Math.sin(yaw/2),0,Math.cos(yaw/2))
  if(t>=7.5&&t<8)row.push(null,null,null,null,null,null)
  else row.push(0,705,-85,-Math.sin(yaw),-.05,-Math.cos(yaw))
  body.rows.push(row.map(v=>v==null?null:round(v)))
 }
 const eye=columns(source('Scene camera gaze','image','eye','ms',30,{frame:'image',axes:'unknown',width:1920,height:1080,calibrated:true},[anchor(.25,0),anchor(duration+.25,duration)]),'Recording timestamp',[
  ['Gaze point X','gaze_x','px'],['Gaze point Y','gaze_y','px'],['Pupil left','pupil','mm'],['Area','aoi','label','categorical'],
  ...['x_min','y_min','x_max','y_max'].map(k=>['Area '+k,'aoi_'+k,'px']),['Fixation index','fixation_id','id','categorical'],['Gyroscope Y','imu_y','deg/s']
 ])
 eye.headers.push('Validity left')
 eye.channels.slice(0,-1).forEach(c=>c.validityIndex=11)
 for(let i=0;i<duration*30;i++){
  const t=i/30,side=Math.sin(t*1.1)>.55
  if(i>=225&&i<240)continue
  eye.rows.push([250+t*1000,(side?245:990)+55*Math.sin(t*6),460+40*Math.cos(t*5),3.7,side?'Mirror':'Road',...(side?[110,360,360,570]:[520,240,1450,680]),i%18<15?Math.floor(i/18):null,18*Math.sin(t*4),i%127<122?1:0])
 }
 study.sources=[body,eye]
 return study
}
export function fullExample(){
 const s=example()
 s.sources.push(bodyOnly(24).sources[0])
 s.sources[1].spatial={frame:'image',axes:'unknown',width:1920,height:1080,calibrated:true}
 return s
}
