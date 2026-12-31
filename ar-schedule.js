import {styles,items,controlCases,fresh} from './ar-drive.js'
import {readLabs} from './ar-policies.js'

export const labels={
 registration:{world:'On the road',fixed:'Fixed on screen'},
 field:{full:'Full windscreen',narrow:'Narrow · 10° × 5°',outside:'Outside eye box'},
 fault:{none:'None',drift:'3° right shift',double:'Double image',glare:'Low contrast · glare',wrong:'Lock onto other object'},
 authority:controlCases,
 target:Object.fromEntries(Object.entries(items).map(([k,v])=>[k,v.name]))
}
export const defaults={registration:'world',field:'full',fault:'none',latency:0,confidence:95,threshold:0,authority:'manual',target:'cyclist',variant:0}
export function settings(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='labs'&&!Object.hasOwn(defaults,k)))throw Error('Unknown display setting.')
 const opt={...defaults}
 for(const k of Object.keys(opt)){
  if(!Object.hasOwn(input,k))continue
  const v=input[k]
  if(labels[k]?typeof v!=='string'||!Object.hasOwn(labels[k],v):!Number.isInteger(v)||v<0||v>({variant:4,latency:1500}[k]??100))throw Error('Invalid setting for '+k+'.')
  opt[k]=v
 }
 // Preserve IDs and exported bytes of every pre-experiment recipe.
 if(Object.hasOwn(input,'labs'))opt.labs=readLabs(input.labs)
 return opt
}
// Four moments per study drive. Two road users where only one gets a cue, one the car
// missed, a cue for nothing, and an empty road. Across A to D every moment takes every
// position once, and every kind of road user takes every role once.
export const study=[null,
 {stops:[19,30.5,39,56],cued:'cyclist',unmarked:'motorbike',missed:'person',phantom:'ambulance'},
 {stops:[12,30,50,57],cued:'person',unmarked:'ambulance',missed:'cyclist',phantom:'motorbike'},
 {stops:[14,28,35,50],cued:'motorbike',unmarked:'cyclist',missed:'ambulance',phantom:'person'},
 {stops:[9,17,33,54],cued:'ambulance',unmarked:'person',missed:'motorbike',phantom:'cyclist'}]
export function studyDrive(variant){
 const q=study[variant],items=fresh().items
 items.lead={road:false,car:false,driver:false}
 items[q.unmarked].driver=false
 items[q.missed]={road:true,car:false,driver:false}
 items[q.phantom].road=false
 return {variant,stops:[...q.stops],items,target:q.cued}
}
// Counterbalance four displays over positions and ordered neighbours. Within
// each block of 16, rotate clip assignment independently of display order.
export function allocation(seed,slot){
 if(!Number.isInteger(seed)||seed<1||seed>2147483647||!Number.isInteger(slot)||slot<1||slot>99999)throw Error('Use whole numbers for the seed and roster position.')
 let state=seed
 function shuffle(a){
  for(let i=3;i>0;i--){
   state=(Math.imul(state,1664525)+1013904223)>>>0
   const j=Math.floor(state/4294967296*(i+1));[a[i],a[j]]=[a[j],a[i]]
  }
  return a
 }
 const treatments=shuffle(Object.keys(styles)),order=shuffle([0,1,2,3]),variants=shuffle([1,2,3,4])
 const row=order[(slot-1)%4],block=Math.floor((slot-1)/4)%4
 return [0,1,3,2].map((x,i)=>{
  const variant=variants[(i+block)%4]
  return {period:i+1,style:treatments[(x+row)%4],...studyDrive(variant)}
 })
}
