import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import Papa from 'papaparse'
import {studioBrowser} from './studio.mjs'
import {fresh,driveOf} from '../ar-drive.js'
import {makeRecipe} from '../ar-recipe.js'
import {readTables} from '../wet-io.js'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-exposure/'
mkdirSync(dir,{recursive:true})
const cases=[['18',10.75,500],['leftwalk',11.75,800],['hiddenqueue',6.75,0]]
// Saved recipes from before timing capture existed, in a new isolated browser store.
const runs=cases.map(([caseId,t],i)=>{
 const setup={...fresh(),scene:{caseId,route:'alpine',light:'day',weather:'Clear',works:null,seconds:30}}
 const keys=Object.keys(driveOf(setup).items)
 for(const key of keys)setup.items[key]={road:true,car:true,driver:true}
 setup.opt={target:keys[0]}
 const recipe=makeRecipe(setup,[t])
 return {id:'SYNTHETIC_'+i,participant:'TEST',session:'S1',condition:'OCCLUSION',local:true,finished:true,synthetic:true,
  started:'2026-01-0'+(i+1)+'T00:00:00.000Z',phase:'end',reason:'complete',elapsed:30,shownTime:30,
  recipe,stops:[{t:recipe.stops[0],shownTime:t,said:[{kind:'van',x:.5,noticed:'Yes'}],missed:'Unsure'}]}
})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(runs=>{
  for(const run of runs)localStorage.setItem('driverscope.ar.pilot.2.'+run.id,JSON.stringify(run))
 },runs)
 const q=s=>page.locator(s)
 async function download(button){
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()])
  return readFileSync(await file.path())
 }
 await page.goto(new URL('?lab=ar&review=example',root).href,{timeout:90000})
 await q('#arExampleExit').click({timeout:60000})
 const pick=q('.arRunControls select')
 assert.equal(await pick.locator('option').count(),3)
 for(const [i,[caseId,t,prior]] of cases.entries()){
  await pick.selectOption(String(i))
  const name=caseId==='hiddenqueue'?'queue':'person'
  const panel=q('.arMatrix details').filter({hasText:'Centre blocked by van'}).first()
  await panel.locator('summary').click()
  assert.match(await panel.innerText(),new RegExp(prior+' ms in previous 2 s'))
  assert.match(await q('.arTotals').innerText(),/1 \/ 1 recalled with forward exposure/i)
  assert.equal(await q('canvas[data-frame=scene]').getAttribute('data-road-view'),'3d')
  await q('[data-layer=detection]').click()
  assert.equal(await q('.arTriptych ul').nth(1).locator('li').count(),2)
  await q('canvas[data-frame=scene]').screenshot({path:dir+caseId+'-road.png'})
  await q('canvas[data-frame=detection]').screenshot({path:dir+caseId+'-detection.png'})
  await q('[data-denominator=exposure]').click()
  assert.deepEqual(await q('.arRecallRow b').allTextContents(),['1 / 1','—'])
  const raw=await download(q('[data-cue-export]'))
  const {data,errors:parseErrors}=Papa.parse(raw.toString(),{skipEmptyLines:true,header:true})
  assert.deepEqual(parseErrors,[])
  const row=data.find(r=>r.item===name)
  assert.deepEqual([row.denominator,row.included,row.exposure_eligible,row.exposure_reason,row.prior_exposure_ms],
   ['exposure','no','no','Centre blocked by van',String(prior)])
  const wb=await download(page.getByRole('button',{name:'Workbench study',exact:true}))
  const {study}=await readTables(new File([wb],'exposure.json'))
  const saved=study.ar.probeEvidence.find(r=>r.item===name)
  assert.deepEqual([saved.frame_s,saved.exposure_eligible,saved.world_n,saved.exposed_n,saved.exposure_reason],[t,'no',2,1,row.exposure_reason])
  assert.equal(study.ar.experiment,null,'No invented timing or allocation in saved legacy records')
  assert.ok(study.sources.every(s=>s.provenance!=='RECORDED'))
  assert.equal(await page.evaluate(id=>localStorage.getItem('driverscope.ar.pilot.2.'+id),runs[i].id),JSON.stringify(runs[i]))
  await q('.arRecall').scrollIntoViewIfNeeded()
  await page.screenshot({path:dir+caseId+'-results.png'})
 }
 for(const [width,height] of [[320,690],[390,844],[844,390],[1024,768],[1440,940]]){
  await page.setViewportSize({width,height})
  await q('.arRecall').scrollIntoViewIfNeeded()
  const clipped=await q('#arResults').evaluate(root=>[root,...root.querySelectorAll('.arMatrix,.arStats,.arRecall,.arRecall button,.arStop')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(e=>e.id||e.className))
  assert.deepEqual(clipped,[],width+'px results overflow')
  await page.screenshot({path:dir+'forward-'+width+'.png'})
 }
 assert.deepEqual(errors,[])
 console.log('PASS 3 occluded legacy records, 3D freeze reconstruction, denominator selection, CSV and Workbench import, unchanged browser store, 320–1440 px')
}finally{await browser.close()}
