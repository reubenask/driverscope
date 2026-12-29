import assert from 'node:assert/strict'
import {compare, comparisonRows, editCondition, summaryGroups} from '../wet-compare.js'
import {example, blankStudy} from '../wet-example.js'
import {prepareSource} from '../wet-time.js'

const check=(name,fn)=>{fn();console.log('PASS J05',name)}
const near=(actual,expected)=>assert(Number.isFinite(actual) && Math.abs(actual-expected)<1e-8)
const groupsFor=study=>compare(study,study.sources.map(prepareSource))
const values=(groups,key)=>groups.flatMap(g=>g.rows).find(r=>r.key===key).values
const counts=xs=>xs.map(v=>v.valid)

function summaryFixture() {
  const study=blankStudy('Fictional group summaries')
  const common={label:'Survey A',provenance:'SIMULATED',key:'tlx_mental',unit:'score',conditionId:''}
  study.aggregates=[
    {...common,id:'a',conditionLabel:'Day',value:0},
    {...common,id:'b',conditionLabel:'Night',value:42},
    {...common,id:'c',conditionLabel:'Day',value:20},
    {...common,id:'d',conditionLabel:'Night',value:null},
    {...common,id:'e',conditionLabel:'',key:'fixation_count',unit:'count',value:8}
  ]
  return study
}

check('assigned 2×2 authority, logged control channels and missing command data',()=>{
  const study=example()
  const groups=groupsFor(study)
  const lateral=values(groups,'lateral_authority')
  const longitudinal=values(groups,'longitudinal_authority')
  assert.deepEqual(lateral.map(v=>v.expected),['human','machine','human','machine'])
  assert.deepEqual(longitudinal.map(v=>v.expected),['human','human','machine','machine'])
  for (const axis of [lateral,longitudinal,values(groups,'mode')]) {
    assert.deepEqual(axis.map(v=>v.matched),[360,360,360,360])
    assert.deepEqual(axis.map(v=>v.valid),[360,360,360,360])
  }
  assert.deepEqual(counts(values(groups,'human_steer')),[360,0,360,0])
  assert.deepEqual(counts(values(groups,'machine_steer')),[0,360,0,360])
  assert.deepEqual(counts(values(groups,'applied_steer')),[360,360,360,360])
  assert.deepEqual(counts(values(groups,'human_brake')),[360,360,0,0])
  assert.deepEqual(counts(values(groups,'machine_throttle')),[0,0,360,360])
  assert.equal(values(groups,'machine_steer')[0].mean,null)
  assert.equal(groups.some(g=>g.domain==='Perceived'),false)
})

check('mismatched and unknown authority, override, contact and labels are independent',()=>{
  const study=example()
  const source=study.sources[0]
  const set=(i,key,v)=>{source.rows[i][source.headers.indexOf(key)]=v}
  set(0,'lateral_authority','machine')
  set(1,'lateral_authority','unknown')
  set(2,'lateral_authority','unrecognized')
  set(0,'override','active')
  set(2,'mode','unknown')
  set(3,'mode','unmapped')
  set(4,'mode','steering')
  source.channels.push({key:'left_hand',column:source.headers.length,unit:'state'})
  source.headers.push('left_hand')
  for (const row of source.rows) row.push('off')
  const groups=groupsFor(study), v=values(groups,'lateral_authority')[0]
  assert.deepEqual([v.matched,v.valid,v.total],[357,358,360])
  near(v.coverage,358/360)
  assert.equal(values(groups,'longitudinal_authority')[0].matched,360)
  assert.equal(values(groups,'override')[0].samples.get('active').n,1)
  assert.equal(values(groups,'left_hand')[0].samples.get('off').n,360)
  const mode=values(groups,'mode')[0]
  assert.deepEqual([mode.matched,mode.valid,mode.total],[357,358,360])
})

check('area overlaps, interrupted visits, distinct source fixation IDs and unavailable clock',()=>{
  const study=example(), eyes=study.sources[1]
  eyes.timeUnit='s'
  eyes.rateHz=2
  eyes.anchors=[{local:0,study:0}]
  eyes.rows=[
    [0,.5,.5,3,'Road','01',1],[.5,.51,.5,3,'Road','01',1],
    [1,.52,.5,3,'Road','02',1],[1.5,.53,.5,3,'Road','02',0],
    [2,.5,.5,3,'Road','03',1],[3,.5,.5,3,'Road','04',1],
    [3.5,.15,.4,3,'Mirror',null,1],[6,.2,.4,3,'Mirror','05',1]
  ]
  const groups=groupsFor(study)
  const aoi=values(groups,'aoi')[0]
  assert.deepEqual(aoi.samples.get('Road'),{n:5,visits:3,seconds:2.5})
  assert.deepEqual(aoi.samples.get('Mirror'),{n:1,visits:1,seconds:.5})
  near(aoi.coverage,.5)
  assert.equal(values(groups,'fixation_id')[0].distinct,4)
  assert.equal(values(groups,'fixation_id')[1].distinct,1)
  assert.equal(values(groups,'fixation_id')[2].distinct,null)
  study.conditions[0].start=.25
  const clipped=values(groupsFor(study),'aoi')[0].samples.get('Road')
  assert.deepEqual(clipped,{n:4,visits:3,seconds:2.25})
  eyes.rateHz=null
  const instant=values(groupsFor(study),'aoi')[0].samples.get('Road')
  assert.deepEqual(instant,{n:4,visits:null,seconds:null})
  eyes.anchors=[]
  const missing=values(groupsFor(study),'aoi')[0]
  assert.equal(missing.coverage,null)
  assert.equal(missing.valid,0)
})

check('six recorded TLX items remain separate, half-open windows and reproducible export',()=>{
  const study=example()
  const fields=['mental','physical','temporal','performance','effort','frustration'].map(k=>'tlx_'+k)
  study.design={withinSubject:true,order:'Sequence A'}
  study.sources.push({id:'responses',label:'Fictional ratings',provenance:'SIMULATED',headers:['time',...fields],
    channels:fields.map((key,i)=>({key,column:i+1,unit:'score'})),timeIndex:0,timeUnit:'s',rateHz:null,
    rows:[[0,1,2,3,4,5,null],[6,10,20,30,40,50,60],[24,0,0,0,0,0,0]],anchors:[{local:0,study:0}]})
  const prepared=study.sources.map(prepareSource)
  const groups=compare(study,prepared)
  assert.deepEqual(groups.find(g=>g.domain==='Perceived').rows.map(r=>r.key),fields)
  assert.deepEqual(values(groups,'tlx_frustration').map(v=>v.mean),[null,60,null,null])
  assert.deepEqual(values(groups,'tlx_mental').map(v=>v.mean),[1,10,null,null])
  assert.equal(values(groups,'tlx_effort')[1].coverage,null)
  const rows=comparisonRows(study,prepared)
  assert.deepEqual(rows,comparisonRows(study,prepared))
  assert.ok(rows.every(row=>row.length===rows[0].length && row.every(v=>v===null||['number','string','boolean'].includes(typeof v))))
  assert.deepEqual(rows.find(r=>r[10]==='tlx_mental').slice(0,16),[
    'Manual','c0',0,6,'manual',true,'Sequence A','responses','SIMULATED','Perceived','tlx_mental','score',1,1,null,1])
})

check('auditable create, edit, remove, invalid ranges and unknown assignment',()=>{
  const study=blankStudy()
  const draft={label:' Change ',mode:'unknown',start:1,end:3}
  for (const bad of [{start:-1},{end:1},{end:5},{mode:'other'},{label:' '}]) {
    assert.throws(()=>editCondition(study,{...draft,...bad},0,4))
  }
  editCondition(study,draft,0,4)
  assert.equal(study.conditions[0].label,'Change')
  const id=study.conditions[0].id
  editCondition(study,{...draft,id,mode:'pedal'},0,4)
  assert.equal(study.audit[0].after.mode,'unknown')
  assert.equal(study.audit[1].after.mode,'pedal')
  editCondition(study,{id},0,4,true)
  assert.equal(study.conditions.length,0)
  assert.equal(study.audit[2].after,null)
  assert.equal(study.audit[2].before.mode,'pedal')
  assert.throws(()=>editCondition(study,{id},0,4,true))
})

check('summary-only groups stay untimed, preserve repeated entries, zero and unknown',()=>{
  const study=summaryFixture()
  const {columns,metrics}=summaryGroups(study)
  assert.deepEqual(columns.map(c=>c.label),['Day','Night','Unassigned'])
  assert.equal(metrics.length,2)
  assert.deepEqual(metrics[0].cells.get(columns[0].column).map(m=>m.value),[0,20])
  assert.deepEqual(metrics[0].cells.get(columns[1].column).map(m=>m.value),[42,null])
  const rows=comparisonRows(study,[])
  assert.equal(rows.length,6)
  assert.deepEqual(rows.slice(1).map(r=>r.at(-1)),[0,42,20,null,8])
  assert(rows.slice(1).every(r=>r.length===rows[0].length && r[2]===null && r[3]===null && r[9]==='Summary' &&
    r[12]===null && r[13]===null && r[15]===null))
})

check('explicit links take priority, broken IDs cannot borrow a matching condition name',()=>{
  const study=summaryFixture()
  study.conditions=[{id:'one',label:'Day',mode:'manual',start:0,end:2}]
  study.aggregates[0].conditionId='one'
  study.aggregates[2].conditionId='unmatched'
  study.aggregates.push({...study.aggregates[0],id:'f',conditionId:'',conditionLabel:'Day'})
  const groups=summaryGroups(study)
  assert.deepEqual(groups.columns.map(c=>c.kind),['Condition','Study label','Missing condition','No condition','Study label'])
  const rows=comparisonRows(study,[]).filter(r=>r[9]==='Summary')
  assert.deepEqual(rows[0].slice(0,5),['Day','one',null,null,'manual'])
  assert.deepEqual(rows[2].slice(0,5),[null,'unmatched',null,null,null])
  assert.deepEqual(rows.at(-1).slice(0,5),['Day',null,null,null,null])
})

if (process.argv.includes('--browser')) {
  const {chromium}=await import('playwright')
  const browser=await chromium.launch()
  try {
    for (const viewport of [{width:1376,height:970},{width:375,height:812}]) {
      const page=await browser.newPage({viewport})
      page.setDefaultTimeout(5000)
      const errors=[]
      page.on('pageerror',e=>errors.push(String(e)))
      await page.goto(new URL('../workbench.html',import.meta.url).href)
      await page.locator('#sample').click()
      await page.locator('[data-step="compare"]').click()
      for (const domain of ['Authority','Visual','Physical','Perceived']) {
        await page.locator('[data-domain="'+domain+'"]').click()
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
        if (domain!=='Perceived') {
          assert(await page.locator('.wc-results table').count())
          if (process.argv.includes('--inspect') && domain===(viewport.width>700?'Authority':'Visual')) {
            await page.evaluate(()=>window.scrollTo(0,0))
            console.log((await page.screenshot()).toString('base64'))
          }
        } else assert.match(await page.locator('.wc-results').innerText(),/No NASA-TLX/)
      }
      await page.locator('[data-domain="Authority"]').click()
      await page.locator('[data-edit="2"]').click()
      await page.locator('.wc-editor [name="mode"]').selectOption('combined')
      await page.locator('.wc-editor .primary').click()
      assert.match(await page.locator('[data-edit="2"]').innerText(),/Combined/)
      assert.equal(await page.locator('.wc-diff').count(),2)
      await page.locator('[data-add]').click()
      await page.locator('.wc-editor [name="label"]').fill('Interval')
      await page.locator('.wc-editor .primary').click()
      assert.equal(await page.locator('.wc-card').count(),5)
      await page.locator('[aria-label="Edit Interval"]').click()
      await page.locator('[data-remove]').click()
      await page.locator('[data-remove]').click()
      assert.equal(await page.locator('.wc-card').count(),4)
      await page.locator('.wc-root summary').click()
      await page.locator('.wc-design [name="within"]').selectOption('yes')
      await page.locator('.wc-design [name="order"]').fill('Order B')
      await page.locator('.wc-design button').click()
      assert.equal(await page.locator('.wc-design [name="within"]').inputValue(),'yes')
      assert.equal(await page.locator('.wc-design [name="order"]').inputValue(),'Order B')
      assert.deepEqual(errors,[])
      await page.close()
      const summary=await browser.newPage({viewport})
      summary.setDefaultTimeout(5000)
      summary.on('pageerror',e=>errors.push(String(e)))
      await summary.goto(new URL('../workbench.html',import.meta.url).href)
      await summary.locator('[data-step="sources"]').click()
      const upload=summary.waitForEvent('filechooser')
      await summary.locator('[data-kind="summary"]').click()
      await (await upload).setFiles({name:'fictional.csv',mimeType:'text/csv',buffer:Buffer.from(
        'Metric,Value,Unit,Condition\ntlx_mental,0,score,Day\ntlx_mental,42,score,Night\nfixations,,count,Day\nfixations,8,count,Night\n')})
      await summary.locator('#provenance').selectOption('SIMULATED')
      await summary.locator('form button.primary').click()
      const results=summary.locator('.wc-results')
      assert.deepEqual(await results.locator('td b').allTextContents(),['0','42','Unknown','8'])
      assert.equal(await summary.locator('.wc-card').count(),0)
      assert(await summary.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      assert.deepEqual(errors,[])
      await summary.close()
      console.log('PASS J05 comparison workflow at width',viewport.width)
    }
  } finally {await browser.close()}
}
