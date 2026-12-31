import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {fresh,drives} from '../ar-drive.js'
import {newScene,newWorks,atDistance,siteConflicts} from '../ar-scene-config.js'
import {makeRecipe,readRecipe,recipeID,fromCode,toCode,setupFrom} from '../ar-recipe.js'
import {runRows} from '../ar-study.js'
import {presentation,width} from '../ar-presentation.js'
import {studyCamera} from '../ar-study-world.js'
import {Vector3} from 'three'
const setup={...fresh(),scene:{...newScene(),works:newWorks()}}
const recipe=makeRecipe(setup,[8.6,26,39])
assert.equal(recipe.version,2)
assert.deepEqual(fromCode(toCode(recipe)),recipe)
assert.deepEqual(makeRecipe(setupFrom(recipe),recipe.stops),recipe)
assert.deepEqual(siteConflicts(setup),[])
assert.deepEqual(siteConflicts({...setup,scene:{...setup.scene,works:{...newWorks(),side:'left'}}}),['Motorbike from behind'])
assert.equal(atDistance(drives[0],120),8.6)
for(const patch of [{side:'off'},{equipment:'random'},{length:0},{start:'120'},{start:-2},{start:9999},{barrier:null},{extra:1}]){
 const other=structuredClone(recipe)
 Object.assign(other.scene.works,patch)
 assert.throws(()=>readRecipe(other))
}
for(const patch of [{weather:'storm'},{light:1},{route:'invalid'},{works:false}]){
 const other=structuredClone(recipe)
 Object.assign(other.scene,patch)
 assert.throws(()=>readRecipe(other))
}
const {scene,...legacy}=recipe
assert.throws(()=>readRecipe(legacy))
assert.throws(()=>readRecipe({...recipe,version:1}))
assert.notEqual(recipeID({...legacy,version:1}),recipeID(recipe))
const camera=studyCamera()
let n=0
for(const t of [9,18,26,27.4,39,57.5]){
 const s=presentation(t,{...setup,style:'all'})
 for(const o of s.told.filter(o=>o.marker)){
  const p=new Vector3(5.75+o.x,0,-o.z).project(camera)
  assert.ok(Math.abs((p.x+1)*width/2-o.marker.x)<1e-6&&Math.abs((1-p.y)*50-o.marker.y)<1e-6,o.id)
  n++
 }
}
assert.ok(n>=5)
const [row]=runRows({recipe,stops:[]})
assert.deepEqual([row.route,row.weather,row.taper_start_m,row.work_zone_side,row.equipment],['city','Clear',120,'right','excavator'])
console.log('PASS 3D projection on '+n+' targets, scene validation, conflict detection, legacy identity, export metadata')
const useWebkit=process.argv.includes('--webkit')
const dir='tools/.checks/ar-builder'+(useWebkit?'-webkit':'')+'/'
mkdirSync(dir,{recursive:true})
const browser=useWebkit?await webkit.launch():await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)})
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-240))})
 page.setDefaultTimeout(16000)
 const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
 const q=s=>page.locator(s),click=s=>q(s).click(),set=(s,v)=>q(s).selectOption(v)
 const shot=name=>page.screenshot({path:dir+name+'.png'})
 await page.goto(new URL('?lab=ar&scene=works',root).href,{timeout:90000})
 await q('#arRoad[data-road-view="3d"]').waitFor({timeout:60000})
 await page.evaluate(()=>document.fonts.ready)
 await shot('editor')
 assert.equal(await q('#arID').innerText(),recipeID(recipe))
 assert.equal(await q('#arTime').inputValue(),'8.6')
 const pixels=()=>q('#arRoad').evaluate(c=>c.toDataURL())
 const first=await pixels()
 await q('#arRoad').evaluate(c=>{window.initial=c.getContext('2d').getImageData(0,0,c.width,c.height).data})
 await click('#arStudyExpand');await shot('expanded')
 await page.keyboard.press('Escape')
 assert.ok(await q('#arSite').isVisible())
 await click('#arCloseLeft')
 assert.ok(await q('#arConflict').isVisible())
 assert.ok(await q('#arStart').isDisabled())
 await click('#arRelocate')
 assert.ok(await q('#arConflict').isHidden())
 assert.ok(await q('#arStart').isEnabled())
 await set('#arEquipment','truck')
 await set('#arBarrier','cones')
 await q('#arSiteLength').fill('40')
 await set('#arClimateChoice','Rain')
 await set('#arLight','dusk')
 await click('#arStudyExpand');await shot('truck')
 await click('#arStudyExpand')
 await set('#arRoute','alpine')
 await set('#arLight','day')
 await set('#arClimateChoice','Snow')
 await click('#arStudyExpand');await shot('snow');await click('#arStudyExpand')
 assert.ok(first!==(await pixels()))
 const [save]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
 const bytes=readFileSync(await save.path())
 const stored=readRecipe(JSON.parse(bytes))
 assert.equal(stored.scene.works.length,40)
 assert.equal(stored.scene.works.side,'left')
 assert.equal(stored.scene.weather,'Snow')
 const id=recipeID(stored)
 await click('#arNext');assert.ok(await q('#arEditor').isHidden())
 await click('#arSingle');assert.equal(await q('#arID').innerText(),id)
 await set('#arPreset','normal')
 await q('#arLoad').setInputFiles({name:'setup.json',mimeType:'application/json',buffer:bytes})
 await page.waitForFunction(id=>document.querySelector('#arID').textContent===id,id)
 await click('[data-page=compare]');await shot('compare')
 assert.equal(await q('#arRoadB').getAttribute('data-road-view'),'3d')
 await click('[data-page=build]');await set('#arPreset','normal')
 assert.equal(await q('#arClimateChoice').inputValue(),'Snow','changing a scenario preserves the lighting and road')
 await set('#arPreset','works')
 assert.equal(await q('#arRoute').inputValue(),'alpine')
 await set('#arRoute','city');await set('#arClimateChoice','Clear')
 assert.equal(await q('#arID').innerText(),recipeID(recipe))
 assert.equal(await q('#arTime').inputValue(),'8.6')
 const diff=await q('#arRoad').evaluate(c=>{
  const before=window.initial,after=c.getContext('2d').getImageData(0,0,c.width,c.height).data
  let changed=0,large=0,max=0,x0=c.width,x1=-1,y0=c.height,y1=-1
  for(let i=0;i<before.length;i+=4){
   const delta=Math.max(...[0,1,2].map(n=>Math.abs(before[i+n]-after[i+n])))
   if(!delta)continue
   max=Math.max(max,delta);changed++
   if(delta<16)continue
   large++
   const x=(i/4)%c.width,y=Math.floor(i/4/c.width)
   x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
  }
  return {changed,large,max,x0,x1,y0,y1}
 })
 console.log('Return frame pixel differences',diff)
 await shot('repeated')
 // WebKit can round the final canvas blend by one 8-bit channel value.
 if(useWebkit)assert.ok(diff.max<=1,'WebKit compositing rounding')
 else assert.equal(diff.changed,0,'construction repeat')
 await click('#arApproach')
 await page.waitForFunction(()=>+document.querySelector('#arTime').value>6.1)
 await click('#arPlay')
 await q('#arTime').fill('9.5')
 for(const [w,h] of [[320,690],[390,844],[844,390],[1024,768],[1440,940]]){
  await page.setViewportSize({width:w,height:h})
  await q('#labBody').evaluate(el=>el.scrollTop=0)
  await shot('editor-'+w)
  if(w===390){
   await q('#arEquipment').scrollIntoViewIfNeeded()
   await shot('editing-mobile')
   const rect=await q('#arRoad').boundingBox(),controls=await q('#arEquipment').boundingBox()
   assert.ok(rect.y>=0&&rect.y+rect.height<controls.y&&controls.y+controls.height<=h)
  }
  const overflow=await q('#labStudio').evaluate(e=>[e,...e.querySelectorAll('#labBody,#arLab,.arPanel,button,summary,select,#arLayout,#arSite')].filter(o=>o.clientWidth&&o.scrollWidth>o.clientWidth+2).map(o=>[o.id||o.textContent.slice(0,20),o.scrollWidth,o.clientWidth]))
  assert.deepEqual(overflow,[],w+' px clipping '+JSON.stringify(overflow))
  await click('#arStudyExpand')
  await shot('wide-'+w)
  assert.ok(await q('#arStudyExpand').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight+.1))
  assert.ok(await q('#arRoad').evaluate(b=>b.getBoundingClientRect().top>=-.1))
  await click('#arStudyExpand')
 }
 await set('#arRoute','classic')
 assert.equal(await q('#arRoad').getAttribute('data-road-view'),'classic')
 assert.deepEqual(errors,[])
 console.log('PASS 3D editor, change equipment, placement, conflict recovery, rain/snow, seek, expand/escape, real setup file download/reload, comparison, five sizes, classic switch')
}finally{await browser.close()}
