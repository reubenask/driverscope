import assert from 'node:assert/strict'
import {catalogue} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan} from '../ar-drive.js'
import {presentation} from '../ar-presentation.js'
import {replayFrame} from '../ar-replay-frame.js'
import {eventWeatherAt,weatherLabel} from '../ar-event-weather.js'
import {linkRecipe,makeRecipe,setupFrom,readRecipe,toCode,fromCode,recipeID,journeyRoutes} from '../ar-recipe.js'
import {conditions,conditionPatch} from '../environment-weather.js'
import {exchange} from '../wet-scenario-package.js'

const clip=scene=>{
 const setup=gallerySetup(scene)
 return {scene,recipe:makeRecipe(setup,[driveOf(setup).preview])}
}
const clips=['walker','construction','doors'].map(clip),original=structuredClone(clips)
const presets=['Clear','Rain','Fog']
const example=weather=>linkRecipe(clips,[30,30],'list','events','city',weather)
const recipe=example(presets),d=driveOf(recipe)
assert.deepEqual(clips,original)
assert.deepEqual(fromCode(toCode(recipe)),recipe)
assert.deepEqual(makeRecipe(setupFrom(recipe),recipe.stops),recipe)
assert.notEqual(recipeID(recipe),recipeID(example(['Clear','Snow','Fog'])))
// Fixed fixtures captured on the pre-weather release, 5bf47c5.
assert.equal(recipeID(example()),'163fc5bb')
assert.deepEqual(example('Clear'),example())
assert.equal(eventWeatherAt(driveOf(example()),90),null)
const full=linkRecipe(clips,[30,30],'list','clips','city')
assert.equal(recipeID(full),'8712f995')
assert.throws(()=>linkRecipe(clips,[30,30],'list','clips','city',presets))
for(const invalid of [[],['Clear','Rain'],['Clear','Rain','Blizzard'],['Clear',null,'Fog'],false,'unknown'])
 assert.throws(()=>example(invalid))
for(const edit of [
 r=>r.scene.weather='Rain',r=>r.scene.journey.clips[2].recipe.scene.weather='unknown',
 r=>r.scene.journey.weatherByEvent='yes',r=>delete r.scene.journey.spacing
]){
 const bad=structuredClone(recipe)
 edit(bad)
 assert.throws(()=>readRecipe(bad))
}
const {pack}=exchange(recipe)
assert.equal(pack.script.weather_by_event,true)
assert.deepEqual(pack.script.legs.map(l=>l.event_weather),presets)
assert.deepEqual(exchange(pack).pack,pack)
pack.script.legs[1].event_weather='Clear'
assert.throws(()=>exchange(pack))
console.log('PASS stable setup codes, exchange round trip, legacy identifiers, invalid schedules')

const fixed=(m,name)=>{
 assert.deepEqual(eventWeatherAt(d,m),{from:name,to:name,blend:0,values:conditionPatch(name)})
}
for(const m of [0,60,66])fixed(m,'Clear')
for(const m of [84,90,96])fixed(m,'Rain')
for(const m of [114,120,d.distanceAt(d.duration)])fixed(m,'Fog')
assert.equal(eventWeatherAt(d,75).values.rain,40)
assert.equal(eventWeatherAt(d,105).values.fog,45)
assert.equal(eventWeatherAt(d,105).values.rain,40)
assert.equal(eventWeatherAt(d,70.5).blend,.15625)
assert.equal(eventWeatherAt(d,NaN),null)
for(const a of conditions)for(const b of conditions){
 const drive=driveOf(linkRecipe(clips.slice(0,2),[500],'list','events','country',[a,b]))
 const first=conditionPatch(a),last=conditionPatch(b)
 for(let i=0;i<=100;i++){
  const state=eventWeatherAt(drive,160+i*3)
  const x=i/100,f=3*x*x-2*x*x*x
  assert.ok(Math.abs(state.blend-(a===b||i===100?0:f))<1e-10)
  for(const k in first)assert.ok(Math.abs(state.values[k]-(first[k]*(1-f)+last[k]*f))<1e-8)
 }
}
console.log('PASS 30 and 500 m gaps, smooth 20–80% transitions for every pair of presets')

// Change only weather, leaving actor positions, cues, dwell, clocks and the camera intact.
for(const route of Object.keys(journeyRoutes)){
 const make=weather=>linkRecipe(clips,[30,75],'list','events',route,weather)
 const setup=setupFrom(make(presets)),control=setupFrom(make()),drive=driveOf(setup)
 const steps=plan(setup),reference=plan(control)
 assert.deepEqual(steps,reference)
 assert.equal(drive.duration,driveOf(control).duration)
 assert.deepEqual(drive.legs.map(l=>l.station),[60,90,165])
 assert.deepEqual(drive.gaps,[])
 const times=Array.from({length:Math.floor(drive.duration*10)},(_,i)=>i/10)
 for(const t of times.reverse()){
  const a=presentation(t,setup,steps),b=presentation(t,control,reference)
  assert.deepEqual([a.distance,a.speed,a.list],[b.distance,b.speed,b.list])
  const sample=eventWeatherAt(drive,b.distance)
  assert.deepEqual(a.section.scene.weatherState,sample)
  assert.equal(a.section.scene.weather,weatherLabel(sample))
 }
 const stopped=times.filter(t=>drive.distanceAt(t)===60)
 assert.ok(stopped.length>10)
 assert.ok(stopped.every(t=>presentation(t,setup,steps).section.scene.weather==='Clear'))
}
const run={recipe,stops:[{t:0,shownTime:d.legs[1].trigger}]}
for(const layer of ['display','scene','detection'])assert.equal(replayFrame(run,0,layer).section.scene.weather,'Rain')
for(let i=0;i<catalogue.length;i+=3){
 const trio=catalogue.slice(i,i+3).map(c=>clip(c.id))
 const setup=setupFrom(linkRecipe(trio,[30,30],'list','events','alpine',presets))
 const steps=plan(setup)
 for(const leg of driveOf(setup).legs){
  const frame=presentation(leg.trigger,setup,steps)
  assert.equal(frame.section.scene.weather,presets[leg.index])
  assert.ok(Math.abs(frame.distance-leg.station)<1e-6)
 }
}
console.log('PASS unchanged motion, holds, replay, reverse seeking, all three environments and '+catalogue.length+' event triggers')
