import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {scenes,faults,sizes} from '../ar-design.js'
import {moments} from '../ar-scenes.js'
import {studioBrowser} from './studio.mjs'

const root=new URL(process.env.PREVIEW_URL||'../DriverScope.html',import.meta.url)
root.search=root.hash=''
const dir='tools/.checks/ar-sketch-cockpit/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},hasTouch:true})
 page.setDefaultTimeout(25000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-250))})
 const q=s=>page.locator(s),sketch=q('#arSketches'),canvas=sketch.locator('canvas')
 const scene=q('#arSketch'),mode=q('#arSketchView'),play=sketch.locator('[data-play]')
 const slider=sketch.locator('input[type=range]'),detail=sketch.locator('.arDetail')
 const shot=(name,el=page)=>el.screenshot({path:dir+name+'.png'})
 const options=()=>sketch.evaluate(box=>['arSketch','arField','arExampleFault','arAmount']
  .map(id=>box.querySelector('#'+id).value).concat(box.querySelector('input[type=range]').value))
 // Check the rendered road and instrument area independently of the mode labels.
 async function image(){
  return canvas.evaluate(c=>{
   const tile=document.createElement('canvas')
   tile.width=128;tile.height=72
   const ctx=tile.getContext('2d')
   ctx.drawImage(c,0,0,128,72)
   const pixels=y=>Array.from(new Uint32Array(ctx.getImageData(0,y,128,22).data.buffer))
   return {road:c.dataset.roadView,view:c.dataset.cockpit,forward:pixels(15),lower:pixels(49)}
  })
 }
 function driver(frame,id){
  assert.equal(frame.road,'3d',id)
  assert.equal(frame.view,'driver',id)
  for(const key of ['forward','lower'])assert.ok(new Set(frame[key]).size>32,id+' blank '+key)
 }
 const difference=(a,b)=>a.filter((n,i)=>[0,8,16].some(s=>Math.abs((n>>>s&255)-(b[i]>>>s&255))>8)).length/a.length

 // Enter from the homepage rather than opening a laboratory shortcut.
 await page.goto(root.href,{timeout:90000})
 await q('body[data-ready=yes]').waitFor({timeout:90000})
 await page.evaluate(()=>document.fonts.ready)
 for(const selector of ['#toolsButton','#group-interaction','#tool-ar'])await q(selector).click()
 await q('#arExperience').selectOption('turn')
 await page.waitForFunction(t=>+document.querySelector('#time').value===t,moments.turn)
 await q('#arOpenGallery').click()
 await q('#arGalleryBuild').waitFor()
 assert.equal(await q('#arGalleryGrid [data-scene-id]').count(),78)
 await q('#arGallerySketches').click()
 assert.ok(await canvas.evaluate(el=>el.getBoundingClientRect().top<innerHeight))
 assert.equal(await mode.inputValue(),'driver')
 assert.equal(await scene.inputValue(),'several')
 const ids=Object.keys(scenes)
 assert.equal(ids.length,28)
 assert.deepEqual((await scene.locator('option').evaluateAll(opts=>opts.map(o=>o.value))).sort(),[...ids].sort())
 const study=()=>page.evaluate(()=>['arID','arTime','arStops'].map(id=>{
  const field=document.getElementById(id)
  return field.value??field.textContent
 }))
 const before=await study()
 for(const id of ids){
  await scene.selectOption(id)
  assert.equal(+await slider.inputValue(),scenes[id].at,id+' authored preview')
  assert.ok((await detail.innerText()).includes(scenes[id].title),id)
  const preview=await image()
  driver(preview,id)
  await shot(id,canvas)
  await slider.fill('0.82')
  const seek=await image()
  driver(seek,id+' seek')
  assert.notDeepEqual(seek.forward,preview.forward,id+' road did not advance')
 }
 console.log('PASS 28 concept previews and seeks from the home AR gallery')

 await scene.selectOption('several')
 await sketch.locator('[data-next]').click()
 assert.notEqual(await scene.inputValue(),'several')
 await sketch.locator('[data-prev]').click()
 assert.equal(await scene.inputValue(),'several')
 await slider.fill('0.82')
 await shot('several-82',canvas)
 const normal=await image()
 for(const field of Object.keys(sizes))await q('#arField').selectOption(field)
 await q('#arField').selectOption('full')
 for(const fault of Object.keys(faults)){
  await q('#arExampleFault').selectOption(fault)
  if(fault!=='none')assert.notDeepEqual((await image()).forward,normal.forward,fault+' left the scene unchanged')
 }
 await q('#arExampleFault').selectOption('shifted')
 await q('#arAmount').selectOption('busy')
 await q('#arField').selectOption('wide')
 const settings=await options(),first=await image()
 await mode.selectOption('sketch')
 assert.deepEqual(await options(),settings)
 assert.ok(difference(first.lower,(await image()).lower)>.1,'Original sketch still shows cockpit')
 await shot('original-sketch',canvas)
 await mode.selectOption('driver')
 assert.deepEqual(await options(),settings)
 assert.equal(+await slider.inputValue(),.82)
 const restored=await image()
 driver(restored,'restored')
 assert.equal(difference(first.lower,restored.lower),0,'Different dashboard at same time')
 assert.equal(difference(first.forward,restored.forward),0,'Different road at same time')
 await q('#arField').selectOption('full')
 await q('#arAmount').selectOption('needed')
 await q('#arExampleFault').selectOption('none')
 assert.equal(difference(normal.forward,(await image()).forward),0,'Fault reset failed')
 console.log('PASS previous/next, display fields, six fault settings and paused view round trip')

 for(const [width,height] of [[1440,940],[390,844],[844,390]]){
  await page.setViewportSize({width,height})
  await mode.click({trial:true})
  const overflow=await sketch.evaluate(el=>[el,...el.querySelectorAll('.arTop,.arSide,.arPlayer,select')]
   .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className))
  assert.deepEqual(overflow,[],width+' px overflowing controls')
  await canvas.evaluate(c=>c.scrollIntoView({block:'center'}))
  await shot('several-'+width)
  const expand=q('#arSketchExpand')
  await expand.tap()
  await q('#labStudio.arSketchExpanded').waitFor()
  await shot('expanded-'+width)
  for(const item of [canvas,play,slider,expand])assert.ok(await item.evaluate(el=>{
   const r=el.getBoundingClientRect()
   return r.height>1&&r.width>1&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
    el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),width+'px clipped in expanded view')
  if(width===1440)await page.keyboard.press('Escape')
  else await expand.tap()
  await q('#labStudio.arSketchExpanded').waitFor({state:'hidden'})
  assert.equal(+await slider.inputValue(),.82)
 }
 await play.tap()
 await page.waitForFunction(()=>+document.querySelector('#arSketches input[type=range]').value<.3)
 await play.tap()
 const paused=await slider.inputValue()
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 assert.equal(await slider.inputValue(),paused)
 driver(await image(),'after looping')
 assert.deepEqual(await study(),before,'Concept preview changed the study')
 await q('#arBackToGallery').click()
 await q('#arGallerySketches').click({trial:true})
 await q('#labClose').click()
 await q('#arOpenGallery').waitFor()
 assert.equal(await q('#arExperience').inputValue(),'turn')
 assert.equal(+await q('#time').inputValue(),moments.turn)
 assert.deepEqual(errors,[])
 console.log('PASS desktop and phone layouts, loop, pause, independent study and homepage clock')
 await page.goto(new URL('?lab=ar&scene=gallery&sketch=several&sketchAt=82',root).href,{timeout:90000})
 await canvas.waitFor({timeout:60000})
 await page.waitForFunction(()=>document.querySelector('#arSketches canvas').getBoundingClientRect().top<innerHeight)
 assert.equal(await scene.inputValue(),'several')
 driver(await image(),'direct several link')
 assert.equal(+await slider.inputValue(),.82)
 await shot('direct')
 console.log('PASS deep link to Several hazards at once')
 // The short diagram stays independent. Launching the study explicitly
 // takes us to its authored probe, not to 82% of a stretched loop.
 await q('#arSketchStudy').click()
 await q('#arRoad').waitFor()
 assert.equal(await q('#arPreset').inputValue(),'concept-several')
 assert.equal(await q('#arTime').getAttribute('max'),'30')
 assert.equal(+await q('#arTime').inputValue(),15)
 assert.equal(await q('#arRoad').getAttribute('data-cockpit'),'driver')
 assert.ok(await q('#arStart').isEnabled())
 await shot('study')
 assert.deepEqual(errors,[])
 console.log('PASS independent 30-second study entry from the short sketch')
 await page.goto(new URL('?lab=ar&scene=gallery&collection=concepts',root).href,{timeout:90000})
 await q('#arGallerySeries').waitFor()
 const cards=q('#arGalleryGrid [data-scene-id]:visible')
 assert.equal(await cards.count(),28)
 assert.ok(await cards.evaluateAll(nodes=>nodes.every(n=>n.dataset.sceneId.startsWith('concept-'))))
 await q('#arGallerySeries').click()
 assert.equal(await cards.count(),78)
 assert.deepEqual(errors,[])
 console.log('PASS filtered concept gallery and mixed study entry')
}finally{await browser.close()}
