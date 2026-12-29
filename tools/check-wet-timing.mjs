import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {fitClock,timingOrder,prepareSource} from '../wet-time.js'
import {timingExample,timingComparison,validateTiming,timingRows} from '../wet-timing.js'
import {blankStudy,example} from '../wet-example.js'
import {writeJSON,writeExcel,readTables} from '../wet-io.js'
import {csv} from '../wet-report.js'
import {makePack} from '../wet-pack.js'

const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-8,x+' ≈ '+y)
const event=(anchors=timingExample().source.anchors,changes={})=>{
 const x=timingExample()
 x.source.anchors=anchors
 Object.assign(x.event,changes)
 return timingComparison(x)
}
const sample=timingExample(),original=structuredClone(sample)
const snapshot=timingComparison(sample),[offset,affine]=snapshot.results
assert.deepEqual(original,sample)
near(offset.corrected,90.018);near(affine.corrected,90)
near(offset.deltaMs,8);near(affine.deltaMs,-10)
near(offset.lowerMs,-4);near(offset.upperMs,20)
near(affine.lowerMs,-22);near(affine.upperMs,2)
assert.deepEqual(snapshot.results.map(r=>r.status),['ambiguous','ambiguous'])
assert.deepEqual(snapshot.results.map(r=>r.nominal),['after','before'])
near(affine.driftPpm,-199.96000799837876)
assert.equal(affine.fitRmsMs,null)
near(offset.checkResidualMs,12);near(affine.checkResidualMs,0)
assert.deepEqual(event(sample.source.anchors.toReversed()).results,snapshot.results)
assert.deepEqual(event(undefined,{sourceUncertaintyMs:2,referenceUncertaintyMs:1}).results.map(r=>r.status),['after','before'])
assert.equal(event(undefined,{local:200}).span,'outside')
console.log('PASS fictional 90.268 vs 90.010 · +8 and −10 ms, ±12 ms intervals both ambiguous, check +12 and 0 ms')
assert.deepEqual(event([]).results.map(r=>[r.status,r.corrected,r.checkResidualMs]),[['unestablished',null,null],['unestablished',null,null]])
assert.deepEqual(event([sample.source.anchors[0]]).results.map(r=>r.status),['ambiguous','unestablished'])
assert.equal(event(undefined,{sourceUncertaintyMs:null}).results[0].status,'unknown')
assert.deepEqual(timingOrder(null,0,0,0),{status:'unestablished',deltaMs:null,lowerMs:null,upperMs:null})
assert.deepEqual(timingOrder(0.25,0),{status:'unknown',deltaMs:250,lowerMs:null,upperMs:null})
assert.equal(timingOrder(0,0,0,0).status,'simultaneous')
assert.equal(timingOrder(0,0,1,1).status,'ambiguous')
assert.equal(timingOrder(90.018,90.010,2,6).status,'ambiguous')
assert.equal(timingOrder(90,90.010,4,6).status,'ambiguous')
assert.equal(timingOrder(1,1.01,4,5.99).status,'before')
assert.equal(timingOrder(1.01,1,5.99,4).status,'after')
for(const x of [-1,NaN,'0',Infinity])assert.throws(()=>timingOrder(1,1,x,0),/nonnegative/)
assert.throws(()=>event([{local:0,study:1},{local:1,study:0}]),/increase/)
assert.throws(()=>timingComparison({...sample,check:sample.source.anchors[1]}),/separate/)
assert.throws(()=>timingComparison({...sample,check:{local:2,study:null}}),/both/)
const perturbed=event([...sample.source.anchors,{local:30.256,study:30.01}])
assert.ok(perturbed.results[1].fitRmsMs>0)
const measured=event(undefined,{row:5,raw:'90.268'})
assert.equal(measured.event.raw,'90.268')
assert.throws(()=>event(undefined,{row:5,raw:90268}),/raw timestamp/)
const manual=timingExample()
manual.source.timeUnit='ms'
manual.event.raw='90268';manual.event.row=572
assert.deepEqual(timingComparison(manual).results,snapshot.results)
console.log('PASS missing and single anchors, unknown and exact bounds, inclusive zero, extrapolation, invalid pairs, fit vs withheld residual, raw units')
const study=example()
assert.equal(validateTiming(undefined),undefined)
assert.equal(JSON.parse(writeJSON(blankStudy())).timing,undefined)
const eye=study.sources[1],before=structuredClone(eye),prepared=study.sources.map(prepareSource)
const fromStudy=timingComparison({source:eye,event:{...sample.event,row:181,raw:eye.rows[180][0],local:prepared[1].localTimes[180],reference:6,referenceId:'sample1',referenceLabel:study.annotations[0].label}})
near(fromStudy.results[0].deltaMs,0.6);near(fromStudy.results[1].deltaMs,0)
assert.deepEqual(eye,before)
assert.deepEqual(prepared[1].clock,fitClock(eye.anchors))
assert.equal(Object.hasOwn(fromStudy.source,'rows'),false)
const data={version:1,comparisons:[snapshot,fromStudy,event([])]}
study.timing=validateTiming(data)
const rows=timingRows(study.timing)
assert.equal(rows.length,7)
assert.ok(rows.every(r=>r.length===rows[0].length))
assert.equal(rows[1].at(-1),'ambiguous')
assert.equal(rows[6].at(-1),'unestablished')
assert.deepEqual(JSON.parse(writeJSON(study)).timing,data)
assert.deepEqual((await readTables(new File([await writeExcel(study)],'timing.xlsx'))).study.timing,data)
const zip=await JSZip.loadAsync(await makePack(study,prepared,null,'# test'))
assert.deepEqual(JSON.parse(await zip.file('timing.json').async('string')),data)
assert.equal(await zip.file('timing.csv').async('string'),csv(rows))
eye.anchors[0].local=-1
assert.equal(fromStudy.source.anchors[0].local,0.25)
assert.deepEqual(timingRows(data),rows)
const bad=structuredClone(study)
bad.timing.comparisons[0].results[0].status='after'
assert.throws(()=>writeJSON(bad),/differs/)
assert.throws(()=>validateTiming(null),/format/)
assert.throws(()=>validateTiming({version:1,comparisons:[null]}),/Incomplete/)
console.log('PASS legacy study, true 181st fictional sample, unchanged playback, snapshot history, JSON + Excel + pack CSV roundtrip, tampering rejected')

if(process.argv.includes('--browser')){
 const {studioBrowser}=await import('./studio.mjs')
 const browser=await studioBrowser()
 try{
   const page=await browser.newPage({viewport:{width:1366,height:840}})
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   page.on('dialog',d=>d.accept())
   page.setDefaultTimeout(7500)
   const download=async selector=>{
     const [d]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()])
     const chunks=[]
     for await(const part of await d.createReadStream())chunks.push(part)
     return Buffer.concat(chunks).toString('utf8')
   }
   const base=process.env.PREVIEW_URL||'http://127.0.0.1:5199/'
   await page.goto(new URL('workbench.html?example=1&step=sync&timing=1',base).href)
   await page.locator('.wt-root[open] [data-method="affine"]').waitFor()
   assert.match(await page.locator('#wt-result').innerText(),/nominal order reverses/)
   await page.goto(new URL('workbench.html',base).href)
   await page.locator('#sample').click()
   await page.locator('[data-step="sync"]').click()
   await page.locator('.wt-root>summary').click()
   const panel=page.locator('.wt-root')
   const result=panel.locator('#wt-result')
   assert.equal(await result.locator('[data-status="ambiguous"]').count(),2)
   assert.match(await result.innerText(),/\+8 ms/)
   assert.match(await result.innerText(),/-10 ms/)
   const sampleCSV=await download('#wt-csv')
   assert.equal(sampleCSV,csv(timingRows({version:1,comparisons:[snapshot]})))
   for(const width of [1366,390,320,844]){
     await page.setViewportSize({width,height:width===844?390:840})
     await page.evaluate(()=>document.fonts.ready)
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'overflow at '+width)
     if([1366,390].includes(width))await result.screenshot({path:'tools/.checks/workbench/timing-'+width+'.png'})
   }
   await page.setViewportSize({width:390,height:840})
   const field=name=>page.locator('.wt-root [name="'+name+'"]')
   await field('sourceBound').fill('')
   assert.equal(await result.locator('[data-status="unknown"]').count(),2)
   await field('sourceBound').fill('0')
   await field('referenceBound').fill('0')
   assert.equal(await result.locator('[data-status="after"]').count(),1)
   assert.equal(await result.locator('[data-status="before"]').count(),1)
   await page.locator('#wt-check summary').click()
   await field('checkLocal').fill('.250')
   assert.equal(await panel.locator('[type="submit"]').isDisabled(),true)
   await field('checkLocal').fill('60.262')
   await panel.locator('[type="submit"]').click()
   await page.locator('[data-timing-source="1"]').click()
   await field('row').fill('181')
   await field('annotation').selectOption('0')
   assert.match(await result.innerText(),/\+0.6 ms/)
   assert.equal(await result.locator('[data-status="unknown"]').count(),2)
   await panel.locator('[type="submit"]').click()
   const saved=JSON.parse(await download('#saveStudy'))
   assert.equal(saved.timing.comparisons.length,2)
   assert.equal(saved.timing.comparisons[1].event.row,181)
   assert.equal(saved.timing.comparisons[1].event.referenceId,'sample1')
   assert.equal(saved.timing.comparisons[1].event.raw,saved.sources[1].rows[180][0])
   assert.equal(await download('#wt-all'),csv(timingRows(saved.timing)))
   assert.deepEqual(errors,[])
   console.log('PASS browser example, actual sample + annotation, uncertainty, invalid check, saved study and CSV · 1366/390/320/844 px')
 }finally{await browser.close()}
}
