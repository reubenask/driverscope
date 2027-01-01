// Run against a local build. The synthetic exercise must work with all external requests blocked.
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import Papa from 'papaparse'
import {studioBrowser} from './studio.mjs'

const url=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:5278/')
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'Use a local DriverScope preview')
const errors=[]
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',acceptDownloads:true})
 page.on('pageerror',err=>errors.push(err.message))
 await page.route('**/*',route=>{
  const target=new URL(route.request().url())
  if(target.origin===url.origin||['blob:','data:'].includes(target.protocol))return route.continue()
  errors.push('External request to '+target.origin)
  return route.abort()
 })
 const $=s=>page.locator(s),dw=s=>$('#dw-layer').locator(s)
 const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 async function layout(){
  await frames()
  const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#dw-layer,.dw-shell,#dw-content,.dw-top,.dw-player')]
   .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1)
   .map(el=>[el.id||el.className||el.tagName,el.clientWidth,el.scrollWidth]))
  assert.deepEqual(overflow,[],'Overflow at '+page.viewportSize().width+' px: '+JSON.stringify(overflow))
 }
 async function checkCanvas(live){
  await frames()
  const actual=await page.evaluate(()=>({
   original:window.homeCanvas===document.querySelector('#webgl')&&window.homeViewer===document.querySelector('#viewer'),
   inside:!!document.querySelector('#dw-driver > #webgl + #viewer'),
   home:!!document.querySelector('main > #webgl + #viewer'),
   visible:window.homeCanvas.clientWidth>0&&window.homeCanvas.clientHeight>0,
   count:document.querySelectorAll('#webgl').length
  }))
  assert.deepEqual(actual,{original:true,inside:live,home:!live,visible:true,count:1})
 }
 const home=()=>page.evaluate(()=>['#supportButton','#viewButton','#viewer','#play'].map(id=>document.querySelector(id).getAttribute('aria-label')))
 async function enter(narrow=false){
  if(narrow)await $('#toolsButton').click()
  await $('#dw-open').click()
  await $('#dw-layer[open] #dw-driver').waitFor()
  await checkCanvas(true)
  assert.match(await dw('.dw-top').innerText(),/simulated/i)
  assert.match(await dw('.dw-code').innerText(),/D01/)
  await layout()
 }
 async function seek(t){
  await dw('#dw-scrub').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input',{bubbles:true}))},t)
  assert.equal(await dw('#dw-clock').innerText(),'00:'+String(Math.floor(t)).padStart(2,'0'))
  assert.equal(+await dw('#dw-scrub').inputValue(),t)
 }
 async function press(key,value){
  const button=dw('[data-'+key+'="'+value+'"]')
  await button.click()
  assert.equal(await button.getAttribute('aria-pressed'),'true',key+'='+value)
 }
 const lane=k=>dw('[data-lane="'+k+'"] output').innerText()
 async function download(mode,recipe,gap){
  const [file]=await Promise.all([page.waitForEvent('download'),dw('#dw-export').click()])
  assert.match(file.suggestedFilename(),/simulated-D01-.*-38s\.csv$/)
  const {data,errors}=Papa.parse(await readFile(await file.path(),'utf8'),{header:true,skipEmptyLines:true})
  assert.deepEqual(errors,[])
  assert.equal(data.length,38)
  data.forEach((r,i)=>{
   assert.deepEqual([r.source,r.driver,r.condition,+r.end_s,r.weights,r.gap_test],['SIMULATED','D01',mode,i+1,recipe,gap])
   assert(!Object.values(r).some(v=>/NaN|Infinity|undefined/.test(v)))
  })
  assert.equal(data[0].visual_proxy,'')
  assert.equal(data[0].head_proxy,'')
  return data
 }
 url.search=new URLSearchParams({view:'hands',mode:'Pedal Support',time:'5'})
 await page.goto(url.href)
 await $('body[data-ready]').waitFor({timeout:60000})
 assert.equal(await $('body').getAttribute('data-ready'),'yes','3D preview must initialize')
 await page.evaluate(()=>{window.homeCanvas=document.querySelector('#webgl');window.homeViewer=document.querySelector('#viewer')})
 const prior=await home()
 await enter()
 assert.equal(+await dw('#dw-scrub').inputValue(),5)
 assert.equal(await dw('[data-mode=ACC]').getAttribute('aria-pressed'),'true')
 await seek(1)
 assert.match(await lane('V'),/Ready in 1 s/)
 await seek(2)
 assert.equal(await dw('.dw-graph svg[role=img]').count(),4)
 await dw('#dw-speed').selectOption('2')
 await dw('#dw-play').click()
 await page.waitForFunction(()=>+document.querySelector('#dw-scrub').value>=3)
 await dw('#dw-play').click()
 const paused=await dw('#dw-scrub').inputValue()
 await frames()
 assert.equal(await dw('#dw-scrub').inputValue(),paused)
 assert.equal(await dw('#dw-play').getAttribute('aria-label'),'Play drive')
 await seek(12)
 const shots=[]
 for(const view of ['orbit','face','hands','feet']){
  await press('view',view)
  await frames()
  const shot=await dw('#webgl').screenshot()
  assert(!shots.some(s=>s.equals(shot)),'No visible camera change for '+view)
  shots.push(shot)
 }
 for(const [mode,steer,pedals] of [['Manual','Driver','Driver'],['ACC','Driver','System'],['LKA','System','Driver'],['NOP','System','System']]){
  await press('mode',mode)
  assert.equal(await dw('#dw-steer b').innerText(),steer)
  assert.equal(await dw('#dw-pedals b').innerText(),pedals)
  assert.equal(+await dw('#dw-scrub').inputValue(),12)
 }
 await press('plot','signal')
 for(const [k,unit] of Object.entries({V:'%',head:'°/s',upper:'m/s',lower:'m/s'}))assert((await lane(k)).includes(unit))
 await press('pair','upper')
 assert.equal(await dw('#dw-overlay select').inputValue(),'upper')
 await dw('#dw-overlay select').selectOption('lower')
 assert.match(await dw('#dw-overlay output').innerText(),/^r = [−+]?\d\.\d\d$/)
 assert.equal(await dw('.dw-shared path[fill=none]').count(),2)
 await press('plot','score')
 await dw('.dw-note summary').click()
 for(const gap of ['eye','body','all']){
  await dw('#dw-gap').selectOption(gap)
  assert.equal(+await dw('#dw-scrub').inputValue(),16)
  assert.equal((await dw('#dw-look').innerText())==='Tracking unavailable',gap!=='body')
  assert.equal((await lane('V')).includes('No eye signal'),gap!=='body')
  assert.equal((await lane('upper')).includes('No motion signal'),gap!=='eye')
 }
 const offline=await download('NOP','equal','all')
 for(const r of offline.slice(14,18))for(const k of ['visual_proxy','head_proxy','fixation_ratio','right_hand_m_s'])assert.equal(r[k],'')
 assert.equal(offline[18].head_proxy,'')
 assert(offline[19].head_proxy&&offline[19].visual_proxy)
 await seek(23)
 for(const path of await dw('.dw-graph path[fill=none]').all())assert.equal((await path.getAttribute('d')).split('M').length,3,'Gap must split the plotted line')
 await dw('#dw-gap').selectOption('none')
 await dw('#dw-window').selectOption('10')
 const equal=await lane('V')
 await press('page','model')
 await layout()
 const visual=dw('input[data-group=V]')
 assert(await visual.first().isDisabled())
 await press('recipe','custom')
 for(const input of await visual.all())await input.fill('0')
 assert(await dw('#dw-apply').isDisabled())
 assert.match(await dw('#dw-error').innerText(),/positive weight/i)
 await visual.first().fill('1')
 await dw('#dw-apply').click()
 await checkCanvas(true)
 assert.notEqual(await lane('V'),equal)
 assert.equal(+await dw('#dw-scrub').inputValue(),23)
 await press('page','summary')
 await dw('.dw-note summary').click()
 assert.equal(await dw('.dw-note tbody tr').count(),38)
 assert.equal(await dw('.dw-fix').count(),5)
 assert.equal(await dw('.dw-mstat').count(),3)
 assert.match(await dw('.dw-report').innerText(),/19 two-second motion windows/)
 await layout()
 const rows=await download('NOP','custom','none')
 for(const r of rows.slice(1)){
  assert.equal(r.window_s,'10')
  assert.equal(r.sd_source,'simulated')
  assert.equal(+r.motion_end_s,Math.floor(+r.end_s/2)*2)
  assert.equal(r.V,r.visual_proxy)
  for(const k of ['head','upper','lower'])assert.equal(r['P_'+k],r[k+'_proxy'])
  assert.equal(r.signed_indicator_weights_V_head_upper_lower.split('/')[0],'1|0|0|0')
  assert(Math.abs(+r.visual_proxy-(+r.fixation_ratio- +r.fixation_ratio_driver_mean)/.12)<1e-9)
 }
 await press('page','live')
 await seek(31.5)
 await dw('#dw-close').click()
 await page.waitForFunction(()=>+document.querySelector('#time').value===31.5)
 await checkCanvas(false)
 assert.deepEqual(await home(),prior,'Closing should retain home controls and camera while sharing script time')
 for(const [width,height] of [[1024,768],[390,844]]){
  await page.setViewportSize({width,height})
  await frames()
  await enter(width<=1020)
  assert.equal(+await dw('#dw-scrub').inputValue(),31.5)
  await press('plot','overlay')
  await layout()
  await press('page','summary')
  await dw('.dw-note summary').click()
  await layout()
  await press('page','model')
  await layout()
  await page.keyboard.press('Escape')
  await $('#dw-layer').waitFor({state:'hidden'})
  await checkCanvas(false)
  assert.deepEqual(await home(),prior)
 }
 assert.deepEqual(errors,[])
 console.log('PASS workload layer: shared canvas and clock, four cameras and conditions, playback, charts, gaps, model, summary, 38-row CSV, desktop/tablet/phone, return to home')
}finally{await browser.close()}
