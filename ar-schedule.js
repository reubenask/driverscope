import {styles,items,controlCases} from './ar-drive.js'

export const labels={
 registration:{world:'On the road',fixed:'Fixed on screen'},
 field:{full:'Full windscreen',narrow:'Narrow · 10° × 5°',outside:'Outside eye box'},
 fault:{none:'None',drift:'3° right shift',double:'Double image',glare:'Low contrast · glare',wrong:'Lock onto other object'},
 authority:controlCases,
 target:Object.fromEntries(Object.entries(items).map(([k,v])=>[k,v.name]))
}
export const defaults={registration:'world',field:'full',fault:'none',latency:0,confidence:95,threshold:0,authority:'manual',target:'cyclist',variant:0}
export function settings(input={}){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(defaults,k)))throw Error('Unknown display setting.')
 const opt={...defaults}
 for(const k of Object.keys(opt)){
  if(!Object.hasOwn(input,k))continue
  const v=input[k]
  if(labels[k]?typeof v!=='string'||!Object.hasOwn(labels[k],v):!Number.isInteger(v)||v<0||v>({variant:3,latency:1500}[k]??100))throw Error('Invalid setting for '+k+'.')
  opt[k]=v
 }
 return opt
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
 const treatments=shuffle(Object.keys(styles)),order=shuffle([0,1,2,3]),variants=shuffle([0,1,2,3])
 const row=order[(slot-1)%4],block=Math.floor((slot-1)/4)%4
 return [0,1,3,2].map((x,i)=>{
  const variant=variants[(i+block)%4]
  return {period:i+1,style:treatments[(x+row)%4],variant,stops:[[26,39],[27.2,41.1],[25.3,37.4],[26.5,40.5]][variant]}
 })
}
