// Exercise the divider through the same two links researchers open.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'

const base=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
assert.ok(['127.0.0.1','localhost','[::1]'].includes(new URL(base).hostname))
const engine=process.argv.includes('--webkit')?'webkit':'chromium'
const browser=engine==='webkit'?await webkit.launch():await studioBrowser()
const dir='tools/.checks/camera-divider/'
mkdirSync(dir,{recursive:true})
const desktop={width:1440,height:960},phone={width:390,height:844}
const p=await browser.newPage({viewport:desktop,hasTouch:true,isMobile:true,reducedMotion:'reduce'})
const cdp=engine==='chromium'?await p.context().newCDPSession(p):null
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(30000)
const q=s=>p.locator('#dw-layer '+s),handle=q('#vp-divider')
const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
const press=async key=>{await handle.press(key);await settle()}
const value=async()=>Number(await handle.getAttribute('aria-valuenow'))
const near=(a,b,note)=>assert.ok(Math.abs(a-b)<=1,note+' ('+a+' vs '+b+')')

async function geometry(stacked){
 const axis=stacked?'height':'width',start=stacked?'y':'x'
 const [a,b,d]=await Promise.all([q('.vp-primary'),q('.vp-secondary'),handle].map(el=>el.boundingBox()))
 assert.ok(a&&b&&d,'Expected two visible cameras and a handle')
 assert.equal(await handle.getAttribute('aria-orientation'),stacked?'horizontal':'vertical')
 assert.ok(a[start]+a[axis]<=b[start]+1,'Camera panes overlap')
 near(d[start]+d[axis]/2,(a[start]+a[axis]+b[start])/2,'Splitter must lie between cameras')
 const ratio=await value()
 assert.ok(ratio>=30&&ratio<=70)
 near(100*a[axis]/(a[axis]+b[axis]),ratio,'Visible split disagrees with accessible value')
 return {first:a[axis],second:b[axis],ratio}
}

async function drag(stacked,delta){
 await handle.scrollIntoViewIfNeeded()
 await settle()
 const before=await geometry(stacked)
 const r=await handle.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2
 const touch=stacked&&cdp
 if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]})
 else{await p.mouse.move(x,y);await p.mouse.down()}
 try{
  for(let i=1;i<=4;i++){
   const dx=stacked?0:delta*i/4,dy=stacked?delta*i/4:0
   if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy,id:1}]})
   else await p.mouse.move(x+dx,y+dy)
  }
  await settle()
  const live=await geometry(stacked)
  assert.ok((live.first-before.first)*Math.sign(delta)>15,'First camera did not resize during drag')
  assert.ok((before.second-live.second)*Math.sign(delta)>15,'Second camera did not resize during drag')
 }finally{
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else await p.mouse.up()
 }
 await settle()
}

try{
 for(const [lab,params] of [['workload','workload=pwr&time=26.8&hold=1'],['journey','transitions=journey&charts=1']]){
  const work=lab==='workload'
  await p.setViewportSize(desktop)
  await p.goto(new URL('index.html?'+params+'&panes=driver,steering',base).href,{timeout:90000})
  await handle.waitFor({timeout:75000})
  assert.equal(await handle.getAttribute('role'),'separator')
  assert.equal(await handle.getAttribute('aria-label'),'Resize Driver and Steering views')
  assert.equal(await handle.getAttribute('aria-valuetext'),'Driver 50%, Steering 50%')
  assert.equal(await handle.getAttribute('tabindex'),'0')
  assert.equal(await handle.getAttribute('aria-valuemin'),'30')
  assert.equal(await handle.getAttribute('aria-valuemax'),'70')
  assert.equal(await value(),50)
  const clock=q(work?'#dw-scrub':'#ct-time'),play=q(work?'#dw-play':'#ct-play')
  const graph=q(work?'#dw-graphs-pane':'#ct-signals'),track=q(work?'#dw-window':'#ct-track')
  const selection=work?'10':'upper'
  await track.selectOption(selection)
  if(!work)await clock.fill('19')
  await settle()
  const paused=await clock.inputValue()
  assert.equal(+paused,work?26.8:19)
  for(const stacked of [false,true]){
   await p.setViewportSize(stacked?phone:desktop)
   await settle()
   await press('Enter')
   await handle.scrollIntoViewIfNeeded()
   const before=await graph.boundingBox()
   assert.ok(before&&before.width>100&&before.height>50,'Graphs should be open')
   await drag(stacked,stacked?-58:75)
   const after=await graph.boundingBox()
   assert.ok(after,'Graphs disappeared')
   for(const key of ['width','height','x','y'])near(after[key],before[key],'Graph '+key+' changed')
   const ratio=await value()
   await p.screenshot({path:dir+engine+'-'+lab+(stacked?'-stack':'-pair')+'.png'})
   if(stacked&&!work)assert.ok(await q('#ct-view').evaluate(el=>{
    const r=el.getBoundingClientRect()
    return document.elementFromPoint(r.x+r.width/2,r.bottom-3)===el
   }),'The grip must leave the angle selector reachable')
   const focus=q('[data-pane-focus=driver]')
   await focus.tap()
   assert.ok(await handle.isHidden()&&await graph.isVisible())
   await focus.tap();await settle()
   assert.equal((await geometry(stacked)).ratio,ratio,'Camera focus lost the split')
   await press('Home');assert.equal((await geometry(stacked)).ratio,30)
   await press(stacked?'ArrowDown':'ArrowRight');assert.ok(await value()>30)
   await press('End');assert.equal((await geometry(stacked)).ratio,70)
   await press(stacked?'ArrowUp':'ArrowLeft');assert.ok(await value()<70)
   if(stacked&&cdp){
    const r=await handle.boundingBox()
    for(let i=0;i<2;i++)await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
    await settle()
   }
   else if(stacked)await press('Enter')
   else{await handle.dblclick();await settle()}
   assert.equal((await geometry(stacked)).ratio,50)
   assert.equal(await clock.inputValue(),paused)
   assert.equal(await q('#vp-detail').inputValue(),'hands')
   assert.equal(await track.inputValue(),selection)
   assert.ok(await graph.isVisible())
  }
  await p.setViewportSize(desktop)
  await settle()
  await geometry(false)
  await q('#vp-detail').selectOption('feet')
  assert.equal(await handle.getAttribute('aria-label'),'Resize Driver and Pedals views')
  await q('#vp-detail').selectOption('hands')
  await clock.fill('4')
  await play.tap()
  await p.waitForFunction(id=>document.querySelector(id).valueAsNumber>4.1,work?'#dw-scrub':'#ct-time')
  const start=+await clock.inputValue()
  await drag(false,-62)
  assert.match(await play.getAttribute('aria-label'),/^Pause/)
  await p.waitForFunction(({id,start})=>document.querySelector(id).valueAsNumber>start+.1,{id:work?'#dw-scrub':'#ct-time',start})
  await play.tap()
  assert.ok(await graph.isVisible())
  console.log('PASS',engine,lab,'paired and stacked resize, graph bounds, focus, limits, reset and live playback')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
