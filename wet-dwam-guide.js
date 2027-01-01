// Project the rig for explanation only. The indicators come from the simulated
// signal streams, never from projected lengths, mesh positions or contact.
import {Vector3} from 'three'
import {draw} from './overlay.js'

const names={
 head:['Head angular velocity','Yaw activity','Pitch activity'],
 upper:['Left hand','Right hand','Left elbow','Right elbow','Left shoulder','Right shoulder'],
 lower:['Right lower leg','Right foot','Right ankle']
}
const ink={gaze:'#00756f',head:'#197564',upper:'#6843ad',lower:'#ba580c'}
const point=(a,b,k=.5)=>a.clone().lerp(b,k)

// End a leader on the inside of the frame when a mirror is beyond the camera.
function label(ctx,p,text,color,w,h,face,reserved){
 if(!p||!text||w<138||h<86)return
 ctx.save()
 ctx.font='600 '+(w<470?11:12)+'px Roboto, sans-serif'
 const width=ctx.measureText(text).width+20,height=24
 if(width>w-12){ctx.restore();return}
 // Prefer the side away from the eyes. A rearview caption otherwise
 // lands directly on the driver's face in the standard orbit view.
 const preferred=p.x>(insideFrame(face,w,h)?face.x:w/2)?1:-1
 const room=preferred===1?w-p.x:p.x
 const dx=room>width*.7?preferred:-preferred
 const x=Math.max(6,Math.min(w-width-6,p.x+(dx===1?20:-width-20)))
 let y=Math.min(h-height-5,Math.max(5,p.y+(p.y<42?20:-40)))
 if(insideFrame(face,w,h)&&x<face.x+24&&x+width>face.x-24&&y<face.y+23&&y+height>face.y-15)
  y=face.y+height+28<h?Math.max(p.y+16,face.y+23):Math.min(p.y-40,face.y-height-16)
 // Keep the full caption clear of the camera controls, including when
 // the driver occupies only half of a narrow display.
 let top=5,bottom=h-height-5
 for(const bar of reserved){
  if(x+width+5<=bar.left||x-5>=bar.right)continue
  if(bar.top<h/2)top=Math.max(top,bar.bottom+5)
  else bottom=Math.min(bottom,bar.top-height-5)
 }
 y=Math.min(bottom,Math.max(top,y))
 const end={x:Math.max(x+7,Math.min(x+width-7,p.x)),y:y>p.y?y:y+height}
 ctx.lineWidth=1.2;ctx.strokeStyle=color;ctx.beginPath()
 ctx.moveTo(p.x,p.y);ctx.lineTo(end.x,end.y);ctx.stroke()
 ctx.fillStyle='#fffffff2';ctx.strokeStyle=color+'55';ctx.lineWidth=1
 ctx.beginPath();ctx.roundRect(x,y,width,height,8);ctx.fill();ctx.stroke()
 ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=color
 ctx.fillText(text,x+10,y+height/2+.5)
 ctx.restore()
}
const insideFrame=(p,w,h)=>p&&p.x>=4&&p.x<=w-4&&p.y>=4&&p.y<=h-4

export function drawGuides(graphics,stage,pose,physical,options,view){
 const {region,indicator,eyeAvailable,motionAvailable}=options
 const gaze=options.gaze&&eyeAvailable
 const head=options.head&&motionAvailable
 const body=options.body&&motionAvailable
 const width=graphics.clientWidth,height=graphics.clientHeight
 if(!width||!height)return
 // Borrow the home overlay and eye/head ray clipping. The host's iris inset
 // and physical pedal contact annotations belong exclusively to the home view.
 const output={graphics,width,height,observer:true,expanded:true,scale:Math.min(devicePixelRatio,2)}
 draw(stage,pose,physical,{gaze,face:gaze,profileEye:true,head},view,output)
 const ctx=graphics.getContext('2d'),camera=stage.camera
 const project=v=>{
  const p=v.clone().project(camera)
  if(!(p.z>-1&&p.z<1))return null
  return {x:(p.x+1)*width*.5,y:(1-p.y)*height*.5}
 }
 const inside=p=>insideFrame(p,width,height)
 const picked=Number.isInteger(indicator)&&names[region]?.[indicator]
 const color=ink[region]
 const active=region==='all'
 const size=width<420?.83:1
 const headView=['orbit','face','eyes'].includes(view)
 let pin=null
 ctx.save()
 ctx.lineJoin='round';ctx.lineCap='round'
 function stroke(points,col,dash=false,bold=false){
  if(points.some(p=>!p))return
  ctx.save()
  if(dash)ctx.setLineDash([5*size,3.7*size])
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y)
  for(const p of points.slice(1))ctx.lineTo(p.x,p.y)
  const weight=(bold?2.7:1.7)*size
  ctx.lineWidth=weight+1.75*size;ctx.strokeStyle='#ffffffdf';ctx.stroke()
  ctx.lineWidth=weight;ctx.strokeStyle=col;ctx.stroke();ctx.restore()
 }
 function dot(p,col,hot=false){
  if(!inside(p))return
  if(hot){
   pin=p
   ctx.beginPath();ctx.arc(p.x,p.y,10*size,0,Math.PI*2)
   ctx.fillStyle=col+'33';ctx.fill();ctx.strokeStyle=col;ctx.lineWidth=1.5;ctx.stroke()
  }
  ctx.beginPath();ctx.arc(p.x,p.y,(hot?5:3.8)*size,0,Math.PI*2)
  ctx.fillStyle=col;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.5*size;ctx.stroke()
 }
 if(body&&['orbit','hands','arms'].includes(view)){
  // P_upper indicators 0–1 hands, 2–3 elbows, 4–5 shoulders, left then right.
  // The wrist is an unmarked bend in the path to the palm.
  const near=camera.position.x>0?0:1
  for(const side of [1-near,near]){
   const [shoulder,elbow,wrist,,palm]=pose[side?'right':'left'].map(project)
   const focus=region==='upper'&&picked&&indicator%2===side
   const dim=picked||(!active&&region!=='upper')
   ctx.globalAlpha=focus ? 1 : dim ? .26 : side===near||view==='hands' ? .98 : .63
   stroke([shoulder,elbow],ink.upper)
   stroke([elbow,wrist],ink.upper)
   stroke([wrist,palm],ink.upper)
   const joints=[palm,elbow,shoulder]
   for(let i=0;i<joints.length;i++)dot(joints[i],ink.upper,focus&&indicator===2*i+side)
  }
 }
 if(body&&['orbit','legs','pedals'].includes(view)){
  // P_lower uses the right shank, foot and ankle. The left foot and pedal
  // contact are diagnostics, not terms in the workload component.
  const [,knee,ankle,toe]=pose.legs.right
  const points=[point(knee,ankle),point(ankle,toe,.7),ankle].map(project)
  const focus=region==='lower'&&picked
  ctx.globalAlpha=active||region==='lower'?1:.26
  stroke([project(knee),points[2]],ink.lower,true,focus&&indicator===0)
  stroke([points[2],project(toe)],ink.lower,true,focus&&indicator===1)
  for(let i=0;i<points.length;i++)dot(points[i],ink.lower,focus&&indicator===i)
 }
 ctx.globalAlpha=1
 if(head&&headView&&region==='head'){
  // A short arc shows the selected anatomical plane, never an angular scale.
  const origin=pose.center.clone().addScaledVector(pose.faceDir,-.085)
  const axisPoint=(x,y,z)=>project(new Vector3(x,y,z).applyQuaternion(pose.q).add(origin))
  const yaw=indicator===1,pitch=indicator===2
  if(yaw||pitch){
   const side=camera.position.clone().sub(origin).dot(new Vector3(1,0,0).applyQuaternion(pose.q))>0?1:-1
   const arc=angle=>axisPoint(yaw?.145*Math.sin(angle):.105*side,pitch?.145*Math.sin(angle):.092,.145*Math.cos(angle))
   const points=Array.from({length:33},(_,i)=>arc(-.86+1.72*i/32))
   stroke(points,ink.head)
   dot(points[32],ink.head,true)
  }else dot(axisPoint(0,.074,0),ink.head,Boolean(picked))
 }
 if(picked&&pin){
  label(ctx,pin,picked,color,width,height,project(pose.center),stage.reserved)
 }else if(gaze&&headView&&physical.area&&pose.blink<.15){
  // Only a valid fixation names an AOI. The projected ray may continue
  // between fixations, but makes no claim about where attention is directed.
  const from=project(pose.center)
  let to=project(pose.target)
  if(inside(from)&&!inside(to)){
   let a=0,b=1
   for(let i=0;i<13;i++){
    const t=(a+b)/2
    if(inside(project(point(pose.center,pose.target,t))))a=t
    else b=t
   }
   to=project(point(pose.center,pose.target,a))
  }
  if(inside(from)&&inside(to)&&Math.hypot(from.x-to.x,from.y-to.y)>42)
   label(ctx,to,physical.area,ink.gaze,width,height,from,stage.reserved)
 }
 ctx.restore()
}
