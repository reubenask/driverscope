import assert from 'node:assert/strict'
import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import {validateStudy} from '../wet-io.js'

const root=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const dir='tools/.checks/transitions/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:880},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 page.on('dialog',d=>d.accept())
 page.setDefaultTimeout(15000)
 const q=s=>page.locator(s),text=s=>q(s).textContent(),ar=q('#ct-ar')
 const tap=s=>q(s).tap(),tab=id=>tap('[data-page='+id+']')
 const seek=async t=>{await q('#ct-time').fill(String(t));await page.waitForTimeout(200)}
 const check=async (mode,road,style)=>{
  assert.equal(await text('#ct-mode'),mode)
  assert.ok((await text('#ct-weather')).startsWith(road))
  assert.equal(await ar.inputValue(),style)
  assert.equal(await q('#ct-road').getAttribute('data-cockpit'),'driver')
 }
 async function shot(name){
  await page.waitForTimeout(250)
  await page.screenshot({path:dir+'commute-'+name+'.png'})
  const issues=await page.evaluate(()=>[...document.querySelectorAll(
   '#dw-layer,.ct,.ct-card,.ct-line,.ct-fields,.ct-glance,.ct-axis,.ct-clip,.ct-intro,.ct-track,.ct-matrix td'
  )].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>[e.id,e.className,e.scrollWidth,e.clientWidth]))
  assert.deepEqual(issues,[],name+' overflow '+issues)
 }
 // Check pixels on the actual windscreen, independently of the AR menu.
 async function red(){
  return q('#ct-road').evaluate(canvas=>{
   const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,Math.floor(canvas.height*.55))
   let n=0
   for(let i=0;i<data.length;i+=4)if(data[i]>155&&data[i+1]<90&&data[i+2]<90)n++
   return n
  })
 }
 const url=new URL('index.html?transitions=commute',root)
 if(process.env.VERSION)url.searchParams.set('v',process.env.VERSION)
 await page.goto(url.href,{timeout:60000})
 await q('#ct-road[data-road-view="3d"]').waitFor({timeout:60000})
 await check('Manual','Suburb','all')
 await shot('start')
 assert.match(await text('#ct-nav'),/Highway · 150 m/)
 await seek(10);await shot('pedestrian')
 await q('#ct-request').selectOption('future')
 await check('Manual','Suburb','all')
 assert.match(await text('#ct-message'),/unavailable/)
 const lit=await red()
 await ar.selectOption('none')
 await page.waitForTimeout(320)
 assert.ok(lit>await red()+450,'pedestrian highlight did not switch off')
 await check('Manual','Suburb','none')
 assert.ok(await q('#ct-nav').isHidden())
 await ar.selectOption('all')
 await seek(23.5)
 await tap('#ct-play')
 await page.waitForFunction(()=>document.querySelector('#ct-mode').textContent==='Conditional driving')
 await tap('#ct-play')
 await check('Conditional driving','Highway','all')
 assert.equal(await text('[data-owner=steering]'),'System')
 await seek(34);await shot('highway')
 await ar.selectOption('line')
 await check('Conditional driving','Highway','line')
 await seek(37.1);assert.ok(await q('#ct-alert').isVisible())
 await ar.selectOption('none');assert.ok(await q('#ct-alert').isVisible())
 await seek(39);await tap('#ct-alert')
 await check('Manual','Highway','none')
 await ar.selectOption('quiet')
 await seek(53);await check('Manual','Highway','quiet')
 await shot('fog')
 await seek(23);await check('Manual','Suburb','all')
 await seek(35);await check('Conditional driving','Highway','line')
 await tab('review');await shot('review')
 assert.equal(await q('.ct-context-axis').count(),2)
 assert.match(await q('.ct-context-axis').first().textContent(),/Road/)
 const [file]=await Promise.all([page.waitForEvent('download'),tap('#ct-json')])
 const study=validateStudy(JSON.parse(readFileSync(await file.path(),'utf8')))
 const {events,inputs}=study.transitions.run
 assert.deepEqual(inputs.filter(e=>e.type==='display').map(e=>e.arStyle),['none','all','line','none','quiet'])
 assert.equal(events.find(e=>e.type==='takeover').latency,2)
 assert.equal(events.find(e=>e.type==='request').arStyle,'line')
 assert.deepEqual(await q('.ct-matrix tfoot td').allTextContents(),['1','1','2','3'])
 await tap('[data-delay="5"] [data-watch]')
 assert.ok(await ar.isDisabled())
 await seek(38);await check('Conditional driving','Highway','none')
 await tap('#ct-return')
 await tab('drive');await seek(38);await ar.selectOption('all');await tab('review')
 assert.match(await text('#ct-revised'),/after rewind/)
 assert.match(await text('#ct-attempt'),/original AR setting at input · No AR/)
 await tab('setup')
 assert.equal(await q('#ct-preset').inputValue(),'commute')
 await q('[data-key=highwayMode]').selectOption('steering')
 await q('[data-key=arStyle]').selectOption('quiet')
 await q('[data-key=gap]').first().fill('120')
 await q('[data-key=gap]').first().press('Tab')
 await tap('#ct-apply');await seek(23)
 await check('Steering support','Highway','quiet')
 assert.equal(await text('[data-owner=pedals]'),'Driver')
 for(const [width,height] of [[1024,768],[844,390],[390,844],[320,740]]){
  await page.setViewportSize({width,height})
  await seek(10);await check('Manual','Suburb','quiet')
  await shot('drive-'+width);await tab('setup');await shot('setup-'+width);await tab('drive')
 }
 await tap('#ct-close');await tap('#supportButton');await tap('#dynamic-open')
 await tab('setup');await q('#ct-preset').selectOption('commute')
 await tap('#ct-apply');await seek(45)
 await check('Automatic stop','Highway','all')
 await seek(57);await check('Stopped','Highway','all')
 assert.deepEqual(errors,[])
 console.log('PASS commute preset, 3D AR pixels, denied support, highway playback, takeover, stop, matched replay, export, edited route and touch layouts')
}finally{await browser.close()}
