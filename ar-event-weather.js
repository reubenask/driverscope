import {conditionPatch} from './environment-weather.js'

// Keep the target condition stable on both sides of every event.
export const weatherPolicy=Object.freeze({startFraction:.2,endFraction:.8,curve:'smoothstep',basis:'event-distance'})
const steady=from=>({from,to:from,blend:0,values:conditionPatch(from)})
export const weatherLabel=state=>state.from===state.to?state.from:state.from+' → '+state.to

// Sampling the odometer also works during a stop, a seek or a replay.
export function eventWeatherAt(drive,metres){
 if(!drive?.weatherByEvent||!Number.isFinite(metres))return null
 const {legs}=drive,{startFraction,endFraction}=weatherPolicy
 for(let i=1;i<legs.length;i++){
  const a=legs[i-1],b=legs[i],gap=b.station-a.station
  const from=a.recipe.scene.weather,to=b.recipe.scene.weather
  const start=a.station+gap*startFraction,end=a.station+gap*endFraction
  if(metres>=end)continue
  if(metres<=start||from===to)return steady(from)
  const x=(metres-start)/(end-start),blend=x*x*(3-2*x)
  const values=conditionPatch(from),next=conditionPatch(to)
  for(const k of Object.keys(values))values[k]+=(next[k]-values[k])*blend
  return {from,to,blend,values}
 }
 return steady(legs.at(-1).recipe.scene.weather)
}
