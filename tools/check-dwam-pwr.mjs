import {strict as assert} from 'node:assert'
import {studioBrowser} from './studio.mjs'
import {mkdir} from 'node:fs/promises'
import {groups} from '../wet-dwam-model.js'
const browser=await studioBrowser()
const url=new URL(process.env.PREVIEW_URL||'http://127.0.0.1:5278/')
assert.equal(url.hostname,'127.0.0.1')
const folder='tools/.checks/workload/'
await mkdir(folder,{recursive:true})
const page=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('request',r=>{if(new URL(r.url()).origin!==url.origin)errors.push('External request')})
const el=s=>page.locator('#dw-layer '+s)
const click=s=>el(s).click()
const shot=async(name)=>{await page.waitForTimeout(330);await page.screenshot({path:folder+name+'.png'})}
const rect=async s=>el(s).boundingBox()
const seek=async t=>el('#dw-scrub').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},t)
async function drag(id,x,y){
 const r=await rect(id),a=r.x+r.width/2,b=r.y+r.height/2
 await page.mouse.move(a,b)
 await page.mouse.down()
 await page.mouse.move(a+x,b+y,{steps:5})
 await page.mouse.up()
 await page.waitForTimeout(150)
}
async function layout(){
 const over=await page.evaluate(()=>Array.from(document.querySelectorAll('#dw-layer,.dw-model,.dw-pair,.dw-player,.dw-plot,.dw-stage,.dw-shell,.dw-tools,.dw-control,.dw-camera,.dw-actor,.dw-top,.dw-guides,.dw-related,.dw-level,.dw-config,.dw-focus,.dw-sds,.dw-grid,.dw-isolate,.dw-area-row')).filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.className||e.id,e.clientWidth,e.scrollWidth]))
 assert.deepEqual(over,[],'overflow at '+page.viewportSize().width+' '+JSON.stringify(over))
}
const pixels=()=>el('#graphics').evaluate(c=>{
 const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data
 let n=0
 for(let i=3;i<d.length;i+=4)if(d[i])n++
 return n
})
try{
 await page.goto(new URL('index.html?workload=pwr&time=26.8&hold=1',url).href)
 await el('#dw-height').waitFor({timeout:45000})
 assert.equal(await el('#dw-scrub').inputValue(),'26.8')
 await click('[data-scope=areas]')
 await shot('pwr')
 assert.equal(await el('.dw-lane:visible').count(),3)
 assert.equal(await el('.dw-area-row[data-active]').count(),5)
 assert(await pixels()>100)
 await page.evaluate(()=>window.firstRig=document.getElementById('webgl'))
 const box=await rect('#dw-driver')
 await drag('#dw-divider',110,0)
 assert((await rect('#dw-driver')).width>box.width+85)
 await drag('#dw-height',0,119)
 assert((await rect('#dw-driver')).height>box.height+88)
 await el('#dw-divider').press('ArrowLeft')
 await el('#dw-divider').press('Enter')
 await el('#dw-height').press('Enter')
 await click('#dw-graphs')
 assert(await el('.dw-plot').isHidden())
 assert((await rect('#dw-driver')).width>box.width*1.6)
 await click('#dw-expand')
 assert((await rect('#dw-driver')).height>box.height+80)
 await shot('pwr-expanded')
 await click('#dw-expand')
 await click('#dw-graphs')
 assert.equal(await el('#dw-scrub').inputValue(),'26.8')
 assert(await page.evaluate(()=>window.firstRig===document.getElementById('webgl')))
 for(const id of ['gaze','head','body'])await click('[data-guide='+id+']')
 await page.waitForTimeout(225)
 assert.equal(await pixels(),0)
 for(const id of ['gaze','head','body'])await click('[data-guide='+id+']')
 await click('[data-focus=upper]')
 assert.equal(await el('#dw-focus').inputValue(),'upper')
 assert.equal(await el('#dw-single [data-only]').count(),6)
 await click('[data-only=upper3]')
 await shot('pwr-elbow')
 for(const [region,list] of Object.entries(groups)){
   for(const [j,name] of list.entries()){
     await el('#dw-focus').selectOption(region+j)
     assert.equal(await el('.dw-isolate h2').innerText(),name)
     assert.equal(await el('.dw-lane:visible').count(),0)
     assert.equal(await el('.dw-isolate svg').count(),1)
     assert(!/NaN|undefined|Infinity/.test(await el('#dw-single').innerText()))
   }
 }
 for(const [view,key] of [['arms','upper4'],['hands','upper1'],['legs','lower0'],['feet','lower2'],['face','head1'],['eyes','V0']]){
   await el('#dw-focus').selectOption(key)
   await click('[data-view='+view+']')
   await page.waitForTimeout(180)
   assert(await pixels()>0,view+' missing guide')
   if(view==='feet'||view==='arms')await shot('pwr-'+view)
 }
 await click('[data-view=orbit]')
 await click('[data-plot=score]')
 assert.equal(await el('.dw-lane:visible').count(),4)
 await seek(38)
 await page.locator('#dw-areas').scrollIntoViewIfNeeded()
 assert.match(await el('#dw-areas').innerText(),/Rearview mirror/)
 await click('[data-page=summary]')
 await el('.dw-distribution').scrollIntoViewIfNeeded()
 await shot('pwr-summary')
 assert.equal(await el('.dw-level').count(),12)
 assert.equal(await el('#dw-math tbody tr').count(),20)
 await click('[data-page=model]')
 await el('#dw-scaling').selectOption('pooled')
 assert(await el('#dw-apply').isDisabled())
 assert.equal(await el('[data-sd]').count(),16)
 for(const input of await el('[data-sd]').all())await input.fill('0.25')
 await el('[data-sd]').first().fill('0')
 assert(await el('#dw-apply').isDisabled())
 await el('[data-sd]').first().fill('0.25')
 await click('#dw-apply')
 assert.match(await el('#dw-range').innerText(),/Entered pooled SD/)
 for(const [width,height] of [[1024,768],[844,390],[390,844],[320,640]]){
   await page.setViewportSize({width,height})
   await layout()
   await click('[data-plot=pwr]')
   await layout()
   if(width===390){await shot('pwr-phone');await el('#dw-height').press('ArrowDown')}
   await el('#dw-focus').selectOption('upper2')
   await layout()
   await click('#dw-graphs')
   await layout()
   await click('#dw-graphs')
   await click('[data-page=summary]')
   await layout()
   await click('[data-page=model]')
   await layout()
   await click('[data-page=live]')
 }
 await page.keyboard.press('Escape')
 await page.waitForFunction(()=>!document.querySelector('#dw-layer').open&&document.querySelector('main > #webgl')!==null,null,{timeout:3000})
 assert(await page.evaluate(()=>window.firstRig===document.querySelector('main > #webgl')))
 assert.deepEqual(errors,[])
 console.log('PASS PWR entry, AOI split, guide pixels and controls, divider drag, height, enlarge, single indicators, 3 regions, 16 pooled SDs, 4 × 3 summary, responsive layouts, original canvas.')
}finally{await browser.close()}
