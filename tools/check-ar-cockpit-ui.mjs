import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {catalogue} from '../ar-catalogue.js'
import {moments} from '../ar-scenes.js'

const root=new URL(process.env.PREVIEW_URL||'../DriverScope.html',import.meta.url)
root.search=''
root.hash=''
const dir='tools/.checks/ar-cockpit/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},hasTouch:true})
 page.setDefaultTimeout(25000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-250))})
 const q=s=>page.locator(s),click=s=>q(s).click()
 const shot=(name,el=page)=>el.screenshot({path:dir+name+'.png'})
 const road=q('#arRoad'),mode=q('#arCockpit'),scenario=q('#arPreset')
 const setup=()=>page.evaluate(()=>{
  const field=id=>document.getElementById('ar'+id)
  return {
   values:['Preset','Route','Duration','Light','ClimateChoice','Time'].map(key=>field(key).value),
   stops:field('Stops').textContent,
   display:field('Styles').querySelector('[aria-pressed=true]').dataset.style
  }
 })
 async function checkFrame(canvas,view,label){
  assert.ok(await canvas.isVisible(),label+' canvas hidden')
  const frame=await canvas.evaluate(c=>{
   const thumb=document.createElement('canvas')
   thumb.width=160;thumb.height=90
   const ctx=thumb.getContext('2d')
   ctx.drawImage(c,0,0,thumb.width,thumb.height)
   const palette=y=>new Set(new Uint32Array(ctx.getImageData(0,y,160,25).data.buffer)).size
   return {road:c.dataset.roadView,mode:c.dataset.cockpit,forward:palette(30),lower:palette(65)}
  })
  assert.equal(frame.road,'3d',label)
  assert.equal(frame.mode,view,label)
  assert.ok(frame.forward>32&&frame.lower>32,label+' blank road or dashboard '+JSON.stringify(frame))
 }
 async function compare(view){
  const before=await setup(),id=await q('#arID').textContent()
  await click('[data-page=compare]')
  await checkFrame(road,view,'display A')
  await checkFrame(q('#arRoadB'),view,'display B')
  assert.deepEqual(await setup(),before,'Compare changed the active scene')
  await shot('compare-'+view)
  await click('[data-page=build]')
  assert.equal(await mode.inputValue(),view)
  assert.equal(await q('#arID').textContent(),id)
  assert.deepEqual(await setup(),before,'Setup changed on leaving Compare')
 }
 // Start at Illustration, without a shortcut into the lab or a seeded setup.
 await page.goto(root.href,{timeout:90000})
 await q('body[data-ready=yes]').waitFor({timeout:90000})
 await page.evaluate(()=>document.fonts.ready)
 for(const button of ['#toolsButton','#group-interaction','#tool-ar'])await click(button)
 await q('#arExperience').selectOption('turn')
 // The time input updates on the next rendered frame after a scene jump.
 await page.waitForFunction(t=>+document.querySelector('#time').value===t,moments.turn)
 const homeTime=await q('#time').inputValue()
 await shot('home')
 await click('#arOpenGallery')
 await q('#arGalleryBuild').waitFor()
 assert.equal(catalogue.length,78)
 assert.deepEqual(await q('#arGalleryGrid [data-scene-id]').evaluateAll(nodes=>nodes.map(b=>b.dataset.sceneId)),catalogue.map(c=>c.id))
 const ids=new Set()
 for(const [index,card] of catalogue.entries()){
  if(index)await click('[data-page=library]')
  await click('[data-scene-id="'+card.id+'"]')
  assert.equal(await mode.count(),1,card.id)
  assert.ok(await mode.isVisible()&&await mode.isEnabled(),card.id+' view selector')
  assert.deepEqual(await mode.locator('option').evaluateAll(nodes=>nodes.map(o=>[o.value,o.label])),[['driver','Driver’s eye'],['road','Road only']])
  assert.ok(await q('#arLab').getByRole('combobox',{name:'View',exact:true}).evaluate(el=>el.id==='arCockpit'),card.id+' accessible View selector')
  assert.equal(await mode.inputValue(),'driver',card.id)
  assert.equal(await scenario.inputValue(),card.id,card.id)
  assert.equal(await scenario.locator('option:checked').textContent(),card.name,card.id)
  assert.equal(+await q('#arTime').inputValue(),card.preview,card.id)
  await checkFrame(road,'driver',card.id)
  ids.add(await q('#arID').textContent())
  if(['doors','walker','construction','mist','unlit','carla-18'].includes(card.id))await shot(card.id,road)
  if((index+1)%10===0)console.log('Checked',index+1,'gallery setups')
 }
 assert.equal(ids.size,catalogue.length)
 // Select by name, then change the stimulus and seek before changing the viewpoint.
 const target=catalogue.find(c=>c.id==='carla-03')
 await scenario.selectOption({label:target.name})
 assert.equal(await scenario.inputValue(),target.id)
 await q('#arLight').selectOption('dusk')
 await q('#arClimateChoice').selectOption('Rain')
 await q('#arTime').fill('12.5')
 const original=await setup(),id=await q('#arID').textContent()
 await compare('driver')
 // A changed data attribute alone would miss a renderer that drew the same cockpit.
 const lower=()=>road.evaluate(c=>{
  const thumb=document.createElement('canvas')
  thumb.width=160;thumb.height=27
  const ctx=thumb.getContext('2d')
  ctx.drawImage(c,0,c.height*.7,c.width,c.height*.3,0,0,160,27)
  return Array.from(new Uint32Array(ctx.getImageData(0,0,160,27).data.buffer))
 })
 const delta=(a,b)=>Math.max(...[0,8,16].map(shift=>Math.abs(((a>>>shift)&255)-((b>>>shift)&255))))
 const driver=await lower()
 await shot('driver',road)
 await mode.selectOption('road')
 await checkFrame(road,'road','original road view')
 assert.deepEqual(await setup(),original,'Changing viewpoint changed the stimulus')
 const old=await lower()
 const changed=old.filter((v,i)=>delta(driver[i],v)>12).length/old.length
 assert.ok(changed>.05,'The lower frame barely changed between views: '+changed)
 await shot('road',road)
 await compare('road')
 await mode.selectOption('driver')
 assert.equal(await q('#arID').textContent(),id)
 assert.deepEqual(await setup(),original)
 assert.ok((await lower()).every((v,i)=>delta(driver[i],v)<=1),'Driver image changed on returning to the same instant')
 console.log('PASS',ids.size,'named gallery setups, both comparison canvases and restored driver image')
 for(const [width,height] of [[1440,940],[390,844],[844,390]]){
  await page.setViewportSize({width,height})
  await mode.scrollIntoViewIfNeeded()
  await mode.click({trial:true})
  const overflow=await q('#labStudio').evaluate(d=>[d,...d.querySelectorAll('#labBody,#arLab,.arPanel,.arPlayer,#arCockpit,#arPreset')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.className))
  assert.deepEqual(overflow,[],width+' px overflowing controls')
  await shot('setup-'+width)
  await q('#arStudyExpand').tap()
  await q('#labStudio.arExpanded').waitFor()
  await checkFrame(road,'driver',width+' px expanded')
  for(const selector of ['#arRoad','#arPlay','#arStudyExpand']){
   assert.ok(await q(selector).evaluate(el=>{
    const r=el.getBoundingClientRect()
    return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
     el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
   }),selector+' is clipped or covered at '+width+' px')
  }
  await shot('expanded-'+width)
  if(width===1440)await page.keyboard.press('Escape')
  else await q('#arStudyExpand').tap()
  await q('#labStudio.arExpanded').waitFor({state:'hidden'})
  assert.deepEqual(await setup(),original)
 }
 // Exercise live playback and the participant-only presentation, including
 // the separate practice recipe. Never persist these synthetic test runs.
 await page.setViewportSize({width:1440,height:940})
 await click('#arPlay')
 await page.waitForFunction(()=>Number(document.querySelector('#arTime').value)>12.8)
 await click('#arPlay')
 await checkFrame(road,'driver','playing gallery clip')
 const button=name=>page.getByRole('button',{name,exact:true})
 for(const practice of [true,false]){
  await q('#arPractice').setChecked(practice)
  await q('#arPerson').fill('SYN_COCKPIT')
  await click('#arStart')
  await button(practice?'Start practice':'Begin').click()
  const participant=q('.arStage canvas[data-cockpit=driver]')
  await participant.waitFor()
  await checkFrame(participant,'driver',practice?'practice':'participant run')
  await click('.arQuit')
  await button('Researcher · Review results').click()
  await click('[data-page=build]')
 }
 console.log('PASS live preview, practice and participant view')
 await click('#labClose')
 await q('#arOpenGallery').waitFor()
 assert.equal(await q('#arExperience').inputValue(),'turn')
 assert.equal(+homeTime,moments.turn)
 assert.equal(await q('#time').inputValue(),homeTime)
 assert.deepEqual(errors,[])
 console.log('PASS desktop and phone layouts, expand, exit and original home scene/time')
}finally{await browser.close()}
