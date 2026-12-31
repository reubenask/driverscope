// Supplemental graphics for the original full-windscreen marker treatment.
// Use only the selected observation and scripted road geometry. The physical
// object list, answer types and exposure calculations never gain virtual actors.
import {G,strip,chevrons,poly,car,person,filmPanel,roadLimit,rr,text,zoom,rise} from './ar-draw.js'
import {horizon} from './ar-design.js'
import {driverGlass,clipCabin} from './ar-cockpit-layout.js'
import {relative,lane} from './ar-encounters.js'
import {slipX} from './ar-slip-path.js'
import {localPoint} from './ar-traffic-geometry.js'

const cyan='#73f9ed',amber='#ffc35b',red='#ff6759'
const clamp=x=>Math.min(1,Math.max(0,x))
export function drawConcept(c,w,{key,actor:a,phase:t,ego},driver){
 const {x,z}=a,colour=a.level===3?red:amber
 const baseline=driver?driverGlass.horizon:rise
 c.save()
 if(driver&&key!=='pillar')clipCabin(c,w)
 if(key==='film'){
  c.save()
  c.translate(38,driver?-1:10);c.scale(.79,.79)
  filmPanel(c,w,clamp((t-22)/16))
  c.restore()
 }
 if(key==='score'){
  rr(c,11,6,29,12,2,'#0c2236ec')
  text(c,'Mock score',25.5,9.5,2.8,'#fff')
  text(c,'40',25.5,14.5,4.5,amber)
 }
 c.translate(w/2,baseline);c.scale(zoom,zoom);c.translate(-w/2,-horizon)
 const P=(x,z)=>G(x,z,w)
 const path=(n,point)=>Array.from({length:n},(_,i)=>point(7+i))
 const rect=(x0,x1,a,b,fill,line)=>poly(c,[P(x0,a),P(x0,b),P(x1,b),P(x1,a)],fill,line,.22)
 const taper=(d,until)=>{const v=clamp((d-7)/until);return v*v*(3-2*v)}
 function lanePath(at,span=30){
  return path(span,d=>{
   const p=localPoint(ego,{x:at(d),s:ego.s+d,h:0})
   return [p.x,p.z]
  })
 }
 // Cues, including arrows, are conditional. A turn instruction never
 // grants priority over an oncoming vehicle or a crossing cyclist.
 switch(key){
 case 'cruise':
  for(const side of [-1,1])strip(c,w,path(29,d=>[side*1.2,d]),.055,cyan+'bb')
  break
 case 'left':case 'right':case 'redlight':case 'siren':case 'sudden':{
  const stop=297.4-ego.s
  const turn=key==='redlight'?'left':key
  if(stop>7&&stop<80)rect(-1.6,1.6,stop-.45,stop+.25,colour+'b0')
  const dir=turn==='left'?-1:turn==='right'?1:Math.sign(x)||-1
  const point=turn==='siren'||turn==='sudden'?Math.sign(-x):dir
  if(t<27||key==='siren'||key==='sudden'||(key==='redlight'&&t>=32)){
   const start=key==='siren'||key==='sudden'?x*.5:0
   const at=Math.max(9,turn==='siren'||turn==='sudden'?z:(turn==='right'?308:316)-ego.s)
   chevrons(c,w,[[start,at],[start+point*7,at]],
    key==='sudden'||key==='siren'?colour:cyan,0)
  }
  break
 }
 case 'change':case 'takeover':case 'ghost':{
  const wait=key==='change'&&t<29.7
  if(wait)strip(c,w,lanePath(()=>lane-1.8),.09,amber)
  else{
   const road=lanePath(d=>lane-3.6*taper(d,17),22)
   if(ego.x>lane-3.1)strip(c,w,road,.27,cyan+'aa')
   if(key==='ghost'){
    const [x,z]=road[13]
    c.globalAlpha*=.60
    car(c,w,{x,z},'#38c5ff')
   }else if(ego.x>lane-3.1)chevrons(c,w,road.slice(9),cyan,0)
  }
  break
 }
 case 'follow':
  if(z>10)for(let i=0;i<5;i++){
   const size=(z-9)/5,tint=['55','70','88','a0','bf'][i]
   rect(-1.05,1.05,6.7+i*size,6.7+(i+.62)*size,colour+tint)
  }
  break
 case 'drift':case 'lost':
  for(const edge of [-1,1])strip(c,w,lanePath(()=>lane+edge*1.8),edge===1?.10:.04,amber+'bc')
  break
 case 'crossing':{
  const crossing=300.5-ego.s
  if(crossing>7)for(const delta of [-1.7,1.7])rect(-5,5,crossing+delta-.21,crossing+delta+.21,amber)
  break
 }
 case 'exit':{
  const points=lanePath(d=>slipX(true,ego.s+d-431),49)
  strip(c,w,points,.49,cyan+'85')
  chevrons(c,w,points.slice(6,18),cyan,0)
  break
 }
 case 'limit':roadLimit(c,w,30);break
 case 'bend':
  for(const side of [-1,1])strip(c,w,path(43,d=>{
   const q=relative('right',ego.s,1.75*side,ego.s+d)
   return [q.x,q.z]
  }),.08,cyan)
  break
 case 'parking':{
  // Keep the bay between the two parked vehicles, clear of the kerb.
  const near=278-ego.s
  if(near>5)rect(x-1.13,x+1.13,near,near+9,cyan+'51',cyan)
  break
 }
 case 'limits':
  for(let i=1;i<=6;i++)rect(.96,Math.max(1.15,x-1.05),z+1.25*i,z+1.25*i+.48,amber+'b0')
  break
 case 'several':case 'next':{
  const dir=key==='several'||a.flip?1:-1
  chevrons(c,w,[[x+.45*dir,z],[x+4*dir,z]],colour,0)
  break
 }
 case 'pillar':case 'hidden':
  if(z>5&&Math.abs(x/z)<.64){
   c.globalAlpha*=.68
   person(c,w,{x,z,h:1.72*a.scale,name:key==='pillar'?'Person behind the pillar':''},a.walked*6,[amber,amber,amber])
  }
  break
 case 'gaze':{
  const goal=P(x,z),dir=Math.sign(x)||1
  for(let j=1;j<9;j++){
   c.beginPath();c.arc(goal.x-dir*(10-j)*2,goal.y-goal.k-2.6*Math.sin(j*Math.PI/10),.16+j*.04,0,2*Math.PI)
   c.fillStyle=amber;c.fill()
  }
  break
 }
 default:{
  // A dashed bracket signals the explicitly uncertain detection phase.
  if(z<=4)break
  const p=P(x,z),height=p.k*1.98
  const soft=key==='unsure'&&t<=30.4
  if(soft)c.setLineDash([.6,.65])
  rr(c,p.x-.55*p.k,p.y-height,1.1*p.k,height,.48,null,colour,.26)
  if(key==='unsure')for(let i=0;i<3;i++)rr(c,p.x-2+i*1.5,p.y-height-1.5,1,1,.2,!soft||!i?amber:'#263a44')
 }
 }
 c.restore()
}
