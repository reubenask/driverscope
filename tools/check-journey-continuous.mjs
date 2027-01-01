import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {validateStudy} from '../wet-io.js'

const url=new URL('index.html?transitions=journey',process.env.PREVIEW_URL||'http://127.0.0.1:5286/')
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1260,height:868}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(55000)
 const q=s=>page.locator(s)
 await page.goto(url.href,{timeout:70000})
 await q('#ct-road[data-cockpit=driver]').waitFor()
 await q('#ct-play').click()
 await q('#jr-accept').click()
 assert.equal(await q('#ct-mode').textContent(),'Conditional driving')
 console.log('PASS highway offer during continuous playback')
 await q('#ct-alert').waitFor({timeout:78000})
 await q('[data-input=steer]').click()
 await page.keyboard.press('r')
 await q('[data-input=brake]').click()
 assert.equal(await q('#ct-mode').textContent(),'Manual')
 console.log('PASS two-axis takeover through roadworks')
 await page.waitForFunction(()=>document.querySelector('#jr-progress').textContent.startsWith('Destination'),null,{timeout:85000})
 assert.equal(await q('#ct-speed').textContent(),'0 km/h')
 await q('[data-page=review]').click()
 const [f]=await Promise.all([page.waitForEvent('download'),q('#ct-json').click()])
 const raw=readFileSync(await f.path(),'utf8')
 const {observations:{frames,reports},events}=validateStudy(JSON.parse(raw)).transitions.run
 assert.ok(events.some(e=>e.type==='takeover'&&e.trigger==='response'))
 assert.equal(reports.length,1)
 assert.deepEqual([...new Set(frames.map(f=>f.segment))],[0,1,2,3,4,5])
 assert.ok(frames.every(f=>f.available))
 assert.ok(frames.some(f=>f.concurrent))
 assert.ok(frames.every((f,i)=>!i||frames[i-1].distance<=f.distance))
 assert.equal(frames.at(-1).distance,2058)
 const [bench]=await Promise.all([page.waitForEvent('popup'),q('#ct-bench').click()])
 await bench.locator('.wr-root').waitFor()
 assert.match(await bench.locator('body').innerText(),/Control transitions/)
 assert.deepEqual(errors,[])
 console.log('PASS all six sections without skipping, complete evidence, end speed, JSON and Workbench',frames.length,'records',raw.length,'characters')
}finally{await browser.close()}
