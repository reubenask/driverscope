// Inspect actual camera pixels. The presence of a second empty canvas would
// not prove that both views show the driver or that controls are independent.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'

const root=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const dir='tools/.checks/paired-driver/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const p=await browser.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(15000)
 const q=s=>p.locator(s)
 const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))))
 const open=async query=>{
  await p.goto(new URL('index.html?'+query+'&panes=driver,steering',root).href,{timeout:60000})
  await q('#dw-second-viewer').waitFor({timeout:60000})
  await settle()
  await p.evaluate(()=>{window.originalRig=document.querySelector('#webgl')})
 }
 const pick=async selector=>{await q(selector).click();await settle()}
 const toggle=key=>pick('[data-pane-toggle="'+key+'"]')
 const focus=key=>pick('[data-pane-focus="'+key+'"]')
 const read=async second=>{
  await settle()
  const result=await p.evaluate(second=>{
   const get=id=>document.getElementById(id)
   const canvas=get('webgl'),deck=canvas.getBoundingClientRect()
   const surface=get(second?'dw-second-viewer':'viewer').getBoundingClientRect()
   const probe=document.createElement('canvas')
   probe.width=probe.height=64
   const ctx=probe.getContext('2d')
   const x=canvas.width/deck.width,y=canvas.height/deck.height
   ctx.drawImage(canvas,(surface.x-deck.x)*x,(surface.y-deck.y)*y,surface.width*x,surface.height*y,0,0,64,64)
   const pixels=Array.from(ctx.getImageData(0,0,64,64).data)
   const overlay=get(second?'dw-second-graphics':'graphics')
   const marked=overlay.getContext('2d').getImageData(0,0,overlay.width,overlay.height).data.some((v,i)=>i%4===3&&v)
   return {pixels,marked,original:window.originalRig===canvas&&document.querySelectorAll('#webgl').length===1}
  },second)
  assert.ok(result.original,'The original GPU surface should remain unique')
  const solid=result.pixels.filter((v,i)=>i%4===3&&v>64).length
  assert.ok(solid>100,'Expected visible 3D geometry on '+(second?'second':'primary')+' camera')
  return result
 }
 const difference=(a,b)=>a.pixels.reduce((n,v,i)=>n+Math.abs(v-b.pixels[i]),0)/a.pixels.length
 await open('workload=pwr&time=26.8&hold=1')
 const a=await read(false),b=await read(true)
 assert.ok(a.marked&&b.marked,'Both cameras project the guide overlay')
 assert.ok(difference(a,b)>4,'Distinct camera angles')
 await q('#dw-deck').screenshot({path:dir+'steering.png'})
 const second=q('#dw-second-viewer')
 await second.press('ArrowRight')
 await second.press('ArrowRight')
 const rotated=await read(true)
 assert.ok(difference(b,rotated)>1,'Second camera rotates')
 // A tall, narrow split exercises the camera fit at both zoom limits.
 await q('#dw-height').press('End')
 await settle()
 for(const key of ['Home','End']){
  await q('#vp-divider').press(key)
  await settle()
  assert.ok((await read(false)).marked&&(await read(true)).marked)
 }
 await q('#vp-divider').press('Enter')
 await q('#dw-height').press('Enter')
 await settle()
 assert.ok(difference(rotated,await read(true))<.4,'Resizing preserves the second orbit')
 assert.ok(difference(a,await read(false))<.4,'Resizing preserves the primary zoom')
 assert.ok(difference(a,await read(false))<.4,'Primary camera stays fixed')
 await focus('detail')
 assert.equal(await q('#viewer').isVisible(),false)
 assert.ok((await read(true)).marked)
 await focus('detail')
 assert.ok(difference(rotated,await read(true))<.4,'Focus followed by restore preserves a custom camera angle')
 await toggle('detail')
 assert.equal(await q('#dw-driver > #webgl + #viewer').count(),1)
 await toggle('detail')
 assert.ok(difference(rotated,await read(true))<.4,'Collapsed camera remembers its orbit')
 await second.press('Home')
 assert.ok(difference(b,await read(true))<.4,'Home restores the second lens')
 await second.scrollIntoViewIfNeeded()
 const rect=await second.boundingBox()
 const x=rect.x+rect.width/2,y=rect.y+rect.height/2
 await p.mouse.move(x,y)
 await p.mouse.down()
 await p.mouse.move(x+42,y+16,{steps:5})
 await p.mouse.up()
 assert.ok(difference(b,await read(true))>1,'Dragging rotates the second view')
 assert.ok(difference(a,await read(false))<.4,'Dragging the second view leaves the first fixed')
 await second.press('Home')
 await q('#viewer').press('ArrowUp')
 assert.ok(difference(a,await read(false))>1,'Primary camera rotates')
 assert.ok(difference(b,await read(true))<.4,'Second camera stays fixed')
 await q('#vp-detail').selectOption('feet')
 const pedals=await read(true)
 assert.ok(pedals.marked&&difference(b,pedals)>4)
 await q('#dw-scrub').fill('33')
 assert.ok(difference(pedals,await read(true))>1,'Same clock displays the brake pose on the second camera')
 await q('#dw-scrub').fill('26.8')
 assert.ok(difference(pedals,await read(true))<.4,'Seeking back preserves the angle and pedal pose')
 await p.setViewportSize({width:390,height:844})
 await read(false);await read(true)
 await q('#dw-deck').screenshot({path:dir+'pedals-phone.png'})
 await focus('driver')
 await read(false)
 await focus('driver')
 await read(true)
 await q('#dw-close').click()
 await q('main > #webgl + #viewer').waitFor({state:'attached'})
 assert.equal(await q('#dw-second-viewer').count(),0)
 await p.setViewportSize({width:1440,height:980})
 await pick('#dw-open')
 await second.waitFor()
 await read(false);await read(true)
 assert.equal(await second.count(),1)
 console.log('PASS shared 3D surface, guides, independent drag, arrows, Home, pose retention, pedal seeking, phone, shared canvas restored on remount')
 await open('transitions=journey')
 await q('#ct-time').fill('9')
 await read(false);await read(true)
 const angles=['orbit','face','eyes','arms','hands','legs','feet']
 let pairs=0
 for(const [i,angle] of angles.entries()){
  await q('#ct-view').selectOption(angle)
  assert.equal(await q('#vp-detail option:disabled').getAttribute('value'),angle)
  for(const other of angles.slice(i+1)){
   await q('#vp-detail').selectOption(other)
   const first=await read(false),otherPane=await read(true)
   assert.ok(difference(first,otherPane)>1,angle+' and '+other+' must show distinct views')
   assert.equal(+await q('#ct-time').inputValue(),9)
   pairs++
  }
 }
 assert.equal(pairs,21)
 console.log('PASS all 21 driver camera pairs show distinct 3D geometry at the same instant')
 await toggle('driver')
 await toggle('road')
 assert.ok(await q('#ct-road').isVisible())
 await read(true)
 await pick('[data-pane-restore]')
 assert.ok(await q('#ct-road').isVisible())
 await read(false)
 assert.equal(+await q('#ct-time').inputValue(),9)
 assert.deepEqual(errors,[])
 console.log('PASS paused journey with two rig cameras, road plus detail and original road plus driver')
}finally{await browser.close()}
