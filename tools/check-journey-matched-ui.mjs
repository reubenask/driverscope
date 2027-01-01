import assert from 'node:assert/strict'
import {readFileSync,mkdirSync} from 'node:fs'
import Papa from 'papaparse'
import {studioBrowser} from './studio.mjs'
import {validateStudy} from '../wet-io.js'

const root=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:900},hasTouch:true})
 page.setDefaultTimeout(18000)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('dialog',d=>d.accept())
 const q=s=>page.locator(s),tap=s=>q(s).tap(),tab=k=>tap('[data-page='+k+']')
 const seek=t=>q('#ct-time').fill(String(t))
 const save=async (selector,host=page)=>{
  const [file]=await Promise.all([host.waitForEvent('download'),host.locator(selector).click()])
  return readFileSync(await file.path(),'utf8')
 }
 const study=async()=>validateStudy(JSON.parse(await save('#ct-json')))
 const matched=()=>tap('[data-basis=matched]')
 const overflow=async width=>{
  await page.setViewportSize({width,height:844})
  const issues=await page.evaluate(()=>[...document.querySelectorAll(
   '#dw-layer,.ct,#ct-comparison,.ct-basis,.ct-align-row,.ct-trajectory,.ct-transfer td,.ct-matched td,.ct-aligned-title,.ct-matched th'
  )].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>[e.id,e.className,e.scrollWidth,e.clientWidth]))
  assert.deepEqual(issues,[],width+' px overflow')
 }
 const open=async key=>{
  const url=new URL('index.html?transitions='+key,root)
  if(process.env.VERSION)url.searchParams.set('v',process.env.VERSION)
  await page.goto(url.href,{timeout:70000})
 }
 await open('compare')
 await q('#ct-comparison').waitFor({timeout:60000})
 assert.deepEqual(await q('.ct-matrix tfoot td').allTextContents(),['1','2','3'])
 mkdirSync('tools/.checks/transitions',{recursive:true})
 await page.setViewportSize({width:1366,height:1880})
 await q('#ct-comparison').screenshot({path:'tools/.checks/transitions/whole-phase.png'})
 await matched()
 await page.waitForTimeout(250)
 await q('#ct-comparison').screenshot({path:'tools/.checks/transitions/matched-time.png'})
 await page.setViewportSize({width:1366,height:900})
 assert.equal(await q('#ct-match-window').inputValue(),'2')
 assert.match(await q('.ct-caution').innerText(),/Synthetic signals.*NOP.*causal/)
 for(const row of await q('.ct-matched tbody tr').all()){
  assert.equal(new Set(await row.locator('td').allTextContents()).size,1)
  assert.match(await row.innerText(),/1 \/ 1 blocks/)
 }
 assert.deepEqual(await q('.ct-align-row div small').allTextContents(),['5 valid','4 valid','3 valid'])
 assert.equal(await q('.ct-included').count(),3)
 await q('#ct-match-window').selectOption('6')
 await q('#ct-trajectory-metric').selectOption('lower')
 assert.equal(await q('.ct-included').count(),6)
 assert.match(await q('.ct-match-support').innerText(),/Only part/)
 for(const width of [1440,1024,844,390,320])await overflow(width)
 await q('#ct-delay').fill('1.75')
 await tap('#ct-add-delay button')
 await q('#ct-match-window').selectOption('2')
 assert.equal(await q('.ct-matched .ct-na').count(),16)
 assert.match(await q('.ct-match-support').innerText(),/No complete block/)
 await tap('#ct-defaults')
 await tap('[data-basis=whole]')
 assert.deepEqual(await q('.ct-matrix tfoot td').allTextContents(),['1','2','3'])
 await page.setViewportSize({width:1366,height:900})
 await open('conflict')
 await q('#ct-time').waitFor({timeout:60000})
 await seek(54.25)
 await tap('[data-input=steer]')
 await seek(59)
 await tap('[data-input=brake]')
 await seek(63)
 await tab('review')
 await matched()
 const actual=q('.ct-transfer tbody tr').first()
 assert.match(await actual.innerText(),/Steer/)
 assert.deepEqual(await actual.locator('td').allTextContents().then(c=>c.slice(1)),['+1.25 s','+6 s','+6 s'])
 await q('#ct-match-window').selectOption('4')
 await q('#ct-trajectory-metric').selectOption('head')
 await tap('[data-choice="5"]')
 const payload=(await study()).transitions.takeoverComparison
 assert.deepEqual(payload.entries.map(e=>e.kind),['attempt','answered','unanswered'])
 assert.equal(payload.settings.metric,'head')
 assert.equal(payload.settings.interval,4)
 assert.equal(payload.settings.basis,'matched')
 const parsed=Papa.parse(await save('#ct-phase-csv'),{header:true,skipEmptyLines:true})
 assert.deepEqual(parsed.errors,[])
 assert.equal(parsed.data.length,12)
 assert.equal(parsed.data[0].first_input_delay_s,'1.25')
 assert.equal(parsed.data[0].role_transfer_delay_s,'6')
 assert.equal(parsed.data[0].stabilization,'unmeasured')
 const [workbench]=await Promise.all([page.waitForEvent('popup'),tap('#ct-bench')])
 await workbench.locator('.wr-root').waitFor({timeout:30000})
 const restored=validateStudy(JSON.parse(await save('#saveStudy',workbench)))
 assert.deepEqual(restored.transitions.takeoverComparison,payload)
 assert.deepEqual(errors,[])
 console.log('PASS matched time, whole phases, trajectory gaps, unsupported intervals, authority transfer, responsive layout, CSV, JSON and Workbench re-export')
}finally{await browser.close()}
