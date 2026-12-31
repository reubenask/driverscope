import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readTables} from '../wet-io.js'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-door-recall/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.setDefaultTimeout(16000)
 page.on('pageerror',err=>errors.push(err.message))
 const q=s=>page.locator(s),click=s=>q(s).click(),set=(s,v)=>q(s).selectOption(v)
 const button=name=>page.getByRole('button',{name,exact:true})
 const shot=n=>page.screenshot({path:dir+n+'.png'})
 const download=async name=>{
  const [file]=await Promise.all([page.waitForEvent('download'),button(name).click()])
  return readFileSync(await file.path())
 }
 await page.goto(new URL('?lab=ar&scene=gallery',root).href,{timeout:90000})
 await q('[data-scene-id=doors]').waitFor({timeout:60000})
 await click('[data-scene-id=doors]')
 await set('#arDuration','15')
 await q('#arPractice').uncheck()
 await q('#arPerson').fill('SYNTHETIC')
 await click('#arStart')
 assert.match(await q('.arRun').innerText(),/15-second drive/)
 await button('Begin').click()
 await button('I saw none of these').waitFor({timeout:90000})
 await page.setViewportSize({width:390,height:844})
 await button('Ahead, right').click()
 await shot('door-choice')
 await button('Open car door').click()
 await button('That is everything').click()
 const choose=async (name,answer)=>page.getByRole('group',{name}).getByRole('button',{name:answer,exact:true}).click()
 await choose('Open car door: did','Yes')
 await choose('Was there anything','Unsure')
 await choose('Who controlled steering','Driver');await choose('Who controlled the pedals','Driver')
 await choose('What would you','Slow down')
 await button('Continue').click()
 await button('Finish').waitFor({timeout:90000})
 await button('Finish').click()
 await button('Researcher · Review results').click()
 await q('.arStop').first().waitFor()
 await page.setViewportSize({width:1440,height:940})
 await shot('results')
 assert.match(await q('.arMatrix').first().innerText(),/Open car door/)
 const wb=await download('Workbench study'),{study}=await readTables(new File([wb],'pilot.json'))
 const [scene,reports]=study.sources
 assert.equal(study.ar.finished,true)
 assert.equal(scene.rows.length,150)
 assert.equal(reports.rows.length,1)
 const index=scene.headers.indexOf('door_open_fraction')
 assert.ok(index>=0)
 assert.equal(scene.rows[75][index],1)
 assert.equal(scene.rows[50][index],0)
 assert.equal(reports.rows[0][reports.headers.indexOf('report_1_kind')],'door')
 assert.equal(reports.rows[0][0],7.5)
 assert.deepEqual(errors,[])
 console.log('PASS 15 s queue drive, synthetic door recall at 7.5 s, mobile, Results and 150 Workbench samples')
}finally{await browser.close()}
