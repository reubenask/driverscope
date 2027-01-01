import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {signals} from '../transitions-session.js'
import {example} from '../transitions-sources-model.js'
import {body,groups} from '../wet-dwam-model.js'

// Only scripted dummy values, labelled as recorded to exercise the contract.
const base=signals(),file=example(base,5)
file.provenance='RECORDED'
for(const row of file.rows){
 row.allocation='Manual'
 for(const point of Object.values(row.conditions))Object.assign(point,{fixation:.4,pupilBins:3,pupil:.4,coverage:.8})
}
const browser=await studioBrowser()
try{
 const p=await browser.newPage({viewport:{width:1280,height:860}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const q=selector=>p.locator(selector)
 const mode=k=>q('#ct-source-kind').selectOption(k)
 const seek=s=>q('#ct-time').fill(String(s))
 const upload=async data=>{
  await q('#ct-source-file').setInputFiles({name:'offline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
  await q('#ct-source-save:enabled').waitFor()
 }
 const save=async()=>{
  const [download]=await Promise.all([p.waitForEvent('download'),q('#ct-source-save').click()])
  return JSON.parse(readFileSync(await download.path(),'utf8'))
 }
 const adjust=async(id,value)=>{
  await q('#ct-source-'+id).fill(String(value))
  await q('#ct-source-'+id).blur()
 }
 const send=detail=>p.evaluate(value=>window.dispatchEvent(new CustomEvent('driverscope:workload',{detail:value})),detail)
 const scores=()=>q('#ct-signals .ct-graph>b').allTextContents()
 await p.goto(new URL('index.html?transitions=commute',process.env.PREVIEW_URL||'http://127.0.0.1:5286/').href,{timeout:70000})
 await q('#ct-road[data-cockpit=driver]').waitFor({timeout:70000})
 await seek(2)
 await q('#ct-charts').click()
 await mode('recorded')
 await upload(file)
 assert.ok(!(await scores()).includes('—'))
 await adjust('coverage',81)
 assert.deepEqual((await scores()).map(s=>s==='—'),[true,false,false,false])
 assert.match(await q('#ct-source-audit').innerText(),/coverage/i)
 await adjust('coverage',80)
 await adjust('bins',4)
 assert.equal((await scores())[0],'—')
 const filtered=await save()
 assert.equal(filtered.source.quality.minPupilBins,4)
 assert.match(filtered.audit.find(s=>s.t===2).quality.reasons.V,/bins/)
 await adjust('bins',3)
 const single=structuredClone(file)
 for(const r of single.rows){
  r.observation=r.conditions.Manual
  delete r.conditions
 }
 delete single.scales
 await upload(single)
 assert.deepEqual(await scores(),Array(4).fill('—'))
 assert.match(await q('#ct-source-audit').innerText(),/four matched/i)
 assert.match(await q('#ct-source-current').innerText(),/0\.4/)
 assert.equal(await q('#ct-source-metric option[value="reference.V"]').count(),0)
 await q('#ct-source-file').setInputFiles({name:'wrong.json',mimeType:'application/json',buffer:Buffer.from('{}')})
 await q('.ct-source .cts-error').waitFor()
 assert.ok(await q('.cts-chart').isHidden())
 assert.equal(await q('#ct-source-current').textContent(),'')
 await upload(single)
 await q('#ct-source-metric').selectOption('upper.0')
 assert.match(await q('#ct-source-current').innerText(),/m\/s/)
 await p.setViewportSize({width:320,height:740})
 assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#ct-source,#ct-source label,.cts-fields,.cts-chart')]
  .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.id||e.className)),[])
 await seek(0)
 await mode('live')
 await q('[data-stream=local]').click()
 const {rows,...header}=single
 header.scales=file.scales
 header.reference={kind:'independent',provenance:'RECORDED',centers:{V:[.4,1,0,0],...Object.fromEntries(body.map(k=>[k,groups[k].map(()=>0)]))}}
 await send({type:'start',header})
 for(let t=1;t<=2;t++){
  await seek(t)
  await send({type:'second',row:rows[t-1]})
 }
 await q('#ct-source-metric').selectOption('reference.V')
 assert.match(await q('#ct-source-current').innerText(),/SD/)
 assert.deepEqual(await scores(),Array(4).fill('—'))
 const output=await save()
 assert.ok(Number.isFinite(output.audit.find(s=>s.t===2).reference.V))
 assert.equal(output.source.provenance,'LIVE')
 await seek(3)
 await send({type:'second',row:{...rows[2],allocation:'NOP'}})
 assert.match(await q('#ct-source-audit').innerText(),/allocation/i)
 await send({type:'end'})
 assert.deepEqual(errors,[])
 console.log('PASS · Quality thresholds, single file, live reference, conflicting allocation, de-identified export, phone')
}finally{await browser.close()}
