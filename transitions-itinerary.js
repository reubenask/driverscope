// The designer stores only choices, never a second copy of the gallery or of the driver.
import {cardById} from './ar-catalogue.js'
import {styles} from './ar-styles.js'
import {modes,roadLabels,arFaults,defaults} from './transitions-engine.js'
import {conditions} from './environment-weather.js'
import {lightLevels} from './ar-scene-config.js'

export const roads={suburb:'Suburb',highway:'Highway',tunnel:'Tunnel',city:'City',country:'Country road'}
export const traffic={light:'Light',normal:'Moderate',heavy:'Heavy'}
export const entries={manual:'Manual only',hold:'Keep current mode',offer:'Offer to driver',auto:'Scripted switch'}
export const demands={none:'No extra cue',route:'Exit ahead',merge:'Check left mirror',dispatch:'Incoming call',alert:'Unconfirmed alert'}
export const behaviours={normal:'Normal scan',rear:'Rearview mirror',left:'Left mirror',right:'Right mirror',away:'Look down',one:'One hand off',both:'Hands off',rest:'Foot away from pedals',distracted:'Look down, hands off'}
export const policies={authored:'As designed',none:'No AR',priority:'Prioritize takeover'}
export const journeyChoices={journey:'Journey designer',conflict:'Competing cues',outage:'AR failure & recovery'}
const record=(id,road,speed,patch={})=>({id,road,speed,weather:'clear',traffic:'light',entry:road==='suburb'?'manual':'hold',mode:'conditional',
 arStyle:'keep',arFault:'ok',sensor:'ok',demand:'none',behaviour:'normal',offset:0,seconds:4,...patch})
export const newLeg=()=>record('breakdown','highway',90)
export function itinerary(key='journey'){
 const config={...defaults(),arStyle:'all',lead:6,timeout:6,roads:['highway','city','tunnel','country']}
 // Whole-second requests in the defaults allow a 2 s response to contain one
 // complete bin. Edited routes always retain the road clock's exact timing.
 const plan={version:1,road:'journey',light:'day',policy:'authored',config,cues:[],gaps:[440,560,424,300,220],
  clips:[
   record('urban','suburb',45),
   record('passback','highway',100,{entry:'offer',behaviour:'left',offset:-2,seconds:2}),
   record('carla-16','tunnel',80,{arFault:'degraded',traffic:'normal'}),
   record('construction','highway',70,{weather:'rain',traffic:'heavy',demand:'route',offset:-10,seconds:9}),
   record('cycleout','city',45,{entry:'manual',arFault:'miss',behaviour:'rear',seconds:2}),
   record('doors','city',35,{entry:'manual',traffic:'normal'})
  ]}
 if(key==='conflict'){
  plan.gaps=[320,388,270,210]
  plan.clips=[
   record('carla-14','suburb',45,{behaviour:'left'}),
   record('concept-siren','highway',95,{entry:'auto',weather:'rain',behaviour:'rear',demand:'merge'}),
   record('construction','highway',75,{weather:'rain',demand:'route',offset:-11,seconds:11,behaviour:'away'}),
   record('carla-18','city',45,{entry:'manual',demand:'dispatch',arFault:'miss'}),
   record('concept-several','city',35,{entry:'manual',arFault:'wrong'})
  ]
 }else if(key==='outage'){
  plan.gaps=[300,380,409,300]
  plan.clips=[
   record('doors','suburb',40),
   record('merge','highway',90,{entry:'auto',mode:'combined',arFault:'conflict'}),
   record('carla-17','tunnel',75,{arFault:'off'}),
   record('carla-08','highway',90,{sensor:'fault',arFault:'stale',behaviour:'one'}),
   record('carla-14','highway',85,{entry:'offer',mode:'combined'})
  ]
 }
 return plan
}
const has=(dict,k)=>typeof k==='string'&&Object.hasOwn(dict,k)
const within=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max
const weathers=conditions.map(s=>s.toLowerCase())
export function checkJourney(p){
 const c=p?.config
 if(p?.road!=='journey'||p.version!==1||!Array.isArray(p.clips)||!within(p.clips.length,2,10)||
  !Array.isArray(p.gaps)||p.gaps.length!==p.clips.length-1||p.gaps.some(v=>!within(v,100,1200))||
  !has(policies,p.policy)||!has(lightLevels,p.light)||!Array.isArray(p.cues)||p.cues.length!==0)throw Error('Choose 2–10 sections, spaced 100–1,200 metres apart.')
 if(!c||!has(arFaults,c.arFault)||!has(styles,c.arStyle)||!within(c.lead,0,30)||!within(c.timeout,1,30)||
  !within(c.minVisibility,0,2000)||!within(c.maxSpeed,1,250)||!Array.isArray(c.weather)||!Array.isArray(c.roads)||
  !c.weather.every(w=>weathers.includes(w))||!c.roads.every(r=>has(roadLabels,r)&&r!=='suburb')||
  !['night','markings','mapped','workZones'].every(k=>typeof c[k]==='boolean'))throw Error('Check the driving limits and takeover timing.')
 for(const [i,row] of p.clips.entries()){
  if(!row||!has(cardById,row.id)||!has(roads,row.road)||!weathers.includes(row.weather)||!has(traffic,row.traffic)||
   !has(entries,row.entry)||row.road==='suburb'&&row.entry!=='manual'||!has(modes,row.mode)||row.mode==='manual'||
   !has(arFaults,row.arFault)||row.arStyle!=='keep'&&!has(styles,row.arStyle)||!['ok','fault','unknown'].includes(row.sensor)||
   !has(demands,row.demand)||!has(behaviours,row.behaviour)||!within(row.offset,-15,10)||
   !within(row.seconds,1,15)||!within(row.speed,20,120))throw Error('Check the settings for section '+(i+1)+'.')
 }
 return p
}
// Reject unknown properties when reopening a local plan. No events or records
// from a previous attempt can be introduced by loading a route.
export function loadJourney(text){
 const raw=checkJourney(JSON.parse(text))
 const pick=(template,src)=>Object.fromEntries(Object.keys(template).map(k=>[k,src[k]]))
 return checkJourney({...pick(itinerary(),raw),config:pick(itinerary().config,raw.config),clips:raw.clips.map(r=>pick(newLeg(),r))})
}
export function entryStep(p,r){
 const row=p.clips[r.segment]
 return {mode:['offer','auto'].includes(row.entry)?row.mode:null,offer:row.entry==='offer',
  arStyle:p.policy==='none'?'none':r.segment===0&&row.arStyle==='keep'?p.config.arStyle:row.arStyle==='keep'?null:row.arStyle,
  arFault:row.arFault}
}
export function sectionContext(p,leg,t){
 const row=p.clips[leg.index]
 const onset=leg.trigger+row.offset,from=Math.max(leg.start,onset),end=Math.min(leg.end,onset+row.seconds)
 const during=from<=t&&t<end
 return {segment:leg.index,from,end,behaviour:during?row.behaviour:'normal',demand:during?row.demand:'none',policy:p.policy,
  envelope:during?Math.min(1,Math.max(0,(t-from)/.35),Math.max(0,(end-t)/.35)):0}
}
