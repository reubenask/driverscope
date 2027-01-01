// Single-start gallery journeys, synthetic participant responses in a fresh
// context only. Exercise the same saved file as the public researcher UI.
import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {driveOf} from '../ar-drive.js'
import {readRecipe,recipeID} from '../ar-recipe.js'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-continuous-ui/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const errors=[]
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(25000)
 const q=s=>page.locator(s),click=s=>q(s).click()
 const named=name=>page.getByRole('button',{name,exact:true})
 const shot=name=>page.screenshot({path:dir+name+'.png'})
 const card=id=>click('#arGalleryGrid [data-scene-id="'+id+'"]')
 const gap=i=>q('#arSeriesOrder input[data-gap="'+i+'"]')
 const order=()=>q('#arGalleryGrid button[data-period]').evaluateAll(cards=>cards
  .sort((a,b)=>a.dataset.period-b.dataset.period).map(b=>b.dataset.sceneId))
 const save=async button=>{
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()])
  return readFileSync(await file.path())
 }
 const duration=async()=>Number(await q('#arTime').getAttribute('max'))
 const setup=async()=>{
  const bytes=await save(q('#arFile')),recipe=readRecipe(JSON.parse(bytes)),drive=driveOf(recipe)
  assert.equal(await q('#arID').innerText(),recipeID(recipe))
  assert.equal(await duration(),drive.duration)
  return {bytes,recipe,drive}
 }
 async function layouts(name){
  for(const [width,height] of [[320,640],[390,844],[844,390],[1440,940]]){
   await page.setViewportSize({width,height})
   await q('#labBody').evaluate(el=>{el.scrollTop=0})
   const overflow=await q('#labBody').evaluate(el=>[el,...el.querySelectorAll(
    '#arGallery,#arSeriesBox,#arSeriesOrder,#arSeriesOrder li,.agHeading button,.agFilters button,.seriesActions button,#arJourneyEdit,#arJourneySteps button'
   )].filter(e=>e.clientWidth&&(e.scrollWidth>e.clientWidth+2||e.matches('button')&&e.scrollHeight>e.clientHeight+2)).map(e=>e.id||e.textContent))
   assert.deepEqual(overflow,[],name+' overflow at '+width+' px '+overflow.join(', '))
   await shot(name+'-'+width)
  }
 }
 await page.goto(new URL('?lab=ar&scene=gallery&continuous=1',root).href,{timeout:90000})
 await q('#arSeriesBox').waitFor({timeout:70000})
 await page.evaluate(()=>document.fonts.ready)
 assert.equal(await q('#arGalleryContinuous').getAttribute('aria-expanded'),'true')
 assert.equal(await q('#arGalleryGrid [data-scene-id]:visible').count(),78)
 assert.equal(await q('#arSeriesSave').isVisible(),false)
 assert.equal(await q('#arSeriesSpacing').inputValue(),'events')
 await q('#arSeriesSpacing').selectOption('clips')
 const proceed=q('#arSeriesSetUp')
 await card('concept-several')
 assert.ok(await proceed.isDisabled())
 await card('doors')
 assert.equal(await gap(0).inputValue(),'60')
 for(const value of ['29','501','39.5','']){
  await gap(0).fill(value)
  assert.ok(await proceed.isDisabled())
  assert.match(await q('#arSeriesError').textContent(),/30.+500/)
 }
 await gap(0).fill('500')
 assert.ok(await proceed.isEnabled())
 await gap(0).fill('80')
 await card('construction')
 await gap(1).fill('30')
 await click('#arSeriesOrder li:nth-child(3) button:first-of-type')
 const expected=['concept-several','construction','doors']
 assert.deepEqual(await order(),expected)
 await click('#arGallerySeries')
 assert.ok(await q('#arSeriesSave').isVisible())
 assert.equal(await q('#arSeriesOrder input').count(),0)
 await click('#arGalleryContinuous')
 assert.deepEqual(await order(),expected)
 assert.equal(await gap(0).inputValue(),'80')
 assert.equal(await gap(1).inputValue(),'30')
 const estimate=await q('#arSeriesTotal').innerText()
 await layouts('builder')
 await proceed.click()
 await q('#arJourneyEdit').waitFor()
 const three=await setup()
 assert.deepEqual(three.drive.legs.map(l=>l.id),expected)
 assert.deepEqual(three.recipe.scene.journey.gaps,[80,30])
 assert.equal(three.recipe.stops.length,3)
 assert.ok(three.drive.duration>90)
 assert.ok(estimate.includes(three.drive.duration+' s'))
 assert.ok(await q('#arSeriesPanel').isHidden())
 await layouts('setup')
 assert.equal(await q('#arJourneySteps button').count(),5)
 await click('#arJourneyPauses')
 assert.deepEqual((await setup()).recipe.stops,[])
 assert.ok(await q('#arStart').isEnabled())
 await click('#arJourneyPauses')
 assert.deepEqual((await setup()).recipe.stops,three.recipe.stops)
 for(const [i,link] of three.drive.gaps.entries()){
  for(const [part,time] of [['approach',link.start-1],['entrance',link.start],['inside',(link.start+link.end)/2],['end',link.end],['exit',link.end+1]]){
   await q('#arTime').fill(String(Math.round(time*10)/10))
   assert.equal(await q('#arRoad').getAttribute('data-road-view'),'3d')
   assert.equal(await q('#arRoad').getAttribute('data-cockpit'),'driver')
   await q('#arRoad').screenshot({path:dir+'connector-'+i+'-'+part+'.png'})
  }
 }
 await click('#arJourneyConfig summary')
 const climate=q('#arJourneyConfig fieldset').nth(1).locator('select')
 await climate.nth(0).selectOption('night')
 await climate.last().selectOption('Missed')
 const settings=(await setup()).recipe.scene.journey.clips
 assert.equal(settings[1].recipe.scene.light,'night')
 assert.equal(settings[1].recipe.items.roadworks.car,false)
 assert.deepEqual(settings[0],three.recipe.scene.journey.clips[0])
 await climate.nth(0).selectOption('day')
 await climate.last().selectOption('Allow cue')
 await click('#arJourneyConfig summary')
 await click('#arJourneyEdit')
 assert.equal(await q('#arSeriesSpacing').inputValue(),'clips')
 assert.deepEqual(await order(),expected)
 await gap(1).fill('120')
 await proceed.click()
 const revised=await setup()
 assert.ok(revised.drive.duration>three.drive.duration)
 assert.deepEqual(revised.recipe.scene.journey.gaps,[80,120])
 await q('#arLoad').setInputFiles({name:'continuous.json',mimeType:'application/json',buffer:three.bytes})
 await q('#arNote').filter({hasText:/Setup loaded/i}).waitFor({state:'attached'})
 assert.deepEqual((await setup()).recipe,three.recipe)
 await click('#arJourneyEdit')
 assert.equal(await gap(1).inputValue(),'30')
 await click('#arSeriesOrder li:nth-child(2) button:last-child')
 assert.deepEqual(await order(),['concept-several','doors'])
 assert.equal(await q('#arSeriesOrder input').count(),1)
 await gap(0).fill('30')
 await proceed.click()
 const two=await setup()
 assert.deepEqual(two.recipe.scene.journey.gaps,[30])
 assert.equal(two.recipe.stops.length,2)
 assert.deepEqual(errors,[])
 console.log('PASS 2/3 scene selection, metre gap limits, reorder, series switch, all layouts, connector views, timing and setup round trip')
 // Keep the real presentation clock. No synthetic change to the rendering cadence.
 await q('#arPerson').fill('TEST_JOURNEY')
 await q('#arPractice').uncheck()
 await click('#arStart')
 assert.ok(await q('.labBar').evaluate(el=>el.inert))
 await named('Begin').click()
 for(let i=0;i<2;i++){
  await named('I saw none of these').click({timeout:100000})
  const choose=(name,answer)=>page.getByRole('group',{name}).getByRole('button',{name:answer,exact:true}).click()
  await choose('Was there anything','Unsure')
  await choose('Who controlled steering','Unsure')
  await choose('Who controlled the pedals','Unsure')
  await choose('What would you','Slow down')
  await named('Continue').click()
 }
 await named('Finish').click({timeout:100000})
 await click('.arRun [data-to=results]')
 const runs=JSON.parse(await save(named('Save backup')))
 assert.equal(runs.length,1)
 const [r]=runs
 assert.ok(r.finished)
 assert.equal(r.participant,'TEST_JOURNEY')
 assert.equal(r.elapsed,two.drive.duration)
 assert.deepEqual(r.stops.map(s=>s.t),two.recipe.stops)
 assert.deepEqual(r.capture.events.map(e=>e.type).filter(type=>['begin','resume','freeze','end','finished'].includes(type)),
  ['begin','freeze','resume','freeze','resume','end','finished'])
 const [first,bridge,second]=r.manifest.script.journey
 assert.deepEqual([first.scenario,bridge.length_m,second.scenario],['concept-several',30,'doors'])
 assert.ok(r.capture.frames.some(f=>f[1]>bridge.start_s&&f[1]<bridge.end_s))
 assert.equal(r.capture.frames.at(-1)[1],two.drive.duration)
 const csv=(await save(named('Save all as CSV'))).toString()
 for(const id of [r.id,first.scenario,second.scenario])assert.ok(csv.includes(id))
 assert.deepEqual(errors,[])
 console.log('PASS one start, two simulated recall responses, connected road frames, one finish, one result and CSV')
}finally{await browser.close()}
