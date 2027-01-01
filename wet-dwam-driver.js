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
 const maxDistance=stage.controls.maxDistance,far=stage.camera.far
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
 const primary={camera:stage.camera,controls:stage.controls,surface:viewer,graphics,host,direct:true,whole:true}
 let second,visible=[],width,height
 const resize=()=>{
  visible=[primary,second].filter(v=>v?.host.clientWidth&&v.host.clientHeight)
  if(!visible.length)return
  // Keep the original surface inside the single visible camera. In a pair
  // it spans the deck, underneath both independently focusable overlays.
  const both=visible.length===2
  const root=both?second.deck:visible[0].host
  if(canvas.parentElement!==root)root.prepend(canvas)
  if(host.clientWidth&&host.clientHeight){
   width=host.clientWidth;height=host.clientHeight
  }
  // A very narrow camera needs more viewing distance to fit the same
  // body region. Prevent the orbit limit from silently cropping it, which
  // would also leave the user zoomed in after returning to an even split.
  for(const v of visible){
   const scale=Math.max(1,v.host.clientHeight/v.host.clientWidth)
   v.controls.maxDistance=maxDistance*scale
   v.camera.far=Math.max(far,v.controls.maxDistance+5)
  }
  stage.resize({phone:true,width:width||root.clientWidth,height:height||root.clientHeight,
   scale:Math.min(window.devicePixelRatio,2)})
  if(second&&visible.includes(second))second.resize()
  const box=canvas.getBoundingClientRect()
  const sx=canvas.clientWidth/box.width,sy=canvas.clientHeight/box.height
  for(const v of visible){
   const r=v.surface.getBoundingClientRect()
   v.viewport={x:Math.round((r.left-box.left)*sx),y:Math.round((r.top-box.top)*sy)}
   // Reserve the actual button and selector bounds when a pane resizes.
   // Reading them here avoids measuring the toolbar on every animation tick.
   const tools=v.host.parentElement.querySelectorAll('.vp-actions,#vp-detail,.ct-views')
   v.reserved=Array.from(tools,tool=>{
    const b=tool.getBoundingClientRect()
    return {left:(b.left-r.left)*sx,right:(b.right-r.left)*sx,top:(b.top-r.top)*sy,bottom:(b.bottom-r.top)*sy}
   })
  }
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
  const active=e.currentTarget===viewer?primary:second
  if(e.key==='Home'){
   e.preventDefault()
   if(active===primary)view(current)
   else{second.resize(presets[second.key]);invalidate()}
   return
  }
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  const {camera:cam,controls}=active,delta=cam.position.clone().sub(controls.target)
  const up=cam.up.clone().normalize(),side=up.clone().cross(delta).normalize()
  const spin=e.key==='ArrowLeft'||e.key==='ArrowRight'
  delta.applyAxisAngle(spin?up:side,(e.key==='ArrowRight'||e.key==='ArrowUp'?.085:-.085))
  if(Math.abs(delta.clone().normalize().dot(up))<.995)cam.position.copy(controls.target).add(delta)
  controls.update()
 }
 viewer.addEventListener('keydown',keydown)
 function detach(){
  if(!second)return
  observer.unobserve(second.host)
  observer.unobserve(second.deck)
  second.controls.removeEventListener('change',invalidate)
  second.controls.dispose()
  second.surface.removeEventListener('keydown',keydown)
  second.surface.remove()
  second=null
 }
 function pair(target,key='hands'){
  if(!target){detach();resize();return}
  if(!Object.hasOwn(presets,key))return
  if(target!==second?.host){
   detach()
   const surface=document.createElement('div'),overlay=document.createElement('canvas')
   surface.id='dw-second-viewer'
   surface.setAttribute('role','region')
   surface.tabIndex=0
   overlay.id='dw-second-graphics'
   overlay.setAttribute('aria-hidden','true')
   surface.append(overlay);target.append(surface)
   const deck=host.closest('#dw-deck,.ct-stage')
   second={...stage.rigObserver(surface),host:target,graphics:overlay,deck,direct:true,whole:true}
   surface.addEventListener('keydown',keydown)
   second.controls.addEventListener('change',invalidate)
   observer.observe(target)
   observer.observe(deck)
  }
  if(second.key!==key){
   second.key=key
   const title={orbit:'Whole driver',face:'Face',eyes:'Eyes',arms:'Arms',hands:'Steering wheel',legs:'Legs',feet:'Pedals'}[key]
   second.surface.setAttribute('aria-label',title+' · drag or use arrow keys to rotate, pinch or scroll to zoom, Home to reset')
   second.resize(presets[key])
  }
  resize()
 }
 function render(now){
  if(!visible.length)return
  const moved=visible.includes(primary)&&stage.update(now)
  const paired=second&&visible.includes(second)
  const rotated=paired&&second.controls.update()
  if(!pose||!(moved||rotated||changed))return
  if(paired){
   // Direct GPU viewports reuse the existing pose, meshes and shadow pass.
   // Drawing the overlay with each camera keeps contact lines registered.
   stage.renderObservers(pose,visible,undefined,0,false)
  }else stage.render(pose,null)
  for(const camera of visible){
   drawGuides(camera.graphics,camera,pose,physical,layers,presets[camera===primary?current:camera.key])
  }
  changed=false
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
  render,view,pair,resize,
  guides(options){
   for(const key of Object.keys(layers)){
    if(!Object.hasOwn(options,key)||layers[key]===options[key])continue
    layers[key]=options[key]
    invalidate()
   }
  },
  dispose(){
   detach()
   observer.disconnect()
   stage.controls.maxDistance=maxDistance
   stage.camera.far=far
   stage.camera.updateProjectionMatrix()
   stage.controls.removeEventListener('change',invalidate)
   viewer.removeEventListener('keydown',keydown)
   viewer.setAttribute('aria-label',label)
   graphics.style.display=originalDisplay
   anchor.replaceWith(canvas,viewer)
  }
 }
}
