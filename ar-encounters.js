// One scripted event per single drive. The trajectory is independent of the
// detector, cue, lighting and weather. All distances and speeds are illustrative.
import {slipX} from './ar-slip-path.js'

export const encounters={
 breakdown:{name:'Stopped car & warning triangle',target:'breakdown',side:true,preview:27.5},
 pedestrian:{name:'Pedestrian on a bend',target:'person',bend:true,side:true,rate:1.35,preview:29.2},
 walker:{name:'Older pedestrian on a bend',target:'person',bend:true,side:true,rate:.9,preview:28.8},
 dog:{name:'Dog on a bend',target:'dog',bend:true,side:true,rate:2.85,preview:29.6},
 deer:{name:'Deer on a bend',target:'deer',bend:true,side:true,rate:5.45,preview:29.8},
 urban:{name:'Pedestrian at an intersection',target:'person',city:true,side:true,rate:1.35,preview:29.2},
 bicycle:{name:'Cyclist at an intersection',target:'cyclist',city:true,side:true,rate:4.7,preview:29.7},
 merge:{name:'Highway merge',target:'lead',preview:29},
 exit:{name:'Highway exit',target:'lead',preview:29},
 stack:{name:'Multilevel interchange',target:'lead',preview:27}
}
export const newEvent=kind=>({kind,...(encounters[kind].side?{side:'right'}:{}),...(encounters[kind].bend?{turn:'left'}:{}),...(kind==='breakdown'?{distance:12}:{})})
export const extraItems={
 breakdown:{name:'Stopped car',icon:'car'},dog:{name:'Dog crossing',icon:'dog'},deer:{name:'Deer crossing',icon:'deer'}
}
// A tangential straight, circular arc and exit tangent in road metres.
// Use the exact same transform for terrain, moving actors and marker placement.
export const lane=5.75,crossing=384,join=431
export function bendPoint(turn,s,x=0){
 const r=104,dir=turn==='left'?-1:1,begin=crossing-65
 const arc=Math.min(130,Math.max(0,s-begin)),h=dir*arc/r
 const after=Math.max(0,s-begin-130),c=Math.cos(h),v=Math.sin(h)
 return {x:dir*r*(1-c)+after*v+c*x,z:Math.min(begin,s)+dir*r*v+after*c-v*x,h}
}
export function relative(turn,d,x,station=crossing){
 const base=bendPoint(turn,d),actor=bendPoint(turn,station,x)
 const c=Math.cos(base.h),sn=Math.sin(base.h),dx=actor.x-base.x,dz=actor.z-base.z
 return {x:c*dx-sn*dz,z:sn*dx+c*dz,yaw:base.h-actor.h}
}
const scripts=new Map()
export function encounterDrive(event,drive,items){
 const {kind,turn,side}=event,key=[kind,turn,side].join('/')
 if(scripts.has(key))return scripts.get(key)
 const {name,target,rate,city}=encounters[kind]
 // The city stop puts the crossing on the painted stripes of block 3.
 const destination=city?300.5:crossing,cruise=(destination-9)*3.6/27
 const speed=rate?[[0,cruise],[24,cruise],[30,0],[34,0],[40,cruise],[60,cruise]]:
  kind==='breakdown'?[[0,50],[23,50],[27,28],[31,28],[36,50],[60,50]]:[[0,50],[60,50]]
 const script=drive(name,{speed}),d=script.distanceAt
 const item={...items[target],weight:5,from:16,to:43}
 if(rate){
  const dir=side==='right'?1:-1,start=side==='right'?6.9:18.4,end=25.3-start
  const label={dog:'Dog',deer:'Deer',person:'Pedestrian',cyclist:'Cyclist'}[target]
  item.from=Math.floor(30-start/rate)-3
  item.to=Math.ceil(30+end/rate)
  item.w={person:.65,dog:1.38,deer:1.82,cyclist:1.84}[target]
  item.at=t=>{
   const walked=Math.min(start+end,Math.max(0,start+(t-30)*rate)),offset=(start-walked)*dir
   const p=turn?relative(turn,d(t),offset):{x:offset,z:destination-d(t)}
   if(city)p.elevation=.15*Math.min(1,Math.max(0,(Math.abs(lane+offset)-11.2)/.85))
   return {...p,offset,walked,flip:dir<0,crossing:true}
  }
  item.judge=(p,v)=>{
   const remaining=p.offset*dir
   if(remaining< -3.2||p.z>68)return [1]
   if(remaining>5.6)return [2,label+' on the '+side]
   return [v>4?3:2,label+' crossing '+(side==='right'?'←':'→')]
  }
 }else if(kind==='breakdown'){
  const parked=d(27.5)+20
  item.w=1.95
  item.at=t=>({x:side==='right'?3.6:-3.6,z:parked-d(t)})
  item.judge=p=>p.z<74&&p.z>0?[2,'Stopped car · '+side+' lane']:[1]
 }else{
  const exit=kind==='exit',bridge=kind==='stack'
  item.from=0;item.to=60
  item.at=t=>{
   const z=bridge?23:exit?24:19+(30-t)*1.1,s=d(t)+z-join
   const slope=bridge?0:(slipX(exit,s+.1)-slipX(exit,s-.1))/.2
   return {x:bridge?0:slipX(exit,s)-lane,z,yaw:-Math.atan(slope),s}
  }
  item.judge=p=>bridge?(Math.abs(p.s)<82?[2,'Car ahead · '+Math.round(p.z)+' m']:[1]):
   Math.abs(p.s)<68?[2,exit?'Car exiting right':'Merging from right']:[1]
 }
 script.items={[target]:item}
 scripts.set(key,script)
 return script
}
