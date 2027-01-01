import {trafficItems} from './ar-traffic.js'
import {cardById} from './ar-catalogue.js'
import {handback,conceptKey} from './ar-concepts.js'
import {encounters,extraItems} from './ar-encounters.js'
import {readScene,journeyRoutes} from './ar-scene-config.js'
import {conditions} from './environment-weather.js'
export {journeyRoutes}
import {settings} from './ar-schedule.js'
// A recipe is everything needed to show the same drive again. No drawing and no page code here.
import {driveOf,items,styles,fresh,length} from './ar-drive.js'
const fail=m=>{throw Error(m)}
const flags=['road','car','driver']
export const answers={line:'Tap on the line',list:'Choose from a list'}
export const maxStops=6

// A continuous drive contains ordinary gallery recipes. Enforce a single
// level, even for untrusted imported setup files, before parsing children.
function readJourney(scene){
 const {journey,...base}=scene
 const clean=readScene(base,journey?.spacing==='events'?journeyRoutes:undefined)
 if(clean.works||clean.seconds||clean.caseId||clean.event||clean.sequence||!journey)fail('Invalid route.')
 const {clips,gaps,spacing,weatherByEvent}=journey
 if(Object.hasOwn(journey,'weatherByEvent')&&(weatherByEvent!==true||spacing!=='events'))fail('Weather by event requires one shared road.')
 if(Object.hasOwn(journey,'spacing')&&spacing!=='events')fail('Unknown drive spacing.')
 if(!Array.isArray(clips)||![2,3].includes(clips.length)||!Array.isArray(gaps)||gaps.length!==clips.length-1||
  gaps.some(g=>!Number.isInteger(g)||g<30||g>500))fail('Choose two or three scenarios with 30–500 metres between them.')
 const seen=new Set()
 const checked=clips.map(clip=>{
  const child=clip?.recipe?.scene,id=clip?.scene
  if(typeof id!=='string'||!Object.hasOwn(cardById,id)||seen.has(id)||!child||Object.hasOwn(child,'journey')||child.seconds!==30)fail('Choose distinct 30-second gallery scenarios.')
  const recipe=readRecipe(clip.recipe),card=cardById[id]
  if(card.caseId?card.caseId!==child.caseId:id==='construction'?!child.works:id!==child.event?.kind)fail('Mismatched gallery scenario.')
  seen.add(id)
  return {scene:id,recipe}
 })
 if(spacing==='events'){
  if(weatherByEvent&&clean.weather!==checked[0].recipe.scene.weather)fail('The starting weather must match the first event.')
  for(const {recipe} of checked){
   recipe.scene.light=clean.light
   if(!weatherByEvent)recipe.scene.weather=clean.weather
  }
 }
 return {...clean,journey:{clips:checked,gaps:[...gaps],...(spacing?{spacing}:{}),...(weatherByEvent?{weatherByEvent:true}:{})}}
}
export function linkRecipe(clips,gaps,answer='list',spacing='clips',environment='alpine',eventWeather){
 if(!['events','clips'].includes(spacing))fail('Unknown drive spacing.')
 const shared=spacing==='events',byEvent=Array.isArray(eventWeather)
 if(eventWeather!==undefined){
  const presets=byEvent?eventWeather:clips.map(()=>eventWeather)
  if(!shared||presets.length!==clips.length||clips.some((_,i)=>!conditions.includes(presets[i])))fail('Choose one valid weather setting per event.')
  clips=clips.map(({scene,recipe},i)=>({scene,recipe:{...recipe,scene:{...recipe.scene,weather:presets[i]}}}))
 }
 const first=clips[0].recipe,{route,weather,light,cockpit}=first.scene
 const scene=readJourney({route:shared?environment:route,weather,light,works:null,...(cockpit?{cockpit}:{}),journey:{clips,gaps,...(shared?{spacing}:{}),...(byEvent?{weatherByEvent:true}:{})}})
 const setup={...fresh(),scene,style:first.style,opt:first.opt}
 const drive=driveOf(setup)
 for(const id of Object.keys(drive.items))setup.items[id]={road:true,car:true,driver:true}
 return makeRecipe(setup,drive.legs.map(l=>l.start+l.drive.preview),answer)
}
// A variant number only has meaning within its script. Older town-60
// variants 1–3 are offsets, whereas study-60 variants 1–4 are new roads.

export function makeRecipe(setup,stops,answer='list'){
 const opt=settings(setup.opt),drive=opt.variant?'study-60':'town-60'
 if(!opt.variant&&setup.legacyVariant)opt.variant=setup.legacyVariant
 return readRecipe({opt,version:setup.scene?2:1,...(setup.scene?{scene:setup.scene}:{}),drive,style:setup.style,focus:setup.focus,rest:setup.rest,answer,stops,
  items:Object.fromEntries(Object.entries(setup.items).map(([id,s])=>[id,{road:s.road,car:s.car,driver:s.car&&s.driver}]))})
}
// Check everything, then return a clean copy with its parts in a fixed order.
export function readRecipe(r){
 if(!r||typeof r!=='object')fail('This is not a setup.')
 const opt=settings(r.opt)
 if(!((r.version===1&&!Object.hasOwn(r,'scene'))||(r.version===2&&r.scene))||!(r.drive==='town-60'&&opt.variant<=3||r.drive==='study-60'&&opt.variant>=1))fail('This setup comes from another version.')
 if(typeof r.style!=='string'||!Object.hasOwn(styles,r.style))fail('Unknown display.')
 if(typeof r.answer!=='string'||!Object.hasOwn(answers,r.answer))fail('Unknown way of answering.')
 if(!['gone','unshown'].includes(r.rest))fail('Unknown choice for the other items.')
 if(r.focus!==null&&(typeof r.focus!=='string'||!Object.hasOwn(items,r.focus)))fail('Unknown item to test alone.')
 const scene=r.version===2?(r.scene.journey?readJourney(r.scene):readScene(r.scene)):null
 const last=(scene?.journey?driveOf({scene}).duration:length)-1
 if(!Array.isArray(r.stops)||r.stops.length>maxStops||r.stops.some(t=>!Number.isFinite(t)||t<1||t>last))fail('Question times must be between 1 and '+last+' seconds.')
 const stops=[...new Set(r.stops.map(t=>Math.round(t*10)/10))].sort((a,b)=>a-b)
 if(!r.items||typeof r.items!=='object')fail('The setup has no items.')
 for(const id of Object.keys(r.items))if(!Object.hasOwn(items,id))fail('Unknown item: '+id.slice(0,30))
 if(handback[conceptKey(scene?.caseId)]&&opt.authority!=='steering')fail('This scenario requires the scheduled change from steering support to driver control.')
 const script=(scene?.journey||scene?.caseId||scene?.sequence||scene?.seconds)&&driveOf({scene})
 if(scene?.journey&&r.focus!==null)fail('Edit the items on each individual leg.')
 if(script&&(opt.variant||r.drive!=='town-60'||!script.items[opt.target]||r.focus&&!script.items[r.focus]||
   Object.keys(script.items).some(id=>!r.items[id])||stops.some(t=>t>(script.duration??length)-1)))fail('The events and question times do not match this route.')
 const target=scene?.event&&encounters[scene.event.kind].target
 if(target&&(opt.variant||r.drive!=='town-60'||!r.items[target]||opt.target!==target||r.focus&&r.focus!==target))fail('Mismatched event and drive.')
 for(const id of Object.keys({...extraItems,...trafficItems}))if(!script?.items[id]&&id!==target&&(Object.hasOwn(r.items,id)||opt.target===id||r.focus===id))fail('Unexpected event target.')
 const out={}
 for(const id of Object.keys(items)){
  const s=r.items[id]
  // An item this recipe never mentions was added to the app later. Leave it out, so old studies stay the same.
  if(s===undefined)continue
  if(!s||flags.some(k=>typeof s[k]!=='boolean'))fail('Each item needs three yes or no switches.')
  if(s.driver&&!s.car)fail('The driver cannot be told about something the car did not notice.')
  out[id]={road:s.road,car:s.car,driver:s.driver}
 }
 return {version:r.version,drive:r.drive,opt,style:r.style,focus:r.focus,rest:r.rest,answer:r.answer,stops,items:out,...(scene?{scene}:{})}
}
export function setupFrom(recipe){
 const r=readRecipe(recipe),off={road:false,car:false,driver:false}
 const legacy=r.drive==='town-60'&&r.opt.variant?{legacyVariant:r.opt.variant}:{}
 return {...fresh(),...legacy,...(r.scene?{scene:r.scene}:{}),opt:{...r.opt,variant:legacy.legacyVariant?0:r.opt.variant},style:r.style,focus:r.focus,rest:r.rest,items:Object.fromEntries(Object.keys(items).filter(id=>(!Object.hasOwn(extraItems,id)&&!Object.hasOwn(trafficItems,id))||r.items[id]).map(id=>[id,{...(r.items[id]??off)}]))}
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
 try{if(code.length>32000)throw 0;value=JSON.parse(atob(code.replaceAll('-','+').replaceAll('_','/')))}catch{fail('This link is damaged.')}
 return readRecipe(value)
}
