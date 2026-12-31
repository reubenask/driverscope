import * as T from 'three'
import {corner,fromSeat,intersection} from './ar-turn.js'
import {previewReach} from './ar-scenes.js'
const {smoothstep}=T.MathUtils
// Sample the driven turn in world metres and anchor the ribbon to the road.
export function directions(group,surface){
 function mesh(points,indices,tint,opacity){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices)
  const m=new T.Mesh(g,new T.MeshBasicMaterial({color:tint,side:T.DoubleSide,transparent:true,opacity,depthWrite:false}))
  group.add(m);m.renderOrder=3;return m
 }
 function plate(tint,opacity){
  return mesh([-.5,0,.5,-.5,0,-.5,.5,0,-.5,.5,0,.5],[0,1,2,2,3,0],tint,opacity)
 }
 const path=[],index=[]
 const steps=Math.ceil((corner.exit+42)*4)
 for(let i=0;i<=steps;i++){
  const {x,s,h}=corner.pose(i/4)
  for(const w of [-.84,.84])path.push(x+w*Math.cos(h),.042,-s+w*Math.sin(h))
  const k=2*i
  if(k)index.push(k-2,k-1,k,k-1,k,k+1)
 }
 const turnLane=mesh(path,index,0x4eedfa,.49)
 turnLane.name='Right turn ribbon'
 // Highlight only the lane under observation. A cross-lane arrow would
 // imply that the vehicle changes lanes during the mirror exercise.
 const preview=new T.Group()
 preview.name='Mirror check area'
 group.add(preview)
 for(const [x,w,alpha] of [[0,2.55,.16],[-1.3,.075,.72],[1.3,.075,.72]]){
  const band=plate(0x50f5e0,alpha)
  band.scale.set(w,1,previewReach-6)
  band.position.set(x,.056,-(previewReach+6)/2)
  preview.add(band)
 }
 const chevrons=Array.from({length:7},()=>mesh([0,0,0,0,.96,-.55,0,.96,-.19,0,0,.36,0,-.96,-.19,0,-.96,-.55],
   [0,1,2,2,3,0,0,3,4,0,4,5],0x57f9db,.82))
 const arrows=[]
 for(let i=0;i<3;i++){
  arrows.push(mesh([-.6,.91,0,.1,.91,0,.81,.06,0,.1,-.78,0,-.6,-.78,0,.07,.06,0],
   [0,1,5,1,2,5,2,3,5,3,4,5],0xc2ffff,.96))
 }
 const bands=Array.from({length:6},()=>plate(0x54fdee,.33))
 const edges=Array.from({length:2},()=>plate(0x92fbff,.55))
 const fence=mesh([0,0,0,0,0,-20,0,.95,-20,0,.95,0],[0,1,2,2,3,0],0xff6941,.22)
 const marks=Array.from({length:7},()=>plate(0xffc672,.65))
 const risk=plate(0xfba347,.37)
 const ghost=surface(360,360,3,3)
 group.add(ghost.plane)
 ghost.paint(1,c=>{
  c.lineWidth=17;c.strokeStyle='#ffcb73'
  for(const i of [25,335])for(const j of [25,335]){
   c.beginPath();c.moveTo(i,j+(j<100?50:-50));c.lineTo(i,j);c.lineTo(i+(i<100?50:-50),j);c.stroke()
  }
 })
 const guide=surface(848,310,5.6,2.05)
 const closure=surface(216,216,1.9,1.9)
 group.add(guide.plane,closure.plane)
 guide.plane.material.depthTest=false
 guide.plane.renderOrder=8
 closure.paint('closed',c=>{
  c.lineWidth=28;c.strokeStyle='#ff5944'
  for(const s of [-1,1]){
   c.beginPath();c.moveTo(108+s*67,41);c.lineTo(108-s*67,175);c.stroke()
  }
 })
 return ({event,metres,waypoint,turn,metersToCar,mode,distance,warning})=>{
  const {alpine,crossing,station,works}=event
  ghost.plane.visible=!!event.second?.marked
  if(ghost.plane.visible){
   ghost.plane.position.set(event.second.x,.93,-event.second.distance+.66)
   ghost.plane.scale.setScalar(.86)
  }
  const road=mode==='route'
  preview.visible=road&&!!event.move&&!event.conflict
  preview.position.x=5.75+3.6*event.move
  for(const [i,p] of chevrons.entries()){
   p.visible=road&&event.name==='fog'
   p.scale.z=-1
   p.position.set(10.7,.96,-6.5-i*2.35)
   p.material.opacity=.58+.24*Math.cos(i*.65+distance*.38)
  }
  const {route}=event
  turnLane.visible=road&&turn
  if(turnLane.visible){
   const origin=fromSeat(route.pose,0,0)
   turnLane.position.set(origin.x,0,origin.z)
   turnLane.rotation.y=route.pose.h
   turnLane.material.opacity=.22+.32*smoothstep(corner.exit-route.along,0,4)
  }
  for(const [i,m] of arrows.entries()){
   m.visible=turnLane.visible&&event.turn<48&&event.turn>0
   if(m.visible){
    const p=fromSeat(route.pose,7.83+1.52*i,intersection)
    m.position.set(p.x,1.35,p.z)
    m.material.opacity=(.82+.17*Math.cos(distance*.9-i))*smoothstep(event.turn,0,6)
   }
  }
  for(const [i,m] of bands.entries()){
   m.visible=road&&event.showLead&&!event.conflict&&(event.move||alpine||event.name==='brake')&&!event.lost
   if(m.visible){
    m.scale.set(2.12,1,metersToCar/13)
    m.position.set(5.75,.034,-metersToCar*(.39+i*.108))
    m.material.opacity=.14+.065*i
    m.material.color.set(warning?0xff9358:0x5df9ed)
   }
  }
  for(const [i,m] of edges.entries()){
   m.visible=road&&(alpine||!!event.move)&&!warning
   m.scale.set(.07,1,21);m.position.set(3.96+i*3.58,.04,-14)
  }
  fence.visible=road&&(alpine&&!warning||works!==null&&works> -18&&works<65)
  fence.scale.z=alpine?1:1.8
  fence.position.set(7.96,.01,alpine?-9:-works+18)
  const hidden=crossing?.blocked||crossing?.aheadOfSight
  risk.visible=road&&!!hidden
  if(risk.visible){
   risk.rotation.x=1.45
   risk.scale.set(6,1,1.64)
   risk.position.set(10,.86,-crossing.distance)
  }
  for(const [i,m] of marks.entries()){
   m.visible=road&&!!crossing?.forecast
   if(!m.visible)continue
   m.position.set(crossing.x-1.6-i*.91,.22,-crossing.distance)
   m.rotation.x=1.13
   m.scale.set(.60,1,.14+i*.075)
   m.material.opacity=(.98-i*.089)*smoothstep(crossing.distance,12,16)
  }
  closure.plane.visible=works!==null&&works>4&&works<78
  if(closure.plane.visible)closure.plane.position.set(9.46,2.37,-works)
  const stationMarker=station&&metres>8&&metres<130
  guide.plane.visible=stationMarker||turn&&metres<69&&metres>6
  if(guide.plane.visible){
   const d=stationMarker?metres:intersection-route.pose.s
   guide.plane.scale.setScalar(T.MathUtils.clamp(d/23,.47,3.8))
   guide.plane.position.set(stationMarker?8.5:5.75,stationMarker?2.45+d*.056:2.5+d*.065,-d)
   guide.paint([stationMarker,metres,waypoint].join(),(c,text)=>{
    c.fillStyle='#102738dd';c.beginPath();c.roundRect(16,12,816,161,46);c.fill()
    text(stationMarker?waypoint:'Turn right   '+metres+' m',424,121,80,540)
    c.fillStyle='#79ffee';c.beginPath();c.moveTo(377,201);c.lineTo(471,201);c.lineTo(424,291);c.fill()
   })
  }
 }
}
