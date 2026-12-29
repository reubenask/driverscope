import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkPreset,preset} from '../wet-dictionary.js'
import {qualitySummary} from '../wet-quality.js'
import {readTables} from '../wet-io.js'

const csv=['time_s,speed_m_s,confidence,valid',
 '0,10,0,1','1,20,0.5,0','2,30,1,valid','3,40,1.1,bad','4,50,,yes','5,60,?,no'].join('\n')
const [headers,...rows]=csv.split('\n').map(line=>line.split(','))
const rule={kind:'numeric',unit:'unitless',op:'between',threshold:0.5,upper:1}
const signal={column:1,key:'speed',unit:'m/s',type:'auto',validityIndex:2,qualityRule:rule}
const source={headers,rows,timeIndex:0,timeUnit:'s',rateHz:1,channels:[signal],spatial:{calibrated:true}}
const restore=p=>checkPreset(JSON.parse(JSON.stringify(p)),headers)

test('synthetic CSV, inclusive endpoints, original speed units, missing quality and legacy Boolean screening',async()=>{
 const {tables}=await readTables(new File([csv],'mock.csv'))
 assert.deepEqual(tables[0].rows,[headers,...rows])
 const p=restore(preset(source))
 assert.equal(p.spatial.calibrated,false)
 assert.ok(!('rows' in p))
 assert.deepEqual(p.channels,[signal])
 const s=qualitySummary(source,p.channels[0])
 assert.deepEqual([s.rawCount,s.rawMean,s.validCount,s.validMean,s.invalid,s.missing,s.unknown],[6,35,2,25,2,1,1])
 const {qualityRule,...old}=signal
 old.validityIndex=3
 const legacy=restore(preset({...source,channels:[old]}))
 assert.equal(Object.hasOwn(legacy.channels[0],'qualityRule'),false)
 const bool=qualitySummary({...source,channels:[old]},old)
 assert.deepEqual([bool.validCount,bool.validMean],[3,30])
})
test('presets keep explicit zero limits, reject blanks, malformed ranges and self or clock quality columns',()=>{
 const roundtrip=changes=>restore(preset({...source,channels:[{...signal,...changes}]}))
 for(const op of ['>','>=','<','<=','=']){
  const qualityRule={kind:'numeric',unit:'points',threshold:0,op}
  assert.deepEqual(roundtrip({qualityRule}).channels[0].qualityRule,qualityRule)
 }
 for(const change of [{unit:'  '},{unit:'unknown'},{op:''},{threshold:null},{threshold:''},{upper:undefined},{upper:0.49}])
  assert.throws(()=>roundtrip({qualityRule:{...rule,...change}}))
 for(const validityIndex of [0,1,null,7])assert.throws(()=>roundtrip({validityIndex}))
})

if(process.argv.includes('--browser'))test('live mapping wizard, invalid settings, preset export and reuse on desktop and phones',async()=>{
 const {studioBrowser}=await import('./studio.mjs')
 const browser=await studioBrowser()
 const url=new URL('workbench.html?step=sources',process.env.PREVIEW_URL||'http://127.0.0.1:5199/')
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:820}})
   page.setDefaultTimeout(7500)
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   page.on('dialog',d=>d.accept())
   const loc=selector=>page.locator(selector),click=selector=>loc(selector).click()
   const download=async selector=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(selector)])
    const stream=await file.createReadStream()
    stream.setEncoding('utf8')
    let data=''
    for await(const part of stream)data+=part
    return JSON.parse(data)
   }
   const upload=async()=>{
    const [dialog]=await Promise.all([page.waitForEvent('filechooser'),click('[data-kind=vehicle]')])
    await dialog.setFiles({name:'mock.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
    await loc('#provenance').selectOption('SIMULATED')
   }
   const reuse=async data=>loc('#reuse').setInputFiles({name:'mapping.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
   const checkSize=async()=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout overflow '+width)
    assert.ok(await loc('.map .table-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'mapping overflow '+width)
    assert.ok(await loc('.qm-controls').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'controls overflow '+width)
   }
   const fail=async pattern=>{
    await click('.map .primary')
    assert.equal(await loc('.map').isVisible(),true)
    assert.match(await loc('.map [role=alert]').innerText(),pattern)
   }
   await page.goto(url.href)
   await upload()
   await loc('[aria-label="Use column 3"]').uncheck()
   const validity=loc('[data-column="1"] select').first()
   await validity.selectOption('3')
   assert.equal(await loc('.qm-kind').inputValue(),'flag')
   assert.match(await loc('.qm-preview').textContent(),/3 · mean 30 m\/s/)
   await validity.selectOption('2')
   assert.match(await loc('.qm-preview').textContent(),/numbers other than 0 and 1/)
   await loc('.qm-kind').selectOption('numeric')
   for(const selector of ['.qm-unit','.qm-op','.qm-threshold'])assert.equal(await loc(selector).inputValue(),'')
   await fail(/quality unit/i)
   await loc('.qm-unit').fill('unitless')
   await fail(/compared/i)
   await loc('.qm-op').selectOption('>=')
   await fail(/threshold/i)
   await loc('.qm-threshold').fill('0')
   assert.match(await loc('.qm-preview').textContent(),/4 · mean 25 m\/s/)
   await loc('.qm-threshold').fill('0.5')
   assert.match(await loc('.qm-preview').textContent(),/3 · mean 30 m\/s/)
   await loc('.qm-op').selectOption('between')
   await fail(/upper limit/i)
   await loc('.qm-upper').fill('0.1')
   await fail(/upper limit/i)
   await loc('.qm-upper').fill('1')
   const text=await loc('.qm-preview').textContent()
   assert.match(text,/6 · mean 35 m\/s/)
   assert.match(text,/2 · mean 25 m\/s/)
   assert.match(text,/Invalid 2 · Missing 1 · Unknown 1/)
   await checkSize()
   await loc('#stamp').selectOption('2')
   await fail(/separate/i)
   await loc('#stamp').selectOption('0')
   await loc('#align').selectOption('same')
   await click('.map .primary')
   const p=await download('.preset')
   assert.deepEqual(p.channels,[signal])
   assert.deepEqual((await download('#saveStudy')).sources[0].rows,rows)
   await upload()
   await reuse({...p,channels:[{...signal,validityIndex:1}]})
   await loc('.map [role=alert]').waitFor({state:'visible'})
   assert.match(await loc('.map [role=alert]').innerText(),/separate/i)
   await reuse(p)
   await loc('.qm-upper').waitFor({state:'visible'})
   assert.equal(await loc('#align').inputValue(),'unknown')
   assert.equal(await loc('.qm-kind').inputValue(),'numeric')
   assert.equal(await loc('.qm-unit').inputValue(),'unitless')
   assert.equal(await loc('.qm-op').inputValue(),'between')
   assert.equal(await loc('.qm-threshold').inputValue(),'0.5')
   assert.equal(await loc('.qm-upper').inputValue(),'1')
   assert.equal(await loc('.qm-preview').textContent(),text)
   await checkSize()
   await validity.selectOption('1')
   await loc('.qm-kind').selectOption('numeric')
   await fail(/separate/i)
   await validity.selectOption('3')
   assert.equal(await loc('.qm-kind').inputValue(),'flag')
   await click('.map .primary')
   await loc('.preset').nth(1).waitFor()
   const legacy=await download('#saveStudy')
   const c=legacy.sources[1].channels[0]
   assert.equal(c.validityIndex,3)
   assert.equal(Object.hasOwn(c,'qualityRule'),false)
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})
