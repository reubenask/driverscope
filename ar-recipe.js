import {settings} from './ar-schedule.js'
// A recipe is everything needed to show the same drive again. No drawing and no page code here.
import {items,styles,fresh,length} from './ar-drive.js'
const fail=m=>{throw Error(m)}
const flags=['road','car','driver']
export const answers={line:'Tap on the line',list:'Choose from a list'}
export const maxStops=6
// A variant number only has meaning within its script. Older town-60
// variants 1–3 are offsets, whereas study-60 variants 1–4 are new roads.

export function makeRecipe(setup,stops,answer='list'){
 const opt=settings(setup.opt),drive=opt.variant?'study-60':'town-60'
 if(!opt.variant&&setup.legacyVariant)opt.variant=setup.legacyVariant
 return readRecipe({opt,version:1,drive,style:setup.style,focus:setup.focus,rest:setup.rest,answer,stops,
  items:Object.fromEntries(Object.entries(setup.items).map(([id,s])=>[id,{road:s.road,car:s.car,driver:s.car&&s.driver}]))})
}
// Check everything, then return a clean copy with its parts in a fixed order.
export function readRecipe(r){
 if(!r||typeof r!=='object')fail('This is not a setup.')
 const opt=settings(r.opt)
 if(r.version!==1||!(r.drive==='town-60'&&opt.variant<=3||r.drive==='study-60'&&opt.variant>=1))fail('This setup comes from another version.')
 if(typeof r.style!=='string'||!Object.hasOwn(styles,r.style))fail('Unknown display.')
 if(typeof r.answer!=='string'||!Object.hasOwn(answers,r.answer))fail('Unknown way of answering.')
 if(!['gone','unshown'].includes(r.rest))fail('Unknown choice for the other items.')
 if(r.focus!==null&&(typeof r.focus!=='string'||!Object.hasOwn(items,r.focus)))fail('Unknown item to test alone.')
 if(!Array.isArray(r.stops)||r.stops.length>maxStops||r.stops.some(t=>!Number.isFinite(t)||t<1||t>length-1))fail('Question times must be between 1 and '+(length-1)+' seconds.')
 const stops=[...new Set(r.stops.map(t=>Math.round(t*10)/10))].sort((a,b)=>a-b)
 if(!r.items||typeof r.items!=='object')fail('The setup has no items.')
 for(const id of Object.keys(r.items))if(!Object.hasOwn(items,id))fail('Unknown item: '+id.slice(0,30))
 const out={}
 for(const id of Object.keys(items)){
  const s=r.items[id]
  // An item this recipe never mentions was added to the app later. Leave it out, so old studies stay the same.
  if(s===undefined)continue
  if(!s||flags.some(k=>typeof s[k]!=='boolean'))fail('Each item needs three yes or no switches.')
  if(s.driver&&!s.car)fail('The driver cannot be told about something the car did not notice.')
  out[id]={road:s.road,car:s.car,driver:s.driver}
 }
 return {version:1,drive:r.drive,opt,style:r.style,focus:r.focus,rest:r.rest,answer:r.answer,stops,items:out}
}
export function setupFrom(recipe){
 const r=readRecipe(recipe),off={road:false,car:false,driver:false}
 const legacy=r.drive==='town-60'&&r.opt.variant?{legacyVariant:r.opt.variant}:{}
 return {...fresh(),...legacy,opt:{...r.opt,variant:legacy.legacyVariant?0:r.opt.variant},style:r.style,focus:r.focus,rest:r.rest,items:Object.fromEntries(Object.keys(items).map(id=>[id,{...(r.items[id]??off)}]))}
}
// A short name for one exact setup. Any change gives a different name.
export function recipeID(recipe){
 let h=0x811c9dc5
 for(const ch of JSON.stringify(readRecipe(recipe)))h=Math.imul(h^ch.charCodeAt(0),0x01000193)>>>0
 return h.toString(16).padStart(8,'0')
}
export const toCode=recipe=>btoa(JSON.stringify(readRecipe(recipe))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
export function fromCode(code){
 let value
 try{if(code.length>6000)throw 0;value=JSON.parse(atob(code.replaceAll('-','+').replaceAll('_','/')))}catch{fail('This link is damaged.')}
 return readRecipe(value)
}
