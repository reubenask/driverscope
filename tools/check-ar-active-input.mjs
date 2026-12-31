// Real key dispatch from the browser test. Use a scripted label as the synchronization
// point rather than assuming the browser and the clip advance at the same speed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {makeRecipe,toCode} from '../ar-recipe.js'
import {fresh} from '../ar-drive.js'
import {readTables} from '../wet-io.js'
const base=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const browser=await studioBrowser()
try{
 const setup={...fresh(),opt:{target:'lead',labs:{policy:'always'}},style:'all'}
 const page=await browser.newPage({viewport:{width:1366,height:768}})
 page.setDefaultTimeout(30000)
 const find=s=>page.locator(s)
 const button=name=>page.getByRole('button',{name,exact:true})
 const file=async name=>{
  const [d]=await Promise.all([page.waitForEvent('download'),button(name).click()])
  return readFileSync(await d.path(),'utf8')
 }
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  const p=CanvasRenderingContext2D.prototype,orig=p.fillText
  p.fillText=function(text,...rest){
   if(this.canvas.closest('.arStage')&&text==='Car ahead')window.drawn=true
   return orig.call(this,text,...rest)
  }
 })
 await page.goto(new URL('?lab=ar&recipe='+toCode(makeRecipe(setup,[])),base).href,{timeout:90000})
 await find('#arLab').waitFor({timeout:90000})
 assert.ok(await find('#arStart').isDisabled())
 await find('#arTask summary').click()
 await find('#arActive').check()
 await find('#arPractice').uncheck()
 await find('#arPerson').fill('SYNTH_INPUT')
 await find('#arStart').click()
 await button('Begin').click()
 await page.waitForFunction(()=>window.drawn)
 await page.keyboard.down('f');await page.keyboard.down('f');await page.keyboard.up('f')
 await button('Stop').click()
 await button('Researcher · Review results').click()
 await find('.arMeasurement summary').click()
 const log=JSON.parse(await file('Input log'))
 assert.equal(log.inputs.length,1)
 assert.equal(log.inputs[0].method,'F')
 assert.equal(log.stats.status,'reported')
 assert.ok(log.stats.rt_ms>=0&&log.stats.rt_ms<2000)
 assert.ok(log.events.some(e=>e.type==='interrupted'))
 assert.ok(log.stats.flags.includes('partial run'))
 assert.ok(log.decisions.some(q=>q.item==='lead'&&q.action==='show'))
 assert.match(await file('Cue decisions'),/lead/)
 const {study}=await readTables(new File([await file('Workbench study')],'test.json'))
 assert.equal(study.ar.finished,false)
 assert.equal(study.ar.taskResult.rt_ms,log.stats.rt_ms)
 assert.equal(study.ar.manualInput,'UNKNOWN')
 assert.equal(study.ar.probeEvidence.length,0)
 assert.ok(study.ar.capture.decisions.length>0)
 assert.deepEqual(errors,[])
 console.log('PASS AR direct entry, no-question task, first on-screen marker, F repeat filtering, stop and recoverable partial input, submitted cues and Workbench round trip')
}finally{await browser.close()}
