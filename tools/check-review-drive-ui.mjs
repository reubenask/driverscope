import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {validateStudy} from '../wet-io.js'

const url=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const dir='tools/.checks/transitions/'
mkdirSync(dir,{recursive:true})
const b=await studioBrowser()
try{
 const p=await b.newPage({viewport:{width:1366,height:900},hasTouch:true})
 p.setDefaultTimeout(20000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const q=s=>p.locator(s)
 const open=async name=>{
  await p.goto(new URL('index.html?transitions='+name,url).href,{timeout:60000})
  await q('#ct-road[data-cockpit=driver]').waitFor({timeout:60000})
 }
 const seek=async t=>{
  await q('#ct-time').fill(String(t))
  await p.waitForFunction(()=>document.querySelector('#ct-road').dataset.driveTime===document.querySelector('#ct-time').value||document.querySelector('#ct-mode').textContent==='Stopped')
 }
 const tab=key=>q('[data-page='+key+']').click()
 const save=async name=>{
  const [download]=await Promise.all([p.waitForEvent('download'),q('#ct-json').click()])
  const raw=readFileSync(await download.path(),'utf8')
  const study=validateStudy(JSON.parse(raw))
  writeFileSync(dir+name+'.json',raw)
  return study.transitions
 }
 await open('journey')
 await seek(34)
 await q('#jr-accept').click()
 await seek(35)
 await q('#ct-check').click()
 for(const [key,value] of Object.entries({steering:'Driver',pedals:'Unsure',monitoring:'System',fallback:'Driver'}))
  await q('[name='+key+']').selectOption(value)
 await q('[name=confidence]').fill('90')
 await q('.ct-prompt .ct-primary').click()
 await tab('review')
 const counts=await q('.ct-verdicts strong').allTextContents()
 assert.deepEqual(counts,['0 / 1','1 / 1','1 / 1','0 / 1','1 / 1'])
 assert.match(await q('.ct-confidence').textContent(),/1 of 1/)
 await q('.ct-verdicts').scrollIntoViewIfNeeded()
 await q('.ct-verdicts').locator('..').screenshot({path:dir+'mixed-check.png'})
 const review=await save('checkin-example')
 assert.equal(review.summary.beliefs.highConfidenceWrong,1)
 await p.setViewportSize({width:320,height:760})
 await q('.ct-belief').scrollIntoViewIfNeeded()
 assert.ok(await q('.ct-belief').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 await p.setViewportSize({width:1366,height:900})
 console.log('PASS explicit incorrect, unsure and confidence labels, private JSON and 320px table')

 await open('outage')
 await seek(78)
 assert.equal(await q('#ct-mode').textContent(),'Automatic stop')
 const speed=await q('#ct-speed').textContent(),at=await q('#jr-progress').textContent()
 await q('#ct-take').click()
 assert.equal(await q('#ct-mode').textContent(),'Manual')
 assert.equal(await q('#ct-speed').textContent(),speed)
 assert.equal(await q('#jr-progress').textContent(),at)
 await q('#ct-schedule [data-jump="4"]').click()
 await q('#jr-accept').waitFor()
 assert.ok(+await q('#ct-time').inputValue()>83.4)
 await tab('review')
 const {run}=await save('override-example')
 const ev=run.events.find(e=>e.trigger==='late')
 assert.ok(ev)
 assert.ok(Math.abs(ev.speed-31.01382878)<.001)
 assert.ok(Math.abs(run.samples.find(s=>s.t===78).distance-ev.distance)<.001)
 console.log('PASS late response has no dashboard jump, next segment and sample export aligned')

 await open('outage')
 await seek(85)
 await q('#ct-mode').getByText('Stopped').waitFor()
 const station=await q('#jr-progress').textContent()
 assert.equal(await q('#ct-speed').textContent(),'0 km/h')
 await q('#ct-take:enabled').click()
 assert.equal(await q('#ct-mode').textContent(),'Manual')
 assert.equal(await q('#ct-speed').textContent(),'0 km/h')
 assert.equal(await q('#jr-progress').textContent(),station)
 await q('#ct-play').click()
 await p.waitForFunction(()=>!document.querySelector('#ct-speed').textContent.startsWith('0 '))
 await q('#ct-play').click()
 assert.ok(parseInt(await q('#ct-speed').textContent(),10)<20)
 await tab('review')
 const restarted=await save('restart-example')
 const brake=restarted.run.events.find(e=>e.type==='braking'),stopped=restarted.run.events.find(e=>e.type==='stopped')
 assert.ok(stopped)
 assert.ok(Math.abs(stopped.distance-brake.distance-92.94432978)<.001)
 assert.equal(restarted.run.events.find(e=>e.trigger==='resume').distance,stopped.distance)
 assert.deepEqual(errors,[])
 console.log('PASS approach, stop, manual restart and gradual acceleration in actual browser')
}finally{await b.close()}
