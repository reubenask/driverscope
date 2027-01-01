import * as T from 'three'
import {addCountry} from './ar-country.js'
import {addTrees} from './ar-city-trees.js'

// Draw both verges in road coordinates. The same station is used for the
// road, its signs and the driving-mode boundary, even after a bend or seek.
function verge(batch,side,leadIn,offset=0){
 const point=([x,y,s])=>[(x+offset)*side,y,-s-leadIn]
 function face(tone,a,b,c,d,light=1){
  batch.face(new T.Color(tone).multiplyScalar(light),point(a),point(b),point(c),point(d))
 }
 function box(tone,x,y,s,w,h,l){
  const row=v=>[[x,v,s],[x+w,v,s],[x+w,v,s+l],[x,v,s+l]]
  const a=row(y),b=row(y+h)
  for(let i=0;i<4;i++){
   const j=(i+1)%4
   face(tone,a[i],a[j],b[j],b[i],[.86,side>0?.55:.97,.58,side>0?.97:.55][i])
  }
  face(tone,...b,1.08)
 }
 return {box,face}
}

// Each plot has a pitched roof, a porch or garage, recessed window trim,
// an apron and a letterbox. A plot's finish never depends on nearby events.
function home({box,face},side,s,index){
 const wall=[0xd7c7ab,0xb97958,0xe2ddd2,0x998071,0xc2c9c7,0xd9b291][index%6]
 const slate=[0x58636e,0x844f42,0x494d50,0x6c655d][index%4]
 const trim=0xe6e1d6,glass=0x304051,base=0x80746a
 const x=18+(index%3)*.53,back=x+9,a=s-5,b=s+5
 const floors=index%4===2?1:2,h=3*floors+.36,roof=h+2.3+(index%3)*.36
 box(wall,x,-.4,a,9,h+.4,10)
 box(base,x-.05,-.16,a-.04,9.1,.68,10.08)
 for(const d of [-1,1]){
  const end=s+5*d,edge=end+.54*d
  face(wall,[x,h,end],[back,h,end],[x+4.5,roof,end],[x,h,end],d<0?.85:.58)
  // Baked overhang shade and narrow courses of siding on the gable ends.
  const facade=end+d*.02
  for(let j=0;j<2;j++){
   const u=j?back:x
   face(wall,[u,h-.48,facade],[u,h,facade],[x+4.5,roof,facade],[x+4.5,roof-.48,facade],d<0?.59:.37)
  }
  if(index%3!==1)for(let y=.76;y<h;y+=.31)
   face(wall,[x,y,facade],[back,y,facade],[back,y+.024,facade],[x,y+.024,facade],d<0?.68:.44)
  // Side windows and the attic vent are visible on the approach and in mirrors.
  function sidePane(u,y,w,r){
   const z=end+d*.055
   face(trim,[u,y,z],[u+w,y,z],[u+w,y+r,z],[u,y+r,z])
   const v=z+.035*d,m=u+w*.5,t=y+r*.53
   face(glass,[u+.09,y+.08,v],[u+w-.09,y+.08,v],[u+w-.09,t,v],[u+.09,t,v])
   face(0x587186,[u+.09,t+.05,v],[u+w-.09,t+.05,v],[u+w-.09,y+r-.09,v],[u+.09,y+r-.09,v])
   if(w>1){
    const q=v+.03*d
    face(trim,[m-.035,y,q],[m+.035,y,q],[m+.035,y+r,q],[m-.035,y+r,q])
    box(trim,u-.085,y-.08,end+(d>0?0:-.2),w+.17,.095,.2)
    if(index%2)for(const edge of [u-.36,u+w+.04])
     face(0x44544f,[edge,y,v],[edge+.32,y,v],[edge+.32,y+r,v],[edge,y+r,v])
   }
  }
  sidePane(x+4,h+.48,1,.72)
  for(let i=0;i<floors;i++)for(const u of [x+1.1,x+5.5])sidePane(u,1.15+i*3,1.86,1.36)
  const e=x+4.5+d*5.02
  face(slate,[e,h-.09,a-.54],[x+4.5,roof+.12,a-.54],[x+4.5,roof+.12,b+.54],[e,h-.09,b+.54],side*d>0?.56:1)
  face(trim,[e,h-.25,a-.54],[e,h-.09,a-.54],[e,h-.09,b+.54],[e,h-.25,b+.54],.75)
  for(const u of [x-.52,back+.52])
   face(trim,[u,h-.24,edge],[u,h-.09,edge],[x+4.5,roof+.12,edge],[x+4.5,roof-.03,edge])
 }
 if(index%3!==1){
  box(0x995f49,x+5.8,h+1.2,s+2.1,.9,1.72,.83)
  box(0x554b47,x+5.72,h+2.91,s+2.02,1.06,.19,.99)
 }
 for(let i=0;i<floors;i++)for(const t of [-3.42,0,3.42]){
  if(!i&&t>=0)continue
  const y=1.1+i*3
  box(trim,x-.1,y,s+t-1,.12,1.55,2)
  box(glass,x-.12,y+.09,s+t-.9,.05,1.36,1.8)
  box(0x6a8293,x-.14,y+.68,s+t-.9,.03,.73,1.8)
  box(trim,x-.16,y+.05,s+t-.035,.035,1.46,.07)
  box(trim,x-.2,y-.04,s+t-1.08,.21,.12,2.16)
 }
 box(0x394854,x-.19,.37,s-.6,.22,2.19,1.15)
 box(base,x-1.48,.09,s-1.27,1.52,.34,2.54)
 box(slate,x-1.51,2.72,s-1.34,1.54,.22,2.68)
 for(const t of [-1.15,1.02])box(trim,x-1.38,.44,s+t,.14,2.29,.14)
 box(wall,x-1.2,-.14,s+1.57,1.25,3.06,3.72)
 box(slate,x-1.38,2.89,s+1.37,1.56,.2,4.1)
 box(0xaaa79b,x-1.32,.13,s+1.91,.15,2.4,3.04)
 for(let j=1;j<5;j++)box(0x696860,x-1.34,j*.47+.13,s+1.91,.02,.03,3.04)
 box(0xb0aea5,14.7,.02,s-.62,x-16,.11,1.24)
 box(0x999891,14.7,.02,s+1.74,x-15.86,.11,3.46)
 box(0x78543a,15.35,-.04,s-1.46,.12,1,.12)
 box(0x34424c,15.22,.94,s-1.56,.43,.25,.34)
}

function pavement({box},s,length){
 box(0xc8c4b9,11.7,-.05,s,.23,.2,length)
 box(0xa8a8a0,11.93,-.05,s,2.77,.19,length)
 box(0x797974,11.93,.14,s,2.77,.005,.022)
}

function barrier({box,face},s,length){
 box(0x697278,13.38,-.15,s,.13,.91,.14)
 // Folded steel beam and a reflective stud on every fifth post.
 const profile=[[13.35,.39],[13.23,.5],[13.32,.6],[13.23,.7],[13.35,.81]]
 for(let i=1;i<profile.length;i++){
  const [x,y]=profile[i-1],[u,v]=profile[i]
  face(i%2?0x68747e:0xbec7cd,[x,y,s],[x,y,s+length],[u,v,s+length],[u,v,s])
 }
 if(Math.floor(s/3)%5===0)box(0xf3ead6,13.25,.8,s,.1,.12,.1)
}

function gantry(block,road,s,leadIn){
 const metal=0x878e91
 // The far support clears the right-hand collector lane as well.
 for(const x of [-13.9,18]){
  road.box(0xa4a5a3,x-.4,-.2,s-.4,.8,1.27,.8)
  road.box(metal,x-.17,1,s-.17,.34,6.88,.34)
 }
 for(const y of [6.44,7.7])road.box(metal,-14.1,y,s-.14,32.3,.18,.28)
 for(let i=0;i<32;i++){
  const x=i-14,y=i%2?7.72:6.56,v=i%2?6.56:7.72
  road.face(metal,[x,y,s],[x+1,v,s],[x+1,v+.12,s],[x,y+.12,s])
 }
 road.box(0x4b5557,2.25,5.85,s-.39,7,2.55,.19)
 const canvas=document.createElement('canvas')
 canvas.width=768;canvas.height=280
 const g=canvas.getContext('2d')
 g.fillStyle='#10684e';g.fillRect(0,0,768,280)
 g.strokeStyle=g.fillStyle='#f4f6ed';g.lineWidth=6;g.strokeRect(10,10,748,260)
 g.font='bold 100px sans-serif';g.textAlign='center';g.fillText('Highway',384,132)
 g.lineWidth=15
 for(const x of [178,384,590]){
  g.beginPath();g.moveTo(x,242);g.lineTo(x,179);g.moveTo(x-32,210)
  g.lineTo(x,178);g.lineTo(x+32,210);g.stroke()
 }
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const panel=new T.Mesh(new T.PlaneGeometry(7,2.55),new T.MeshBasicMaterial({map}))
 panel.name='Highway entrance'
 panel.position.set(5.75,7.125,-leadIn-s+.405)
 block.add(panel)
}

export {verge,home,pavement,barrier,gantry}

export function addSuburban(block,random,{sections,leadIn,openings=[]},until=150){
 // A short gap may put the transition inside a junction. Keep the road
 // boundary exact, but mount the sign just beyond any conflicting structure.
 let sign=until
 for(const o of [...openings].sort((a,b)=>a.station-a.radius-(b.station-b.radius))){
  if(!o.rightOnly&&Math.abs(o.station-sign)<o.radius+1)sign=o.station+o.radius+1
 }
 const frontage={until,draw(batch,side,start,end,clear,shrub){
  const road=verge(batch,side,leadIn)
  for(let s=start;s<Math.min(end,until);s+=2){
   const length=Math.min(2,end-s,until-s)
   if(clear(side,s+length/2,length/2))pavement(road,s,length)
  }
  for(let k=0;k<2;k++)for(let j=0;j<6;j++){
   const s=start+110*k+18+j*16
   if(s>until-7||!clear(-1,s,7))continue
   // Houses along a collector road sit beyond its extra lane and sign.
   const shift=clear(side,s,7)?0:4
   const id=(Math.imul(s+leadIn+side,2654435761)>>>16)
   home(shift?verge(batch,side,leadIn,shift):road,side,s,id)
   for(const t of [-4.7,-3.2,6])shrub(16.5+shift,s+t)
   if(shift)continue
   if(j%3===1){
    road.box(0x8f9596,12.21,.1,s-4,.13,6.08,.13)
    road.box(0x50585b,11.91,6.17,s-4.1,.74,.13,.33)
   }
  }
  for(let s=Math.max(start,until);s<end;s+=3){
   const length=Math.min(3,end-s)
   if(clear(side,s+length/2,length/2))barrier(road,s,length)
  }
  if(side>0&&start<=sign&&sign<end)gantry(block,road,sign,leadIn)
 }}
 const horizon=addCountry(block,random,{sections,leadIn,openings,frontage})
 // Use the same plane trees as the city streets, terminating at the gantry.
 addTrees(block,random,.14,false,{
  sections:Math.min(sections,2*Math.ceil((until+leadIn)/220)),
  clear:(side,d,r)=>d-leadIn+r>until||openings.some(o=>(side>0||!o.rightOnly)&&Math.abs(o.station+leadIn-d)<o.radius+r)
 })
 return horizon
}
