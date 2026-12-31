import {cardById} from './ar-catalogue.js'
import {defaultConcept,conceptKey} from './ar-concepts.js'
import {caseInfo} from './ar-traffic.js'
import {encounters,newEvent} from './ar-encounters.js'
import {newScene,newWorks} from './ar-scene-config.js'
import {driveOf,fresh} from './ar-drive.js'
import {settings} from './ar-schedule.js'

// One source for individual scenarios, independent trials and continuous drives.
export function gallerySetup(id){
  if(!Object.hasOwn(cardById,id))throw Error('Unknown gallery scenario.')
  const setup={...fresh(),opt:settings(),scene:newScene()}
  const card=cardById[id]
  setup.scene.seconds=30
  if(id==='construction'){
   setup.scene.works=newWorks()
   setup.items.roadworks={road:true,car:true,driver:true}
   setup.opt.target='roadworks'
  }
  if(card.caseId){
   const {caseId}=card
   setup.scene={...newScene(),seconds:30,route:caseInfo(caseId).route,caseId,light:card.light,weather:card.weather}
   const ids=Object.keys(driveOf(setup).items)
   for(const key of ids)setup.items[key]={road:true,car:true,driver:true}
   setup.opt.target=ids[0]
   if(conceptKey(caseId))defaultConcept(setup,conceptKey(caseId))
  }
  if(Object.hasOwn(encounters,id)){
   const {target,city}=encounters[id]
   setup.scene={...setup.scene,route:city?'city':'alpine',event:newEvent(id)}
   setup.opt.target=target
   setup.items[target]={road:true,car:true,driver:true}
  }
  setup.scene.cockpit='driver'
  return setup
}
