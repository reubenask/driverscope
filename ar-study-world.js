import {makeWalker} from './ar-study-walker.js'
import {makeTrafficProp} from './ar-traffic-props.js'
import {localPoint} from './ar-traffic.js'
import {makeBreakdown} from './ar-breakdown.js'
import {makeDog} from './ar-study-dog.js'
import {makeDeer} from './ar-city-encounters.js'
import {makeInterchange} from './ar-interchange.js'
import {makeSlipRoad,sharedJunctions} from './ar-sliproad.js'
import {join} from './ar-encounters.js'
import {sequenceDrive,curvePosition,crossingStations} from './ar-sequence.js'
// Study foreground and HUD use exactly the same camera as the probe calculations.
// Only scripted road users are present. Extra background traffic would bias recall.
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {effectiveFog,landscape,precipitation,placeRoad} from './ar-street.js'
import {tunnelCover,tunnelSpans} from './ar-itinerary-street.js'
import {roadShape} from './ar-road-shape.js'
import {makePedestrian,makeCyclist} from './ar-city-people.js'
import {makeCar} from './ar-city-cars.js'
import {makeAmbulance} from './ar-city-encounters.js'
import {makeMotorcycle} from './ar-study-bike.js'
import {makeWorksite} from './ar-worksite.js'
import {windscreenRain} from './ar-glazing.js'
import {conditionPatch} from './environment-weather.js'
import {lightLevels} from './ar-scene-config.js'
import {eye,focal} from './ar-design.js'
import {rise,zoom} from './ar-draw.js'
import {width} from './ar-presentation.js'
import {createDashboard} from './ar-dashboard.js'
import {sample} from './motion.js'
import {cockpitSteer,handAngle} from './ar-cockpit-pose.js'
import {driverGlass} from './ar-cockpit-layout.js'
import {sketchActors} from './ar-sketch-props.js'
import {makeLinkRoad} from './ar-link-road.js'

const ego=5.75
export const backlogSite=Object.freeze({start:392,side:'right',length:40,equipment:'excavator',barrier:'concrete'})
export const fadedMarkings=(id,sceneTime)=>id==='concept-lost'&&sceneTime>=26
// Shared junction meshes are built once per recipe. Bend the physical
// vertices (also used by shadows) so crossing stripes, rails and temporary
// lane closures stay fixed to the same stations as actors and prompts.
function fitRoad(group,shape){
 const p=new T.Vector3(),up=new T.Vector3(0,1,0)
 group.updateMatrixWorld(true)
 group.traverse(mesh=>{
  if(!mesh.isMesh)return
  const matrix=mesh.matrixWorld,inverse=matrix.clone().invert()
  const {position,normal}=mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
   p.fromBufferAttribute(position,i).applyMatrix4(matrix)
   const q=shape.point(-p.z,p.x-ego)
   p.set(q.x,p.y,-q.z).applyMatrix4(inverse)
   position.setXYZ(i,p.x,p.y,p.z)
   if(normal){
    p.fromBufferAttribute(normal,i).transformDirection(matrix).applyAxisAngle(up,-q.h).transformDirection(inverse)
    normal.setXYZ(i,p.x,p.y,p.z)
   }
  }
  mesh.geometry.computeBoundingSphere()
 })
}
export function studyRoadLayout(id,pose){
 if(id?.startsWith('concept-'))return {pose,junction:['concept-left','concept-right','concept-redlight'].includes(id),
  unsignalled:['concept-redlight','concept-sudden','concept-siren'].includes(id)}
 return {pose,junction:id==='02'||id==='03'||id==='06',unsignalled:id==='04'||id==='03',twoLane:id==='12a'||id==='14a'}
}
function sign(){
 const group=new T.Group()
 const pole=new T.Mesh(new T.CylinderGeometry(.039,.055,2.2,12),new T.MeshStandardMaterial({color:0x9ca5ad,roughness:.5}))
 pole.position.set(0,1.1,-.04)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=256
 const c=canvas.getContext('2d')
 for(const [r,tint] of [[128,'#32383a'],[125,'#ffffff'],[120,'#cc2014'],[95,'#fcfcf6']]){
  c.beginPath();c.arc(128,128,r,0,Math.PI*2);c.fillStyle=tint;c.fill()
 }
 c.font='bold 131px sans-serif';c.textAlign='center';c.fillStyle='#192025';c.fillText('30',128,173)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const disc=new T.Mesh(new T.CircleGeometry(.45,64),new T.MeshBasicMaterial({map}))
 disc.position.y=2.15
 group.add(pole,disc)
 return group
}

export function studyCamera(driver=false){
 const camera=new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(50/(width*focal*zoom))),width/100,.06,480)
 camera.position.set(ego,eye,0)
 camera.setViewOffset(width,100,0,50-(driver?driverGlass.horizon:rise),width,100)
 camera.updateMatrixWorld()
 return camera
}
// Small, depth-tested projector halos. Their apparent size follows
// the lamp positions in the world, including the mirrored view.
function frontLamps(car){
 const lens=document.createElement('canvas')
 lens.width=lens.height=128
 const ctx=lens.getContext('2d'),glow=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [r,c] of [[0,'#ffffff'],[.11,'#ffffff'],[.2,'#daf1ffbf'],[.46,'#bde6ff37'],[1,'#c5ecff00']])glow.addColorStop(r,c)
 ctx.fillStyle=glow;ctx.fillRect(0,0,128,128)
 const material=new T.SpriteMaterial({map:new T.CanvasTexture(lens),transparent:true,blending:T.AdditiveBlending,depthWrite:false})
 const pair=new T.Group()
 for(const sign of [-1,1]){
  const lamp=new T.Sprite(material)
  lamp.position.set(sign*.616,.637,-2.46)
  lamp.scale.set(1.46,1.04,1);pair.add(lamp)
 }
 car.add(pair)
 return pair
}
let withRig
export function bindStudyRig(draw){withRig=draw}

// Use the same dashboard, hand solver, wheel and driver's eye point as home.
// Keep the gaze forward in studies so cue comparisons have a stable camera.
function makeCockpit(environment){
 const room=new T.Scene(),dash=createDashboard()
 room.environment=environment
 const eyeCam=new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(.63)),16/9,.122,4)
 const sky=new T.HemisphereLight(0xf6fbff,0xe6d8cd,1)
 const key=new T.DirectionalLight(0xfff9f5,2)
 key.position.set(-2.38,3.28,2.45)
 const fill=new T.DirectionalLight(0xe2efff,.7)
 fill.position.set(1.9,1.7,2.5)
 room.add(sky,key,fill,dash)
 const neutral=sample(0)
 const fixedEye=new T.Vector3()
 withRig(room,{...neutral,t:0,yaw:0,pitch:0,steer:0,leftRelease:0,rightRelease:0},pose=>fixedEye.copy(pose.center))
 return (renderer,s,scene,cover=0,shade=cover)=>{
  // The five-second concepts only approach a turn. Do not borrow a
  // completed manoeuvre (or an unobserved pedal input) from a study.
  const steer=scene.sketch||cover===1?0:cockpitSteer(s,scene)*(1-cover)
  const night=scene.light==='night',light=T.MathUtils.lerp(night?.2:scene.light==='dusk'?.6:1,.48,shade)
  sky.intensity=.94*light;key.intensity=2*light;fill.intensity=.62*light
  room.environmentIntensity=.33*light
  dash.userData.update(s.speed,null,night||shade>.8,false,false,0,'',s)
  const state={...neutral,t:s.sceneTime,yaw:0,pitch:0,blink:0,leftRelease:s.leftRelease??0,rightRelease:s.rightRelease??0,steer,handSteer:handAngle(s,steer)}
  withRig(room,state,()=>{
   eyeCam.position.copy(fixedEye)
   eyeCam.lookAt(fixedEye.x,fixedEye.y-(50-driverGlass.horizon)*.0126,fixedEye.z+1)
   const tone=renderer.toneMapping,clear=renderer.autoClear
   try{
    renderer.toneMapping=T.NeutralToneMapping
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(room,eyeCam)
   }finally{renderer.autoClear=clear;renderer.toneMapping=tone}
  })
 }
}
function createWorld(){
 const canvas=document.createElement('canvas'),context=canvas.getContext('webgl2',{antialias:true})
 if(!context)return null
 const renderer=new T.WebGLRenderer({canvas,context,antialias:true})
 renderer.setSize(1600,900,false)
 const world=new T.Scene(),camera=studyCamera(),driverCam=studyCamera(true),rear=new T.PerspectiveCamera(20,4,.1,480)
 let cockpit,linkRoad
 rear.rotation.set(-.024,Math.PI,0,'YXZ')
 rear.position.set(ego,1.45,.25)
 const room=new RoomEnvironment(),env=new T.PMREMGenerator(renderer)
 world.environment=env.fromScene(room,.04).texture;env.dispose();room.dispose()
 const {lighting,showRoad}=landscape(world),rain=windscreenRain(world),weather=precipitation(world)
 // The shared road uses baked lighting. Receive shadows from the experimental
 // objects separately, so a change of display never relights an actor.
 const sun=world.children.find(o=>o.isDirectionalLight)
 sun.castShadow=true
 sun.position.set(-38,80,5)
 sun.target.position.set(ego,0,-20);world.add(sun.target)
 Object.assign(sun.shadow.camera,{left:-25,right:25,bottom:-36,top:36,near:1,far:155})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00015;sun.shadow.normalBias=.026
 const receiver=new T.Mesh(new T.PlaneGeometry(23,72),new T.ShadowMaterial({opacity:.3,depthWrite:false}))
 receiver.rotation.x=-Math.PI/2;receiver.position.set(0,.015,-20);receiver.receiveShadow=true
 world.add(receiver)
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 function shade(o){
  if(o.isMesh&&o.material.isMeshStandardMaterial)o.castShadow=o.receiveShadow=true
 }
 const factories={walker:makeWalker,dog:makeDog,deer:makeDeer,breakdown:makeBreakdown,lead:()=>makeCar({paint:0x315377}),cyclist:makeCyclist,motorbike:makeMotorcycle,person:makePedestrian,limit:sign,ambulance:makeAmbulance}
 const models=Object.fromEntries(Object.entries(factories).map(([id,create])=>[id,create()]))
 const lamps=frontLamps(models.lead)
 models.cyclist.rotation.y=-Math.PI*.5
 world.add(...Object.values(models))
 for(const actor of Object.values(models))actor.traverse(shade)
 // Repeated actors need their own hinge, lamps, limb rig and pose. Reuse
 // a bounded pool per gallery position, independent of the chosen gap.
 function modelFor(id,eventNumber,event){
  const key=event?eventNumber+'/'+id:id
  if(!models[key]){
   // Place the signal pole outside even an adjacent merge's auxiliary lane.
   const m=models[key]=event&&id==='overhead'?sketchActors.overhead(11.5):
    factories[id]?.()??sketchActors[id]?.()??makeTrafficProp(id)
   if(event&&id==='lead')m.userData.headlights=frontLamps(m)
   m.traverse(shade)
   world.add(m)
  }
  const m=models[key]
  if(event&&id==='lead')m.userData.headlights.visible=event.id==='headlights'
  return m
 }
 // Road features share the global odometer, even while a different
 // event is active. Only the temporary sites follow the presence flags.
 let shared
 function eventRoad(events,objects,distance,t,shape){
  if(shared)shared.group.visible=false
  if(!events)return
  const key=JSON.stringify(events)
  if(shared?.key!==key){
   if(shared){
    world.remove(shared.group)
    shared.group.traverse(o=>{
     o.geometry?.dispose()
     o.material?.map?.dispose()
     o.material?.dispose()
    })
   }
   const {group,openings}=sharedJunctions(events)
   const sites=new Map(),surfaces=new Map()
   group.traverse(o=>{
    if(o.material?.isMeshBasicMaterial)surfaces.set(o.material,o.material.color.clone())
   })
   if(shape)fitRoad(group,shape)
   for(const [index,e] of events.entries()){
    if(e.kind==='stack'){
     const bridge=makeInterchange(true)
     if(shape){
      // A flyover is a rigid structure oriented across the local tangent.
      const q=shape.point(e.station,-ego)
      bridge.position.set(q.x,0,-q.z)
      bridge.rotation.y=-q.h
     }else bridge.position.z=-e.station
     group.add(bridge)
    }else if(e.kind==='works'){
     const site=makeWorksite({compact:true,length:e.length,equipment:e.id==='backlog'?'truck':'excavator'})
     site.traverse(shade)
     site.position.set(ego,0,-e.station)
     site.scale.x=e.side==='left'?-1:1
     if(shape)fitRoad(site,shape)
     group.add(site)
     sites.set(index+1,site)
    }
   }
   world.add(group)
   shared={key,group,sites,surfaces,openings}
  }
  shared.group.visible=true
  if(shape)placeRoad(shared.group,shape.point(distance))
  else shared.group.position.z=distance
  for(const [number,site] of shared.sites){
   site.visible=objects.some(o=>o.site&&o.eventNumber===number)
   if(site.visible)site.userData.update(t)
  }
  return shared
 }
 const structures=new Map(),red=makeTrafficProp('signal')
 world.add(red)
 red.userData.at(1)
 function structure(kind,station,d,surfaces,pose){
  if(!structures.has(kind)){
   const group=kind==='stack'?makeInterchange():makeSlipRoad(kind==='exit')
   world.add(group)
   structures.set(kind,group)
  }
  const group=structures.get(kind)
  group.visible=true
  const loc=pose?localPoint(pose,{x:0,s:station,h:0}):{x:-ego,z:station-d,yaw:0}
  group.position.set(loc.x+ego,0,-loc.z)
  group.rotation.y=loc.yaw
  group.traverse(o=>{
   if(o.material?.isMeshBasicMaterial&&!surfaces.has(o.material))surfaces.set(o.material,o.material.color.clone())
  })
 }
 let site,modelKey,lastFrame
 const frame=document.createElement('canvas'),ctx=frame.getContext('2d',{alpha:false})
 frame.width=1600;frame.height=900
 function construction(config,d,t){
  if(site)site.visible=false
  if(!config)return
  const {start,side,length,equipment,barrier}=config
  const key=[length,equipment,barrier].join('/')
  if(key!==modelKey){
   if(site){
    world.remove(site)
    site.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   }
   site=makeWorksite(config)
   site.traverse(shade)
   world.add(site)
   modelKey=key
  }
  site.visible=true
  site.scale.x=side==='right'?1:-1
  site.position.set(ego,0,d-start)
  site.userData.update(t)
 }
 function render(s,scene){
  if(context.isContextLost())return null
  const objects=s.list.filter(o=>o.road)
  const driver=scene.cockpit==='driver'
  if(driver&&!withRig)return null
  const key=JSON.stringify([scene,s.sceneTime,s.distance,s.link,driver&&[s.speed,s.limit,s.authority,s.leftRelease,s.rightRelease],objects.map(o=>[o.eventNumber,o.id,o.x,o.z,o.walked,o.flip,o.progress,o.yaw])])
  if(key===lastFrame)return frame
  const state=scene.weatherState
  const config={...(state?.values??conditionPatch(scene.weather)),altitude:lightLevels[scene.light]}
  if(state?.blend){
   // Interpolate visibility as well as the weather channels. Otherwise
   // fading rain can briefly clear the road before the fog takes over.
   const a=effectiveFog(conditionPatch(state.from)),b=effectiveFog(conditionPatch(state.to))
   config.fog=a+(b-a)*state.blend
  }
  const shape=roadShape(scene.roadEvents)
  const road=eventRoad(scene.roadEvents,objects,s.distance,s.sceneTime,shape)
  const connector=road?null:s.link&&(linkRoad??=makeLinkRoad(ego))
  const cover=connector?connector.place(s.link,scene.light,scene.caseId==='concept-parking'&&s.link.position<=0):0
  let shade=cover
  const id=scene.caseId,kind=({ '07':'merge','08':'merge','10':'exit','concept-exit':'exit'})[id]??scene.event?.kind
  const curve=scene.approach&&curvePosition(scene,s.distance)
  const turn=id==='15'||id==='concept-bend'?'right':scene.event?.turn??scene.approach,slip=kind==='merge'||kind==='exit'
  const events=scene.sequence?sequenceDrive(scene.sequence).events:[]
  const works=events.find(e=>e.kind==='works'),stack=events.find(e=>e.kind==='stack')
  const layout={turn,slip,shape,...studyRoadLayout(id,s.ego)}
  if(id==='concept-lost')layout.faded=fadedMarkings(id,s.sceneTime)
  if(scene.sketch){
   layout.pose={x:scene.cameraX,h:0}
   layout.unsignalled=scene.sketch==='redlight'||scene.sketch==='siren'||scene.sketch==='sudden'
   layout.faded=scene.faded
   config.fog=scene.fog
  }
  if(road||scene.route==='country'){
   if(road&&scene.itinerary){
    layout.environment='itinerary'
    layout.itinerary=scene.itinerary
   }else if(road&&Number.isFinite(scene.highwayStart)){
    layout.environment='commute'
    layout.highwayStart=scene.highwayStart
   }else layout.environment=scene.route
   layout.openings=road?.openings??[]
   if(scene.route!=='alpine'&&road){
    const stacks=scene.roadEvents.filter(e=>e.kind==='stack').map(e=>({station:e.station,radius:42,stack:true}))
    layout.openings=[...road.openings,...stacks]
    layout.end=scene.roadEvents.at(-1).station+42
   }
  }else if(scene.route==='alpine')layout.openings=crossingStations(scene,events)
  if(layout.itinerary)shade=tunnelCover(tunnelSpans(layout.itinerary,layout.openings),s.distance)
  if(shade){
   config.rain*=1-shade
   config.snow*=1-shade
  }
  lamps.visible=id==='headlights'
  red.visible=id==='05'
  if(red.visible){
   const a=localPoint(s.ego,{x:11.92,s:321.6,h:1.04})
   red.position.set(ego+a.x,.15,-a.z);red.rotation.y=a.yaw
  }
  const base=showRoad(scene.route==='alpine',curve?.station??s.distance,layout)
  const surfaces=road?new Map([...base,...road.surfaces]):base
  for(const g of structures.values())g.visible=false
  if(slip||kind==='stack'||stack)structure(stack?'stack':kind,stack?.start??join,s.distance,surfaces,s.ego)
  if(scene.sketch&&slip)structures.get(kind).position.x+=ego-scene.cameraX
  if(stack&&curve){
   const group=structures.get('stack'),p=curve.place(-ego,stack.start-s.distance)
   group.position.set(ego+p.x,0,-p.z)
   group.rotation.y=p.yaw
  }
  lighting(config,surfaces)
  if(scene.sketch&&scene.fog){
   world.fog.near=3
   world.fog.far=scene.sketch==='bend'?28:100-.65*scene.fog
  }
  for(const mat of surfaces.keys())mat.userData.wetness?.set(config.rain/100,config.snow/100)
  receiver.material.opacity=.32*Math.min(1,sun.intensity/2)
  renderer.shadowMap.needsUpdate=true
  // At the work-zone queue, the same closure continues into the right lane.
  // Pose the full site relative to the moving camera throughout the lane change.
  const queueSite=id==='backlog'&&objects.some(o=>o.id==='roadworks')
  const siteConfig=queueSite?backlogSite:
   (scene.seconds&&scene.works||works)&&!objects.some(o=>o.site)?null:works?{...works,length:35,equipment:'excavator',barrier:'concrete'}:scene.works
  construction(siteConfig,s.distance,s.sceneTime)
  if(site?.visible){
   const p=queueSite?localPoint(s.ego,{x:ego,s:siteConfig.start,h:0}):works&&curve?curve.place(0,works.start-s.distance):null
   site.rotation.y=p?.yaw??0
   if(p)site.position.set(ego+p.x,0,-p.z)
  }
  for(const m of Object.values(models))m.visible=false
  for(const o of objects){
   if(o.site)continue
   const event=scene.roadEvents?.[o.eventNumber-1]
   const walker=(event?.id??kind)==='walker'&&o.id==='person'
   const m=modelFor(walker?'walker':o.id,o.eventNumber,event)
   m.visible=true
   m.position.set(ego+o.x,o.elevation??0,-o.z)
   const travel=o.roadStation??s.distance+o.z
   m.rotation.y=o.yaw??0
   if(o.id==='ambulance'||o.id==='person')m.scale.setScalar(o.scale??1)
   if(scene.sketch){
    if(o.id==='overhead')m.userData.at(0)
    if(['person','otherWalker','cyclist','ambulance'].includes(o.id))m.userData.move(s.sceneTime,o.metres)
    else if(o.id==='responseCar')m.userData.move(o.metres,s.sceneTime)
    else m.userData.move?.(o.metres)
    continue
   }
   if(o.id==='door')m.scale.x=o.flip?-1:1
   if(o.id==='door'&&!s.ego)m.userData.at(o.progress??0)
   else if(s.ego||o.traffic){
    const walking=['person','otherWalker','cyclist'].includes(o.id)
    if(walking)m.rotation.y-=Math.PI/2
    m.userData.at?.(o.progress??0)
    if(walking||o.id==='ambulance')m.userData.move(s.sceneTime,o.walked??travel)
    else if(o.id==='responseCar')m.userData.move(travel,s.sceneTime)
    else m.userData.move?.(travel)
   }else if(o.id==='breakdown')m.userData.update(s.sceneTime,o.triangleDistance??scene.event?.distance??12)
   else if(o.id==='person'||o.crossing){
    m.rotation.y+=(o.flip?Math.PI:0)+(o.id==='deer'?Math.PI/2:0)
    m.userData.move(s.sceneTime,o.walked)
   }else if(o.id==='cyclist'){m.rotation.y=(event?o.yaw??0:0)-Math.PI*.5;m.userData.move(s.sceneTime,travel)}
   else if(o.id==='ambulance')m.userData.move(s.sceneTime,travel)
   else m.userData.move?.(travel)
  }
  rain(ego,0,s.sceneTime,config.rain)
  weather({t:s.sceneTime,speed:s.speed},config)
  const front=driver?driverCam:camera
  renderer.setViewport(0,0,1600,900);renderer.render(world,front)
  connector?.render(renderer,front)
  if(driver){
   cockpit??=makeCockpit(world.environment)
   cockpit(renderer,s,scene,cover,shade)
  }
  ctx.drawImage(canvas,0,0)
  // Mirror the rear camera horizontally so vehicle left stays on screen left.
  renderer.setViewport(0,0,512,128);renderer.render(world,rear)
  connector?.render(renderer,rear)
  ctx.save()
  if(driver)ctx.translate(driverGlass.mirrorShift*9,0)
  ctx.shadowColor='#030c18bb';ctx.shadowBlur=14;ctx.shadowOffsetY=6
  ctx.fillStyle='#101922';ctx.fillRect(782,0,36,52)
  ctx.beginPath();ctx.roundRect(575,34,450,125,23);ctx.fill()
  ctx.shadowColor='transparent'
  ctx.beginPath();ctx.roundRect(584,42,432,108,16);ctx.clip()
  ctx.translate(1016,42);ctx.scale(-1,1)
  ctx.drawImage(canvas,0,772,512,128,0,0,432,108)
  const tint=ctx.createLinearGradient(0,0,0,108)
  tint.addColorStop(0,'#1c303955');tint.addColorStop(.82,'#a1deb915');tint.addColorStop(1,'#213d5166')
  ctx.fillStyle=tint;ctx.fillRect(0,0,432,108);ctx.restore()
  lastFrame=key
  return frame
 }
 return render
}
// At most one WebGL context across setup, A/B, the participant run and replay.
let renderWorld
export function studyWorld(s,scene){
 if(renderWorld===undefined)renderWorld=createWorld()
 return renderWorld?.(s,scene)??null
}
