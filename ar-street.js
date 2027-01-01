import {bendPoint,lane,join} from './ar-encounters.js'
import {windscreenRain} from './ar-glazing.js'
import {addMirrors} from './ar-mirrors.js'
import {roadEvent,deerOpenings,guidance} from './ar-scenes.js'
import {crossStreet} from './ar-east-street.js'
import {corner,fromSeat,crossScale,intersection,travel} from './ar-turn.js'
import {makePedestrian,makeCyclist} from './ar-city-people.js'
import {installations} from './ar-roadside.js'
import {addAlpine} from './ar-alpine.js'
import {addCountry} from './ar-country.js'
import {addItinerary,shadeTunnelRoad} from './ar-itinerary-street.js'
import {addSuburban} from './ar-suburban.js'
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

// Rain and snow also limit visibility. For changing weather, blend these
// endpoint values so the scene never clears briefly between two misty presets.
export function effectiveFog({fog=0,rain=0,snow=0}={}){
 return Math.max(fog,rain*.4,snow*.62)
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
  const {altitude=42,rain=0,cloud=0,snow=0}=weather||{}
  const day=smoothstep(altitude,-13,15),cover=Math.max(cloud,rain,snow)*.01
  const mist=effectiveFog(weather||{})*.01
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

export function traffic(scene){
 const paints=[0x235380,0x44484d,0xcacccd,0x742f2a,0x323d49,0x887b6f,0x233141,0xe0ded6]
 function vehicle(i,suv=false){
  const car=makeCar({paint:paints[i%paints.length],suv})
  scene.add(car)
  return car
 }
 const follow=vehicle(4),lead=vehicle(0),parked=vehicle(1,true)
 // Keep the preceding and following passes in view across a cycle seam.
 // The nearest vehicle changes identity only while both are far away.
 const passes=[3,2].map(i=>Array.from({length:4},()=>vehicle(i,i===2)))
 const entries=[]
 for(let i=0;i<18;i++){
  const car=vehicle(i+1,i%3===0)
  const lane=[-2.15,-5.75,-9.35,2.15,9.35,5.75][i%6]
  if(lane<0)car.rotation.y=Math.PI
  entries.push({car,lane,start:[29,7,56,36,13,66][i%6]+Math.floor(i/6)*(lane<0?126:73)})
 }
 function position(car,x,z,s,brake=false){
  car.visible=z<135&&z> -243
  if(car.visible){
   car.position.set(x,0,z)
   car.userData.move(s,brake)
  }
 }
 return (s,d,event)=>{
  const {name,crossing,gap,showLead}=event
  const overtaking=name==='pass'
  const rearGap=17+4*Math.sin(d*.053)
  for(const pool of passes)for(const car of pool)car.visible=false
  if(event.route){
   const {pose,along}=event.route
   function place(car,x,station,h,travelled){
    const p=fromSeat(pose,x,station)
    position(car,p.x,p.z,travelled)
    car.rotation.y=pose.h-h
   }
   lead.visible=parked.visible=false
   const rear=corner.pose(along-rearGap)
   place(follow,rear.x,rear.s,rear.h,along-rearGap)
   for(const [i,{car,lane:x,start}] of entries.entries()){
    car.visible=false
    if(x<0||start<92)continue
    // Through traffic stays on its own street. Traffic beyond the bend
    // stays ahead and never drives through the corner buildings.
    if(i<12)place(car,x,along+start,0,along)
    else place(car,along+start-135,intersection-x*crossScale,Math.PI/2,along)
   }
   return {lead:lead.position,metersToCar:gap,tracked:null}
  }
  follow.rotation.y=0
  position(follow,5.75,rearGap,d-rearGap)
  let tracked=null
  if(event.traffic){
   const {rearDistance,spacing}=event.traffic
   const pool=passes[Number(overtaking)]
   for(const [i,car] of pool.entries()){
    const z=rearDistance+(i-2)*spacing
    position(car,overtaking?2.15:lane+event.move*3.6,z,d-z)
   }
   if(overtaking)tracked=pool[2]
  }
  parked.visible=false
  if(crossing?.parked)position(parked,crossing.parked.x,-crossing.parked.distance,0)
  position(lead,5.75,-gap-2.45,d+gap,(name==='brake'&&gap<13)||s.brake>.03||s.speed<.5)
  lead.visible=showLead
  for(const {car,lane,start} of entries){
   // Wrapping happens out of sight, behind the driver or beyond the fog.
   const oncoming=lane<0
   car.rotation.y=oncoming?Math.PI:0
   const z=oncoming?135-((start+135-2.1*d)%378+378)%378:-start+Math.sin(d*.017+lane)*4
   // Reserve the junction and the passing lane ahead of time. No nearby
   // vehicle is removed while it is being watched.
   const clearRoad=crossing||event.turn!==null||event.works!==null
   car.visible=false
   const outerBlocked=event.works!==null||crossing?.parked
   if((event.move&&lane===5.75+3.6*event.move)||(overtaking&&lane===2.15)||(outerBlocked&&lane===9.35))continue
   if(clearRoad&&oncoming)continue
   if(clearRoad&&start<92)continue
   position(car,lane,z,oncoming?-d+z:d-z)
  }
  return {lead:lead.position,metersToCar:gap,tracked}
 }
}

export function precipitation(scene,random=seeded(911),mixed=true){
 const count=1400,positions=new Float32Array(count*6*(mixed?2:1))
 const seeds=Array.from({length:count},()=>[random()*28-14,random()*14,-1-random()*40])
 const g=new T.BufferGeometry(),p=new T.BufferAttribute(positions,3)
 g.setAttribute('position',p)
 const lines=new T.LineSegments(g,new T.LineBasicMaterial({color:0xe9f7fe,transparent:true,opacity:.43,depthWrite:false}))
 lines.frustumCulled=false;scene.add(lines)
 return (s,settings)=>{
  const {rain=0,snow=0,wind=0}=settings||{}
  lines.visible=!!(rain||snow)
  if(!lines.visible)return
  // Each type retains its own prefix of the seeded field as the mix changes.
  // Keep the home weather controls' original dominant-type rendering.
  const drops=mixed||rain>=snow?Math.floor(count*rain*.01):0
  const flakes=mixed||snow>rain?Math.floor(count*snow*.01):0
  const n=drops+flakes
  g.setDrawRange(0,2*n)
  for(let i=0;i<n;i++){
   const icy=i>=drops
   const [u,v,z]=seeds[icy?i-drops:i],y=14-(v+s.t*(icy?2.3:12))%14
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
 const {lighting,showRoad}=landscape(city,true)
 const flow=traffic(city),glass=createGlass(city),weatherFX=precipitation(city,seeded(911),false)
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
  const driverX=lane+(state.lane?.offset||0)
  const event=roadEvent(options.scene,distance,state.replay,state.arRoute,driverX-eye.position.x)
  const {route}=event
  const surfaces=route?showRoad(false,route.pose.s,{east:true,pose:route.pose}):
   showRoad(event.alpine,distance,event.name==='deer'?{openings:deerOpenings(distance)}:undefined)
  const night=lighting(settings,surfaces)
  for(const mat of surfaces.keys())if(mat.userData.wetness)mat.userData.wetness.set((settings?.rain||0)*.01,(settings?.snow||0)*.01)
  const ego=route?lane:driverX,heading=route?0:state.lane?.heading||0
  camera.position.set(ego-eye.position.x,eye.position.y+.26,0)
  camera.quaternion.copy(orientation.setFromAxisAngle(up,Math.PI-heading)).multiply(eye.quaternion)
  camera.aspect=eye.aspect;camera.fov=eye.fov;camera.zoom=eye.zoom
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  roadside(event)
  pavement(event,route?.pose.s??distance,state.t)
  if(route){
   for(const p of walkers){
    if(!p.visible)continue
    const station=route.pose.s-p.position.z
    const pt=fromSeat(route.pose,p.position.x,station)
    p.position.set(pt.x,.151,pt.z)
    p.rotation.y+=route.pose.h
   }
  }
  const cars=flow(state,distance,event)
  for(const actor of Object.values(actors))actor.visible=false
  for(const crossing of [event.crossing,event.second]){
   if(!crossing?.visible)continue
   const object=actors[crossing.kind]
   object.visible=true
   const lift=crossing!==event.second&&['walk','bike'].includes(crossing.kind)?.15*smoothstep(Math.abs(crossing.x),11.2,12.05):0
   object.position.set(crossing.x,lift,-crossing.distance)
   object.rotation.y=['deer','ambulance'].includes(crossing.kind)?Math.PI/2:0
   object.userData.move(state.t,5.75-crossing.x)
  }
  // The standard drive terminates at the illustrated station. Extended
  // sessions keep a sequence of landmarks rather than a fictitious arrival.
  const speed=Math.round(state.speed),extended=state.driveDuration||state.replay
  const travelMetres=route?.along??distance
  const end=route?travel(distanceAt(FRAMES)).along:distanceAt(FRAMES)
  const toDestination=extended?330-travelMetres%330:Math.max(0,end-travelMetres)
  const metres=Math.ceil(toDestination)
  const place=extended?['Central Station','Museum','Market Square','Riverside'][Math.floor(distance/330)%4]:'Central Station'
  const destination=event.alpine?'Lake lookout':place
  const {turn,check,status,extent}=guidance(event,toDestination)
  const remaining=turn?Math.ceil(event.turn):metres
  dashboard.userData.update(speed,remaining,night,turn,event.deferred,event.move,status)
  weatherFX(state,settings)
  rainGlass(ego,heading,state.t,settings?.rain)
  const tone=renderer.toneMapping
  try{
   renderer.toneMapping=T.NoToneMapping
   glass({mode:'off',event})
   reflect(renderer,city,ego,heading,options.display!=='off'&&event.conflict?event.move:0)
   glass({...cars,camera,ego,heading,mode:options.display,metres:remaining,speed,distance,aspect:camera.aspect,event,turn,check,status,extent,driveMode:options.mode,waypoint:destination,screenHeight:renderer.getViewport(viewport).w})
   renderer.render(city,camera)
  }finally{renderer.toneMapping=tone}
  renderer.clearDepth()
 }
 return {dashboard,render}
}

// Longest shared route is 1,114 m. Keep the visible highway behind the
// starting point and beyond the finish without wrapping a curved road.
const bendSections=16,bendLeadIn=300
// Bind vertices to their stations. Reuse the path buffer across shared
// routes, retaining the original UVs and coordinates for paint and snow.
function shapeBend(block,turn,shape,fixed=false){
 const pos=new T.Vector3(),patched=new Set()
 for(const mesh of block.children){
  mesh.updateMatrix()
  const inverse=mesh.matrix.clone().invert(),g=mesh.geometry,raw=g.attributes.position
  // A long fixed itinerary can bake the bend directly into roadside
  // positions. Keep both coordinates for weather shaders on the roadway.
  const bake=fixed&&!mesh.userData.keepStation
  const previous=g.getAttribute('pathPosition'),path=bake?raw:previous??raw.clone()
  for(let i=0;i<raw.count;i++){
   pos.fromBufferAttribute(raw,i).applyMatrix4(mesh.matrix)
   const x=Math.min(96,pos.x-lane)
   const q=shape?shape.point(-pos.z-bendLeadIn,x):bendPoint(turn,-pos.z-160,x)
   pos.set(q.x,pos.y,-q.z).applyMatrix4(inverse)
   path.setXYZ(i,pos.x,pos.y,pos.z)
  }
  g.boundingSphere=new T.Box3().setFromBufferAttribute(path).getBoundingSphere(new T.Sphere())
  if(bake)continue
  if(previous)path.needsUpdate=true
  else g.setAttribute('pathPosition',path)
  const mat=mesh.material
  if(previous||patched.has(mat))continue
  patched.add(mat)
  const original=mat.onBeforeCompile,cache=mat.customProgramCacheKey()
  mat.customProgramCacheKey=()=>cache+(shape?'-shared-bends':'-curved')
  mat.onBeforeCompile=(shader,renderer)=>{
   original.call(mat,shader,renderer)
   if(shape)shader.vertexShader=shader.vertexShader.replace(/modelMatrix\*vec4\(position,1\.0?\)/g,'modelMatrix*vec4(pathPosition,1.)')
   shader.vertexShader='attribute vec3 pathPosition;\n'+shader.vertexShader.replace('#include <project_vertex>','transformed=pathPosition;\n#include <project_vertex>')
  }
 }
}
// The camera always looks down -Z from the driver's lane. Invert the
// current heading and move the road, junctions and roadside props together.
export function placeRoad(group,q){
 group.rotation.y=q.h
 group.position.set(-q.x,0,q.z).applyAxisAngle(up,q.h)
 group.position.x+=lane
}

// The same lane, horizon distance and crossing stations apply to every
// environment. Keep roadside structures out of the right-hand collector
// lane, cross streets, pedestrian approaches and overpass footprints.
function avenueLayout({sections,leadIn,openings}){
 const near=(o,side,d,r=0)=>(!o.rightOnly||side>0)&&Math.abs(o.station+leadIn-d)<o.radius+r
 return {
  sections,
  clear:(side,d,r)=>openings.some(o=>near(o,side,d,r)),
  edge(side,d){
   let x=11.7
   for(const o of openings){
    if(!near(o,side,d,1)||o.stack)continue
    if(o.rightOnly)x=16.95
    else if(o.street)return null
   }
   return x
  },
  lowered:(side,d)=>openings.some(o=>!o.rightOnly&&!o.stack&&near(o,side,d)),
  setback(side,start,width){
   let shift=0
   for(const o of openings){
    if(!near(o,side,start+width/2,width/2+2))continue
    if(o.stack)return Infinity
    if(o.street)shift=13
    else if(o.rightOnly)shift=Math.max(shift,4)
   }
   return shift
  }
 }
}
function disposeRoad(model){
 const materials=new Set()
 model.route.removeFromParent()
 model.route.traverse(m=>{
  m.geometry?.dispose()
  if(m.material)materials.add(m.material)
 })
 for(const m of materials){m.map?.dispose();m.dispose()}
}
export function landscape(city,home=false){
 const lighting=atmosphere(city),routes=new Map()
 function collect(root,surfaces){
  root.traverse(o=>{
   if(o.name!=='Signal lights'&&o.material?.isMeshBasicMaterial&&!surfaces.has(o.material))surfaces.set(o.material,o.material.color.clone())
  })
 }
 function showRoad(alpine,distance,layout={}){
  const {turn,pose,unsignalled,twoLane,shape,environment}=layout
  const commute=environment==='commute',itinerary=environment==='itinerary'
  const custom=environment==='city'||environment==='country'||commute||itinerary
  const key=custom?'shared-'+environment:shape?'shared-bends':layout.faded&&'faded'||twoLane&&'twoLane'||turn||layout.slip&&'slip'||unsignalled&&'unsignalled'||alpine
  // One mesh set per environment, shared across scrubbing, weather,
  // camera changes and replay. Release it when the road layout changes.
  const sections=custom?2*Math.ceil(((layout.end??1114)+bendLeadIn+320)/220):undefined
  const longRoute=itinerary&&sections>32
  const signature=custom&&JSON.stringify([sections,layout.openings,longRoute?shape?.key:!!shape,
   commute&&layout.highwayStart,itinerary&&layout.itinerary.map(({road,start,end})=>[road,start,end])])
  if(custom&&routes.has(key)&&routes.get(key).signature!==signature){
   disposeRoad(routes.get(key))
   routes.delete(key)
  }
  if(!routes.has(key)){
   const block=new T.Group(),surfaces=new Map(),route=new T.Group()
   let horizon
   if(custom){
    const spec={sections,leadIn:bendLeadIn,openings:layout.openings}
    const avenue=environment==='city'?avenueLayout(spec):null
    if(itinerary){
     horizon=addItinerary(block,seeded(609),spec,layout.itinerary,avenueLayout(spec),longRoute)
     route.add(horizon)
    }else if(avenue){
     addCity(block,seeded(527),.15,false,avenue)
     addTrees(block,seeded(327),.15,false,avenue)
    }else{
     horizon=commute?addSuburban(block,seeded(609),spec,layout.highwayStart):addCountry(block,seeded(609),spec)
     route.add(horizon)
    }
    addRoad(block,seeded(173),true,!!shape||itinerary,false,false,false,sections,{...avenue,environment})
    if(itinerary){
     const surface=block.children.at(-1)
     surface.userData.keepStation=true
     shadeTunnelRoad(surface,spec,layout.itinerary)
    }
   }else if(alpine){
    horizon=addAlpine(block,seeded(407),shape?{sections:bendSections,leadIn:bendLeadIn}:{turn,slip:layout.slip?join:0})
    route.add(horizon)
   }else {addCity(block,seeded(527),.15,home);addTrees(block,seeded(327))}
   if(!custom)addRoad(block,seeded(173),alpine,turn||!!shape,unsignalled,twoLane,layout.faded,shape?bendSections:undefined)
   if(turn)shapeBend(block,turn)
   const repeats=turn||shape||custom?null:block.clone()
   route.add(block)
   if(repeats)route.add(repeats)
   collect(route,surfaces)
   city.add(route)
   routes.set(key,{route,surfaces,block,repeats,horizon,signature})
  }
  for(const [id,{route}] of routes)route.visible=key===id
  const model=routes.get(key)
  const {surfaces,block,repeats,horizon,route}=model
  const graded=horizon?.userData.setOpenings?.(layout.openings,circuit)
  if(shape){
   if(model.shapeKey!==shape.key||graded){
    shapeBend(block,null,shape,longRoute)
    model.shapeKey=shape.key
   }
   const q=shape.point(distance)
   placeRoad(block,q)
   if(horizon)horizon.rotation.y=q.h
   return surfaces
  }
  if(custom){
   block.position.z=distance+bendLeadIn
   return surfaces
  }
  // Only allocate cross streets on the first visit to a turning route.
  // Geometry and materials are shared with the approach.
  const extend=home?layout.east:layout.junction
  if(extend&&!model.side){
   model.side=crossStreet(block,seeded(428),home)
   collect(model.side.branch,surfaces)
   route.add(model.side.branch)
  }
  const {side}=model
  if(turn){
   const q=bendPoint(turn,distance,(pose?.x??lane)-lane)
   block.rotation.y=horizon.rotation.y=q.h+(pose?.h??0)
   block.position.set(-q.x,0,q.z).applyAxisAngle(up,block.rotation.y)
   block.position.x+=lane
  }else{
   route.rotation.y=pose?.h??0
   route.position.set(-(pose?.x??lane),0,0).applyAxisAngle(up,route.rotation.y)
   route.position.x+=lane
   if(side){
    side.branch.visible=!!extend
    block.visible=repeats.visible=!extend||pose.x<595
    if(extend)side.place(pose.x,distance)
   }
   block.position.z=distance%circuit
   repeats.position.z=block.position.z+(block.position.z>circuit/2?-circuit:circuit)
  }
  return surfaces
 }
 return {lighting,showRoad}
}
