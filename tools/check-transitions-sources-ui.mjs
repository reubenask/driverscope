import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'

const root=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:880},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(15000)
 const q=s=>page.locator(s)
 const choose=k=>q('#ct-source-kind').selectOption(k)
 const seek=t=>q('#ct-time').fill(String(t))
 const status=()=>q('.ct-source .cts-status').textContent()
 const badge=()=>q('#ct-source-label').textContent()
 const numbers=()=>q('#ct-signals .ct-graph>b').allTextContents()
 const save=async selector=>{
  const [file]=await Promise.all([page.waitForEvent('download'),q(selector).click()])
  return JSON.parse(readFileSync(await file.path(),'utf8'))
 }
 const upload=file=>q('#ct-source-file').setInputFiles({
  name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
 const checkWidth=async()=>{
  const clipped=await page.evaluate(()=>[...document.querySelectorAll('.ct-source,.ct-source label,.ct-source .cts-operations,.ct-source .cts-fields,.ct-source details')]
   .filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>[e.className,e.clientWidth,e.scrollWidth]))
  assert.deepEqual(clipped,[])
 }
 await page.goto(new URL('index.html?transitions=commute',root).href,{timeout:70000})
 await q('#ct-road[data-cockpit=driver]').waitFor({timeout:70000})
 await seek(8)
 await q('#ct-charts').tap()
 assert.equal(await q('#ct-source-kind').inputValue(),'demo')
 const baseline=await numbers()
 assert.equal(baseline.length,4)
 assert.ok(!baseline.includes('—'))
 await choose('hypothetical')
 await q('[data-assumption=pupil]').fill('0.2')
 const changed=await numbers()
 assert.notEqual(changed[0],baseline[0])
 assert.deepEqual(changed.slice(1),baseline.slice(1))
 await q('[data-assumption=head]').fill('25')
 assert.notEqual((await numbers())[1],baseline[1])
 await page.setViewportSize({width:390,height:844})
 await checkWidth()
 await q('#ct-source-clear').tap()
 assert.deepEqual(await numbers(),baseline)

 await choose('recorded')
 assert.deepEqual(await numbers(),Array(4).fill('—'))
 await q('#ct-source-try').tap()
 assert.match(await badge(),/SIMULATED/)
 assert.deepEqual(await numbers(),baseline)
 await q('.ct-source details summary').tap()
 await checkWidth()
 const fixture=await save('#ct-source-example')
 assert.equal(fixture.provenance,'SIMULATED')
 await upload({...fixture,clock:'wrong clock'})
 await q('.ct-source .cts-error').waitFor()
 assert.equal(await q('#ct-source-save').isDisabled(),true)
 assert.deepEqual(await numbers(),Array(4).fill('—'))
 await upload(fixture)
 await q('#ct-source-save:enabled').waitFor()
 assert.match(await badge(),/SIMULATED/)
 const result=await save('#ct-source-save')
 assert.equal(result.source.provenance,'SIMULATED')
 assert.ok(result.samples.some(s=>s.t===8&&Number.isFinite(s.V)))
 assert.deepEqual(Object.keys(result.samples.at(-1)),['t','V','head','upper','lower','motionEnd'])
 await q('.ct-source details summary').tap()

 await page.setViewportSize({width:320,height:740})
 await seek(0)
 await choose('live')
 await checkWidth()
 await q('[data-stream=example]').tap()
 await seek(1.99)
 assert.match(await status(),/^1 one-second/)
 assert.deepEqual(await numbers(),Array(4).fill('—'))
 await seek(8)
 assert.match(await status(),/^8 one-second/)
 assert.deepEqual(await numbers(),baseline)
 await seek(0)
 assert.match(await status(),/Rewinding/)
 assert.equal(await q('#ct-source-stop').isDisabled(),true)

 // All events come from this page and the fictional download. No camera,
 // device, socket, additional origin or participant file is used.
 const send=detail=>page.evaluate(value=>window.dispatchEvent(new CustomEvent('driverscope:workload',{detail:value})),detail)
 const {rows,...header}=fixture
 await q('[data-stream=local]').tap()
 await send({type:'start',header})
 for(let i=0;i<2;i++){
  await seek(i+1)
  await send({type:'second',row:rows[i]})
 }
 assert.deepEqual((await numbers()).map(s=>s==='—'),Array(4).fill(false))
 assert.match(await badge(),/SIMULATED/)
 await q('#ct-source-stop').tap()
 const stopped=await status()
 await send({type:'second',row:rows[2]})
 assert.equal(await status(),stopped)
 await choose('demo')
 await seek(8)
 assert.deepEqual(await numbers(),baseline)
 assert.deepEqual(errors,[])
 console.log('PASS default, hypothetical input, local JSON, invalid clock, derived scores, stream cadence, adapter opt-in and stop, phone widths')
}finally{await browser.close()}
