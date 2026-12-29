import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import {readTables} from '../wet-io.js'
import assert from 'node:assert/strict'
const dir='tools/.checks/workbench/'
mkdirSync(dir,{recursive:true})
const root=process.env.PREVIEW_URL||'http://127.0.0.1:5199/'
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:840}})
 const errors=[]
 page.on('pageerror',err=>{errors.push(err.message);console.log(err.message)})
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
 page.on('dialog',d=>d.accept())
 page.setDefaultTimeout(7500)
 const shot=async n=>{await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:dir+n+'.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow at '+n)}
 const step=id=>page.locator('[data-step="'+id+'"]').click()
 const download=async(id,name)=>{
   const [file]=await Promise.all([page.waitForEvent('download',{timeout:14000}),page.locator(id).click()])
   await file.saveAs(dir+name);return readFileSync(dir+name)
 }
 await page.goto(root)
 for(const width of [320,375,390,540,768,1366]){
  await page.setViewportSize({width,height:840})
  const fits=await page.evaluate(()=>[...document.querySelectorAll('header .ds-tabs a,header #toolsButton,header #full')].every(el=>{
    const b=el.getBoundingClientRect()
    return b.right<=innerWidth+1&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }))
  assert.ok(fits,'Visible tabs and tools at '+width)
 }
 await page.locator('.ds-tabs a:last-child').click()
 await page.locator('#sample').waitFor()
 await shot('desktop')
 await page.locator('#sample').click()
 await shot('review')
 await step('compare');await shot('compare')
 await step('sync');await shot('sync')
 await step('export')
 const study=JSON.parse(await download('#json','sample.json'))
 assert.equal(study.sources[0].rows.length,1440)
 const bytes=await download('#excel','sample.xlsx')
 assert.deepEqual((await readTables(new File([bytes],'sample.xlsx'))).study,study)
 const report=await download('#report','report.csv')
 assert.ok(report.toString().includes('Coverage fraction'))
 await page.locator('#files').setInputFiles(dir+'sample.xlsx')
 await page.locator('.wr-root').waitFor()
 console.log('PASS Illustration entry, example, Excel/JSON and CSV download, workbook reopen')
 for(const width of [320,390,844]){
  await page.setViewportSize({width,height:width===844?390:812})
  for(const name of ['study','review','compare','sources','sync','export']){
   await step(name);await shot(name+'-'+width)
  }
 }
 console.log('PASS responsive 320 390 844')
 await page.setViewportSize({width:1366,height:840})
 await page.locator('#newStudy').click()
 await page.locator('#name').fill('Import trial')
 await page.locator('.intro .primary').click()
 async function upload(sheet){
   await page.locator('#files').setInputFiles('examples/workbench/fictional.xlsx')
   await page.locator('#sheet').selectOption(String(sheet))
   await page.locator('#provenance').selectOption('SIMULATED')
   await page.locator('#rate').fill(sheet?'30':'60')
   if(!sheet)await page.locator('#align').selectOption('same')
   await page.locator('[data-column="1"] select').first().selectOption(sheet?'3':'4')
   await shot('map-'+sheet)
   await page.locator('.map .primary').click()
   await page.locator('#alignNext').waitFor()
 }
 await upload(0);await upload(1)
 await step('sync')
 const form=page.locator('form.clock').last()
 await form.locator('.zero').click()
 await form.locator('.primary').click()
 await step('review')
 await page.locator('.wr-root').waitFor()
 const mapped=JSON.parse(await download('#saveStudy','mapped.json'))
 assert.equal(mapped.sources.length,2)
 assert.equal(mapped.sources[1].anchors[0].local,.25)
 assert.equal(mapped.sources[0].channels[0].unit,'deg')
 assert.equal(mapped.sources[1].rows.length,345)
 assert.deepEqual(errors,[])
 console.log('PASS new study, multi-sheet Excel mapping, gap and independent alignment')
}finally{await browser.close()}
