import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {prepareSource} from '../wet-time.js'
import {runSensitivity,validateSensitivity} from '../wet-sensitivity.js'
import {blankStudy} from '../wet-example.js'
import {writeJSON,readTables,writeExcel} from '../wet-io.js'
import {makePack} from '../wet-pack.js'

const rule=(op,threshold,upper)=>({kind:'numeric',unit:'%',op,threshold,...(upper===undefined?{}:{upper})})
const source={
  id:'fixture',label:'Generated samples',provenance:'SIMULATED',headers:['time','speed','score','mode','aoi','x','y'],
  rateHz:1,timeUnit:'s',timeIndex:0,anchors:[{local:0,study:0}],
  channels:[
    {key:'speed',column:1,unit:'km/h',validityIndex:2,qualityRule:rule('>=',50)},
    {key:'mode',column:3,unit:'label'},{key:'aoi',column:4,unit:'label',validityIndex:2,qualityRule:rule('>=',50)},
    {key:'gaze_x',column:5,unit:'normalized'},{key:'gaze_y',column:6,unit:'normalized'}
  ],
  rows:[0,50,80,null,49,'50',90,'unknown'].map((q,i)=>[i,[0,10,20,99,30,40,60,80][i],q,
    i===5?'pedal':'manual',i===2?'Mirror':'Road',i===2?.8:.2,.2])
}
const recipe={sourceId:'fixture',key:'speed',start:0,end:8}
const settings={eventTime:4,baseline:{window:4,quality:.5},alternatives:{
  qualityRule:[rule('>',50),rule('<',50),rule('<=',50),rule('=',50),rule('between',49,80),rule('>=',0),rule('>',50)]}}
const original=structuredClone({source,recipe,settings})
const p=prepareSource(source),before=structuredClone(p.series[0].values)
const data=runSensitivity(p,recipe,settings)
const expected=[
  [2,2,15,50,35,true],[1,1,20,60,40,false],[1,1,0,30,30,false],
  [2,2,5,35,30,true],[1,1,10,40,30,false],[2,2,15,35,20,true]
]
assert.equal(data.results.length,7)
assert.deepEqual(data.results.slice(0,6).map(r=>[r.before.valid,r.after.valid,r.before.mean,r.after.mean,r.metric,r.supported]),expected)
const zero=data.results.at(-1)
assert.equal(zero.after.valid,3)
assert.equal(zero.before.coverage,.75)
assert.equal(zero.after.coverage,.75)
assert.ok(Math.abs(zero.metric-100/3)<1e-10)
assert.equal(data.results[0].qualityLabel,'score >= 50 %')
assert.equal(data.results[5].qualityLabel,'score [49, 80] inclusive %')
assert.equal(data.results[1].before.coverage,.25)
assert.deepEqual(data.source.screening.channel,source.channels[0])
assert.deepEqual(data.plan.baseline.qualityRule,rule('>=',50))
assert.deepEqual(data.results[5].variant.qualityRule,rule('between',49,80))
assert.deepEqual({source,recipe,settings},original)
assert.deepEqual(p.series[0].values,before)
assert.deepEqual(runSensitivity(p,data.recipe,data.plan),data)
console.log('PASS quality sensitivity · six operators, inclusive endpoints, explicit zero, unknown and missing, de-duplication, no input changes')

const masked=runSensitivity(p,{...recipe,groupBy:'mode',filterValue:'manual'},settings)
assert.equal(masked.results[0].after.valid,1)
assert.equal(masked.results[0].after.mean,60)
assert.equal(masked.results[4].metric,null)
const crossed=runSensitivity(p,recipe,{...settings,factorial:true,alternatives:{...settings.alternatives,quality:[.2]}})
assert.equal(crossed.results.length,14)
for(let i=0;i<crossed.results.length;i+=2){
  const [a,b]=crossed.results.slice(i,i+2)
  assert.deepEqual(a.before,b.before)
  assert.deepEqual(a.after,b.after)
  assert.equal(a.metric,b.metric)
  assert.equal(a.qualityLabel,b.qualityLabel)
  assert.equal(b.supported,true)
}
const area=runSensitivity(p,{...recipe,key:'aoi'},{...settings,target:'Road',factorial:true,
  rectangle:{unit:'normalized',left:0,right:.5,top:0,bottom:.5},
  alternatives:{rule:['rectangle'],qualityRule:[rule('>',50)]}})
assert.deepEqual(area.results.map(r=>[r.before.valid,r.after.valid,r.metric]),[[2,2,50],[2,2,50],[1,1,100],[1,1,100]])
const mps=structuredClone(source)
mps.channels[0].unit='m/s'
const converted=runSensitivity(prepareSource(mps),recipe,settings)
assert.equal(converted.unit,'km/h')
assert.equal(converted.results[1].metric,144)
assert.equal(converted.results[1].variant.qualityRule.unit,'%')
console.log('PASS quality sensitivity · crossed coverage is distinct from screening, independent group and coordinate validity, original quality unit')

const legacy=structuredClone(source)
delete legacy.channels[0].qualityRule
legacy.rows.forEach((row,i)=>row[2]=i%2===0)
const boolean=runSensitivity(prepareSource(legacy),recipe,{eventTime:4})
assert.equal(boolean.results[0].qualityLabel,'score · Boolean validity')
assert.equal(boolean.results[0].before.valid,1)
assert.throws(()=>runSensitivity(prepareSource(legacy),recipe,settings),/numeric quality/)
assert.throws(()=>runSensitivity(p,{...recipe,key:'mode'},{...settings,target:'manual'}),/numeric quality/)
const old=structuredClone(boolean)
delete old.source.screening
delete old.results[0].qualityLabel
validateSensitivity(old)
for(const q of [{...rule('>',50),unit:'fraction'},rule('between',50,10),rule('between',40),rule('=',1,25),rule('!',1),rule('>',null)]){
  assert.throws(()=>runSensitivity(p,recipe,{...settings,alternatives:{qualityRule:[q]}}))
}
assert.throws(()=>runSensitivity(p,recipe,{...settings,baseline:{qualityRule:rule('>',50)}}),/original/)
const bad=structuredClone(data)
bad.results[0].variant.qualityRule.threshold=90
assert.throws(()=>validateSensitivity(bad))
const tampered=structuredClone(data)
tampered.results[0].qualityLabel='score > 50 %'
assert.throws(()=>validateSensitivity(tampered))
const study={...blankStudy('Fictional quality comparison','Q-SYN'),sources:[source],sensitivity:data}
assert.deepEqual(JSON.parse(writeJSON(study)).sensitivity,data)
assert.deepEqual((await readTables(new File([await writeExcel(study)],'quality.xlsx'))).study.sensitivity,data)
const pack=await JSZip.loadAsync(await makePack(study,[p],null,'# test'))
assert.deepEqual(JSON.parse(await pack.file('sensitivity.json').async('string')),data)
console.log('PASS quality sensitivity · legacy flag, older snapshots, malformed rules, JSON, Excel and pack')

if(process.argv.includes('--browser')){
 const {studioBrowser}=await import('./studio.mjs')
 const browser=await studioBrowser()
 try{
  for(const width of [1366,375]){
   const page=await browser.newPage({viewport:{width,height:860}})
   const errors=[]
   page.on('pageerror',err=>errors.push(String(err)))
   page.on('dialog',d=>d.accept())
   page.setDefaultTimeout(7500)
   const download=async selector=>{
     const [d]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()])
     const chunks=[]
     for await(const part of await d.createReadStream())chunks.push(part)
     return JSON.parse(Buffer.concat(chunks).toString('utf8'))
   }
   await page.goto(new URL('workbench.html',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href)
   await page.locator('#files').setInputFiles({name:'quality.json',mimeType:'application/json',
     buffer:Buffer.from(writeJSON({...blankStudy('Local fictional quality test'),sources:[source]}))})
   await page.locator('.wr-root').waitFor()
   await page.locator('[data-step="analyze"]').click()
   await page.locator('#aKey').selectOption('speed')
   const panel=page.locator('.ws-root')
   await page.locator('.ws-root > summary').click()
   const field=k=>panel.locator('[name="'+k+'"]')
   const add=()=>panel.locator('[data-add-rule]').click()
   const run=()=>panel.locator('.primary').click()
   assert.equal(await panel.locator('[data-original-rule]').innerText(),'score >= 50 %')
   assert.equal(await field('threshold').count(),0)
   for(const name of ['windows','drifts','offsets','quality'])await field(name).fill('')
   await field('time').fill('4')
   await field('window').fill('4')
   await field('min').fill('50')
   await add()
   assert.equal(await field('threshold').inputValue(),'')
   await run()
   assert.match(await panel.locator('[role="alert"]').innerText(),/Enter a value/)
   await field('operator').selectOption('>')
   await field('threshold').fill('50')
   await add()
   await field('operator').last().selectOption('between')
   await field('threshold').last().fill('49')
   await field('limit').last().fill('80')
   await run()
   assert.equal(await panel.locator('tbody tr').count(),3)
   const report=await download('[data-test-json]')
   assert.deepEqual(report.results.map(r=>r.metric),[35,40,20])
   assert.deepEqual(report.results[2].variant.qualityRule,rule('between',49,80))
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
   if(process.argv.includes('--inspect'))console.log((await panel.screenshot()).toString('base64'))
   await panel.locator('[data-save-test]').click()
   const saved=await download('#saveStudy')
   assert.deepEqual(saved.sensitivity,report)
   assert.deepEqual(saved.sources[0],source)
   await panel.locator('.ws-rule button').first().click()
   assert.equal(await panel.locator('tbody tr').count(),0)
   await run()
   assert.equal(await panel.locator('tbody tr').count(),2)
   assert.deepEqual(errors,[])
   await page.close()
   console.log('PASS quality sensitivity · desktop/mobile workflow at '+width+' px')
  }
 }finally{await browser.close()}
}
