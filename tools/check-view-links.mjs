import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const name=process.argv.includes('--webkit')?'WebKit':'Chromium'
const base=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname))
mkdirSync('tools/.checks/layout',{recursive:true})
const b=name==='WebKit'?await webkit.launch():await studioBrowser(),p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.setDefaultTimeout(45000)
const q=s=>p.locator('#dw-layer '+s)
try{
 for(const [id,url] of [['work','index.html?workload=pwr&time=26.8&hold=1&panes=driver,steering'],['drive','index.html?transitions=journey&charts=1&panes=driver,steering']]){
  await p.goto(new URL(url,base).href,{timeout:90000})
  await q('#vp-detail').waitFor({timeout:55000})
  const clock=q(id==='work'?'#dw-scrub':'#ct-time')
  const at=await clock.inputValue()
  assert.equal(Number(at),id==='work'?26.8:0)
  const graph=q(id==='work'?'#dw-graphs-pane':'#ct-signals')
  assert.ok(await graph.isVisible())
  assert.equal(await q('.vp-bar [aria-pressed=true]').count(),2)
  await q('[data-pane-focus=driver]').tap()
  assert.ok(!await q('#dw-second-driver').isVisible())
  assert.ok(await graph.isVisible())
  await q('[data-pane-focus=driver]').tap()
  assert.ok(await q('#dw-second-driver').isVisible())
  assert.equal(at,await clock.inputValue())
  for(const [w,h] of [[390,844],[1370,900]]){
   await p.setViewportSize({width:w,height:h});await p.waitForTimeout(620)
   assert.ok(await p.evaluate(()=>{const d=document.getElementById('dw-layer');return d.scrollWidth<=d.clientWidth+1}))
   await p.screenshot({path:'tools/.checks/layout/'+name+'-'+id+w+'.png'})
   console.log('PASS',name,w,id,at)
  }
  await p.setViewportSize({width:390,height:844})
  if(id==='drive'){
   await q('[data-pane-restore]').tap()
   // The full six-section terrain used to crash WebKit during compilation.
   await q('#ct-road[data-road-view="3d"]').waitFor()
   await q('#ct-play').tap()
   await p.waitForFunction(()=>+document.querySelector('#ct-time').value>.4)
   await q('#ct-play').tap()
   assert.ok(await graph.isVisible())
   assert.ok(await q('#ct-road').isVisible())
   await p.screenshot({path:'tools/.checks/layout/'+name+'-restored-road.png'})
   console.log('PASS',name,'3D journey restored, playing and paused')
  }
 }
 assert.deepEqual(errors,[])
}finally{await b.close()}
