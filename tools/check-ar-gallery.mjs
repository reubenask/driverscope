import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import {catalogue} from '../ar-catalogue.js'
import {scenes} from '../ar-design.js'
import {trafficIds} from '../ar-traffic.js'
import {setupFrom,readRecipe,makeRecipe,recipeID} from '../ar-recipe.js'
import {durationOf,driveOf,plan} from '../ar-drive.js'
import {presentation} from '../ar-presentation.js'
import {runRows} from '../ar-study.js'
import {validateStudy} from '../wet-io.js'
import {arWorkbench} from '../ar-workbench.js'

const concepts=catalogue.filter(c=>c.id.startsWith('concept-'))
const expected=Object.keys(scenes).map(key=>'concept-'+key)
assert.equal(expected.length,28)
assert.deepEqual(concepts.map(c=>c.id).sort(),expected.sort())
assert.ok(concepts.every(c=>c.caseId===c.id))
assert.equal(catalogue.length,78)
assert.ok(catalogue.slice(0,50).every(c=>!c.id.startsWith('concept-')))
assert.deepEqual(catalogue.map(c=>c.number),catalogue.map((_,i)=>String(i+1).padStart(2,'0')))
assert.ok(catalogue.every(c=>c.duration===30&&!c.rows))
// Use --capture-concepts for the new thumbnails only, then rebuild the
// offline viewer and rerun without capture to exercise the actual files.
const conceptsOnly=process.argv.includes('--capture-concepts')||process.argv.includes('--concepts-only')
const capture=process.argv.includes('--capture')||process.argv.includes('--capture-concepts')
const apple=process.argv.includes('--webkit')
const dir='tools/.checks/ar-gallery'+(apple?'-webkit':'')+'/'
mkdirSync(dir,{recursive:true})
if(capture)mkdirSync('assets/ar-scenes',{recursive:true})
const base=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const browser=apple?await webkit.launch():await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.setDefaultTimeout(20000)
 page.on('pageerror',e=>{errors.push(e.message);console.log('Error',e.message)})
 page.on('console',e=>{if(e.type()==='error'&&!(capture&&e.text().includes('404')))errors.push(e.text().slice(-200))})
 const q=s=>page.locator(s),click=s=>q(s).click(),shot=name=>page.screenshot({path:dir+name+'.png'})
 await page.goto(new URL('?lab=ar&scene=gallery',base).href,{timeout:90000})
 await q('#arGalleryBuild').waitFor({timeout:60000})
 await page.evaluate(()=>document.fonts.ready)
 assert.equal(await q('[data-scene-id]').count(),catalogue.length)
 assert.equal(catalogue.filter(c=>c.id.startsWith('carla-')).length,24)
 assert.equal(new Set(catalogue.map(c=>c.id)).size,catalogue.length)
 assert.equal(await q('#arHomeLinks a').count(),24)
 assert.equal(await q('#arSketch option').count(),28)
 const gallery='[data-page=library]'
 if(!capture){
  await page.waitForFunction(()=>document.querySelector('#arGalleryGrid img')?.naturalWidth)
  for(const [w,h] of [[1440,940],[1024,768],[390,844],[844,390],[320,640]]){
   await page.setViewportSize({width:w,height:h})
   await page.waitForFunction(()=>[...document.querySelectorAll('#arGalleryGrid img')].every(e=>e.getBoundingClientRect().top>innerHeight||e.naturalWidth))
   await shot('gallery-'+w)
   assert.ok(await q('#arGallery').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
  }
  await page.setViewportSize({width:1440,height:940})
  await q('#arGallerySearch').fill('door')
  assert.equal(await q('[data-scene-id]:visible').count(),2)
  await q('#arGallerySearch').fill('concept')
  assert.deepEqual(await q('[data-scene-id]:visible').evaluateAll(nodes=>nodes.map(b=>b.dataset.sceneId)),concepts.map(c=>c.id))
  await q('#arGallerySearch').fill('')
  await click('#arGalleryCompatible')
  assert.equal(await q('[data-scene-id]:visible').count(),catalogue.filter(c=>c.composable).length)
  await click('#arGalleryCompatible')
  await click('#arGalleryBuild')
  assert.equal(await q('#arSeqLength').innerText(),'30.0 s')
  await click(gallery)
 }
 let rendered=0
 const recipes=new Set()
 for(const card of conceptsOnly?concepts:catalogue){
  const concept=card.id.startsWith('concept-')
  const btn='[data-scene-id="'+card.id+'"]'
  await click(btn)
  const road=q('#arRoad')
  assert.equal(await road.getAttribute('data-road-view'),'3d',card.id)
  assert.equal(await road.getAttribute('data-cockpit'),'driver',card.id)
  assert.equal(+(await q('#arTime').inputValue()),card.preview,card.id)
  assert.equal(await q('#arTime').getAttribute('max'),String(card.duration))
  assert.ok(await q('#arStart').isEnabled(),card.id+' '+await q('#arIssue').innerText())
  const id=await q('#arID').innerText()
  assert.ok(!recipes.has(id),'repeated setup '+card.id)
  recipes.add(id)
  const thumb=await road.evaluate(c=>{
   const target=document.createElement('canvas')
   target.width=576;target.height=324
   const ctx=target.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(c,0,0,target.width,target.height)
   return target.toDataURL('image/webp',.9)
  })
  if(capture){
   assert.ok(thumb.startsWith('data:image/webp;base64,'))
   writeFileSync('assets/ar-scenes/'+card.id+'.webp',Buffer.from(thumb.split(',')[1],'base64'))
  }else{
   const [file]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
   const r=readRecipe(JSON.parse(readFileSync(await file.path())))
   const setup=setupFrom(r),steps=plan(setup)
   assert.equal(recipeID(r),id)
   assert.deepEqual(makeRecipe(setup,r.stops,r.answer),r)
   assert.equal(durationOf(setup),card.duration)
   const frame=presentation(card.preview,setup,steps)
   assert.equal(r.scene.cockpit,'driver',card.id)
   assert.equal(frame.driverView,true,card.id)
   if(card.caseId){
    assert.ok(trafficIds.includes(card.caseId)||expected.includes(card.caseId))
    assert.equal(r.scene.caseId,card.caseId)
    assert.equal(frame.main?.id,r.opt.target,card.id)
    if(concept){
     await road.screenshot({path:dir+card.id+'.png'})
     assert.deepEqual(r.stops,[card.preview],card.id)
     const target=frame.list.find(o=>o.id===r.opt.target)
     assert.ok(target?.road,card.id+' physical target at probe')
     // A cue for an occluded or peripheral actor need not be a marker.
     // The no-AR comparison must still show exactly the same drive.
     const off={...setup,style:'none'},control=plan(off)
     const roadState=s=>[s.t,s.sceneTime,s.speed,s.distance,s.ego,s.list.map(o=>[o.id,o.road,o.x,o.z])]
     const positions=new Set()
     for(const t of [0,5,10,card.preview,20,25,30]){
      const a=presentation(t,setup,steps),b=presentation(t,off,control)
      assert.deepEqual(roadState(a),roadState(b),card.id+' changed trajectory under No AR')
      assert.equal(b.told.length,0,card.id+' leaked a cue')
      assert.equal(a.sceneTime,t+driveOf(setup).offset)
      positions.add(a.distance)
     }
     assert.ok(positions.size>1,card.id+' stationary throughout')
     if(card.id==='concept-several'){
      assert.ok(frame.list.some(o=>o.id==='cyclist'&&o.road))
      assert.ok(frame.list.some(o=>o.id==='otherWalker'&&o.road&&o.shown==='nothing'))
      assert.equal(frame.main?.id,'person')
     }
    }else{
     assert.ok(frame.main.marker,card.id)
    }
    const broken=structuredClone(r)
    broken.scene.caseId='999'
    assert.throws(()=>readRecipe(broken))
    const [item]=Object.values(driveOf(setup).items)
    assert.ok(item.from<=card.preview&&item.to>=card.preview)
   }
   const run={recipe:r,stops:r.stops.map(t=>({t,shownTime:t,said:[],missed:'Unsure',pedals:'Unsure',steering:'Unsure',action:'Not sure'})),id:'TEST',participant:'SYN',session:'S01',started:'2026-03-05T12:00:00Z',reason:'complete',finished:true,synthetic:true,condition:'SIM',elapsed:card.duration,shownTime:card.duration,phase:'end'}
   const rows=runRows(run)
   assert.ok(rows.length&&rows.every(row=>row.planned_duration_s===card.duration&&row.world_source==='SIMULATED'&&row.camera_view==='driver'))
   if(concept)assert.ok(rows.every(row=>row.encounter===card.id&&row.setup_id===id),card.id+' missing export provenance')
   assert.equal(validateStudy(arWorkbench(run)).sources[0].rows.length,card.duration*10)
   if(['18','leftwalk','hiddenqueue'].includes(card.caseId)){
    const early=({18:26,leftwalk:26.2,hiddenqueue:24.8})[card.caseId]-driveOf(setup).offset
    const blocked=presentation(early,setup,steps).list[0]
    assert.equal(blocked.road,true)
    assert.equal(blocked.car,false)
    assert.equal(blocked.reason,'Centre hidden by van')
    assert.equal(blocked.shown,'nothing')
    const visible=setupFrom(r)
    visible.items.van={road:false,car:false,driver:false}
    assert.equal(presentation(early,visible).list[0].car,true)
   }
   if(['doors','construction','walker','headlights','concept-several','concept-hidden'].includes(card.id)){
    await click('#arPlay')
    await page.waitForFunction(()=>Number(document.querySelector('#arTime').value)>0&&Number(document.querySelector('#arTime').value)<3)
    await click('#arPlay')
    await q('#arTime').fill(String(card.preview))
    for(const seconds of [15,60,30]){
     await q('#arDuration').selectOption(String(seconds))
     assert.equal(+await q('#arTime').getAttribute('max'),seconds)
     const [updated]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
     const r2=readRecipe(JSON.parse(readFileSync(await updated.path())))
     const s2=setupFrom(r2),d2=driveOf(s2)
     assert.equal(r2.scene.seconds,seconds)
     assert.deepEqual(r2.stops,[d2.preview])
     assert.equal(d2.preview+d2.offset,driveOf(setup).preview+driveOf(setup).offset)
     assert.equal(recipeID(r2),await q('#arID').innerText())
     if(seconds===30)assert.deepEqual(r2,r)
     assert.throws(()=>readRecipe({...r2,stops:[seconds]}))
    }
   }
   const raw=await road.evaluate(c=>c.toDataURL())
   await q('#arTime').fill(String(Math.round(card.preview*10-1)/10))
   await q('#arTime').fill(String(card.preview))
   if(!apple)assert.ok(await road.evaluate((c,before)=>c.toDataURL()===before,raw),'rewind '+card.id)
   await click('[data-page=compare]')
   assert.equal(await q('#arRoadB').getAttribute('data-road-view'),'3d')
   assert.equal(+(await q('#arTime').inputValue()),card.preview)
  }
  if(++rendered%5===0)console.log('Checked',rendered,card.id)
  await click(gallery)
 }
 assert.equal(rendered,conceptsOnly?28:78)
 if(!capture){
  // Exercise native lazy loading even when automation clicked a far-away
  // card before the browser had scrolled it into the loading margin.
  for(const img of await q('#arGalleryGrid img').all()){
   if(!await img.evaluate(e=>e.naturalWidth)){
    await img.scrollIntoViewIfNeeded()
    await img.evaluate(e=>e.decode())
   }
  }
  assert.equal(await q('.agMissing').count(),0)
  assert.deepEqual(await q('#arGallery img').evaluateAll(imgs=>imgs.filter(x=>x.naturalWidth!==576).map(x=>[x.src.slice(0,90),x.naturalWidth])),[])
 }
 assert.deepEqual(errors,[])
 console.log('PASS',rendered,'individual scenarios and',recipes.size,'unique setups',capture?'· captured previews':'· save, exports, replay and comparison')
}finally{await browser.close()}
