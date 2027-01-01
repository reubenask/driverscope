// Change scenery through the researcher controls and hold event timing fixed.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {driveOf} from '../ar-drive.js'
import {readRecipe,recipeID} from '../ar-recipe.js'
import {studioBrowser} from './studio.mjs'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-road-environments/'
mkdirSync(dir,{recursive:true})
const scenes=['walker','construction','doors']
const routes={city:'city',highway:'alpine',country:'country'}
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(30000)
 const q=s=>page.locator(s),click=s=>q(s).click()
 const builder=q('#arSeriesEnvironment'),preview=q('#arJourneyEnvironment'),road=q('#arRoad')
 async function open(query,control){
  await page.goto(new URL('?lab=ar&scene='+query,root).href,{timeout:90000})
  await control.waitFor({timeout:70000})
  await page.evaluate(()=>document.fonts.ready)
 }
 async function save(route,order=scenes){
  const [file]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
  const buffer=readFileSync(await file.path()),recipe=readRecipe(JSON.parse(buffer))
  assert.equal(recipeID(recipe),await q('#arID').innerText())
  assert.equal(recipe.scene.route,route)
  assert.equal(recipe.scene.journey.spacing,'events')
  assert.deepEqual(recipe.scene.journey.gaps,[30,30])
  const drive=driveOf(recipe)
  assert.deepEqual(drive.legs.map(l=>l.id),order)
  assert.deepEqual(drive.legs.map(l=>l.station),[60,90,120])
  assert.deepEqual(drive.legs.map(l=>drive.distanceAt(l.trigger)),[60,90,120])
  assert.deepEqual(drive.gaps,[])
  return {buffer,recipe,triggers:drive.legs.map(l=>l.trigger)}
 }
 async function layouts(name,control){
  for(const [width,height] of [[320,640],[390,844],[844,390],[1440,940]]){
   await page.setViewportSize({width,height})
   await control.scrollIntoViewIfNeeded()
   const overflow=await q('#labBody').evaluate(el=>[el,...el.querySelectorAll(
    '#arSeriesBox,#arSeriesBox label,#arSeriesOrder li,#arJourney,#arJourney .ajIntro,#arJourneySteps button'
   )].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.textContent))
   assert.deepEqual(overflow,[],name+' overflow at '+width+' px '+overflow.join(', '))
   const box=await control.boundingBox()
   assert.ok(box&&box.x>=0&&box.x+box.width<=width+1,name+' control at '+width)
   if(width===390||width===1440)await page.screenshot({path:dir+name+'-'+width+'.png'})
  }
 }
 // Sample only the windscreen. A changed label or selected option alone
 // cannot demonstrate that the 3D scenery changed at a matched event.
 const sample=()=>road.evaluate(canvas=>{
  const c=document.createElement('canvas')
  c.width=64;c.height=18
  const ctx=c.getContext('2d')
  ctx.drawImage(canvas,120,180,1360,320,0,0,c.width,c.height)
  return Array.from(ctx.getImageData(0,0,c.width,c.height).data)
 })
 const distinct=(a,b)=>a.filter((v,i)=>Math.abs(v-b[i])>12).length>a.length*.03
 await open('gallery&continuous=1',builder)
 assert.equal(await builder.inputValue(),'alpine')
 await builder.selectOption('city')
 for(const id of scenes)await click('#arGalleryGrid [data-scene-id="'+id+'"]')
 await layouts('builder',builder)
 await click('#arSeriesSetUp')
 await preview.waitFor()
 assert.equal(await preview.inputValue(),'city')
 await layouts('setup',preview)
 const previous=[],ids=new Set()
 let baseline
 for(const [name,route] of Object.entries(routes)){
  const t=await q('#arTime').inputValue()
  await preview.selectOption(route)
  assert.equal(await q('#arTime').inputValue(),t)
  const saved=await save(route)
  baseline??=saved
  ids.add(recipeID(saved.recipe))
  assert.deepEqual(saved.triggers,baseline.triggers)
  assert.deepEqual(saved.recipe.stops,baseline.recipe.stops)
  const pixels=[]
  for(const [i,id] of scenes.entries()){
   await q('#arJourneySteps .ajScene').nth(i).click()
   assert.ok((await q('#arJourneyNow').innerText()).startsWith((60+30*i)+' m travelled'),name+' '+id)
   assert.equal(await road.getAttribute('data-road-view'),'3d')
   assert.equal(await road.getAttribute('data-cockpit'),'driver')
   await road.screenshot({path:dir+name+'-'+id+'.png'})
   pixels.push(await sample())
   for(const prior of previous)assert.ok(distinct(prior.pixels[i],pixels[i]),name+' looks like '+prior.name+' at '+id)
  }
  previous.push({name,pixels})
 }
 assert.equal(ids.size,3)
 await click('#arJourneyConfig summary')
 await q('#arJourneyConfig .ajClimate select').last().selectOption('Rain')
 await preview.selectOption('city')
 const rainy=await save('city')
 assert.equal(rainy.recipe.scene.weather,'Rain')
 await preview.selectOption('country')
 await q('#arLoad').setInputFiles({name:'city.json',mimeType:'application/json',buffer:rainy.buffer})
 await q('#arNote').filter({hasText:/Setup loaded/i}).waitFor({state:'attached'})
 assert.equal(await preview.inputValue(),'city')
 assert.deepEqual((await save('city')).recipe,rainy.recipe)
 await click('#arJourneyEdit')
 assert.equal(await builder.inputValue(),'city')
 await builder.selectOption('country')
 await click('#arSeriesOrder li:nth-child(2) button:first-of-type')
 assert.equal(await builder.inputValue(),'country')
 await click('#arSeriesSetUp')
 const edited=await save('country',['construction','walker','doors'])
 assert.equal(edited.recipe.scene.weather,'Rain')
 await click('#arJourneyEdit')
 await q('#arSeriesSpacing').selectOption('clips')
 assert.ok(await builder.isHidden())
 await click('#arSeriesSetUp')
 await q('#arJourneyEdit').waitFor()
 assert.ok(await preview.isHidden())
 assert.equal(await q('#arJourneySteps .ajGap').count(),2)
 console.log('PASS all environments, distinct cockpit views, matched 60/90/120 m events, layouts, weather, save/load, reorder and full clips')
 for(const [name,route] of Object.entries(routes)){
  await open('journey&scenes='+scenes.join(',')+'&gaps=30,30&environment='+name,preview)
  assert.equal(await preview.inputValue(),route)
  const direct=await save(route)
  assert.deepEqual(direct.triggers,baseline.triggers)
 }
 await open('gallery&continuous=1&environment=country',builder)
 assert.equal(await builder.inputValue(),'country')
 assert.deepEqual(errors,[])
 console.log('PASS city, highway and country drive links')
}finally{await browser.close()}
