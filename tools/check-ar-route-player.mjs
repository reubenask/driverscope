import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'

const base=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-route-player/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}})
 page.setDefaultTimeout(45000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-300))})
 const find=s=>page.locator(s)
 const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 const shot=async(id,el=page)=>{await paint();await el.screenshot({path:dir+id+'.png'})}
 const go=query=>page.goto(new URL(query,base).href,{timeout:90000})
 // Observe the strings actually sent to the two display textures.
 await page.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,original=proto.fillText
  window.messages=[]
  proto.fillText=function(label,...args){
   if(this.canvas.width===1100||this.canvas.width===1280)window.messages.push([this.canvas.width,label])
   return original.call(this,label,...args)
  }
 })
 const check=async label=>{
  await paint()
  const list=await page.evaluate(()=>window.messages.splice(0))
  for(const w of [1100,1280])assert.ok(list.some(([width,s])=>width===w&&s===label),w+' missing '+label)
 }
 await go('?view=ar&scene=left&weather=day&condition=clear&expand=1')
 await find('body[data-ready=yes].phone-focus #arOpenGallery').waitFor()
 await check('Check left')
 await shot('left')
 await find('#focusExit').click()
 for(const [t,label] of [[15,'Wait'],[22,'Wait'],[25,'Check left'],[15,'Wait']]){
  await find('#time').fill(String(t));await check(label)
  if(t===22)await shot('car-ahead')
 }
 await find('#arExperience').selectOption('right');await check('Check right')
 await find('#arExperience').selectOption('blind');await check('Caution')
 await shot('blind')
 await find('#arExpand').click()
 await find('#arOpenGallery').click()
 await find('#arGalleryBuild').waitFor()
 for(const id of ['carla-02','carla-03','carla-06','doors']){
  await find('[data-scene-id="'+id+'"]').click()
  if(id==='doors'){
   await find('#arStyles [data-style=all]').click()
   await find('#arAdjust summary').click()
   await find('[data-ar=registration]').selectOption('fixed')
   await find('#arTime').fill('14.5')
  }else await find('#arTime').fill('30')
  assert.equal(await find('#arRoad').getAttribute('data-road-view'),'3d')
  await shot(id,find('#arRoad'))
  await find('[data-page=library]').click()
 }
 for(const id of ['exit','left','right','redlight']){
  await find('#arSketch').selectOption(id)
  await find('#arSketches input[type=range]').fill('0.98')
  await shot('sketch-'+id,find('#arSketches canvas'))
 }
 await page.setViewportSize({width:844,height:390})
 await go('?lab=ar&scene=carla-03')
 await find('#arTime').fill('30')
 await shot('phone',find('#arRoad'))
 assert.deepEqual(errors,[])
 console.log('PASS expanded home cues, reverse seek, Gallery, three junction exits, three fixed markers, four approach sketches and phone deep link')
}finally{await browser.close()}
