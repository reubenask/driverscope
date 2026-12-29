import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import JSZip from 'jszip'
import {blankStudy} from '../wet-example.js'
import {fullExample} from '../wet-replay-fixtures.js'
import {prepareSource} from '../wet-time.js'
import {readTables,writeJSON,writeExcel} from '../wet-io.js'
import {makePack} from '../wet-pack.js'
import {runMeasurement,validateMeasurement,verifyMeasurement} from '../wet-measurement.js'

const check=(title,fn)=>test('J17 · '+title,fn)
const fixture=(extra={})=>{
  const study=blankStudy('Fictional bench','SYNTHETIC')
  study.sources=[{id:'instrument',label:'Fictional meter',provenance:'SIMULATED',headers:['time','speed','area','ok'],
    timeIndex:0,timeUnit:'ms',rateHz:1,anchors:[{local:5,study:0}],
    channels:[{column:1,key:'speed',unit:'km/h',validityIndex:3},{column:2,key:'aoi',unit:'label'}],
    rows:[[5000,0,'Road',1],[6000,10,'not recorded',1],[7000,20,'Mirror',1],[8000,30,'Road',1]],...extra}]
  return study
}
const base={sourceId:'instrument',key:'speed',rule:10}
const measure=(options={},study=fixture())=>runMeasurement(study,{...base,...options})
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')

check('identical results for a zero perturbation, frozen rows, stable hashes and repeated JSON',async()=>{
  const study=fixture(),prior=structuredClone(study),source=study.sources[0]
  source.rows.forEach(Object.freeze)
  Object.freeze(source.rows)
  const result=await measure({},study)
  assert.equal(result.sourceSha256,sha(source))
  assert.equal(result.studySha256,sha({schema:study.schema,name:study.name,code:study.code,sources:[sha(source)]}))
  assert.equal(JSON.stringify(result),JSON.stringify(await measure({},study)))
  assert.deepEqual(result.baseline,result.simulated)
  assert.deepEqual(result.baseline,{rows:4,invalid:0,hidden:0,dropped:0,valid:4,coverage:1,mean:15,matches:3,
    first:{rowIndex:1,localSeconds:6,studyTime:1,observedTime:1}})
  assert.deepEqual(study,prior)
})

check('visibility and systematic loss use original capture ordinals and half-open bounds without double counting',async()=>{
  const {baseline,simulated}=await measure({every:2,hideStart:1,hideEnd:2})
  assert.equal(baseline.valid,4)
  assert.deepEqual(simulated,{rows:4,valid:2,invalid:0,hidden:1,dropped:1,coverage:.5,mean:10,matches:1,
    first:{rowIndex:2,localSeconds:7,studyTime:2,observedTime:2}})
  const cropped=await measure({start:1,end:3,every:2})
  assert.equal(cropped.baseline.valid,2)
  assert.equal(cropped.simulated.valid,1)
  assert.equal(cropped.simulated.mean,20)
  const threshold=await measure({copyRule:30})
  assert.equal(threshold.simulated.matches,1)
  assert.equal(threshold.simulated.first.observedTime,3)
  assert.equal(threshold.simulated.coverage,1)
})

check('positive 250 ms shift, masks before delay, earlier shift, clipped support and fixed endpoints',async()=>{
  const {simulated}=await measure({shiftMs:250})
  assert.equal(simulated.first.observedTime,1.25)
  assert.equal(simulated.first.studyTime,1)
  assert.equal(simulated.coverage,3.75/4)
  const delayed=await measure({shiftMs:250,hideStart:1,hideEnd:1.125})
  assert.equal(delayed.simulated.coverage,2.75/4)
  assert.equal(delayed.simulated.first.observedTime,2.25)
  const early=await measure({shiftMs:-250})
  assert.equal(early.simulated.coverage,3.75/4)
  assert.equal(early.simulated.valid,3)
  assert.equal(early.simulated.first.observedTime,.75)
  const out=await measure({shiftMs:4000})
  assert.equal(out.simulated.rows,0)
  assert.equal(out.simulated.mean,null)
  assert.equal(out.simulated.matches,null)
  const slice=await measure({start:1.25,end:1.75})
  assert.equal(slice.baseline.valid,0)
  assert.equal(slice.baseline.mean,null)
  assert.equal(slice.baseline.coverage,1)
})

check('all missing, unavailable labels, actual zero, no observed match and unknown-rate coverage stay distinct',async()=>{
  const missing=(await measure({every:1})).simulated
  assert.deepEqual([missing.valid,missing.coverage,missing.mean,missing.matches,missing.first],[0,0,null,null,null])
  const zero=(await measure({end:1})).simulated
  assert.deepEqual([zero.valid,zero.mean,zero.matches,zero.first],[1,0,0,null])
  const {baseline,simulated}=await measure({key:'aoi',rule:'Mirror',hideStart:2,hideEnd:3})
  assert.deepEqual([baseline.mean,baseline.matches,baseline.valid,baseline.coverage],[null,1,3,.75])
  assert.deepEqual([simulated.matches,simulated.valid,simulated.coverage],[0,2,.5])
  const irregular=await measure({},fixture({rateHz:null}))
  assert.equal(irregular.simulated.valid,4)
  assert.equal(irregular.simulated.coverage,null)
})

check('nonmonotonic, duplicate, flagged and missing times retain raw-row trace and gaps',async()=>{
  const rows=[[7000,20,'A',1],[null,88,'A',1],[5000,10,'A',1],[6000,40,'B',1],[6000,55,'B',1],[9000,70,'B',0]]
  const {baseline,source}=await measure({},fixture({rows}))
  assert.equal(source.missingTimes,1)
  assert.equal(baseline.first.rowIndex,2)
  assert.equal(baseline.valid,2)
  assert.equal(baseline.mean,15)
  assert.equal(baseline.invalid,3)
  assert.equal(baseline.coverage,.4)
})

check('unavailable inputs and malformed recipes or saved outputs rejected, altered studies never reverified',async()=>{
  for(const options of [{every:-1},{every:1.5},{shiftMs:Infinity},{hideStart:1},{hideStart:2,hideEnd:1},
    {start:-1},{end:5},{start:2,end:2},{rule:'10'},{copyRule:NaN},{sourceId:'other'},{key:'unknown'}])
    await assert.rejects(measure(options))
  await assert.rejects(measure({},fixture({anchors:[]})),/Align/)
  const study=fixture()
  study.measurement=await measure({every:2},study)
  validateMeasurement(undefined)
  for(const patch of [{schema:'bad'},{scope:'new'},{sourceSha256:'bad'},{simulated:{...study.measurement.simulated,valid:4}},
    {baseline:{...study.measurement.baseline,coverage:-1}}])assert.throws(()=>validateMeasurement({...study.measurement,...patch}))
  for(const change of [s=>s.code='changed',s=>s.sources[0].rows[3][2]='new',s=>s.sources[0].anchors[0].local=4,
    s=>s.sources[0].rateHz=50,s=>s.sources[0].anchors=[],s=>s.measurement.simulated.mean=99,s=>s.sources=[]]) {
    const edited=structuredClone(study)
    change(edited)
    assert.equal(await verifyMeasurement(edited),false)
  }
  assert.equal(await verifyMeasurement(study),true)
})

check('real study structure with synthetic eye gap, 72,000 rows and canonical unit conversion',async()=>{
  const study=fullExample(),prior=JSON.stringify(study)
  const gap=await runMeasurement(study,{sourceId:'eyes',key:'gaze_x',start:7.5,end:8,every:2,rule:.5})
  assert.equal(gap.baseline.valid,0)
  assert.equal(gap.simulated.matches,null)
  assert.equal(gap.simulated.mean,null)
  assert.equal(JSON.stringify(study),prior)
  const rows=Array.from({length:72000},(_,i)=>[i,10,null,1])
  const long=fixture({rateHz:60,rows,timeUnit:'frame',anchors:[{local:0,study:0}],channels:[{column:1,key:'speed',unit:'m/s'}]})
  const result=await measure({every:4,rule:36},long)
  assert.equal(result.source.unit,'km/h')
  assert.equal(result.simulated.valid,54000)
  assert.equal(result.simulated.mean,36)
  assert.equal(result.simulated.matches,54000)
  assert(Math.abs(result.simulated.coverage-.75)<1e-8)
})

check('saved JSON, Excel and Study Pack retain the same reproducible measurement exercise',async()=>{
  const study=fixture()
  study.measurement=await measure({every:2,shiftMs:250},study)
  const json=writeJSON(study)
  const xlsx=await writeExcel(study)
  for(const file of [new File([json],'fixture.json'),new File([xlsx],'fixture.xlsx')]) {
    const {study:reloaded}=await readTables(file)
    assert.deepEqual(reloaded.measurement,study.measurement)
    assert.equal(await verifyMeasurement(reloaded),true)
  }
  const pack=await JSZip.loadAsync(await makePack(study,study.sources.map(prepareSource),null,'# Fixture'))
  assert.deepEqual(JSON.parse(await pack.file('measurement.json').async('string')),study.measurement)
  for(const settings of [{anchors:[]},{rateHz:60}]) {
    const edited=structuredClone(study)
    Object.assign(edited.sources[0],settings)
    const historical=await JSZip.loadAsync(await makePack(edited,edited.sources.map(prepareSource),null,'# Fixture'))
    assert.match(await historical.file('README.txt').async('string'),/historical only/)
    assert.deepEqual(JSON.parse(await historical.file('measurement.json').async('string')),study.measurement)
  }
  assert.throws(()=>writeJSON({...study,measurement:{}}))
})

if(process.argv.includes('--browser'))check('desktop and mobile Analyze, saved-state reload, source changes and export',async()=>{
  const {studioBrowser}=await import('./studio.mjs')
  const browser=await studioBrowser()
  try {
    const url=new URL('workbench.html?example=full&step=analyze',process.env.PREVIEW_URL||'http://127.0.0.1:5199/')
    assert.equal(url.hostname,'127.0.0.1')
    for(const width of [1440,390,320]) {
      const page=await browser.newPage({viewport:{width,height:900}})
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      page.setDefaultTimeout(6500)
      const q=selector=>page.locator(selector)
      const wm=selector=>q('.wm-root '+selector)
      const download=async selector=>{
        const ready=page.waitForEvent('download')
        await q(selector).click()
        const chunks=[]
        for await(const chunk of await (await ready).createReadStream())chunks.push(chunk)
        return JSON.parse(Buffer.concat(chunks).toString('utf8'))
      }
      await page.goto(url.href+'&measurement=1')
      assert.equal(await q('.wm-root[open]').count(),1)
      await wm('[name=key]').selectOption('speed')
      await wm('[name=rule]').fill('46')
      await wm('[name=shiftMs]').fill('250')
      await wm('.primary').click()
      const record=await download('[data-wm-report]')
      assert.equal(record.simulated.valid,1069)
      assert.equal(record.baseline.valid,1440)
      if(width!==320)await wm('.wm-results').screenshot({path:'tools/.checks/workbench/measurement-'+width+'.png'})
      await wm('[data-wm-store]').click()
      const study=await download('#saveStudy')
      assert.deepEqual(study.measurement,record)
      assert.equal(await verifyMeasurement(study),true)
      await q('#files').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(study))})
      await q('.wr-root').waitFor()
      await q('[data-step=analyze]').click()
      await wm('> summary').click()
      await wm('[data-wm-restore]').waitFor()
      assert.equal(await wm('[name=shiftMs]').inputValue(),'250')
      assert.deepEqual(await download('[data-wm-archive]'),record)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await wm('[name=sourceId]').selectOption('eyes')
      await wm('[name=key]').selectOption('aoi')
      await wm('[name=rule]').fill('Road')
      await wm('.primary').click()
      await wm('[data-wm-report]').waitFor()
      assert.match(await wm('.wm-results').innerText(),/Road/)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.deepEqual(errors,[])
      await page.close()
    }
  }finally{await browser.close()}
})
