import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {validateStudy} from '../wet-io.js'
const dir='tools/.checks/transitions/'
mkdirSync(dir,{recursive:true})
const root=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const browser=await studioBrowser(), errors=[]
const page=await browser.newPage({viewport:{width:1366,height:860}})
const q=s=>page.locator(s)
const log=p=>{
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,480))})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,160))})
 p.setDefaultTimeout(12000)
}
log(page)
page.on('dialog',d=>d.accept())
const shot=async name=>{
 await page.waitForTimeout(260)
 await page.screenshot({path:dir+name+'.png'})
 const over=await page.evaluate(()=>[...document.querySelectorAll('#dw-layer,.ct,.ct-card,.ct-views,.ct-buttons,.ct-intro,.ct-clip,.ct-fields,.ct-line,.ct .dw-top,#ct-screen')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>[e.id,e.className,e.scrollWidth,e.clientWidth]))
 console.log(name,over)
 assert.deepEqual(over,[])
}
const seek=async t=>{await q('#ct-time').fill(String(t));await page.waitForTimeout(180)}
const click=s=>q(s).click()
const tab=name=>click('[data-page="'+name+'"]')
const text=s=>q(s).textContent()
const mode=async expected=>assert.equal(await text('#ct-mode'),expected)
const preset=async name=>{await tab('setup');await q('#ct-preset').selectOption(name);await click('#ct-apply')}
try{
 await page.goto(root+'index.html')
 await q('body[data-ready=yes]').waitFor({timeout:60000})
 await click('#supportButton');await shot('menu');await click('#dynamic-open')
 await q('#ct-road').waitFor();await shot('drive')
 await mode('Manual')
 await click('#ct-play')
 await page.waitForFunction(()=>+document.querySelector('#ct-time').value>.3)
 await click('#ct-play')
 await seek(5);await mode('Combined support')
 assert.equal(await text('[data-owner=monitoring]'),'Driver')
 await seek(14);await mode('Conditional driving')
 assert.equal(await text('[data-owner=monitoring]'),'System')
 assert.equal(await text('[data-owner=fallback]'),'Driver')
 await seek(16);assert.match(await text('#ct-message'),/Take control/)
 await shot('request')
 await click('#ct-check')
 for(const [k,v] of Object.entries({steering:'System',pedals:'System',monitoring:'Unsure',fallback:'Driver'}))await q('[name='+k+']').selectOption(v)
 await q('[name=confidence]').fill('82');await click('.ct-prompt button:last-child')
 await seek(17.5);await click('#ct-alert');await mode('Manual')
 await seek(21.5);await q('#ct-request').selectOption('conditional')
 await mode('Manual');assert.match(await text('#ct-message'),/unavailable/)
 await seek(28);await mode('Manual')
 await click('#ct-charts');assert.equal(await q('#ct-signals svg').count(),4)
 await q('#ct-track').selectOption('upper')
 assert.equal(await q('#ct-signals svg').count(),1)
 await shot('workload')
 await tab('review');await shot('review')
 for(const kind of ['json','csv']){
  const [download]=await Promise.all([page.waitForEvent('download'),click('#ct-'+kind)])
  const content=readFileSync(await download.path(),'utf8')
  if(kind==='json'){
   const study=JSON.parse(content);validateStudy(study)
   const r=study.transitions.run
   assert.equal(r.events.find(e=>e.type==='takeover').latency,2.5)
   assert.equal(r.beliefs[0].confidence,82)
   assert.equal(r.beliefs[0].monitoring,'Unsure')
   assert.ok(r.samples.some(s=>s.motionEnd!==null))
  }else assert.match(content,/takeover/)
 }
 const [bench]=await Promise.all([page.waitForEvent('popup'),click('#ct-bench')])
 log(bench);await bench.locator('.wr-root').waitFor()
 assert.match(await bench.locator('body').innerText(),/Control transitions/)
 await bench.screenshot({path:dir+'bench.png'});await bench.close()
 console.log('PASS manual, support, conditional, check-in, response, denial, recovery, CSV, JSON, Workbench')
 await q('#ct-review [data-at="15"]').filter({hasText:'Take control'}).click()
 await mode('Conditional driving')
 await tab('review')
 assert.match(await text('#ct-review'),/28.00 s/)
 await click('#ct-again')
 await seek(17.5);await mode('Conditional driving')
 await page.keyboard.press('t')
 await mode('Manual')
 await tab('setup');await shot('setup')
 await q('#ct-preset').selectOption('planned');await click('#ct-apply')
 await seek(22);await mode('Automatic stop')
 await seek(27);await mode('Stopped');assert.equal(await text('#ct-speed'),'0 km/h')
 await shot('stopped')
 await preset('managed');await seek(13);await mode('Automated driving');assert.equal(await text('[data-owner=fallback]'),'System')
 await seek(18.5);await mode('Automatic stop')
 await preset('future');await seek(15);await mode('Fully automated driving')
 await seek(22);await mode('Automatic stop')
 await preset('fault');await seek(14);assert.match(await text('#ct-message'),/Take control/)
 await preset('switch');await seek(5)
 for(const k of ['steering','pedal','automated','manual']){
  await q('#ct-request').selectOption(k)
  await mode(({steering:'Steering support',pedal:'Pedal support',automated:'Automated driving',manual:'Manual'})[k])
 }
 await preset('mixed');await seek(31);await shot('mixed')
 await tab('setup');await shot('mixedsetup')
 await click('[data-scene="0"]')
 await shot('gallery');assert.equal(await q('.ct-gallery [data-scene-id]').count(),78)
 await q('.ct-gallery input[type=search]').fill('construction');await click('.ct-gallery [data-scene-id=construction]')
 await q('[data-key=road]').selectOption('country');await click('#ct-apply')
 await seek(3);assert.match(await text('#ct-weather'),/Country/)
 await tab('setup')
 await q('#ct-preset').selectOption('planned')
 await q('[data-move="1"]').press('ArrowRight')
 assert.equal(await q('[data-key=t]').inputValue(),'6')
 const edge=q('[data-move="1"]'),rect=await edge.boundingBox()
 const distance=(await q('#ct-edit-track .ct-track').boundingBox()).width/30
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2)
 await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+distance,rect.y+rect.height/2);await page.mouse.up()
 assert.equal(await q('[data-key=t]').inputValue(),'7')
 await click('#ct-add-step');await click('#ct-drop')
 await click('#ct-apply');await seek(5);await mode('Manual')
 await click('#ct-close')
 assert.equal(await q('main > #webgl').count(),1)
 await click('#toolsButton');await click('#group-interaction');await click('#tool-transitions')
 await q('#ct-apply').waitFor()
 console.log('PASS brake, no take-over, managed/future, fault, driver switching, shared road, timeline edit, gallery and tools')
 for(const [width,height] of [[1280,720],[1024,768],[844,390],[390,844],[320,740]]){
  await page.setViewportSize({width,height})
  for(const section of ['setup','drive','review']){
   await tab(section)
   if(section==='drive')await seek(16)
   await shot(section+width)
  }
 }
 // Escape removes the open attribute before the dialog's close handler
 // returns the shared canvas to the homepage. Check the completed handoff.
 await page.keyboard.press('Escape')
 await q('#dw-layer[open]').waitFor({state:'hidden'})
 await q('main > #webgl').waitFor({state:'attached',timeout:2500})
 assert.equal(await q('main > #webgl').count(),1)
 assert.equal(await q('#webgl').count(),1)
 assert.equal(await q('#dw-layer .ct').count(),0)
 assert.deepEqual(errors,[])
 console.log('PASS mobile sizes, keyboard dismissal and canvas restoration')
}finally{await browser.close()}
