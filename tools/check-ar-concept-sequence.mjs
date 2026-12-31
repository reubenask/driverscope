import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {cardById} from '../ar-catalogue.js'
import {conceptIds,crossingConcepts,conceptKey} from '../ar-concepts.js'
import {sequenceDrive,readSequence,canBend,crossingStations} from '../ar-sequence.js'
import {newScene} from '../ar-scene-config.js'
import {fresh,plan} from '../ar-drive.js'
import {fromCode,toCode,makeRecipe,readRecipe,recipeID,setupFrom} from '../ar-recipe.js'
import {presentation} from '../ar-presentation.js'
import {probeExposure} from '../ar-exposure.js'
import {freezeExperiment} from '../ar-response.js'
import {runRows} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'
import {validateStudy} from '../wet-io.js'

const event=(kind,gap=30,side='right')=>({kind,gap,side})
const build=(sequence,approach)=>{
 const drive=sequenceDrive(sequence)
 const scene={...newScene(),route:'alpine',sequence,cockpit:'driver',...(approach?{approach}:{})}
 const setup={...fresh(),scene,opt:{target:'person'}}
 for(const id of Object.keys(drive.items))setup.items[id]={road:true,car:true,driver:true}
 const recipe=makeRecipe(setup,drive.events.map(e=>e.preview))
 const restored=setupFrom(fromCode(toCode(recipe)))
 assert.deepEqual(makeRecipe(restored,recipe.stops),recipe)
 return {drive,recipe,setup:restored}
}

assert.equal(crossingConcepts.length,7)
assert.deepEqual(conceptIds.filter(id=>cardById[id].composable),crossingConcepts)
for(const id of conceptIds.filter(id=>!crossingConcepts.includes(id))){
 assert.throws(()=>readSequence([event('works'),event(id)]))
}
let count=0
for(const id of crossingConcepts)for(const side of ['left','right']){
 const c=event(id,30,side),works=event('works'),door=event('door')
 for(const order of [[works,c],[c,door],[works,c,door],[door,works,c],[c,works,door]]){
  const sequence=order.map((e,i)=>i?e:{...e,gap:54})
  const bend=sequence[0].kind===id
  assert.equal(canBend(sequence),bend)
  const {drive,setup,recipe}=build(sequence,bend?side:null)
  const crossing=drive.events.find(e=>e.kind===id)
  assert.equal(crossing.end,crossing.start)
  assert.deepEqual(crossingStations(setup.scene,drive.events),[bend?449:crossing.start])
  assert.equal(recipe.stops.length,sequence.length)
  const steps=plan(setup)
  let last=0
  for(const e of drive.events){
   assert.equal(e.start,last+e.gap)
   last=e.end
   const frame=presentation(e.preview,setup,steps)
   assert.equal(frame.main?.id,({works:'roadworks',door:'door'})[e.kind]??'person',e.kind)
   const exposure=probeExposure(frame,setup).get(frame.main.id)
   if(e.kind==='works'){
    assert.equal(exposure.eligible,null)
    assert.equal(exposure.exposureMs,null)
   }
   if(e.kind!==id)continue
   assert.equal(frame.main.concept,conceptKey(id))
   assert.equal(frame.main.illustration?.key,conceptKey(id))
   assert.equal(frame.main.illustration.phase,frame.main.phase)
   assert.ok(Math.abs(frame.main.phase-29.185)<.051)
   assert.equal(frame.main.x<0,side==='left')
   if(id==='concept-gaze')assert.equal(frame.main.words,'Look '+side)
   // The bend transforms the displayed position into camera coordinates.
   assert.ok(Math.abs(drive.items.person.at(e.preview).z+frame.distance-crossing.start)<1e-7)
   const control=presentation(e.preview,{...setup,style:'none'},steps)
   assert.deepEqual(control.told,[])
   const p=control.list.find(o=>o.id==='person')
   assert.deepEqual([p.x,p.z,p.road],[frame.main.x,frame.main.z,true])
   const quiet=probeExposure(control,setup).get('person')
   assert.deepEqual([quiet.eligible,quiet.visibleFraction],[exposure.eligible,exposure.visibleFraction])
   if(!sequence.some(o=>o.kind==='works'))assert.equal(exposure.eligible,true)
  }
  count++
 }
}
console.log('PASS',count,'continuous two- and three-event drives, seven variants, side, spacing, cue priority, bend and exposure')

// Independent switches and reports for two crossings on the same continuous road.
const rows=[event('concept-next',54),event('concept-gaze',30,'left'),event('door')]
const {drive,setup,recipe}=build(rows)
const [one,two,three]=recipe.stops
assert.deepEqual([one,two,three],[6,17.3,28.8])
assert.equal(presentation(one,setup).main.id,'person')
assert.equal(presentation(two,setup).main.id,'otherWalker')
assert.equal(presentation(three,setup).main.id,'door')
assert.equal(presentation(two,setup).main.words,'Look left')
assert.equal(presentation(one,setup).main.words,'Person may cross')
const missed=setupFrom(recipe)
missed.items.otherWalker={road:true,car:false,driver:false}
assert.deepEqual(presentation(one,missed).main,presentation(one,setup).main)
const second=presentation(two,missed)
assert.ok(second.list.find(o=>o.id==='otherWalker').road)
assert.ok(!second.told.some(o=>o.id==='otherWalker'))
assert.equal(probeExposure(second,missed).get('otherWalker').eligible,true)
const run={recipe:makeRecipe(missed,recipe.stops),id:'SYN_SEQUENCE',participant:'SYN',session:'S1',condition:'TEST',
 started:'2026-01-01T12:00:00Z',finished:true,reason:'complete',phase:'end',elapsed:drive.duration,shownTime:drive.duration,synthetic:true,
 stops:recipe.stops.map(t=>({t,shownTime:t,steering:'Unsure',pedals:'Unsure',missed:'Unsure',action:'Not sure',said:[]}))}
run.manifest=freezeExperiment(run,{active:false,workload:false},{viewport:[1440,900]},{build:'test'})
const evidence=runRows(run),row=evidence.find(r=>r.stop===2&&r.item==='otherWalker')
assert.deepEqual([row.in_road,row.car_noticed,row.shown_as,row.exposure_eligible],['yes','no','nothing','yes'])
assert.deepEqual(JSON.parse(row.ordered_events),drive.events)
const study=validateStudy(arWorkbench(run))
assert.deepEqual(study.ar.recipe.scene.sequence,rows)
assert.deepEqual(study.annotations.map(e=>e.start),recipe.stops)
assert.equal(study.sources[0].rows.length,drive.duration*10)
assert.ok(study.sources.find(s=>s.id==='ar_exposure').headers.includes('other_walker_exposure_eligible'))

for(const invalid of [
 [rows[0],rows[0]],[...rows,event('works')],[rows[0],rows[1],event('pedestrian')],
 [rows[0],rows[1],event('concept-night')],[event('concept-score',13),rows[1]],
 [event('works',200),event('concept-gaze',200),event('door',200)],
 [rows[0],event('concept-unknown')],[rows[0],event('concept-left')],
 [rows[0],event('concept-score',4)],[rows[0],event('concept-score',30,'middle')]
]){
 assert.throws(()=>sequenceDrive(invalid))
 assert.throws(()=>readRecipe({...recipe,scene:{...recipe.scene,sequence:invalid}}))
}
const missing=structuredClone(recipe)
delete missing.items.otherWalker
assert.throws(()=>readRecipe(missing))
assert.throws(()=>readRecipe({...recipe,stops:[drive.duration]}))
assert.throws(()=>readRecipe({...recipe,scene:{...recipe.scene,route:'city'}}))
assert.deepEqual(readRecipe(recipe),recipe)
console.log('PASS distinct crossing identities, missed detection, exposure export, invalid recipes, gaps and unsupported combinations')

if(!process.argv.includes('--unit'))await inspect()
async function inspect(){
 const dir='tools/.checks/ar-concept-sequence/'
 mkdirSync(dir,{recursive:true})
 const browser=await studioBrowser()
 try{
  const p=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
  const q=id=>p.locator('#ar'+id),select=(id,value)=>q(id).selectOption(value)
  const save=async()=>{
   const [file]=await Promise.all([p.waitForEvent('download'),q('File').click()])
   const r=readRecipe(JSON.parse(readFileSync(await file.path())))
   assert.equal(recipeID(r),await q('ID').innerText())
   return r
  }
  const gap=async()=>{
   await q('SeqGap').fill('30')
   await q('SeqGap').press('Enter')
  }
  await p.goto(new URL('?lab=ar&scene=gallery',root).href,{timeout:90000})
  await p.locator('[data-scene-id="concept-gaze"]').click({timeout:60000})
  await q('AddSequence').click()
  await q('Sequence').waitFor()
  assert.equal(await q('SeqKind').inputValue(),'concept-gaze')
  assert.equal(await q('Cockpit').inputValue(),'driver')
  assert.equal(await q('Road').getAttribute('data-cockpit'),'driver')
  assert.deepEqual(await q('SeqAdd').locator('option[value^="concept-"]').evaluateAll(opts=>opts.map(o=>o.value)),crossingConcepts)
  await select('SeqBend','right')
  await select('SeqSide','left')
  await select('SeqAdd','works')
  await gap()
  const pair=await save()
  assert.deepEqual(pair.scene.sequence,[event('concept-gaze',54,'left'),event('works')])
  assert.equal(pair.scene.approach,'right')
  await select('SeqAdd','door')
  await gap()
  assert.ok(await q('SeqAdd').isDisabled())
  const trio=await save()
  assert.deepEqual(trio.scene.sequence,[...pair.scene.sequence,event('door')])
  assert.equal(trio.stops.length,3)
  assert.equal(trio.scene.cockpit,'driver')
  for(const [index,t] of trio.stops.entries()){
   await q('SeqList').locator('button').nth(index).click()
   assert.equal(+await q('Time').inputValue(),t)
   assert.equal(await q('Road').getAttribute('data-cockpit'),'driver')
   await q('Road').screenshot({path:dir+'event-'+index+'.png'})
  }
  // Swap the work zone for a second pedestrian. A third pedestrian
  // would alias the same actor, so it must be unavailable even on edit.
  await q('SeqRemove').click()
  await select('SeqKind','concept-next')
  assert.ok(await q('SeqAdd').locator('option[value=concept-film]').isDisabled())
  assert.ok(await q('SeqAdd').locator('option[value=pedestrian]').isDisabled())
  assert.ok(await q('SeqAdd').locator('option[value=door]').isEnabled())
  await select('SeqAdd','door')
  assert.ok(await q('SeqKind').locator('option[value=concept-score]').isDisabled())
  const result=await save()
  assert.deepEqual(result.scene.sequence.map(e=>e.kind),['concept-gaze','concept-next','door'])
  assert.equal(result.items.otherWalker.driver,true)
  await select('Preset','concept-left')
  assert.ok(await q('AddSequence').isHidden())
  await q('Load').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(trio))})
  await q('Note').filter({hasText:/Setup loaded/i}).waitFor({state:'attached'})
  assert.deepEqual(await save(),trio)
  assert.deepEqual(errors,[])
  console.log('PASS concept → continuous drive, cockpit retention, distance edits, unsupported combinations, saved setup and replay')
 }finally{await browser.close()}
}
