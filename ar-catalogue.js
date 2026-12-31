// The same IDs drive the gallery, setup selector, direct URLs and frame captures.
import {encounters} from './ar-encounters.js'
import {trafficIds,caseInfo} from './ar-traffic.js'
import {timeWindow} from './ar-window.js'
import {conceptIds,crossingConcepts} from './ar-concepts.js'

const cards=[]
function add(id,name,category,detail,preview,extra={}){
 cards.push({id,name,category,detail,preview:timeWindow(preview,30).preview,duration:30,composable:false,...extra})
}
const categories={walker:'Crossings',breakdown:'Emergency',pedestrian:'Crossings',dog:'Animals',deer:'Animals',urban:'Crossings',bicycle:'Crossings',merge:'Highway',exit:'Highway',stack:'Highway'}
for(const [id,spec] of Object.entries(encounters)){
 add(id,spec.name,categories[id],spec.bend?'Change the bend and the direction of crossing.':spec.name,spec.preview,
  {composable:!['urban','merge','exit','walker'].includes(id)})
}
add('construction','Road construction','Construction','Change the work zone, lane, barriers and equipment.',8.6,{composable:true})
for(const caseId of [...trafficIds,...conceptIds]){
 const {name,detail,category,preview}=caseInfo(caseId)
 const carla=/^\d/.test(caseId)
 const id=carla?'carla-'+caseId:caseId
 const weather=caseInfo(caseId).weather??(caseId==='mist'?'Fog':'Clear')
 const light=caseInfo(caseId).light??(caseId==='unlit'?'night':'day')
 add(id,name,category,detail,preview,{caseId,weather,light,composable:['13','doors'].includes(caseId)||crossingConcepts.includes(caseId),source:carla?'CARLA '+caseId:''})
}
// Vary road, weather and task in the first two rows. Number consistently
// across gallery filters while retaining stable case IDs for saved setups.
const highlights=['doors','walker','construction','passback','bicycle','mist','breakdown','rescue','stack','dog','carla-05','hiddenqueue']
const rank=c=>highlights.includes(c.id)?highlights.indexOf(c.id):highlights.length
export const catalogue=cards.sort((a,b)=>rank(a)-rank(b)).map((c,i)=>({...c,number:String(i+1).padStart(2,'0')}))
export const cardById=Object.fromEntries(catalogue.map(card=>[card.id,card]))
