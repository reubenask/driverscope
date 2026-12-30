import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import Papa from 'papaparse'
import {studioBrowser} from './studio.mjs'
import {fresh} from '../ar-drive.js'
import {makeRecipe} from '../ar-recipe.js'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const url=new URL('?lab=ar&review=example',root).href
const dir='tools/.checks/ar-recall/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const q=s=>page.locator(s),shot=name=>page.screenshot({path:dir+name+'.png'})
 const active=async selector=>assert.ok(await q(selector).evaluate(e=>document.activeElement===e),selector+' focused')
 const stored=()=>page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('driverscope.ar.pilot.')))
 const selected=async attr=>q('.arReplay ['+attr+'][aria-pressed=true]').getAttribute(attr)
 const glyphs=()=>q('.arReportMap [data-report-kind]').evaluateAll(nodes=>nodes.map(n=>n.dataset.reportKind))
 const list=i=>q('.arTriptych ul').nth(i).locator('li:not(.arReplayEmpty)').allTextContents()
 const sameFrames=()=>q('.arTriptych canvas').evaluateAll(([a,b])=>a.toDataURL()===b.toDataURL())
 async function open(){
  await page.goto(url,{timeout:90000})
  await q('#arExampleReview .arRecall').waitFor({timeout:80000})
  await page.evaluate(()=>document.fonts.ready)
  assert.match(await q('.arFiction').innerText(),/synthetic|fictional/i)
  assert.match(await q('.arReplayIndex').innerText(),/Example/)
  assert.match(await q('.arRecall p').first().innerText(),/Simulated reports/)
  assert.equal(await q('.arRunControls,.arAllControls').count(),0)
  assert.equal(await selected('data-paused-at'),'26')
  assert.equal(await selected('data-layer'),'display')
 }
 async function csv(button){
  const [file]=await Promise.all([page.waitForEvent('download'),button.click()])
  const parsed=Papa.parse(readFileSync(await file.path(),'utf8'),{header:true,skipEmptyLines:true})
  assert.deepEqual(parsed.errors,[])
  assert.ok(parsed.data.length)
  return parsed.data
 }
 await open()
 assert.deepEqual(await stored(),[])
 assert.deepEqual(await q('[data-paused-at]').evaluateAll(bs=>bs.map(b=>+b.dataset.pausedAt)),[9,26,39,54])
 assert.deepEqual(await glyphs(),['bike'])
 assert.match(await q('.arReportMap').getAttribute('aria-label'),/cyclist.*right/i)
 assert.equal((await list(0)).length,2)
 assert.equal((await list(1)).length,2)
 assert.equal((await list(2)).length,1)
 assert.match((await list(1)).join(' '),/cyclist.*marker/i)
 assert.match((await list(1)).join(' '),/motorbike.*withheld/i)
 assert.match(await q('.arReplay [role=status]').innerText(),/motorbike/i)
 assert.equal(await sameFrames(),false,'26 s display includes the cue')
 await q('[data-layer=detection]').press('Enter')
 assert.equal(await selected('data-layer'),'detection')
 assert.equal((await list(1)).filter(row=>/detected/i.test(row)).length,2)
 assert.equal(await sameFrames(),true,'26 s both actors detected')
 await shot('detected-26')
 await q('[data-paused-at="39"]').press('Space')
 assert.equal(await selected('data-paused-at'),'39')
 assert.equal(await selected('data-layer'),'detection')
 assert.match(await q('canvas[data-frame=detection]').getAttribute('aria-label'),/39/)
 assert.match((await list(1)).join(' '),/(person|pedestrian).*missed/i)
 assert.deepEqual(await glyphs(),['person'])
 assert.equal(await sameFrames(),false,'39 s missed person absent in detector view')
 await shot('missed-39')
 await q('[data-layer=display]').click()
 assert.match((await list(1)).join(' '),/no cue/i)
 await q('[data-paused-at="54"]').click()
 assert.deepEqual(await list(0),[])
 assert.match((await list(1)).join(' '),/ambulance.*false alarm/i)
 assert.deepEqual(await glyphs(),['siren'])
 assert.match(await q('.arReplay [role=status]').innerText(),/absent/i)
 await shot('false-alarm-54')
 await q('[data-evidence]').press('Enter')
 assert.ok(await q('.arStop').nth(3).evaluate(n=>n===document.activeElement))
 await q('[aria-label="Replay pause 1"]').press('Enter')
 await active('[data-paused-at="9"]')
 assert.deepEqual(await glyphs(),['car'])
 await q('[data-paused-at="26"]').click()
 for(const layer of ['scene','display'])assert.match(await q('canvas[data-frame='+layer+']').getAttribute('aria-label'),/26/)

 // Fractions use present road users, not all detections or all reports.
 for(const [scope,counts,items] of [['all',['2/2','1/2'],['lead','cyclist','motorbike','person']],['mixed',['1/1','0/1'],['cyclist','motorbike']]]){
  if(scope==='mixed')await q('[data-scope=mixed]').press('Space')
  assert.equal(await q('[data-scope='+scope+']').getAttribute('aria-pressed'),'true')
  assert.deepEqual((await q('.arRecallRow b').allTextContents()).map(t=>t.replace(/\s/g,'')),counts)
  if(scope==='mixed')assert.match(await q('.arRecall p').first().innerText(),/26 s/)
  const rows=await csv(q('[data-cue-export]'))
  assert.equal(rows.length,5)
  assert.ok(rows.every(r=>r.selection===scope&&r.world_source==='SIMULATED'&&r.answer_source==='SIMULATED'))
  assert.deepEqual(rows.filter(r=>r.included==='yes').map(r=>r.item),items)
  assert.equal(rows.find(r=>r.item==='ambulance').exclusion,'false_detection')
  assert.equal(rows.find(r=>r.item==='motorbike').reported,'no')
 }
 await q('[data-scope=all]').click()
 assert.equal(await selected('data-paused-at'),'26')
 for(const [width,height] of [[320,690],[390,844],[844,390],[1024,768],[1440,940]]){
  await page.setViewportSize({width,height})
  await q('#labBody').evaluate(el=>el.scrollTop=0)
  if(width===390){
   await q('[data-evidence]').click()
   await q('[aria-label="Replay pause 2"]').click()
   await q('#labBody').evaluate(el=>el.scrollTop=0)
  }
  const close=await q('#labClose').boundingBox()
  assert.ok(close.y>=0 && close.y+close.height<=height,'Close control stays in view at '+width)
  await shot('replay-'+width)
  const clipped=await q('#labStudio').evaluate(d=>[d,...d.querySelectorAll('.labBar,#labBody,#arLab,#arResults,#arExampleReview,.arFiction,.arReplay,.arTriptych,.arTriptych section,.arFrameHead,.arReplay li,.arRecall,.arRecallRow,.arRecallStats,#arResults button')]
   .filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.id||e.className||e.innerText,e.scrollWidth,e.clientWidth]))
  assert.deepEqual(clipped,[],width+' px: '+JSON.stringify(clipped))
  const frames=await q('.arTriptych canvas,.arReportMap').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
  assert.equal(frames.length,3)
  for(const [i,f] of frames.entries()){
   assert.ok(f.width>100&&f.left>=0&&f.right<=width+1,'frame '+i+' fits '+width)
   if(i)assert.ok(width>740?f.left>=frames[i-1].right:f.top>=frames[i-1].bottom,'frame order at '+width)
  }
  if(width<=390){
   await q('.arReportMap').evaluate(el=>el.scrollIntoView({block:'center'}))
   await shot('report-'+width)
  }
  await q('.arRecall').evaluate(el=>el.scrollIntoView({block:'center'}))
  await shot('recall-'+width)
 }
 await q('#arExampleExit').press('Enter')
 await active('#arOpenExample')
 assert.ok(await q('#arResults .arEmpty').isVisible())
 assert.equal(await q('#arResults [data-cue-export]').count(),0)
 await q('#arOpenExample').press('Space')
 await active('#arExampleExit')
 assert.equal(await selected('data-paused-at'),'26')
 assert.deepEqual(await stored(),[])

 // Add one fictional saved run to this disposable browser's empty store.
 // It has no report at 26 s and a scheduled pause with no response at 39 s.
 const fixture={id:'fixture',participant:'TEST',session:'S01',condition:'LAB',local:true,finished:false,
  started:'2026-01-01T00:00:00.000Z',shownTime:30,elapsed:30,phase:'drive',reason:'stopped',
  recipe:makeRecipe(fresh(),[26,39]),stops:[{t:26,shownTime:26,said:[],missed:'Unsure'}]}
 const entry=['driverscope.ar.pilot.2.fixture',JSON.stringify(fixture)]
 await page.evaluate(([key,data])=>localStorage.setItem(key,data),entry)
 await open()
 await q('#arExampleExit').click()
 assert.equal(await q('.arRunControls option').count(),1)
 assert.ok(await q('[data-paused-at="39"]').isDisabled())
 assert.deepEqual(await glyphs(),[])
 assert.match(await q('.arReportMap').getAttribute('aria-label'),/no objects reported/i)
 await q('#arOpenExample').click()
 assert.deepEqual(await glyphs(),['bike'])
 await q('#arExampleExit').click()
 for(const button of [q('[data-cue-export]'),q('.arAllControls').getByRole('button',{name:'Save all as CSV'})]){
  const rows=await csv(button)
  assert.equal(rows.length,2)
  assert.ok(rows.every(r=>r.run_id==='fixture'&&r.participant==='TEST'&&r.answer_source==='Browser response'&&r.frame_s==='26'))
 }
 assert.deepEqual(await stored(),[entry])
 // Missing direction must remain unknown across displays and both exports.
 // A corrupt frame time must not bring down other recoverable studies.
 const unknown={...fixture,id:'unknown',started:'2026-01-02T00:00:00.000Z',stops:[
  {t:26,shownTime:26,said:[{kind:'bike',x:null,noticed:'Unsure'}],missed:'Unsure'}
 ]}
 const invalid={...fixture,id:'invalid',stops:[{t:26,shownTime:62,said:[]}]}
 await page.evaluate(runs=>{
  for(const run of runs)localStorage.setItem('driverscope.ar.pilot.2.'+run.id,JSON.stringify(run))
 },[unknown,invalid])
 await open()
 await q('#arExampleExit').click()
 const picker=q('.arRunControls select')
 assert.equal(await q('.arRunControls option').count(),2)
 assert.equal(await picker.inputValue(),'1')
 assert.match(await q('.arReportMap').getAttribute('aria-label'),/location unknown/i)
 assert.match(await q('.arMatrix').innerText(),/direction unknown/i)
 for(const button of [q('[data-cue-export]'),q('.arAllControls').getByRole('button',{name:'Save all as CSV'})]){
  const rows=await csv(button),target=rows.find(r=>r.run_id==='unknown'&&r.item==='cyclist')
  assert.deepEqual([target.kind_match,target.zone_match,target.reported_place],['yes','',''])
 }
 await picker.selectOption('0')
 await q('#arOpenExample').click()
 await q('#arExampleExit').click()
 assert.equal(await picker.inputValue(),'0','Returning to a study preserves its selected run')
 console.log('PASS unavailable direction, malformed saved frame isolation and run selection')
 assert.deepEqual(errors,[])
 console.log('PASS AR pause replay, evidence navigation, recall denominators, keyboard, 5 layouts, example isolation and CSV provenance')
}finally{await browser.close()}
