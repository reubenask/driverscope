import {windscreenRain} from './ar-glazing.js'
import {addMirrors} from './ar-mirrors.js'
import {roadEvent} from './ar-scenes.js'
import {makePedestrian,makeCyclist} from './ar-city-people.js'
import {installations} from './ar-roadside.js'
import {addAlpine} from './ar-alpine.js'
// The road, traffic and signs are a simulated illustration. The home player
// owns speed, elapsed time, driver pose and lateral motion, including rewinds.
import * as T from 'three'
import {addTrees} from './ar-city-trees.js'
import {addCity} from './ar-city-buildings.js'
import {addRoad} from './ar-city-road.js'
import {makeCar} from './ar-city-cars.js'
import {makeAmbulance,makeDeer} from './ar-city-encounters.js'
import {createDashboard} from './ar-dashboard.js'
import {createGlass} from './ar-glass.js'
import {distanceAt} from './environment-clock.js'
import {FRAMES} from './environment-study.js'

const up=new T.Vector3(0,1,0),orientation=new T.Quaternion()
const {smoothstep}=T.MathUtils
const circuit=1210
function seeded(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

function atmosphere(scene){
 const color=v=>new T.Color(v)
 const haze=color('#cfdeeb'),zenith=color('#5385b9')
 const sky=new T.Mesh(new T.SphereGeometry(425,24,16),new T.ShaderMaterial({
  uniforms:{haze:{value:haze},zenith:{value:zenith},cover:{value:0}},
  vertexShader:`varying vec3 dir;
   void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;uniform vec3 haze,zenith;uniform float cover;
  float hash(vec2 p){return fract(sin(dot(p,vec2(57.211,47.79)))*1482.33);}
  float cloud(vec2 p){
   vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  void main(){
   vec3 d=normalize(dir);
   vec2 p=d.xz/max(.06,d.y)*1.1;
   float n=cloud(p)*.54+cloud(p*2.9)*.26+cloud(p*7.3)*.14+cloud(p*17.)*.06;
   float a=pow(clamp(d.y*1.95,0.,1.),.61);
   vec3 c=mix(haze,zenith,a);
   c=mix(c,haze*1.16,smoothstep(.52-.23*cover,.82-.16*cover,n)*a);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,side:T.BackSide,depthWrite:false
 }))
 sky.renderOrder=-2
 const skyLight=new T.HemisphereLight(0xe4efff,0xbfb5aa,1.55)
 const sun=new T.DirectionalLight(0xfff0d7,2.1)
 sun.position.set(-50,80,25)
 scene.fog=new T.Fog(0xcfddeb,68,310)
 scene.add(sky,skyLight,sun)
 return (weather,uncorrected)=>{
  const {altitude=42,fog=0,rain=0,cloud=0,snow=0}=weather||{}
  const day=smoothstep(altitude,-13,15),cover=Math.max(cloud,rain,snow)*.01
  const mist=Math.max(fog,rain*.4,snow*.62)*.01
  sky.material.uniforms.cover.value=cover
  haze.set('#d6e5f1').lerp(color('#a9bac5'),cover).lerp(color('#ffbd91'),(1-day)*day*2.7).lerp(color('#18263b'),1-day)
  zenith.set('#5086b9').lerp(color('#8995a0'),cover).lerp(color('#06112a'),1-day)
  scene.fog.color.copy(haze)
  scene.fog.near=68*(1-mist)
  scene.fog.far=310-270*mist
  skyLight.intensity=.44+day*1.11
  sun.intensity=2.16*day*(1-cover*.8)
  scene.environmentIntensity=.1+.39*day
  // Baked street surfaces share one simulated day/night tint. Tail lamps,
  // instrument surfaces and the windscreen display remain self-lit.
  for(const [m,c] of uncorrected){
   m.color.copy(c).multiplyScalar((.115+.885*day)*(1-.26*cover))
   m.color.r*=.67+.33*day
  }
  return day<.4
 }
}

function traffic(scene){
 const paints=[0x235380,0x44484d,0xcacccd,0x742f2a,0x323d49,0x887b6f,0x233141,0xe0ded6]
 function vehicle(i,suv=false){
  const car=makeCar({paint:paints[i%paints.length],suv})
  scene.add(car)
  return car
 }
 const follow=vehicle(4),adjacent=vehicle(3)
 const lead=vehicle(0),passing=vehicle(2,true),parked=vehicle(1,true)
 const entries=[]
 for(let i=0;i<18;i++){
  const car=vehicle(i+1,i%3===0)
  const lane=[-2.15,-5.75,-9.35,2.15,9.35,5.75][i%6]
  if(lane<0)car.rotation.y=Math.PI
  entries.push({car,lane,start:[29,7,56,36,13,66][i%6]+Math.floor(i/6)*73})
 }
 function position(car,x,z,s,brake=false){
  car.visible=z<112&&z>-183
  if(car.visible){
   car.position.set(x,0,z)
   car.userData.move(s,brake)
  }
 }
 return (s,d,event)=>{
  const {name,crossing,gap,showLead}=event
  const overtaking=name==='pass'
  const rearGap=17+4*Math.sin(d*.053)
  position(follow,5.75,rearGap,d-rearGap)
  adjacent.visible=false
  if(event.move){
   const z=event.rearDistance
   position(adjacent,5.75+event.move*3.6,z,d-z)
  }
  parked.visible=false
  if(name==='blind')position(parked,9.35,10-crossing.distance,0)
  position(lead,5.75,-gap-2.35,d+gap,(name==='brake'&&gap<13)||s.brake>.03||s.speed<.5)
  lead.visible=showLead
  const dz=7-((d+80)%330-80)*.435
  position(passing,2.15,dz,d-dz)
  passing.visible=passing.visible&&overtaking
  for(const {car,lane,start} of entries){
   // Wrapping happens out of sight, behind the driver or beyond the fog.
   const oncoming=lane<0
   const z=oncoming?10-((start+10-2.1*d)%219+219)%219:-start+Math.sin(d*.017+lane)*4
   // Reserve the junction and the passing lane ahead of time. No nearby
   // vehicle is removed while it is being watched.
   const clearRoad=crossing||event.turn!==null||event.works!==null
   car.visible=false
   if((event.move&&lane===5.75+3.6*event.move)||(overtaking&&lane===2.15)||(event.works!==null&&lane===9.35))continue
   if(clearRoad&&oncoming)continue
   if(clearRoad&&start<92)continue
   position(car,lane,z,oncoming?-d+z:d-z)
  }
  return {lead:lead.position,metersToCar:gap,tracked:overtaking?passing:null}
 }
}

function precipitation(scene,random){
 const count=1400,positions=new Float32Array(count*6)
 const seeds=Array.from({length:count},()=>[random()*28-14,random()*14,-1-random()*40])
 const g=new T.BufferGeometry(),p=new T.BufferAttribute(positions,3)
 g.setAttribute('position',p)
 const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xe9f7fe,transparent:true,opacity:.43,depthWrite:false}))
 lines.frustumCulled=false;scene.add(lines)
 return (s,settings)=>{
  const {rain=0,snow=0,wind=0}=settings||{}
  lines.visible=!!(rain||snow)
  if(!lines.visible)return
  const icy=snow>rain,n=Math.floor(count*Math.max(snow,rain)*.01)
  g.setDrawRange(0,2*n)
  for(let i=0;i<n;i++){
   const [u,v,z]=seeds[i],y=14-(v+s.t*(icy?2.3:12))%14
   const x=u+(wind*.01+.2)*(icy?Math.sin(s.t*2+u):1-y*.26)
   p.setXYZ(i*2,x,y,z)
   p.setXYZ(i*2+1,x+(icy?.029:wind*.00055),y-(icy?.064:.23),z+s.speed*(icy?.0004:.003))
  }
  p.needsUpdate=true
 }
}

export function createStreet(environment){
 const viewport=new T.Vector4(),city=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,480)
 city.environment=environment
 const lighting=atmosphere(city),routes=new Map()
 function showRoad(alpine,distance){
  if(!routes.has(alpine)){
   const block=new T.Group(),surfaces=new Map(),route=new T.Group()
   if(alpine)route.add(addAlpine(block,seeded(407)))
   else {addCity(block,seeded(527));addTrees(block,seeded(327))}
   addRoad(block,seeded(173),alpine)
   const repeats=block.clone()
   route.add(block,repeats)
   route.traverse(o=>{
    if(o.name!=='Signal lights'&&o.material?.isMeshBasicMaterial&&!surfaces.has(o.material))surfaces.set(o.material,o.material.color.clone())
   })
   city.add(route)
   routes.set(alpine,{route,surfaces,block,repeats})
  }
  for(const [key,{route}] of routes)route.visible=key===alpine
  const {surfaces,block,repeats}=routes.get(alpine)
  block.position.z=distance%circuit
  repeats.position.z=block.position.z+(block.position.z>circuit/2?-circuit:circuit)
  return surfaces
 }
 const flow=traffic(city),glass=createGlass(city),weatherFX=precipitation(city,seeded(911))
 const dashboard=createDashboard(),roadside=installations(city)
 const reflect=addMirrors(dashboard),rainGlass=windscreenRain(city)
 // Keep foot traffic between the planting strip and building frontage.
 // Short back-and-forth paths stay on the pavement, clear of the junctions.
 const walkers=[0x21384a,0x985442,0x234544,0x484755,0x956127,0x236799,0x172636,0x685257].map((coat,i)=>{
  const person=makePedestrian(coat)
  person.scale.setScalar(.91+.03*(i%4))
  city.add(person)
  return person
 })
 function pavement(event,d,time){
  for(const [i,p] of walkers.entries()){
   const u=(time*1.35+i*13)%44,delta=Math.min(u,44-u)
   const z=((d-Math.floor(i/2)*110-(i%2?59:21)+7)%440+440)%440-7
   // Walkers repeat by blocks, with no wrap inside the view frustum.
   const relative=(z>13?z-440:z)+(11-delta)
   p.visible=!event.alpine&&relative<3&&relative>-112
   if(!p.visible)continue
   p.position.set((i%3===0?-1:1)*(14.8+.51*(i%4)),.151,relative)
   p.rotation.y=u>22?Math.PI/2:-Math.PI/2
   p.userData.move(time,time*1.35+i)
  }
 }
 const actors={ambulance:makeAmbulance(),deer:makeDeer(),walk:makePedestrian(),bike:makeCyclist()}
 city.add(...Object.values(actors))
 function render(renderer,eye,state,distance,settings,options){
  const event=roadEvent(options.scene,distance)
  const surfaces=showRoad(event.alpine,distance)
  const night=lighting(settings,surfaces)
  for(const mat of surfaces.keys())if(mat.userData.wetness)mat.userData.wetness.set((settings?.rain||0)*.01,(settings?.snow||0)*.01)
  const ego=5.75+(state.lane?.offset||0),heading=state.lane?.heading||0
  camera.position.set(ego-eye.position.x,eye.position.y+.26,0)
  camera.quaternion.copy(orientation.setFromAxisAngle(up,Math.PI-heading)).multiply(eye.quaternion)
  camera.aspect=eye.aspect;camera.fov=eye.fov;camera.zoom=eye.zoom
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  roadside(event)
  pavement(event,distance,state.t)
  const cars=flow(state,distance,event)
  for(const actor of Object.values(actors))actor.visible=false
  for(const crossing of [event.crossing,event.second]){
   if(!crossing?.visible)continue
   const object=actors[crossing.kind]
   object.visible=true
   const footpath=crossing.kind==='walk'&&crossing.x>11.7
   object.position.set(crossing.x,footpath?.15:0,-crossing.distance)
   object.rotation.y=['deer','ambulance'].includes(crossing.kind)?Math.PI/2:0
   object.userData.move(state.t,5.75-crossing.x)
  }
  // The standard drive terminates at the illustrated station. Extended
  // sessions keep a sequence of landmarks rather than a fictitious arrival.
  const speed=Math.round(state.speed),extended=state.driveDuration||state.replay
  const metres=extended?Math.ceil(330-distance%330):Math.max(0,Math.ceil(distanceAt(FRAMES)-distance))
  const place=extended?['Central Station','Museum','Market Square','Riverside'][Math.floor(distance/330)%4]:'Central Station'
  const destination=event.alpine?'Lake lookout':place
  const turn=event.turn!==null&&event.turn>0&&event.turn<=100
  const remaining=turn?Math.ceil(event.turn):metres
  dashboard.userData.update(speed,remaining,night,turn,event.deferred,event.move)
  weatherFX(state,settings)
  rainGlass(ego,heading,state.t,settings?.rain)
  const tone=renderer.toneMapping
  try{
   renderer.toneMapping=T.NoToneMapping
   glass({mode:'off',event})
   reflect(renderer,city,ego,heading,options.display!=='off'&&event.conflict?event.move:0)
   glass({...cars,camera,ego,heading,mode:options.display,metres:remaining,speed,distance,aspect:camera.aspect,event,turn,driveMode:options.mode,waypoint:destination,screenHeight:renderer.getViewport(viewport).w})
   renderer.render(city,camera)
  }finally{renderer.toneMapping=tone}
  renderer.clearDepth()
 }
 return {dashboard,render}
}
