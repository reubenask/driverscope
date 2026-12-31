import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readSeries} from '../ar-series.js'
import {catalogue} from '../ar-catalogue.js'
import {recipeID} from '../ar-recipe.js'

const base=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-series/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const p=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 p.setDefaultTimeout(30000)
 p.on('pageerror',e=>errors.push(e.message))
 const q=s=>p.locator(s),click=s=>q(s).click()
 const byName=name=>p.getByRole('button',{name,exact:true})
 const card=id=>'#arGalleryGrid [data-scene-id="'+id+'"]'
 const shot=name=>p.screenshot({path:dir+name+'.png'})
 const fetchFile=async button=>{
  const [d]=await Promise.all([p.waitForEvent('download'),button.click()])
  return readFileSync(await d.path())
 }
 async function layouts(stage){
  for(const [width,height] of [[320,680],[390,844],[844,390],[1440,940]]){
   await p.setViewportSize({width,height})
   const clipped=await q('#labBody').evaluate(body=>[body,...body.querySelectorAll('#arGallery,#arSeriesBox,#arSeriesPanel,.seriesActions button,#arSeriesSteps button,#arGallery .agHeading button,#arGallery .agFilters button,#arAddToSeries')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.textContent))
   assert.deepEqual(clipped,[],stage+' overflow at '+width+' px '+clipped.join(', '))
   await shot(stage+'-'+width)
  }
 }
 await p.goto(new URL('?lab=ar&scene=gallery',base).href,{timeout:90000})
 await q('#arGallerySeries').waitFor({timeout:75000})
 await p.evaluate(()=>document.fonts.ready)
 await click('#arGallerySeries')
 assert.ok(await q('#arSeriesSetUp').isDisabled())
 assert.equal(await q('#arGalleryGrid button[aria-pressed=false]').count(),catalogue.length)
 // Exercise the real gallery event handler for each available card.
 await q('#arGalleryGrid').evaluate(grid=>{
  for(const b of grid.children){
   b.click()
   if(b.dataset.period!=='1')throw Error('Cannot choose '+b.dataset.sceneId)
   b.click()
   if(b.dataset.period)throw Error('Cannot remove '+b.dataset.sceneId)
  }
 })
 assert.deepEqual(errors,[])
 await q('#arGallerySearch').fill('several')
 await click(card('concept-several'))
 await q('#arGallerySearch').fill('')
 assert.ok(await q('#arSeriesSetUp').isDisabled())
 await click(card('doors'))
 await click(card('construction'))
 await click('#arSeriesOrder li:nth-child(3) button:first-of-type')
 await click(card('concept-night'))
 assert.match(await q('#arSeriesStatus').innerText(),/Remove a drive/)
 await layouts('select')
 const plan=JSON.parse(await fetchFile(q('#arSeriesSave')))
 assert.deepEqual(readSeries(plan).map(c=>c.scene),['concept-several','construction','doors'])
 assert.throws(()=>readSeries({...plan,tasks:{...plan.tasks,Practice:'yes'}}))
 for(const clips of [[],[plan.clips[0]],Array(4).fill(plan.clips[0]),[plan.clips[0],plan.clips[0]]])assert.throws(()=>readSeries({...plan,clips}))
 const bad=structuredClone(plan);bad.clips[0].scene='concept-night'
 await q('#arSeriesFile').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))})
 await q('#arSeriesStatus').filter({hasText:'Invalid'}).waitFor()
 assert.equal(await q('#arSeriesOrder li').count(),3)
 await click('#arSeriesOrder li:nth-child(2) button:last-child')
 await click('#arSeriesSetUp')
 assert.equal(await q('#arPreset').inputValue(),'concept-several')
 assert.equal(await q('#arSeriesSteps button').count(),2)
 await click('#arStyles [data-style=none]')
 const id=await q('#arID').innerText()
 await click('#arSeriesSteps button:nth-child(2)')
 assert.ok(await q('#arStart').isDisabled())
 assert.equal(await q('#arPreset').inputValue(),'doors')
 await click('#arSeriesSteps button:nth-child(1)')
 assert.equal(await q('#arID').innerText(),id)
 assert.ok(await q('#arDuration').isDisabled())
 await q('#arPerson').fill('TEST_SERIES')
 await q('#arPractice').uncheck()
 const saved=await fetchFile(q('#arSaveSeries'))
 assert.ok(!saved.toString().includes('TEST_SERIES'))
 assert.equal(JSON.parse(saved).clips[0].setupId,id)
 assert.equal(JSON.parse(saved).tasks.Practice,false)
 await layouts('setup')
 await click('#arLeaveSeries')
 await q('#arPractice').check()
 await click('#arAddToSeries')
 await q('#arSeriesFile').setInputFiles({name:'saved.json',mimeType:'application/json',buffer:saved})
 await q('#arSeriesStatus').filter({hasText:'Series loaded'}).waitFor()
 await click('#arSeriesSetUp')
 assert.equal(await q('#arID').innerText(),id)
 assert.deepEqual(errors,[])
 console.log('PASS all '+catalogue.length+' gallery cards, selection, reorder, 2–3 clips, setup edits, invalid file rejection, import and desktop/phone layouts')

 // Only synthetic answers in a fresh browser context. Check an interruption
 // and the handoff between two complete, independently-scored trials.
 assert.equal(await q('#arPractice').isChecked(),false)
 await click('#arStart')
 await click('.arRun .arQuit')
 await click('.arRun [data-to=build]')
 assert.equal(await q('#arPreset').inputValue(),'concept-several')
 assert.ok(await q('#arPractice').isDisabled())
 await click('#arStyles [data-style=quiet]')
 assert.ok(await q('#arStart').isDisabled())
 await click('#arSeriesEdit')
 for(let i=1;i<=2;i++){
  assert.equal(await q('#arPerson').inputValue(),'TEST_SERIES')
  await click('#arStart')
  assert.ok(await q('.labBar').evaluate(el=>el.inert))
  assert.equal(await q('#arSeriesPanel').evaluate(el=>!!el.closest('[inert]')),true)
  await byName('Begin').click()
  await byName('I saw none of these').click({timeout:100000})
  const choose=(name,answer)=>p.getByRole('group',{name}).getByRole('button',{name:answer,exact:true}).click()
  await choose('Was there anything','Unsure')
  await choose('Who controlled steering','Unsure')
  await choose('Who controlled the pedals','Unsure')
  await choose('What would you','Slow down')
  await byName('Continue').click()
  await byName('Finish').click({timeout:100000})
  if(i===1){
   await click('.arRun [data-to=build]')
   assert.equal(await q('#arPreset').inputValue(),'doors')
   await q('#arPerson').fill('TEST_WRONG')
   await click('#arStart')
   assert.match(await q('#arIssue').innerText(),/same participant/)
   await q('#arPerson').fill('TEST_SERIES')
  }
 }
 await click('.arRun [data-to=results]')
 const runs=JSON.parse(await fetchFile(byName('Save backup')))
 assert.deepEqual(runs.map(r=>r.finished),[false,true,true])
 assert.deepEqual(runs.map(r=>r.assignment.period),[1,1,2])
 assert.deepEqual(runs.map(r=>r.assignment.scene),['concept-several','concept-several','doors'])
 assert.equal(new Set(runs.map(r=>r.assignment.seriesId)).size,1)
 for(const r of runs){
  assert.equal(r.participant,'TEST_SERIES')
  assert.equal(r.assignment.expected,recipeID(r.recipe))
  assert.equal(r.manifest.allocation.period,r.assignment.period)
  assert.deepEqual(r.manifest.plannedSeries.map(c=>c.scene),['concept-several','doors'])
  if(r.finished){assert.equal(r.stops.length,1);assert.equal(r.elapsed,30)}
 }
 const csv=(await fetchFile(byName('Save all as CSV'))).toString()
 assert.match(csv,/series_id/)
 assert.ok(csv.includes(runs[0].assignment.seriesId))
 assert.deepEqual(errors,[])
 console.log('PASS masked interruption, retry, participant identity, two full drives, handoff, manifests, backup and CSV')
}finally{await browser.close()}
