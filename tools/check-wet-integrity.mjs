import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {validateStudy,readTables} from '../wet-io.js'
import {blankStudy} from '../wet-example.js'
import {fullExample} from '../wet-replay-fixtures.js'
import {reconstruct} from '../wet-reconstruction.js'
import {prepareSource,snapshot} from '../wet-time.js'
import {storyScene} from '../wet-storyboard.js'

const source=(id,h,code)=>({id,label:id,provenance:'SIMULATED',headers:['time',h],timeIndex:0,timeUnit:'s',rateHz:1,anchors:[{local:0,study:0}],channels:[{column:1,key:'custom',unit:'label'}],rows:[[0,code],[1,code]]})
test('One participant, session and run across sources on import and restore, without inventing missing codes',async()=>{
 for(const [a,b,k] of [['Participant ID','subject_code','participant'],['session_id','sessionCode','session'],['trial_id','run_id','run']]){
  const study=blankStudy()
  study.sources=[source('one',a,'01'),source('two',b,'1')]
  const expected=new RegExp('Conflicting '+k)
  assert.throws(()=>validateStudy(study),expected)
  await assert.rejects(readTables(new File([JSON.stringify(study)],'conflict.json')),expected)
  study.sources[1]=source('two',b,null)
  assert.equal(validateStudy(study).sources[1].rows[0][1],null)
  study.sources[1]=source('two',b,'01')
  validateStudy(study)
  study.sources[1].rows[0][1]='02'
  assert.throws(()=>validateStudy(study),/Multiple values/)
 }
})
test('Eye data gap suppresses the synthetic gaze ray without hiding valid body observations',()=>{
 const p=prepareSource(fullExample().sources[2])
 const at=t=>reconstruct(p,snapshot(p,t))
 assert.ok(at(7.45).ray)
 assert.ok(!at(7.65).ray)
 assert.equal(at(7.65).bodyCount,22)
 assert.ok(at(8).ray)
})
test('Storyboard links use known weather only, never private level names',()=>{
 assert.equal(storyScene({levels:['Night','Rain','Private']}).query,'?weather=Night&amp;condition=Rain')
 assert.equal(storyScene({levels:['Private']}).query,'?lab=environment')
})
if(process.argv.includes('--browser'))test('CSV cross-person rejection, phone reset guard, direct planner preview and illustration links',async()=>{
 const root=new URL('workbench.html',process.env.PREVIEW_URL||'http://127.0.0.1:5199/')
 const dir='tools/.checks/workbench/'
 mkdirSync(dir,{recursive:true})
 const browser=await studioBrowser()
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(root.href)
  const click=s=>page.locator(s).click()
  const file=async id=>{
   await page.locator('#files').setInputFiles({name:id+'.csv',mimeType:'text/csv',buffer:Buffer.from('time_s,participant_id,session_id,speed_kph\n0,'+id+',S01,45\n1,'+id+',S01,50')})
   await page.locator('#align').selectOption('same')
   await click('.map .primary')
  }
  await file('P01');await page.locator('#alignNext').waitFor()
  await file('P02')
  await page.locator('.map .caution:visible').waitFor()
  assert.match(await page.locator('.map .caution:visible').innerText(),/Conflicting participant/)
  await click('#cancelMap')
  assert.equal(await page.locator('section.source').count(),1)
  await click('[data-step=study]')
  page.once('dialog',d=>d.dismiss())
  await click('.phoneNew')
  assert.equal(await page.locator('.phoneNew').isVisible(),true)
  page.once('dialog',d=>d.accept())
  await click('.phoneNew')
  assert.equal(await page.locator('#name').inputValue(),'')
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900})
   await page.goto(root.href+'?step=plan&explore=1')
   await click('.wp-scenes summary')
   assert.equal(await page.locator('.wp-scenes a').count(),6)
   await page.evaluate(()=>document.fonts.ready)
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await page.evaluate(()=>window.scrollTo(0,0))
   await page.screenshot({path:dir+'planner-'+width+'.png'})
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})
