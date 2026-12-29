import assert from 'node:assert/strict'
import {compareScales,runSensitivity,validateSensitivity} from '../wet-sensitivity.js'
import {prepareSource} from '../wet-time.js'
import {blankStudy} from '../wet-example.js'
import {readTables,writeExcel,writeJSON} from '../wet-io.js'
const near=(x,y)=>assert(finite(x)&&Math.abs(x-y)<1e-8,x+' vs '+y)
const finite=Number.isFinite
const check=(name,fn)=>{fn();console.log('PASS J14',name)}
const raw={id:'fixture',label:'Fictional',filename:'dryrun.csv',provenance:'SIMULATED',headers:['time','speed','mode','aoi','x','y'],
  rateHz:1,timeUnit:'s',timeIndex:0,anchors:[{local:0,study:0}],
  channels:[['speed','km/h'],['mode','label'],['aoi','label'],['gaze_x','normalized'],['gaze_y','normalized']]
    .map(([key,unit],k)=>({key,unit,column:k+1})),
  rows:[
    [0,1,'manual','Road',.2,.3],
    [1,3,'manual','Road',.1,.1],
    [2,6,'pedal','Mirror',.5,.4],
    [3,20,'pedal','Road',null,.2]
  ]}
const p=prepareSource(raw)
const recipe={sourceId:'fixture',key:'speed',start:0,end:4}
const scale={unit:'s',lower:-.2,upper:.8,multiplier:.5,independent:true,groups:[1,1,3,3].map(sd=>({sd,n:12}))}
const settings={eventTime:2,markerRow:2,baseline:{quality:.8},alternatives:{window:[1],offsetMs:[250],driftPpm:[100],quality:[.95]},scale}
const data=runSensitivity(p,recipe,settings)
check('complete specification set, 1 s and 2 s half-open results, frozen recipe',()=>{
  const [base,short]=data.results
  assert.equal(data.results.length,5)
  assert.equal(base.before.mean,2)
  assert.equal(base.after.mean,13)
  assert.equal(base.before.valid,2)
  assert.equal(base.after.valid,2)
  assert.equal(base.metric,11)
  assert.equal(short.before.valid,1)
  assert.equal(short.after.valid,1)
  assert.equal(short.metric,3)
  assert.deepEqual(runSensitivity(p,data.recipe,data.plan),data)
  assert.notEqual(recipe,data.recipe)
  assert.notEqual(settings.scale.groups,data.plan.scale.groups)
  assert.deepEqual(recipe,{sourceId:'fixture',key:'speed',start:0,end:4})
  assert.deepEqual(raw.rows.map(r=>r[0]),[0,1,2,3])
  assert.deepEqual(p.times,[0,1,2,3])
  assert.equal(runSensitivity(p,recipe,{...settings,factorial:true}).results.length,16)
})
check('known 250 ms alignment change reverses event ordering, drift pivots at source start',()=>{
  const result=runSensitivity(p,recipe,{...settings,eventTime:2.1})
  const [base,,late,drift]=result.results
  assert.equal(base.ordering,'Before')
  near(base.lagMs,-100)
  assert.equal(late.ordering,'After')
  near(late.lagMs,150)
  near(drift.lagMs,-99.8)
  near(data.results[2].before.coverage,.875)
  assert.equal(data.results[0].ordering,'Same time')
})
check('missing intervals, thresholds, unknown rates and group exclusions',()=>{
  const gap=prepareSource({...raw,rows:[raw.rows[0],raw.rows[2],raw.rows[3]]})
  const x=runSensitivity(gap,recipe,{...settings,markerRow:null,alternatives:{quality:[.5],window:[1]}})
  const [base,short,permissive]=x.results
  near(base.before.coverage,.5)
  assert.equal(base.supported,false)
  assert.equal(base.ordering,'Unknown')
  assert.equal(short.before.valid,0)
  assert.equal(short.before.mean,null)
  assert.equal(short.metric,null)
  assert.equal(short.decision,'Unavailable')
  assert.equal(permissive.supported,true)
  assert.equal(permissive.metric,base.metric)
  const instant=runSensitivity(prepareSource({...raw,rateHz:null}),recipe,settings)
  assert.equal(instant.results[0].before.coverage,null)
  assert.equal(instant.results[0].supported,false)
  const manual=runSensitivity(p,{...recipe,groupBy:'mode',filterValue:'manual'},settings)
  assert.equal(manual.results[0].after.valid,0)
  assert.equal(manual.results[0].metric,null)
})
check('logged versus rectangular AOI, half-open edges, missing gaze and unit mismatch',()=>{
  const test={eventTime:2,target:'Road',alternatives:{rule:['rectangle']},
    rectangle:{unit:'normalized',left:.1,right:.5,top:.1,bottom:.5}}
  const [logged,box]=runSensitivity(p,{...recipe,key:'aoi'},test).results
  assert.equal(logged.metric,-50)
  assert.equal(box.before.mean,100)
  assert.equal(box.after.valid,1)
  assert.equal(box.metric,-100)
  assert.equal(box.supported,false)
  assert.throws(()=>runSensitivity(p,{...recipe,key:'aoi'},{...test,rectangle:{...test.rectangle,unit:'px'}}))
})
check('fixed A−B interval, changing C/D alters only the pooled reference margin',()=>{
  const [pair,pool]=compareScales(scale)
  assert.deepEqual([pair.lower,pair.upper],[pool.lower,pool.upper])
  near(pair.margin,.5)
  near(pool.margin,.5*Math.sqrt(5))
  assert.equal(pair.inside,false)
  assert.equal(pool.inside,true)
  const changed=compareScales({...scale,groups:scale.groups.map(g=>({...g,sd:1}))})
  assert.deepEqual(changed[0],pair)
  assert.equal(changed[1].inside,false)
  const unequal=compareScales({...scale,groups:[2,4,8,2].map((n,i)=>({n,sd:i+1}))})
  near(unequal[0].scale,Math.sqrt(13/4))
  near(unequal[1].scale,Math.sqrt(92/12))
  assert.equal(compareScales({...scale,upper:.5})[0].inside,false)
  assert.throws(()=>compareScales({...scale,independent:false}))
})
check('invalid inputs, incomplete output and excessive variant plans rejected',()=>{
  validateSensitivity(undefined)
  assert.throws(()=>validateSensitivity({...data,results:data.results.slice(1)}))
  for(const bad of [{eventTime:0},{markerRow:10},{alternatives:{quality:[1.2]}},{alternatives:{window:[0]}},
    {alternatives:{window:Array.from({length:65},(_,i)=>i+1)}}]) {
    assert.throws(()=>runSensitivity(p,recipe,{...settings,...bad}))
  }
})
const study={...blankStudy(),sources:[raw],sensitivity:data}
assert.deepEqual(JSON.parse(writeJSON(study)).sensitivity,data)
const bytes=await writeExcel(study)
const restored=await readTables(new File([bytes],'sensitivity.xlsx'))
assert.deepEqual(restored.study.sensitivity,data)
console.log('PASS J14 immutable recipe and full results survive JSON and Excel')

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
      const field=k=>locate('.ws-root [name="'+k+'"]')
      const run=()=>locate('.ws-root .primary').click()
      const save=async key=>{
        const ready=page.waitForEvent('download')
        await locate(key).click()
        const chunks=[]
        for await(const chunk of await (await ready).createReadStream())chunks.push(chunk)
        return JSON.parse(Buffer.concat(chunks).toString('utf8'))
      }
      await page.goto(new URL('../workbench.html',import.meta.url).href)
      await locate('#sample').click()
      await locate('[data-step="analyze"]').click()
      await locate('#aKey').selectOption('speed')
      await locate('.ws-root > summary').click()
      await field('time').fill('2.1')
      await field('marker').fill('120')
      await run()
      assert.equal(await locate('.ws-output tbody tr').count(),5)
      const initial=await save('[data-test-json]')
      near(initial.results[0].lagMs,-100)
      near(initial.results[2].lagMs,150)
      await field('cross').check()
      await run()
      assert.equal(await locate('.ws-output tbody tr').count(),16)
      await field('cross').uncheck()
      await locate('.ws-root form summary').last().click()
      await field('scale').check()
      for(const [k,v] of Object.entries({lower:-.2,upper:.8,unit:'s',multiplier:.5,An:12,Bn:12,Cn:12,Dn:12,Asd:1,Bsd:1,Csd:3,Dsd:3})) {
        await field(k).fill(String(v))
      }
      await field('independent').check()
      await run()
      assert.equal(await locate('.ws-output .ws-scale').count(),2)
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      if(process.argv.includes('--inspect')) {
        await locate('.ws-output').evaluate(el=>el.scrollIntoView())
        console.log((await page.screenshot()).toString('base64'))
      }
      await locate('[data-save-test]').click()
      await locate('#aSource').selectOption('1')
      await locate('#aKey').selectOption('aoi')
      await locate('.ws-root > summary').click()
      await locate('.ws-root form summary').first().click()
      await field('area').check()
      for(const [k,v] of Object.entries({left:.2,right:.8,top:.1,bottom:.6}))await field(k).fill(String(v))
      await run()
      assert.equal(await locate('.ws-output tbody tr').count(),6)
      const rect=await save('[data-test-json]')
      assert.equal(rect.results.at(-1).variant.rule,'rectangle')
      await locate('[data-step="export"]').click()
      const study=await save('#json')
      validateSensitivity(study.sensitivity)
      assert.deepEqual(study.sensitivity.scales,compareScales(scale))
      assert.equal(study.sensitivity.recipe.key,'speed')
      assert.deepEqual(errors,[])
      await page.close()
      console.log('PASS J14 sensitivity UI, save, export and AOI at width',viewport.width)
    }
  } finally {await browser.close()}
}
