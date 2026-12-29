import assert from 'node:assert/strict'
import {agreement,agreementExample,validateAgreement} from '../wet-agreement.js'
import {prepareSource} from '../wet-time.js'
import {blankStudy} from '../wet-example.js'
import {writeJSON,writeExcel,readTables} from '../wet-io.js'
const check=(name,fn)=>{fn();console.log('PASS J11',name)}
const near=(x,y)=>assert(Number.isFinite(x) && Math.abs(x-y)<1e-8,x+' vs '+y)
const {sources,conditions}=agreementExample()
const options={key:'speed',maxLagMs:25,tolerance:1,fixture:true}
const {report,pairs}=agreement(...sources,options,conditions)

check('known reference versus candidate, coverage, signed bias, absolute error and acceptance',()=>{
  const s=report.stats
  assert.deepEqual([s.valid,s.total,s.within],[38,40,28])
  near(s.coverage,.95)
  near(s.bias,30/38)
  near(s.mae,39/38)
  assert.deepEqual(report.strata.map(s=>s.valid),[18,20])
  assert.equal(new Set(pairs.map(v=>v.referenceRow)).size,38)
  assert.equal(new Set(pairs.map(v=>v.candidateRow)).size,38)
  for(const p of pairs)near(p.lagMs,20)
  const reverse=agreement(sources[1],sources[0],options).report.stats
  near(reverse.bias,-s.bias)
  near(reverse.mae,s.mae)
  assert.equal(agreement(...sources,{...options,maxLagMs:20}).pairs.length,38)
  const unavailable=agreement(...sources,{...options,maxLagMs:19}).report.stats
  assert.deepEqual([unavailable.coverage,unavailable.mae,unavailable.bias,unavailable.withinFraction],[0,null,null,null])
})

function sample(id,rows,opts={}) {
  return prepareSource({...sources[0].source,id,rows,...opts})
}
const r=sample('r',[[0,10],[1,11],[2,12]])
check('ambiguous ties, missing values, duplicates, time validity and no interpolation',()=>{
  const config={...options,maxLagMs:1000}
  const tied=agreement(r,sample('c',[[.5,50],[1.5,60]]),config)
  assert.equal(tied.pairs.length,0)
  const duplicate=agreement(r,sample('c',[[0,20],[0,30],[2,100]]),config)
  assert.deepEqual(duplicate.pairs.map(v=>v.referenceRow),[2])
  const missing=agreement(r,sample('c',[[0,10],[1,null],[1.1,13],[2,12]]),config)
  assert.deepEqual(missing.pairs.map(v=>v.referenceRow),[0,2])
  const empty=agreement(r,sample('c',[[10,1]]),options)
  assert.equal(empty.report.stats.valid,0)
  const absentTime=agreement(sample('r',[[null,1],[1,2]]),sample('c',[[1,2]]),options)
  assert.equal(absentTime.report.reference.missingTimes,1)
  assert.equal(absentTime.report.stats.total,1)
})

check('strata require both captures, aligned clocks and canonical units',()=>{
  const a=sample('r',[[0,36],[2,72]])
  const b=sample('c',[[10,10],[12.02,20]],{channels:[{column:1,key:'speed',unit:'m/s'}],anchors:[{local:10,study:0}]})
  const result=agreement(a,b,options,[{label:'Condition',start:0,end:2.01}])
  assert.equal(result.report.stats.valid,2)
  assert.equal(result.report.stats.mae,0)
  assert.equal(result.report.strata[0].valid,1)
  assert.equal(result.report.strata[0].total,2)
})

check('unknown clocks, unsupported provenance, unconfirmed pairing, wrong trial, code and unit rejected',()=>{
  for(const opts of [{anchors:[]},{trial:'Different'},{provenance:'UNKNOWN'},{provenance:'RECORDED'},
    {channels:[{key:'speed',column:1,unit:'mm'}]},{channels:[{key:'human_steer',column:1,unit:'deg'}]}]) {
    assert.throws(()=>agreement(r,sample('c',[[0,2]],opts),options))
  }
  assert.throws(()=>agreement(r,r,options))
  // Deliberately use fabricated metadata to test the confirmation gate.
  const a=sample('r',[[0,5]],{provenance:'RECORDED'})
  const b=sample('c',[[0,6]],{provenance:'RECORDED'})
  assert.throws(()=>agreement(a,b,{...options,fixture:false}))
  assert.equal(agreement(a,b,{...options,fixture:false,confirmed:true}).pairs.length,1)
  validateAgreement(undefined)
  assert.throws(()=>validateAgreement({...report,stats:{...report.stats,valid:44}}))
})

const study={...blankStudy(),agreement:report}
assert.deepEqual(JSON.parse(writeJSON(study)).agreement,report)
const restored=await readTables(new File([await writeExcel(study)],'agreement.xlsx'))
assert.deepEqual(restored.study.agreement,report)
console.log('PASS J11 sensor report JSON and Excel round trip')

if(process.argv.includes('--browser')) {
  const {chromium}=await import('playwright')
  const browser=await chromium.launch()
  try {
    for(const viewport of [{width:1376,height:970},{width:375,height:812}]) {
      const page=await browser.newPage({viewport})
      page.setDefaultTimeout(5000)
      const errors=[]
      page.on('pageerror',err=>errors.push(String(err)))
      const locate=s=>page.locator(s)
      const save=async key=>{
        const ready=page.waitForEvent('download')
        await locate(key).click()
        const chunks=[]
        for await(const chunk of await (await ready).createReadStream())chunks.push(chunk)
        return Buffer.concat(chunks).toString('utf8')
      }
      await page.goto(new URL('../workbench.html',import.meta.url).href)
      await locate('#sample').click()
      await locate('[data-step="analyze"]').click()
      await locate('.wg-root > summary').click()
      await locate('.wg-root [data-pair]').click()
      await locate('.wg-root .primary').click()
      assert.equal(await locate('.wg-output tbody tr').count(),3)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.argv.includes('--inspect')) {
        await locate('.wg-output').evaluate(el=>el.scrollIntoView())
        console.log((await page.screenshot()).toString('base64'))
      }
      const result=JSON.parse(await save('[data-report]'))
      assert.deepEqual(result,report)
      const csv=await save('[data-pairs]')
      assert.equal(csv.trim().split(/\r?\n/).length,39)
      await locate('[data-store]').click()
      await locate('.wg-root [name=reference]').selectOption('1')
      await locate('.wg-root [name=candidate]').selectOption('0')
      await locate('.wg-root .primary').click()
      const reversed=JSON.parse(await save('[data-report]'))
      assert.equal(reversed.stats.valid,38)
      near(reversed.stats.bias,-report.stats.bias)
      await locate('.wg-root [name=lag]').fill('0')
      await locate('.wg-root .primary').click()
      assert.match(await locate('.wg-output').innerText(),/No valid timestamp pairs/)
      await locate('[data-step="export"]').click()
      const current=JSON.parse(await save('#json'))
      assert.deepEqual(current.agreement,report)
      assert.equal(current.sources.some(s=>s.id.startsWith('synthetic-')),false)
      assert.deepEqual(errors,[])
      await page.close()
      console.log('PASS J11 sensor comparison UI at width',viewport.width)
    }
  } finally {await browser.close()}
}
