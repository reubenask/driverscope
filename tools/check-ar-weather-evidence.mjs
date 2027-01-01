// Synthetic submissions only. The assertions cover the simulated visual
// settings and their clocks, not weather, physical delivery or perception.
import assert from 'node:assert/strict'
import {cardById} from '../ar-catalogue.js'
import {gallerySetup} from '../ar-gallery-setup.js'
import {driveOf,plan} from '../ar-drive.js'
import {linkRecipe,makeRecipe,readRecipe,setupFrom} from '../ar-recipe.js'
import {presentation} from '../ar-presentation.js'
import {frameRows,freezeExperiment,newCapture,observeFrame} from '../ar-response.js'
import {runRows,toCSV} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'
import {readTables,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'
import {conditionPatch} from '../environment-weather.js'

const clips=['walker','construction','doors'].map(scene=>({scene,recipe:makeRecipe(gallerySetup(scene),[cardById[scene].preview])}))
const weather=['Clear','Rain','Fog']
const recipe=linkRecipe(clips,[30,30],'list','events','city',weather)
const drive=driveOf(recipe),triggers=drive.legs.map(l=>l.trigger)
const near=(a,b)=>assert.ok(a!==''&&a!=null&&Math.abs(Number(a)-b)<1e-7,a+' vs '+b)
const ticks=Array.from({length:Math.floor(drive.duration*10)},(_,i)=>i/10)
const between=[70,109].map(m=>ticks.find(t=>drive.distanceAt(t)>=m))
const stops=[...triggers,...between].sort((a,b)=>a-b)
function create(input){
 const recipe=readRecipe(input),duration=driveOf(recipe).duration
 const run={id:'SYNTHETIC',participant:'SYN',session:'S1',condition:'WEATHER',synthetic:true,recipe,
  started:'2026-01-01T12:00:00Z',elapsed:duration,shownTime:duration,phase:'end',finished:true,
  stops:recipe.stops.map(t=>({t,shownTime:t,said:[],missed:'Unsure'})),capture:newCapture()}
 run.manifest=freezeExperiment(run,{active:false,workload:false},{},{})
 return run
}
async function csv(rows){
 const {tables:[{rows:[headers,...data]}],warnings}=await readTables(new File([toCSV(rows)],'weather.csv'))
 assert.deepEqual(warnings,[])
 return data.map(row=>Object.fromEntries(headers.map((k,i)=>[k,row[i]])))
}
async function study(run){
 const {study,warnings}=await readTables(new File([writeJSON(arWorkbench(run))],'weather.json'))
 assert.deepEqual(warnings,[])
 return study
}
// Compute an independent expectation from the driver stations. Probe
// positions on either side of a midpoint need different section targets.
function check(row,t){
 const m=drive.distanceAt(t),i=m<90?0:1
 near(row.distance_m,m)
 const x=(m-(66+i*30))/18
 const from=weather[x>=1?i+1:i],to=weather[x<=0?i:i+1]
 const blend=x<=0||x>=1?0:x*x*(3-2*x)
 assert.equal(row.weather,from===to?from:from+' → '+to)
 assert.equal(row.weather_from,from)
 assert.equal(row.weather_to,to)
 near(row.weather_blend,blend)
 for(const [key,start] of Object.entries(conditionPatch(from))){
  near(row[key+'_pct'],start+(conditionPatch(to)[key]-start)*blend)
 }
}
const run=create({...recipe,stops}),script=run.manifest.script
assert.deepEqual(script.journey.map(e=>e.event_weather),weather)
assert.deepEqual(run.manifest.task.events.map(e=>e.event_weather),weather)
assert.deepEqual(script.weather_plan.targets,weather.map((name,i)=>({weather:name,event_station_m:60+i*30,values:conditionPatch(name)})))
assert.ok(Object.isFrozen(script.weather_plan.targets[1].values))
assert.equal(script.weather_plan.startFraction,.2)
assert.equal(script.weather_plan.endFraction,.8)
assert.equal(script.weather_plan.curve,'smoothstep')
assert.equal(script.weather_plan.basis,'event-distance')
const records=await csv(runRows(run))
assert.deepEqual([...new Set(records.map(r=>Number(r.frame_s)))],stops)
for(const row of records){
 check(row,Number(row.frame_s))
 assert.deepEqual(JSON.parse(row.weather_plan),script.weather_plan)
 assert.equal(row.event_weather,weather[row.journey_leg-1])
 if(row.item_event_number)assert.equal(row.item_event_weather,weather[row.item_event_number-1])
}
const saved=await study(run)
assert.deepEqual(saved.ar.weather_plan,script.weather_plan)
assert.deepEqual(saved.ar.journey,script.journey)
assert.equal(saved.sources[0].provenance,'SIMULATED')
const track=prepareSource(saved.sources[0])
assert.deepEqual(track.quality.errors,[])
assert.equal(track.quality.gaps,0)
for(const t of ticks){
 const row=snapshot(track,t).values
 check(row,t)
 assert.equal(row.event_weather,weather[row.journey_leg-1])
}
for(const t of between){
 const p=saved.ar.probeEvidence.find(r=>r.frame_s===t)
 check(p,t)
 assert.ok(saved.annotations.some(a=>a.start===t&&a.notes.includes(p.weather)))
}
console.log('PASS immutable weather targets, distance policy, pause and item CSV, 10 Hz Workbench replay across both transitions')

const bare=create({...recipe,stops:[]}),setup=setupFrom(bare.recipe),steps=plan(setup)
for(const t of stops)observeFrame(bare.capture,bare.manifest.task,presentation(t,setup,steps),true,
 {raf:t*1000-3,submitted:t*1000,delta:16,focused:true})
const frames=await csv(frameRows(bare))
assert.equal(frames.length,stops.length)
frames.forEach((row,i)=>check(row,stops[i]))
assert.ok(bare.capture.frames.every(row=>row.length===bare.capture.columns.length))
const last=runRows(bare)[0]
assert.equal(last.result,'No submitted probe')
assert.equal(last.stop,undefined)
check(last,drive.duration)
const silent=await study(bare)
assert.equal(silent.sources.length,1)
assert.deepEqual(silent.ar.probeEvidence,[])
assert.deepEqual(silent.ar.weather_plan,script.weather_plan)
const end=between[0]+.031
const partial={...bare,finished:false,shownTime:end,elapsed:end,phase:'drive',capture:newCapture()}
check(runRows(partial)[0],end)
const interrupted=await study(partial),instant=interrupted.sources.find(s=>s.id==='ar_last')
check(Object.fromEntries(instant.headers.map((k,i)=>[k.replace(/^end_/,''),instant.rows[0][i]])),end)
assert.equal(interrupted.annotations.filter(a=>a.id.startsWith('event_trigger_')).length,1)
const intro=runRows({...partial,phase:'intro',shownTime:null})[0]
assert.equal(intro.weather,null)
assert.equal(intro.weather_blend,undefined)
assert.deepEqual(JSON.parse(intro.weather_plan),script.weather_plan)
console.log('PASS no-pause frames, last shown position, exact interrupted sample and unshown plan')

for(const presets of [['Snow','Windy'],['Cloudy','Cloudy']]){
 const pair=create(linkRecipe(clips.slice(0,2),[55],'list','events','country',presets))
 const drive=driveOf(pair.recipe),copy=await study(pair)
 const source=prepareSource(copy.sources[0])
 for(const leg of drive.legs){
  const v=snapshot(source,leg.trigger).values
  assert.equal(v.event_weather,presets[leg.index])
  assert.equal(v.weather,presets[leg.index])
  for(const [key,value] of Object.entries(conditionPatch(v.weather)))near(v[key+'_pct'],value)
 }
 if(presets[0]===presets[1])assert.ok(copy.sources[0].rows.every(r=>r[copy.sources[0].headers.indexOf('weather_blend')]===0))
}
console.log('PASS two-event drives, all six preset values and repeated weather with no artificial transition')

for(const spacing of ['events','clips']){
 const legacy=create(linkRecipe(clips,[30,30],'list',spacing))
 assert.ok(!('weather_plan' in legacy.manifest.script))
 assert.ok(!legacy.manifest.script.journey.some(s=>'event_weather' in s))
 assert.ok(runRows(legacy).every(r=>!('weather_blend' in r)&&!('weather_plan' in r)))
 const before=await study(legacy)
 assert.ok(!before.sources[0].headers.includes('weather_blend'))
 assert.ok(!('weather_plan' in before.ar))
}
console.log('PASS constant weather and historical linked clips retain their previous evidence fields')
