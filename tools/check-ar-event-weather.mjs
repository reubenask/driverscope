// Exercise the gallery controls and rendered road with a fictional drive.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {driveOf} from '../ar-drive.js'
import {readRecipe,recipeID} from '../ar-recipe.js'
import {studioBrowser} from './studio.mjs'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-event-weather/'
mkdirSync(dir,{recursive:true})
const scenes=['walker','construction','doors'],weather=['Clear','Rain','Fog'],stations=[60,90,120]
const journey='journey&scenes='+scenes.join(',')+'&gaps=30,30&environment=city'
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(30000)
 const q=s=>page.locator(s),click=s=>q(s).click()
 const builder=q('#arSeriesWeather'),preview=q('#arJourneyWeather'),road=q('#arRoad')
 const cards=q('#arSeriesOrder select[data-event-weather]'),steps=q('#arJourney select[data-event-weather]')
 const values=controls=>controls.evaluateAll(list=>list.map(el=>el.value))
 async function open(query,control){
  await page.goto(new URL('?lab=ar&scene='+query,root).href,{timeout:90000})
  await control.waitFor({timeout:70000})
  await page.evaluate(()=>document.fonts.ready)
 }
 async function save(route,expected,order=scenes){
  const [file]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
  const buffer=readFileSync(await file.path()),recipe=readRecipe(JSON.parse(buffer))
  assert.equal(recipeID(recipe),await q('#arID').innerText())
  assert.equal(recipe.scene.route,route)
  assert.equal(recipe.scene.journey.spacing,'events')
  assert.deepEqual(recipe.scene.journey.gaps,[30,30])
  const byEvent=Array.isArray(expected)
  assert.equal(recipe.scene.journey.weatherByEvent===true,byEvent)
  assert.equal(await preview.inputValue(),byEvent?'events':expected)
  const drive=driveOf(recipe)
  assert.deepEqual(drive.legs.map(l=>l.id),order)
  assert.deepEqual(drive.legs.map(l=>l.recipe.scene.weather),byEvent?expected:order.map(()=>expected))
  assert.deepEqual(drive.legs.map(l=>l.station),stations)
  assert.deepEqual(drive.legs.map(l=>drive.distanceAt(l.trigger)),stations)
  assert.deepEqual(drive.gaps,[])
  return {buffer,recipe,triggers:drive.legs.map(l=>l.trigger)}
 }
 async function layouts(name,control,events){
  assert.deepEqual(await values(events),weather)
  const fields=control.or(events)
  assert.equal(await fields.and(page.getByRole('combobox',{name:/\S/})).count(),4,name+' accessible labels')
  for(const [width,height] of [[320,640],[390,844],[844,390],[1440,940]]){
   await page.setViewportSize({width,height})
   await control.scrollIntoViewIfNeeded()
   const overflow=await q('#labBody').evaluate(el=>[el,...el.querySelectorAll(
    '#arSeriesBox,#arSeriesFormat,#arSeriesBox label,#arSeriesOrder li,#arJourney,#arJourney label,#arJourney .ajIntro,#arJourneySteps,#arJourneySteps button'
   )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.textContent))
   assert.deepEqual(overflow,[],name+' overflow at '+width+' px '+overflow.join(', '))
   for(const field of await fields.all()){
    const box=await field.boundingBox()
    assert.ok(box&&box.x>=0&&box.x+box.width<=width+1&&await field.isEnabled(),name+' control at '+width)
   }
   if(width===390||width===1440)await page.screenshot({path:dir+name+'-'+width+'.png'})
  }
 }
 // Sample the windscreen itself, excluding the text controls and dashboard.
 async function capture(prefix){
  const frames=[]
  for(const [i,id] of scenes.entries()){
   await q('#arJourneySteps .ajScene').nth(i).click()
   assert.ok((await q('#arJourneyNow').innerText()).startsWith(stations[i]+' m travelled'),prefix+' '+id)
   assert.equal(await road.getAttribute('data-road-view'),'3d')
   assert.equal(await road.getAttribute('data-cockpit'),'driver')
   await road.screenshot({path:dir+prefix+'-'+id+'.png'})
   frames.push(await road.evaluate(canvas=>{
    const c=document.createElement('canvas')
    c.width=80;c.height=24
    const ctx=c.getContext('2d')
    ctx.drawImage(canvas,120,180,1360,320,0,0,c.width,c.height)
    return Array.from(ctx.getImageData(0,0,c.width,c.height).data)
   }))
  }
  return frames
 }
 await open('gallery&continuous=1',builder)
 assert.notEqual(await builder.inputValue(),'events')
 await q('#arSeriesEnvironment').selectOption('city')
 for(const id of scenes)await click('#arGalleryGrid [data-scene-id="'+id+'"]')
 await builder.selectOption('events')
 for(const [i,preset] of weather.entries())await cards.nth(i).selectOption(preset)
 await layouts('builder',builder,cards)
 await click('#arSeriesSetUp')
 await preview.waitFor()
 await layouts('setup',preview,steps)
 const mixed=await save('city',weather),frames=await capture('by-event')
 const position=await q('#arTime').inputValue()
 await preview.selectOption('Clear')
 assert.equal(await q('#arTime').inputValue(),position)
 const fixed=await save('city','Clear'),clear=await capture('fixed-clear')
 assert.notEqual(recipeID(mixed.recipe),recipeID(fixed.recipe))
 assert.deepEqual(fixed.triggers,mixed.triggers)
 assert.deepEqual(fixed.recipe.stops,mixed.recipe.stops)
 const delta=frames.map((a,i)=>a.filter((v,k)=>Math.abs(v-clear[i][k])>12).length/a.length)
 console.log('Windscreen sample fractions changed vs clear at 60/90/120 m',delta)
 assert.ok(delta[0]<.03,'First event must still look clear')
 assert.ok(delta[1]>.03,'Rain must look different from clear')
 assert.ok(delta[2]>.03,'Fog must look different from clear')
 await preview.selectOption('Rain')
 await save('city','Rain')
 await preview.selectOption('events')
 for(const [i,preset] of weather.entries())await steps.nth(i).selectOption(preset)
 for(const route of ['alpine','country','city']){
  await q('#arJourneyEnvironment').selectOption(route)
  assert.deepEqual(await values(steps),weather)
  assert.deepEqual((await save(route,weather)).triggers,mixed.triggers)
 }
 await click('#arJourneyEdit')
 assert.equal(await builder.inputValue(),'events')
 assert.deepEqual(await values(cards),weather)
 await click('#arSeriesOrder li:nth-child(2) button:first-of-type')
 const reordered=['Rain','Clear','Fog'],order=['construction','walker','doors']
 assert.deepEqual(await values(cards),reordered)
 await click('#arSeriesSetUp')
 await preview.waitFor()
 const edited=await save('city',reordered,order)
 await preview.selectOption('Clear')
 await q('#arLoad').setInputFiles({name:'weather.json',mimeType:'application/json',buffer:edited.buffer})
 await q('#arNote').filter({hasText:/Setup loaded/i}).waitFor({state:'attached'})
 assert.deepEqual(await values(steps),reordered)
 assert.deepEqual((await save('city',reordered,order)).recipe,edited.recipe)
 await click('#arJourneyEdit')
 await q('#arSeriesSpacing').selectOption('clips')
 assert.ok(await builder.isHidden())
 assert.equal(await cards.filter({visible:true}).count(),0)
 await click('#arSeriesSetUp')
 await q('#arJourneyEdit').waitFor()
 assert.ok(await preview.isHidden())
 assert.equal(await steps.filter({visible:true}).count(),0)
 assert.equal(await q('#arJourneySteps .ajGap').count(),2)
 await open(journey,preview)
 await save('city','Clear')
 await open(journey+'&weather=clear,rain,fog',preview)
 assert.deepEqual(await values(steps),weather)
 assert.deepEqual((await save('city',weather)).triggers,mixed.triggers)
 const d=driveOf(mixed.recipe)
 const times=Array.from({length:Math.floor(d.duration*10)},(_,i)=>i/10)
 for(const [m,label] of [[75,'Clear → Rain'],[105,'Rain → Fog'],[90,'Rain'],[75,'Clear → Rain']]){
  const t=times.find(t=>d.distanceAt(t)>=m)
  await q('#arTime').fill(String(t))
  assert.ok((await q('#arJourneyNow').innerText()).endsWith(label))
  await road.screenshot({path:dir+'transition-'+m+'.png'})
 }
 await click('#arJourneyPauses')
 await steps.nth(1).selectOption('Snow')
 const snow=await save('city',['Clear','Snow','Fog'])
 assert.deepEqual(snow.recipe.stops,[])
 await click('#arJourneyPauses')
 assert.deepEqual((await save('city',['Clear','Snow','Fog'])).recipe.stops,mixed.recipe.stops)
 await open(journey+'&weather=rain',preview)
 await save('city','Rain')
 for(const invalid of ['clear,fog','clear,storm,fog']){
  await open(journey+'&weather='+invalid,builder)
  assert.ok(await preview.isHidden())
 }
 assert.deepEqual(errors,[])
 console.log('PASS by-event weather, rendered city frames, unchanged distances, layouts, environments, edits, save/load, full clips and links')
}finally{await browser.close()}
