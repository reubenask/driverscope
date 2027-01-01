// Open the same selector used by the researcher. Sample every original clip
// at its own gallery preview time, with a real WebGL driver in the cockpit.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {catalogue} from '../ar-catalogue.js'

const root=new URL(process.env.PREVIEW_URL||'../DriverScope.html',import.meta.url)
root.search='?transitions=setup'
const captures='tools/.checks/transitions-cockpit/'
mkdirSync(captures,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},hasTouch:true})
 const q=selector=>page.locator(selector)
 const click=selector=>q(selector).click()
 const road=q('#ct-road')
 const shot=async(name,target=page)=>target.screenshot({path:captures+name+'.png'})
 page.setDefaultTimeout(20000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-300))})
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 await page.goto(root.href,{timeout:90000})
 await q('#ct-preset').waitFor({timeout:90000})
 await page.evaluate(()=>document.fonts.ready)
 await q('#ct-preset').selectOption('switch')
 assert.equal(catalogue.length,78)
 async function observe(card,width){
  await click('[data-scene="0"]')
  assert.equal(await q('.ct-gallery [data-scene-id]').count(),78)
  for(const id of ['Build','Sketches','Compatible'])assert.ok(!await q('.ct-gallery #arGallery'+id).isVisible())
  if(width!==1440)await shot('gallery-'+width)
  await click('.ct-gallery [data-scene-id="'+card.id+'"]')
  assert.ok((await q('[data-scene="0"]').textContent()).includes(card.name),card.id)
  assert.equal(await q('[data-clip="0"] [data-key="weather"]').inputValue(),(card.weather??'Clear').toLowerCase(),card.id)
  await click('#ct-apply')
  await road.waitFor()
  await q('#ct-time').fill(String(card.preview))
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  assert.equal(await q('#ct-title').textContent(),card.name)
  assert.equal(+await q('#ct-time').inputValue(),card.preview,card.id+' preview time')
  await road.scrollIntoViewIfNeeded()
  const view=await road.evaluate(c=>{
   const thumb=document.createElement('canvas')
   thumb.width=160;thumb.height=90
   const ctx=thumb.getContext('2d')
   ctx.drawImage(c,0,0,160,90)
   const colours=y=>new Set(new Uint32Array(ctx.getImageData(0,y,160,24).data.buffer)).size
   const {left,right,width,height}=c.getBoundingClientRect()
   return {road:c.dataset.roadView,camera:c.dataset.cockpit,roadColours:colours(22),dashColours:colours(65),
    left,right,width,height,viewport:innerWidth,rigCount:document.querySelectorAll('#webgl').length}
  })
  assert.equal(view.road,'3d',card.id)
  assert.equal(view.camera,'driver',card.id)
  assert.equal(view.rigCount,1,card.id)
  assert.ok(view.roadColours>32&&view.dashColours>32,card.id+' blank road/dashboard '+JSON.stringify(view))
  assert.ok(view.left>=-1&&view.right<=view.viewport+1&&view.width>150&&view.height>80,card.id+' clipped '+JSON.stringify(view))
  if(width!==1440||['doors','concept-takeover','walker','construction','mist','unlit','carla-18','concept-right'].includes(card.id)){
   await shot(card.id+'-'+width,road)
   await shot('drive-'+card.id+'-'+width)
  }
  assert.deepEqual(errors,[],card.id+' errors '+errors.join(', '))
  await click('.ct [data-page="setup"]')
 }
 for(const [i,card] of catalogue.entries()){
  await observe(card,1440)
  if((i+1)%10===0)console.log('Checked',i+1,'driver views')
 }
 console.log('PASS all 78 transitions gallery choices, driver rig and populated 3D road and dashboard')
 for(const [id,width,height] of [['walker',390,844],['construction',844,390],['mist',1024,768]]){
  await page.setViewportSize({width,height})
  await observe(catalogue.find(c=>c.id===id),width)
 }
 assert.deepEqual(errors,[])
 console.log('PASS 390×844, 844×390 and 1024×768 gallery → cockpit, no console or page errors')
}finally{await browser.close()}
