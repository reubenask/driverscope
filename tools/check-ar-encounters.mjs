import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import {fresh} from '../ar-drive.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {encounters,newEvent} from '../ar-encounters.js'
import {fromCode,makeRecipe,readRecipe,recipeID,setupFrom,toCode} from '../ar-recipe.js'
import {presentation,width} from '../ar-presentation.js'

const bends=['pedestrian','walker','dog','deer']
const sided=['breakdown',...bends,'urban','bicycle']
const presets=[...sided,'merge','exit','stack']
const weather=['Clear','Cloudy','Windy','Rain','Snow','Fog']
const opposite=side=>side==='left'?'right':'left'
function roundTrip(recipe){
 const original=structuredClone(recipe)
 const setup=setupFrom(fromCode(toCode(recipe)))
 assert.deepEqual(makeRecipe(setup,recipe.stops,recipe.answer),original)
 assert.deepEqual(recipe,original)
 return setup
}
function fixture(kind){
 const {target,preview,city}=encounters[kind]
 const scene={...newScene(),route:city?'city':'alpine',event:newEvent(kind)}
 const setup={...fresh(),opt:{target},scene}
 setup.items[target]={road:true,car:true,driver:true}
 return makeRecipe(setup,[preview])
}
for(const kind of presets){
 const {target,preview}=encounters[kind]
 const recipe=fixture(kind),setup=roundTrip(recipe)
 const state=presentation(preview,setup)
 assert.equal(state.main?.id,target,kind)
 assert.equal(state.main.shown,'marker',kind)
 assert.equal(presentation(preview,{...setup,style:'none'}).told.length,0)
 assert.deepEqual(presentation(preview,{...setup,scene:{...setup.scene,weather:'Rain',light:'night'}}).list,state.list)
 if(sided.includes(kind)){
  setup.scene.event.side='left'
  const left=presentation(preview,setup)
  assert.ok(left.main.x<state.main.x,kind+' side')
  if(kind!=='breakdown'){
   const at=presentation(30,setup)
   assert.ok(Math.abs(at.main.offset)<1e-6&&at.speed===0,kind+' crosses at scripted stop')
  }
 }
}
const sample=fixture('dog')
const invalid=[
 {kind:'unknown'},{kind:'dog',turn:'right'},{...sample.scene.event,turn:'straight'},
 {...sample.scene.event,side:1},{...sample.scene.event,extra:true}
]
for(const event of invalid){
 assert.throws(()=>readRecipe({...sample,scene:{...sample.scene,event}}),JSON.stringify(event))
}
const stopped=fixture('breakdown')
for(const distance of [5,31,'12',8.5]){
 assert.throws(()=>readRecipe({...stopped,scene:{...stopped.scene,event:{...stopped.scene.event,distance}}}))
}
for(const distance of [6,30])roundTrip({...stopped,scene:{...stopped.scene,event:{...stopped.scene.event,distance}}})
assert.throws(()=>readRecipe({...sample,opt:{...sample.opt,target:'lead'}}))
assert.throws(()=>readRecipe({...sample,scene:{...sample.scene,works:newWorks()}}))
assert.throws(()=>readRecipe({...sample,scene:{...sample.scene,route:'city'}}))
console.log('PASS ten encounter setups, side and crossing geometry, cue and climate independence, 12 invalid edits')

if(!process.argv.includes('--unit'))await inspect()
async function inspect(){
 const useWebkit=process.argv.includes('--webkit')
 const dir='tools/.checks/ar-encounters'+(useWebkit?'-webkit':'')+'/'
 mkdirSync(dir,{recursive:true})
 const browser=useWebkit?await webkit.launch():await studioBrowser()
 try{
  const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-240))})
  page.setDefaultTimeout(20000)
  const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
  const q=id=>page.locator('#ar'+id),click=id=>q(id).click(),set=(id,v)=>q(id).selectOption(v)
  const value=id=>q(id).inputValue(),clock=async()=>Number(await value('Time'))
  const id=()=>q('ID').textContent()
  const shot=name=>page.screenshot({path:dir+name+'.png'})
  const tab=name=>page.locator('#arLab [data-page='+name+']').click()
  const top=()=>page.locator('#labBody').evaluate(el=>el.scrollTop=0)
  const paused=async()=>assert.equal(await q('Play').getAttribute('aria-label'),'Play')
  async function expanded(name){
   await click('StudyExpand')
   assert.equal(await q('StudyExpand').getAttribute('aria-pressed'),'true')
   await shot(name)
   for(const control of ['Road','StudyExpand','Play']){
    const visible=await q(control).evaluate(el=>{
     const r=el.getBoundingClientRect()
     return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1
    })
    assert.ok(visible,name+' clipped '+control)
   }
   await click('StudyExpand')
  }
  async function save(){
   const [file]=await Promise.all([page.waitForEvent('download'),click('File')])
   const buffer=readFileSync(await file.path())
   const recipe=readRecipe(JSON.parse(buffer))
   assert.equal(recipeID(recipe),await id())
   return {recipe,buffer}
  }
  async function open(buffer,message){
   await q('Load').setInputFiles({name:'setup.json',mimeType:'application/json',buffer})
   await q('Note').filter({hasText:message}).waitFor({state:'attached'})
  }
  async function flip(control){
   const before=await id(),start=await value(control)
   assert.ok(['left','right'].includes(start))
   await set(control,opposite(start))
   assert.equal(await value(control),opposite(start))
   assert.notEqual(await id(),before)
   await set(control,start)
   assert.equal(await id(),before)
  }
  await page.goto(new URL('?lab=ar&scene=dog',root).href,{timeout:90000})
  await page.locator('#arRoad[data-road-view="3d"]').waitFor({timeout:60000})
  await page.evaluate(()=>document.fonts.ready)
  assert.equal(await value('Preset'),'dog','direct link')
  const dogTime=await clock()
  await top();await shot('editor')
  const seen=new Set()
  for(const kind of presets){
   await set('Preset',kind)
   await paused()
   assert.equal(await value('Preset'),kind)
   assert.ok(await q('Editor').evaluate(el=>el.open),kind)
   assert.equal(await q('Road').getAttribute('data-road-view'),'3d')
   const t=await clock()
   assert.equal(t,15,kind+' centered in a 30s drive')
   if(kind==='dog')assert.equal(t,dogTime,'same event time via link and menu')
   await expanded(kind)
   const {recipe}=await save()
   const event=recipe.scene.event
   assert.equal(event.kind,kind)
   if(kind==='breakdown')assert.equal(event.distance,12)
   const state=presentation(t,roundTrip(recipe))
   const marks=state.told.filter(o=>o.marker&&o.road&&o.car)
   assert.deepEqual(marks.map(o=>o.id),[encounters[kind].target],kind+' at '+t+' s needs a marker on the expected object')
   for(const {marker} of marks)assert.ok(marker.x>=0&&marker.x<=width&&marker.y>=0&&marker.y<=100,kind)
   assert.match(await q('Now').textContent(),/marker/i,kind)
   seen.add(recipeID(recipe))
   for(const [control,key,expected] of [['Bend','turn',bends],['Side','side',sided]]){
    assert.equal(await q(control).isVisible(),expected.includes(kind),kind+' '+control)
    if(expected.includes(kind)){
     assert.equal(await value(control),event[key])
     await flip(control)
    }
   }
   console.log('PASS',kind,t+' s',marks.map(o=>o.id).join(', '))
  }
  assert.equal(seen.size,presets.length)
  await set('Preset','dog')
  await set('Bend','right');await set('Side','left')
  const ids=new Set()
  for(const condition of weather){
   await set('ClimateChoice',condition)
   assert.equal(await value('ClimateChoice'),condition)
   assert.equal(await clock(),dogTime)
   ids.add(await id())
  }
  assert.equal(ids.size,weather.length)
  await set('ClimateChoice','Snow');await set('Light','night')
  await expanded('dog-snow-night')
  await set('ClimateChoice','Rain');await set('Light','dusk')
  const {buffer,recipe}=await save()
  assert.deepEqual(recipe.scene.event,{kind:'dog',turn:'right',side:'left'})
  assert.equal(recipe.scene.weather,'Rain');assert.equal(recipe.scene.light,'dusk')
  const key=recipeID(recipe)
  await set('Preset','normal')
  assert.notEqual(await id(),key)
  await open(buffer,/Setup loaded/i)
  assert.equal(await id(),key)
  assert.deepEqual((await save()).recipe,recipe)
  const bad=structuredClone(recipe)
  bad.scene.event.side='middle'
  await open(Buffer.from(JSON.stringify(bad)),/Invalid setup/i)
  assert.equal(await id(),key,'invalid file must leave the current setup intact')
  assert.equal(await value('Side'),'left')
  assert.equal(await value('Bend'),'right')
  await q('Time').fill(String(dogTime))
  await click('ReplayEvent')
  const start=await clock()
  assert.ok(start<dogTime,'approach starts before the featured frame')
  await page.waitForFunction(t=>+document.querySelector('#arTime').value>t+.1,start)
  await click('Play');await paused()
  const stopped=await clock()
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))))
  assert.equal(await clock(),stopped)
  await q('Time').fill(String(dogTime))
  await tab('compare')
  assert.equal(await q('RoadB').getAttribute('data-road-view'),'3d')
  assert.equal(await clock(),dogTime)
  await shot('compare')
  await tab('build')
  for(const [w,h] of [[390,844],[844,390]]){
   await page.setViewportSize({width:w,height:h})
   await top();await shot('editor-'+w)
   await q('Bend').scrollIntoViewIfNeeded()
   await shot('controls-'+w)
   const clipped=await page.locator('#labBody,#arLab,#arLayout,#arEditor,#arLab select').evaluateAll(elements=>
    elements.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id))
   assert.deepEqual(clipped,[],w+' px layout')
   await expanded('expanded-'+w)
   await tab('compare')
   await shot('compare-'+w)
   assert.equal(await clock(),dogTime)
   await tab('build')
  }
  assert.deepEqual(errors,[])
  console.log('PASS ten 3D encounters, bend and side edits, weather and light, replay/pause, save/reopen, invalid file, A/B comparison, desktop and two phone layouts')
 }finally{await browser.close()}
}
