// Single-start gallery journeys, synthetic participant responses in a fresh
// context only. Exercise the same saved file as the public researcher UI.
import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {driveOf} from '../ar-drive.js'
import {readRecipe,recipeID} from '../ar-recipe.js'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-same-road-ui/'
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
    '#arGallery,#arSeriesFormat,#arSeriesBox,#arSeriesOrder,#arSeriesOrder li,.agHeading button,.agFilters button,.seriesActions button,#arJourneyEdit,#arJourneySteps button'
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
 const proceed=q('#arSeriesSetUp')
 await card('walker')
 assert.ok(await proceed.isDisabled())
 await card('doors')
 assert.equal(await gap(0).inputValue(),'30')
 for(const value of ['29','501','39.5','']){
  await gap(0).fill(value)
  assert.ok(await proceed.isDisabled())
  assert.match(await q('#arSeriesError').textContent(),/30.+500/)
 }
 await gap(0).fill('500')
 assert.ok(await proceed.isEnabled())
 await gap(0).fill('30')
 await card('construction')
 assert.equal(await gap(1).inputValue(),'30')
 await click('#arSeriesOrder li:nth-child(3) button:first-of-type')
 const expected=['walker','construction','doors']
 assert.deepEqual(await order(),expected)
 const estimate=await q('#arSeriesTotal').innerText()
 await layouts('builder')
 await proceed.click()
 await q('#arJourneyEdit').waitFor()
 const three=await setup()
 assert.equal(three.recipe.scene.journey.spacing,'events')
 assert.equal(three.drive.sameRoad,true)
 assert.deepEqual(three.drive.legs.map(l=>l.id),expected)
 assert.deepEqual(three.drive.legs.map(l=>l.station),[60,90,120])
 assert.deepEqual(three.drive.gaps,[])
 assert.deepEqual(three.recipe.scene.journey.gaps,[30,30])
 assert.equal(three.recipe.stops.length,3)
 assert.ok(estimate.includes(three.drive.duration+' s'))
 assert.equal(await q('#arJourneySteps button').count(),3)
 assert.equal(await q('#arJourneySteps .ajGap,#arTicks .ajBand').count(),0)
 assert.equal(await q('#arTicks .ajStation').count(),3)
 assert.doesNotMatch(await q('#arJourney').innerText(),/tunnel|connector/i)
 assert.match(await q('#arJourneyNow').innerText(),/0 m travelled.+60 m to event 1/i)
 await layouts('setup')
 const tenth=t=>Math.round(t*10)/10
 for(const [i,leg] of three.drive.legs.entries()){
  const button=q('#arJourneySteps .ajScene').nth(i)
  assert.ok((await button.innerText()).includes(leg.station+' m'))
  assert.ok(Math.abs(three.drive.distanceAt(leg.trigger)-leg.station)<.01)
  await button.click()
  assert.equal(await button.getAttribute('aria-current'),'step')
  const t=tenth(leg.start+leg.drive.preview)
  assert.equal(Number(await q('#arTime').inputValue()),t)
  const distance=Math.round(three.drive.distanceAt(t))
  assert.ok((await q('#arJourneyNow').innerText()).startsWith(distance+' m travelled'))
  for(const [part,time] of [['preview',t],['between',tenth(leg.end)]]){
   await q('#arTime').fill(String(time))
   assert.equal(await q('#arRoad').getAttribute('data-road-view'),'3d')
   assert.equal(await q('#arRoad').getAttribute('data-cockpit'),'driver')
   await q('#arRoad').screenshot({path:dir+leg.id+'-'+part+'.png'})
  }
 }
 await click('#arJourneyPauses')
 assert.deepEqual((await setup()).recipe.stops,[])
 assert.ok(await q('#arStart').isEnabled())
 await q('#arJourneyEnvironment').selectOption('city')
 assert.deepEqual((await setup()).recipe.stops,[])
 await click('#arJourneyPauses')
 assert.deepEqual((await setup()).recipe.stops,three.recipe.stops)
 await click('#arJourneyConfig summary')
 const climate=q('#arJourneyConfig .ajClimate')
 assert.equal(await climate.count(),1)
 await climate.locator('select').first().selectOption('night')
 await climate.locator('select').last().selectOption('Rain')
 await q('#arJourneyConfig fieldset').nth(1).locator('select').last().selectOption('Missed')
 const settings=(await setup()).recipe.scene
 for(const scene of [settings,...settings.journey.clips.map(c=>c.recipe.scene)]){
  assert.equal(scene.light,'night')
  assert.equal(scene.weather,'Rain')
 }
 assert.equal(settings.journey.clips[1].recipe.items.roadworks.car,false)
 for(const i of [0,2])assert.deepEqual(settings.journey.clips[i].recipe.items,three.recipe.scene.journey.clips[i].recipe.items)
 await click('#arJourneyConfig summary')
 // The participant's extra pause follows the retained event when its station moves.
 const ahead=.5
 await q('#arTime').fill(String(tenth(three.drive.legs[0].trigger-ahead)))
 await click('#arAdd')
 await click('#arJourneyEdit')
 assert.equal(await q('#arSeriesSpacing').inputValue(),'events')
 assert.deepEqual(await order(),expected)
 await click('#arSeriesOrder li:nth-child(2) button:first-of-type')
 await gap(0).fill('50')
 await gap(1).fill('90')
 await proceed.click()
 const revised=await setup()
 assert.deepEqual(revised.drive.legs.map(l=>l.id),['construction','walker','doors'])
 assert.deepEqual(revised.drive.legs.map(l=>l.station),[60,110,200])
 assert.deepEqual(revised.recipe.scene.journey.gaps,[50,90])
 assert.equal(revised.recipe.scene.journey.clips[0].recipe.items.roadworks.car,false)
 assert.equal(revised.recipe.scene.weather,'Rain')
 assert.equal(revised.recipe.scene.route,'city')
 assert.equal(new Set(revised.recipe.stops).size,4)
 assert.ok(revised.recipe.stops.includes(tenth(revised.drive.legs[1].trigger-ahead)))
 await q('#arLoad').setInputFiles({name:'same-road.json',mimeType:'application/json',buffer:three.bytes})
 await q('#arNote').filter({hasText:/Setup loaded/i}).waitFor({state:'attached'})
 assert.deepEqual((await setup()).recipe,three.recipe)
 await click('#arJourneyEdit')
 assert.equal(await gap(1).inputValue(),'30')
 await click('#arSeriesOrder li:nth-child(2) button:last-child')
 assert.deepEqual(await order(),['walker','doors'])
 await q('#arSeriesEnvironment').selectOption('country')
 await proceed.click()
 const weather=process.env.AR_EVENT_WEATHER?['Clear','Rain']:null
 if(weather){
  await q('#arJourneyWeather').selectOption('events')
  for(const [j,preset] of weather.entries())await q('#arJourney select[data-event-weather]').nth(j).selectOption(preset)
 }
 const two=await setup()
 assert.equal(two.recipe.scene.route,'country')
 assert.deepEqual(two.recipe.scene.journey.gaps,[30])
 assert.equal(two.recipe.stops.length,2)
 assert.deepEqual(errors,[])
 console.log('PASS event order, stations and odometer, responsive layouts, shared weather, detection, probes and restore')
 // Keep the real presentation clock. No synthetic change to the rendering cadence.
 await q('#arPerson').fill('TEST_SAME')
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
 assert.match(await q('.arSetup:visible').innerText(),/Country road/)
 const runs=JSON.parse(await save(named('Save backup')))
 assert.equal(runs.length,1)
 const [r]=runs
 assert.ok(r.finished)
 assert.equal(r.participant,'TEST_SAME')
 assert.equal(r.elapsed,two.drive.duration)
 assert.deepEqual(r.stops.map(s=>s.t),two.recipe.stops)
 assert.deepEqual(r.capture.events.map(e=>e.type).filter(type=>['begin','resume','freeze','end','finished'].includes(type)),
  ['begin','freeze','resume','freeze','resume','end','finished'])
 const script=r.manifest.script
 assert.equal(r.manifest.recipe.scene.route,'country')
 assert.equal(script.spacing,'events')
 assert.deepEqual(script.event_gaps_m,[30])
 assert.deepEqual(script.journey.map(l=>l.scenario),['walker','doors'])
 assert.deepEqual(script.journey.map(l=>l.event_station_m),[60,90])
 assert.deepEqual(script.journey.map(l=>l.event_trigger_s),two.drive.legs.map(l=>l.trigger))
 for(const event of script.journey)assert.ok(r.capture.frames.some(row=>row[1]===event.event_trigger_s))
 assert.equal(r.capture.frames.at(-1)[1],two.drive.duration)
 const csv=(await save(named('Save all as CSV'))).toString()
 for(const id of [r.id,'walker','doors','country','event_station_m','event_trigger_s'])assert.ok(csv.includes(id),id)
 const study=JSON.parse(await save(named('Workbench study')))
 assert.equal(study.ar.recipe.scene.route,'country')
 if(weather){
  assert.deepEqual(script.journey.map(l=>l.event_weather),weather)
  assert.deepEqual(study.ar.weather_plan,script.weather_plan)
  assert.match(await q('.arSetup:visible').innerText(),/Clear → Rain/)
  for(const field of ['event_weather','weather_blend','rain_pct'])assert.ok(csv.includes(field))
  console.log('PASS changing weather in study results, CSV and Workbench')
 }
 assert.deepEqual(errors,[])
 console.log('PASS single shared road, one begin, two simulated responses, one finish, saved manifest and CSV')
}finally{await browser.close()}
