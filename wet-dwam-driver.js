import {MathUtils} from 'three'
import {duration,supervisedSample,states} from './motion.js'
import {drawGuides} from './wet-dwam-guide.js'

const {clamp,smootherstep}=MathUtils
const rad=Math.PI/180

const targets=new Map(states.map(([,position,,,label])=>[label,position]))

// Use the same D01 scene clock for the synthetic signals and the rig. No
// geometry, inferred contact or rendered gaze is fed back into the scores.
export function illustratedPose(row,seconds){
 const t=clamp(Number.isFinite(seconds)?seconds:0,0,duration)
 const scene=supervisedSample(t)
 const humanSteering=row.mode==='Manual'||row.mode==='ACC'
 const humanPedals=row.mode==='Manual'||row.mode==='LKA'
 const k=Math.min(Math.floor(t*60),duration*60-1)
 const angle=(key,otherwise)=>{
  const value=row.poseFrames?.[key]?.[k]
  return Number.isFinite(value)?rad*value:otherwise
 }
 // Named areas use existing target positions. Keep the natural scan and
 // small eye movements between synthetic fixation events.
 const gazeTime=Math.min(t,duration-.0001)
 const event=row.gazeEvents?.find(a=>gazeTime>=a.start&&gazeTime<a.end)
 const named=targets.get(event?.area)
 const target=named&&event.area!==scene.zone?named.clone():scene.target
 let blink=scene.blink
 if(Array.isArray(row.blinkRanges)){
  blink=0
  for(const [a,b] of row.blinkRanges){
   if(t<a||t>=b||!(b>a))continue
   const x=(t-a)/(b-a)
   blink=Math.max(blink,smootherstep(x,0,.36)-smootherstep(x,.53,1))
  }
 }
 // Both hands remain on the rim in this experiment. When steering is
 // supported the simulator wheel stays stationary. With pedal support,
 // the foot is parked, independent of the scene's vehicle deceleration.
 return {t,area:event?.area,speed:scene.speed,vehicleBrake:scene.brake,steer:humanSteering?scene.steer:0,
  throttle:humanPedals?scene.throttle:0,brake:humanPedals?scene.brake:0,
  transfer:humanPedals?scene.transfer:0,lift:humanPedals?scene.lift:0,footRest:humanPedals?0:1,
  yaw:angle('yaw',scene.yaw),pitch:angle('pitch',scene.pitch),target,blink,
  leftRelease:0,rightRelease:0,jaw:scene.jaw,brow:scene.brow}
}


// Borrow the homepage canvas, its orbit controls and the existing rig.
// Keep the original DOM order, never allocate a second WebGL context.
export function mountDriver(host,row,stage){
 const canvas=document.getElementById('webgl'),viewer=document.getElementById('viewer')
 const graphics=viewer.querySelector('#graphics')
 const originalDisplay=graphics.style.display
 const anchor=document.createComment('home viewport')
 canvas.before(anchor)
 const label=viewer.getAttribute('aria-label')
 viewer.setAttribute('aria-label','Simulated driver. Drag to rotate or use the arrow keys.')
 host.append(canvas,viewer)
 graphics.style.display='block'
 stage.controls.autoRotate=false
 stage.camModel.setVisibility(0)
 const presets={orbit:'orbit',face:'face',eyes:'eyes',arms:'arms',hands:'hands',legs:'legs',feet:'pedals'}
 let time=0,pose,physical,changed=true,current='orbit'
 const layers={gaze:true,body:true,head:true,region:'all',indicator:null,eyeAvailable:true,motionAvailable:true}
 const invalidate=()=>{changed=true}
 const resize=()=>{
  if(!host.clientWidth)return
  stage.resize({phone:true,scale:Math.min(window.devicePixelRatio,2)})
  invalidate()
 }
 resize()
 const observer=new ResizeObserver(resize)
 observer.observe(host)
 stage.controls.addEventListener('change',invalidate)
 function view(key){
  if(!Object.hasOwn(presets,key))return
  current=key
  stage.camera.zoom=key==='orbit'?1.02:1
  stage.setup(presets[key],true)
  invalidate()
 }
 function keydown(e){
  if(e.key==='Home'){view(current);return}
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const cam=stage.camera,delta=cam.position.clone().sub(stage.controls.target)
  const up=cam.up.clone().normalize(),side=up.clone().cross(delta).normalize()
  const spin=e.key==='ArrowLeft'||e.key==='ArrowRight'
  delta.applyAxisAngle(spin?up:side,(e.key==='ArrowRight'||e.key==='ArrowUp'?.085:-.085))
  if(Math.abs(delta.clone().normalize().dot(up))<.995)cam.position.copy(stage.controls.target).add(delta)
  stage.controls.update()
 }
 viewer.addEventListener('keydown',keydown)
 function render(now){
  const moved=stage.update(now)
  if(pose&&(moved||changed)){
   stage.render(pose,null)
   drawGuides(graphics,stage,pose,physical,layers,presets[current])
   changed=false
  }
 }
 return {
  update(next,t,vehicle){
   time=t;row=next
   physical=illustratedPose(row,time)
   if(vehicle)Object.assign(physical,vehicle)
   pose=stage.driver.pose(physical)
   stage.pedals.setPose(physical)
   invalidate()
  },
  render,view,
  guides(options){
   for(const key of Object.keys(layers)){
    if(!Object.hasOwn(options,key)||layers[key]===options[key])continue
    layers[key]=options[key]
    invalidate()
   }
  },
  dispose(){
   observer.disconnect()
   stage.controls.removeEventListener('change',invalidate)
   viewer.removeEventListener('keydown',keydown)
   viewer.setAttribute('aria-label',label)
   graphics.style.display=originalDisplay
   anchor.replaceWith(canvas,viewer)
  }
 }
}
