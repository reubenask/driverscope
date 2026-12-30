// Original simulated head-up display. Road geometry is in metres. The readout
// belongs to the car, the bracket to the leading vehicle, and arrows to the road.
import * as T from 'three'
import {directions} from './ar-directions.js'

const aqua='#69fff1',white='#f6ffff'
function surface(width,height,w,h){
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 map.generateMipmaps=false
 map.minFilter=T.LinearFilter
 const plane=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
  map,transparent:true,depthWrite:false,toneMapped:false,fog:false
 }))
 plane.renderOrder=10
 const c=canvas.getContext('2d')
 function text(label,x,y,px,weight=500,color=white,align='center'){
  c.font=`${weight} ${px}px Roboto, sans-serif`
  c.textAlign=align;c.fillStyle=color;c.fillText(label,x,y)
 }
 let previous
 function paint(key,draw){
  if(previous===key)return
  previous=key
  c.clearRect(0,0,width,height)
  c.save()
  c.shadowColor='#002733';c.shadowBlur=8;c.shadowOffsetY=3
  c.strokeStyle=white;c.fillStyle=white
  c.lineCap=c.lineJoin='round'
  draw(c,text)
  c.restore();map.needsUpdate=true
 }
 return {plane,paint}
}
function ribbon(){
 const positions=[],tint=[],index=[]
 const cyan=new T.Color('#44f6e1')
 for(let i=0;i<=36;i++){
  const t=i/36,depth=1.6+t*39
  const fade=T.MathUtils.smoothstep(depth,1.6,6)*(1-T.MathUtils.smoothstep(depth,14,40))
  for(const [x,a] of [[-.83,.55],[-.8,.22],[.8,.22],[.83,.55]]){
   const k=positions.length/3
   positions.push(x,.033,-depth)
   tint.push(...cyan.toArray(),a*fade)
   if(i&&k%4)index.push(k-5,k-1,k,k-5,k,k-4)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setIndex(index)
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(tint,4))
 return new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,fog:false}))
}

export function createGlass(scene){
 const group=new T.Group()
 scene.add(group)
 const markers=directions(group,surface)
 const dial=surface(1480,348,1.68,.395)
 group.add(dial.plane)
 const card=surface(890,264,.91,.27),trip=surface(1250,180,1.6,.23)
 group.add(card.plane,trip.plane)
 // Fade readouts at the edge of the driver's view instead of leaving
 // fragments of instructions in the glass during a shoulder check.
 const point=new T.Vector3()
 function edgeFade(plane,camera){
  if(!plane.visible)return
  plane.updateMatrix()
  let extent=0
  for(const s of [-1,1]){
   point.set(s*plane.geometry.parameters.width*.46,0,0).applyMatrix4(plane.matrix).project(camera)
   extent=Math.max(extent,Math.abs(point.x))
  }
  plane.material.opacity=1-T.MathUtils.smoothstep(extent,.94,1.055)
 }
 const route=ribbon()
 group.add(route)
 const strips=[]
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-.68,0,.7,0,0,-.52,.68,0,.7,.68,0,1.3,0,0,.15,-.68,0,1.3],3))
 geo.setIndex([0,5,4,0,4,1,1,4,3,1,3,2])
 for(let i=0;i<5;i++){
  const arrow=new T.Mesh(geo,new T.MeshBasicMaterial({color:aqua,side:T.DoubleSide,transparent:true,depthWrite:false,fog:false}))
  arrow.renderOrder=3;strips.push(arrow);group.add(arrow)
 }
 const target=surface(640,512,3.16,2.528)
 const gap=surface(320,130,2.5,1.016)
 group.add(gap.plane)
 const alert=surface(880,158,1.22,.219)
 const highlight=surface(600,490,3,2.45)
 group.add(alert.plane,highlight.plane)
 const readout=surface(1100,240,1.36,.297)
 const map=surface(700,530,.85,.644)
 group.add(target.plane,readout.plane,map.plane)
 return frame=>{
  const {mode,ego,lead,heading,speed,metres,metersToCar,distance,aspect,event,turn,driveMode,tracked,waypoint,screenHeight}=frame
  const {crossing,alpine,lost,showLead}=event
  group.visible=mode!=='off'
  if(!group.visible)return
  const crossingAlert=crossing?.marked
  const side=tracked?.visible&&tracked.position.z<1&&tracked.position.z>-18
  const warning=side?'Passing on the left':event.warning
  markers({...frame,warning})
  route.visible=mode==='route'&&!warning&&metres>0&&!turn&&!alpine&&!event.move&&event.name!=='brake'
  route.position.set(5.75,0,0)
  for(const [i,arrow] of strips.entries()){
   const d=(i*4.5+22.5-distance%22.5)%22.5
   arrow.position.set(5.75,.049,-d)
   arrow.visible=route.visible&&d<metersToCar
   arrow.material.opacity=.86*T.MathUtils.smoothstep(d,7,10)*(1-T.MathUtils.smoothstep(d,metersToCar-5,metersToCar))
  }
  target.plane.visible=gap.plane.visible=showLead&&!side&&!lost
  if(warning&&event.name==='brake')gap.plane.visible=false
  target.plane.position.set(lead.x,.70,lead.z+2.65)
  gap.plane.position.set(lead.x,2.58,lead.z+2.65)
  const compact=screenHeight<420
  gap.plane.scale.setScalar(metersToCar/19*(compact?1.55:1))
  gap.paint(Math.round(metersToCar),(c,text)=>{
   c.beginPath();c.roundRect(15,9,290,109,42)
   c.fillStyle='rgba(6,29,39,.84)';c.fill()
   text(Math.round(metersToCar)+' m',160,91,80,540)
  })
  target.paint(compact,c=>{
   c.strokeStyle=aqua;c.lineWidth=compact?21:13
   for(const x of [70,570])for(const y of [42,374]){
    c.beginPath();c.moveTo(x,y+(y<100?45:-45));c.lineTo(x,y)
    c.lineTo(x+(x<100?55:-55),y);c.stroke()
   }

  })
  // The windshield is fixed relative to the vehicle. It does not follow
  // a head turn or a pan, and never paints a target on top of the wheel.
  const scale=T.MathUtils.clamp(aspect*.60+.55,1.02,1.27)
  const place=(p,x,y,z)=>{
   p.position.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,-heading)
   p.position.x+=ego
   p.rotation.y=-heading
   p.scale.setScalar(scale)
  }
  highlight.plane.visible=!!(crossingAlert||(side&&tracked.position.z < -5.8))
  if(highlight.plane.visible){
   // Bound near and far corners as seen from the driver's actual eye.
   // In the passing lane a rear-only rectangle slices off the far side.
   const w=side?2.06:crossing.w,h=side?1.77:crossing.h
   const x=side?tracked.position.x:crossing.x,d=side?-tracked.position.z:crossing.distance
   const half=side?2.48:crossing.depth/2
   const near=d-half,ratio=near/(d+half)
   const left=x-w/2-ego,right=x+w/2-ego
   const l=Math.min(left,left*ratio),r=Math.max(right,right*ratio)
   highlight.plane.position.set(ego+(l+r)/2,h*.5,-near+.04)
   highlight.plane.scale.set(Math.max(r-l+.18,.089*d)/2.5,(h+.16)/2.1,1)
   highlight.paint('brackets',c=>{
    c.strokeStyle='#ffcb73';c.lineWidth=17
    for(const i of [48,552])for(const j of [47,443]){
     c.beginPath();c.moveTo(i,j+(j<100?54:-54));c.lineTo(i,j)
     c.lineTo(i+(i<100?54:-54),j);c.stroke()
    }
   })
  }
  alert.plane.visible=!!warning
  if(warning){
   place(alert.plane,0,1.85,-3.15)
   alert.paint(warning,(c,text)=>{
    c.beginPath();c.roundRect(15,13,850,132,42)
    c.fillStyle='rgba(12,24,32,.81)';c.fill()
    text(warning,440,103,63,580,'#ffda8b')
   })
  }
  card.plane.visible=event.showCall
  if(card.plane.visible){
   place(card.plane,aspect<1?0:-Math.min(1.59,aspect*.87),aspect<1?2.36:2.04,-3.1)
   card.paint('call',(c,text)=>{
    c.fillStyle='#0c2437d9';c.beginPath();c.roundRect(14,14,862,236,58);c.fill()
    c.strokeStyle=aqua;c.lineWidth=24;c.beginPath();c.arc(206,66,119,1.79,2.98);c.stroke()
    c.lineWidth=39
    for(const [x,y] of [[92,88],[179,181]]){
     c.beginPath();c.moveTo(x-3,y-3);c.lineTo(x+7,y+6);c.stroke()
    }
    text('Incoming call',275,120,67,500,white,'left')
    text('Passenger pickup',275,190,47,450,aqua,'left')
   })
  }
  trip.plane.visible=event.showTrip
  if(trip.plane.visible){
   place(trip.plane,0,1.96,-3.5)
   trip.paint(driveMode,(c,text)=>{
    c.fillStyle='#0d2535d4';c.beginPath();c.roundRect(13,11,1224,158,48);c.fill()
    text('18:11',141,114,64,480)
    text(driveMode,615,114,61,570,aqua)
    text('352 km',1075,114,59,480)
    c.strokeStyle='#92fff882';c.lineWidth=4
    for(const x of [274,940]){c.beginPath();c.moveTo(x,49);c.lineTo(x,132);c.stroke()}
   })
  }
  dial.plane.visible=event.name==='dial'
  readout.plane.visible=!dial.plane.visible
  if(dial.plane.visible){
   place(dial.plane,0,.81,-2.62)
   dial.paint([speed,driveMode].join(),(c,text)=>{
    c.fillStyle='#061d2eb8';c.beginPath();c.roundRect(32,47,1416,254,123);c.fill()
    for(const [x,level] of [[180,Math.min(speed/100,1)],[1290,.73]]){
     for(const [fraction,color] of [[1,'#6297ba66'],[level,aqua]]){
      c.strokeStyle=color;c.lineWidth=16;c.beginPath();c.arc(x,174,121,.73*Math.PI,(.73+1.54*fraction)*Math.PI);c.stroke()
     }
    }
    text(speed,180,190,115,600);text('km/h',180,249,42,460,aqua)
    text('352',1290,184,76,560);text('km',1290,240,41,480,aqua)
    text('FM   88.8',734,144,61,460,aqua);text(driveMode,734,238,70,560)
   })
  }
  place(readout.plane,0,compact?.838:.785,-2.62)
  if(compact)readout.plane.scale.multiplyScalar(1.34)
  readout.paint([speed,metres,compact,turn,event.move,event.conflict].join(),(c,text)=>{
   c.fillStyle='rgba(6,23,30,.19)'
   c.beginPath();c.ellipse(289,125,81,81,0,0,Math.PI*2);c.fill()
   c.lineWidth=11;c.strokeStyle='#ff7467';c.stroke()
   text('50',289,151,79,680)
   text(speed,516,152,156,460)
   text('km/h',517,211,compact?63:48,520)
   if(event.conflict){text('Wait',830,149,79,540,'#ffcb73');return}
   if(event.move){
    const l=event.move<0
    text(l?'←  Left':'Right  →',860,149,79,540,aqua)
    return
   }
   if(!metres){text('Arrived',837,144,74,580,aqua);return}
   c.strokeStyle=aqua;c.lineWidth=15
   c.beginPath()
   if(turn){
    c.moveTo(682,166);c.lineTo(682,108);c.lineTo(748,108)
    c.moveTo(719,80);c.lineTo(749,108);c.lineTo(719,138)
   }else{
    c.moveTo(709,166);c.lineTo(709,72);c.moveTo(674,106);c.lineTo(709,69);c.lineTo(744,106)
   }
   c.stroke()
   text(metres+' m',785,148,compact?81:69,550,white,'left')
  })
  for(const item of [alert,readout,dial,gap,trip,card])edgeFade(item.plane,frame.camera)
  map.plane.visible=mode==='map'&&!warning&&!(aspect<1.38&&(event.showCall||event.showTrip||turn))
  if(map.plane.visible){
   place(map.plane,aspect<1?0:Math.min(2.17,aspect*1.26),aspect<1?2.10:1.82,-3)
   map.plane.scale.multiplyScalar(.84)
   map.paint(waypoint+metres+turn+event.move,(c,text)=>{
    c.beginPath();c.roundRect(16,16,668,498,64)
    c.fillStyle='rgba(7,28,40,.56)';c.fill()
    c.strokeStyle='#e7ffff8a';c.lineWidth=3;c.stroke()
    text(waypoint,350,94,49,550)
    c.save();c.beginPath();c.rect(45,115,610,281);c.clip()
    c.strokeStyle='#d3e6ee88';c.lineWidth=8
    for(let i=-3;i<=3;i++){
     c.beginPath();c.moveTo(350+i*95,120);c.lineTo(350+i*172,400);c.stroke()
     const y=120+((i*42-metres*1.3)%294+294)%294
     c.beginPath();c.moveTo(90,y);c.lineTo(605,y);c.stroke()
    }
    c.strokeStyle=aqua;c.lineWidth=25
    c.beginPath();c.moveTo(350,348)
    if(event.move){const x=350+event.move*152;c.bezierCurveTo(350,223,x,279,x,140)}
    else{c.lineTo(350,171);if(turn)c.lineTo(594,171)}
    c.stroke()
    c.restore()
    c.fillStyle=white;c.beginPath();c.moveTo(350,280);c.lineTo(392,382);c.lineTo(350,366);c.lineTo(308,382);c.fill()
    text(event.move?(event.move<0?'Left lane':'Right lane'):turn?'Turn right':metres?'Continue straight':'Arrived',350,462,46,530)
   })
  }
 }
}
