import {cardById} from './ar-catalogue.js'
import {defaultConcept,conceptKey} from './ar-concepts.js'
import {caseInfo} from './ar-traffic.js'
import {encounters,newEvent} from './ar-encounters.js'
import {newScene,newWorks} from './ar-scene-config.js'
import {driveOf,fresh} from './ar-drive.js'
import {settings} from './ar-schedule.js'

// The gallery selector can describe the environment without instantiating
// all of the traffic scripts at application startup.
export function galleryScene(id){
  if(!Object.hasOwn(cardById,id))throw Error('Unknown gallery scenario.')
  const {caseId,light,weather}=cardById[id]
  const scene={...newScene(),seconds:30}
  if(caseId)Object.assign(scene,{route:caseInfo(caseId).route,caseId,light,weather})
  if(Object.hasOwn(encounters,id))Object.assign(scene,{route:encounters[id].city?'city':'alpine',event:newEvent(id)})
  if(id==='construction')scene.works=newWorks()
  scene.cockpit='driver'
  return scene
}

// One source for individual scenarios, independent trials and continuous drives.
export function gallerySetup(id){
  const setup={...fresh(),opt:settings(),scene:galleryScene(id)}
  const {caseId}=setup.scene
  if(id==='construction'){
   setup.items.roadworks={road:true,car:true,driver:true}
   setup.opt.target='roadworks'
  }
  if(caseId){
   const ids=Object.keys(driveOf(setup).items)
   for(const key of ids)setup.items[key]={road:true,car:true,driver:true}
   setup.opt.target=ids[0]
   if(conceptKey(caseId))defaultConcept(setup,conceptKey(caseId))
  }
  if(Object.hasOwn(encounters,id)){
   const {target}=encounters[id]
   setup.opt.target=target
   setup.items[target]={road:true,car:true,driver:true}
  }
  return setup
}
