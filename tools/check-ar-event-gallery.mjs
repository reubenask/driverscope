// Exercise all gallery cards through the researcher controls. Capture each
// adapted encounter once, separately from the single-clip regression.
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {studioBrowser} from './studio.mjs'
import {catalogue} from '../ar-catalogue.js'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const environment=process.env.AR_ENVIRONMENT??'highway'
const weather=process.env.AR_EVENT_WEATHER?['Clear','Rain','Fog']:null
const routes={city:'city',country:'country',highway:'alpine'}
assert.ok(Object.hasOwn(routes,environment))
const dir='tools/.checks/ar-event-gallery/'+(environment==='highway'?'':environment+'/')
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:1024}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 const q=s=>page.locator(s)
 await page.goto(new URL('?lab=ar&scene=gallery&continuous=1&environment='+environment,root).href,{timeout:90000})
 await q('#arSeriesBox').waitFor({timeout:70000})
 assert.equal(await q('#arSeriesSpacing').inputValue(),'events')
 const captures=new Set()
 for(let i=0;i<catalogue.length;i+=3){
  if(i){
   await q('#arJourneyEdit').click()
   for(let j=0;j<3;j++)await q('#arSeriesOrder li:last-child button:last-child').click()
  }
  const group=catalogue.slice(i,i+3)
  for(const card of group)await q('#arGalleryGrid [data-scene-id="'+card.id+'"]').click()
  if(weather){
   await q('#arSeriesWeather').selectOption('events')
   for(const [j,preset] of weather.entries())await q('#arSeriesOrder select[data-event-weather]').nth(j).selectOption(preset)
  }
  await q('#arSeriesSetUp').click()
  await q('#arJourneyEdit').waitFor()
  assert.equal(await q('#arJourneyEnvironment').inputValue(),routes[environment])
  for(const [j,card] of group.entries()){
   await q('#arJourneySteps .ajScene').nth(j).click()
   const metres=60+j*30
   assert.ok((await q('#arJourneyNow').innerText()).startsWith(metres+' m travelled'),card.id)
   if(weather)assert.ok((await q('#arJourneyNow').innerText()).endsWith(weather[j]),card.id)
   const road=q('#arRoad')
   assert.equal(await road.getAttribute('data-road-view'),'3d',card.id)
   assert.equal(await road.getAttribute('data-cockpit'),'driver',card.id)
   const shot=await road.screenshot({path:dir+card.id+'.jpg',quality:80})
   assert.ok(shot.length>7000,card.id)
   captures.add(card.id)
   assert.deepEqual(errors,[])
  }
 }
 assert.equal(captures.size,78)
 if(weather)console.log('PASS event weather · '+weather.join(' → '))
 console.log('PASS '+environment+' rendered all 78 gallery events in 26 three-event drives at 60, 90 and 120 m.')
}finally{await browser.close()}
