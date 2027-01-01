import {strict as assert} from 'node:assert'
import {readFile,mkdir} from 'node:fs/promises'
import Papa from 'papaparse'
import {studioBrowser} from './studio.mjs'
const url=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:5278/')
assert(['localhost','127.0.0.1'].includes(url.hostname))
const folder='tools/.checks/workload/'
await mkdir(folder,{recursive:true})
const browser=await studioBrowser()
const errors=[]
const corr=(rows,name)=>{
 const pairs=rows.filter(r=>r.pupil_diameter_mm!==''&&r[name]!=='').map(r=>[+r.pupil_diameter_mm,+r[name]])
 let xy=0,xx=0,yy=0
 for(const [x,y] of pairs)for(const [a,b] of pairs){
   xy+=(x-a)*(y-b);xx+=(x-a)**2;yy+=(y-b)**2
 }
 return [pairs.length,xy/Math.sqrt(xx*yy)]
}
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
   if(new URL(r.request().url()).origin===url.origin)return r.continue()
   errors.push(r.request().url())
   return r.abort()
 })
 const dw=s=>page.locator('#dw-layer '+s)
 const shot=name=>page.screenshot({path:folder+name+'.png'})
 async function seek(t){
  await dw('#dw-scrub').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},t)
 }
 async function download(){
  const [f]=await Promise.all([page.waitForEvent('download'),dw('#dw-export').click()])
  const {data,errors}=Papa.parse(await readFile(await f.path(),'utf8'),{header:true,skipEmptyLines:true})
  assert.deepEqual(errors,[])
  assert.equal(data.length,38)
  return data
 }
 const modes=['Manual','ACC','LKA','NOP']
 const metrics=[['fixation','fixation_ratio','head'],['visits','display_visits_per_s','upper'],['blinks','blink_rate_per_min','lower']]
 const cache={}
 await page.goto(new URL('index.html?workload=eyes',url).href)
 await dw('#dw-scrub').waitFor({timeout:60000})
 assert.equal(await dw('[data-plot=eye]').getAttribute('aria-pressed'),'true')
 await seek(0)
 assert.equal(await dw('.dw-trend').count(),0)
 await seek(1)
 assert.match(await dw('[data-lane=head] .dw-eye-r').innerText(),/— · 1 pairs?/)
 await seek(29)
 await page.waitForTimeout(350)
 await shot('pupil')
 for(const mode of modes){
  await dw('[data-mode='+mode+']').click()
  const data=cache[mode]=await download()
  for(let t=1;t<=38;t++){
    const p=data[t-1]
    assert.equal(p.condition,mode)
    assert.equal(p.source,'SIMULATED')
    assert(Math.abs(+p.pupil_diameter_mm- ( +p.pupil_rest_mm + +p.pupil_delta_mm))<1e-10)
    for(const [id,name] of metrics){
     const [n,r]=corr(data.slice(0,t),name)
     assert.equal(n,+p['n_pupil_'+id])
     if(n<3||!Number.isFinite(r))assert.equal(p['r_pupil_'+id],'')
     else assert(Math.abs(r- +p['r_pupil_'+id])<1e-9)
    }
  }
  for(const [id,name,lane] of metrics){
    const [n,r]=corr(data.slice(0,29),name)
    const label=(await dw('[data-lane='+lane+'] .dw-eye-r').innerText()).replace('−','-')
    assert(label.includes(n+' pairs')&&label.includes(r.toFixed(2)))
  }
  assert.equal(await dw('.dw-trend').count(),4)
 }
 await dw('[data-page=summary]').click()
 await dw('#dw-pupil-summary').scrollIntoViewIfNeeded()
 await shot('pupil-comparison')
 for(const [,name,lane] of metrics){
   await dw('#dw-pupil-summary select').selectOption(lane)
   for(const mode of modes){
    const [n,r]=corr(cache[mode],name)
    assert.equal(await dw('[data-scatter='+mode+'] circle').count(),n)
    assert((await dw('[data-scatter='+mode+'] strong').innerText()).replace('−','-').includes(r.toFixed(2)))
   }
 }
 await dw('[data-page=live]').click()
 await dw('.dw-note summary').click()
 await dw('#dw-gap').selectOption('eye')
 await seek(17)
 assert.equal(await dw('.dw-trend').count(),0)
 await seek(38)
 const missing=await download()
 assert(missing.slice(14,18).every(r=>r.pupil_diameter_mm===''))
 assert(missing[37].n_pupil_blinks==='34')
 await dw('#dw-gap').selectOption('none')
 await dw('.dw-note summary').click()
 await seek(29)
 for(const [width,height] of [[1024,768],[844,390],[390,844],[320,640]]){
  await page.setViewportSize({width,height})
  for(const tab of ['live','summary']){
   await dw('[data-page='+tab+']').click()
   await page.waitForTimeout(220)
   const over=await page.evaluate(()=>Array.from(document.querySelectorAll('#dw-layer,.dw-shell,.dw-lane,.dw-scatter,.dw-switch,.dw-plot,.dw-top,.dw-camera,.dw-actor,.dw-values,.dw-player,.dw-control,.dw-tabs,.dw-picks')).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth]))
   assert.deepEqual(over,[],tab+' overflow at '+width+': '+JSON.stringify(over))
   if(width===390&&tab==='live'){await dw('.dw-plot').scrollIntoViewIfNeeded();await shot('pupil-phone')}
  }
 }
 await page.setViewportSize({width:1440,height:900})
 await page.emulateMedia({reducedMotion:'no-preference'})
 await page.goto(new URL('index.html?workload=eyes',url).href)
 await page.waitForFunction(()=>document.querySelector('#dw-clock')?.textContent>='00:02',{},{timeout:45000})
 assert.equal(await dw('#dw-play').getAttribute('aria-label'),'Pause drive')
 await dw('#dw-speed').selectOption('4')
 await page.waitForFunction(()=>document.querySelector('#dw-clock')?.textContent==='00:38')
 assert.equal(await dw('#dw-play').getAttribute('aria-label'),'Replay drive')
 await dw('#dw-play').click()
 await page.waitForFunction(()=>+document.querySelector('#dw-scrub').value<4)
 await dw('#dw-close').click()
 await page.goto(new URL('workbench.html',url).href)
 await page.locator('a[href="./index.html?workload=1"]').click()
 await dw('#dw-play').waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS eye metrics entry, 456 running pupil correlations vs CSV, twelve matched scatter plots, eye dropout, mobile layouts, playback through 38s and replay, Workbench link. Local requests only.')
}finally{await browser.close()}
