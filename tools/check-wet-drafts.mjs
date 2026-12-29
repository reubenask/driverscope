import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {blankStudy} from '../wet-example.js'
import {freeze} from '../wet-freeze.js'

const url=new URL('workbench.html', process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href
const dir='tools/.checks/workbench/'
mkdirSync(dir,{recursive:true})
const name='driverscope-workbench-recovery'
const fixture=blankStudy('Fictional road study','TEST-01')
fixture.sources=[{id:'one',label:'Synthetic speed',filename:'local.csv',sheet:'Input',provenance:'SIMULATED',timeUnit:'s',timeIndex:0,
 anchors:[{local:3,study:0}],headers:['time','speed','quality'],rateHz:1,
 channels:[{key:'speed',column:1,unit:'m/s',validityIndex:2,qualityRule:{kind:'numeric',unit:'unitless',op:'>',threshold:0}}],
 rows:[[3,0,1],[4,null,0],[5,18.75,0.5]],videoStart:3}]
fixture.annotations=[{id:'ev',type:'point',start:1,end:null,label:'Cue',notes:'No video supplied',rater:'DEMO'}]
fixture.freeze=await freeze(fixture,'Single synthetic fixture','exploratory',null,'2000-01-01T00:00:00.000Z')
const browser=await studioBrowser()
const errors=[]
async function open(width=1280,init,context){
 const page=context?await context.newPage():await browser.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600})
 page.setDefaultTimeout(7500)
 page.on('pageerror',err=>errors.push(err.message))
 if(!process.env.PREVIEW_URL)await page.route(url,r=>r.fulfill({contentType:'text/html',path:'workbench.html'}))
 // Catch regressions without giving access to any camera or permissions.
 await page.addInitScript(()=>{
  window.mediaCalls=0
  window.bodyReads=0
  const get=IDBObjectStore.prototype.get
  IDBObjectStore.prototype.get=function(key){
   if(key==='snapshot')window.bodyReads++
   return get.call(this,key)
  }
  if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaCalls++;throw Error('Unexpected camera access')}
 })
 if(init)await page.addInitScript(init)
 await page.goto(url)
 return page
}
async function inspect(page){
 return page.evaluate(async name=>{
  if(!(await indexedDB.databases()).some(db=>db.name===name))return null
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open(name)
   open.onerror=()=>reject(open.error)
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('draft'),store=tx.objectStore('draft')
    const stamp=store.get('stamp'),snapshot=store.get('snapshot'),count=store.count()
    tx.oncomplete=()=>{db.close();resolve({stamp:stamp.result,snapshot:snapshot.result,count:count.result})}
   }
  })
 },name)
}
async function capture(page,label){
 await page.evaluate(()=>document.fonts.ready)
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout overflow '+label)
 await page.screenshot({path:dir+'draft-'+label+'.png'})
}
async function exported(page){
 const [file]=await Promise.all([page.waitForEvent('download'),page.click('#saveStudy')])
 return readFileSync(await file.path(),'utf8')
}
const useButton=(page,name)=>page.getByRole('button',{name,exact:true}).click()
const ready=page=>page.locator('#draftLabel').filter({hasText:/^Auto-save off$/}).waitFor()
const saved=page=>page.locator('#draftStatus, #draftLabel').filter({hasText:/Auto-save on · Saved/}).waitFor()
const expand=async page=>{
 if(!await page.locator('#recovery').evaluate(node=>node.open))await page.press('#recovery summary','Enter')
}
const edit=async(page,title)=>{
 await page.fill('#name',title)
 await page.click('.intro .primary')
}
const dialog=async(page,button,yes)=>{
 const [text]=await Promise.all([
  page.waitForEvent('dialog').then(async d=>{await (yes?d.accept():d.dismiss());return d.message()}),
  page.click(button)
 ])
 return text
}
try{
 for(const width of [1440,390,320]){
  const page=await open(width)
  await ready(page)
  assert.equal(await inspect(page),null)
  await capture(page,'off-'+width)
  await page.locator('#files').setInputFiles({name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
  await page.locator('[aria-current=step][data-step=review]').waitFor()
  await page.locator('#draftStatus').filter({hasText:'Auto-save off'}).waitFor()
  await page.click('#draftStatus')
  assert.ok(await page.locator('#recovery[open] #draftEnable').isVisible())
  assert.equal(await inspect(page),null,'opening recovery settings does not start saving')
  await page.click('[data-step=sources]')
  await page.locator('.source input[type=file]').setInputFiles({name:'empty-fixture.webm',mimeType:'video/webm',buffer:Buffer.from('synthetic-marker')})
  assert.match(await page.innerText('.source'),/attached/)
  await page.click('[data-step=study]')
  await edit(page,'Fictional before opt-in')
  const baseline=await exported(page)
  assert.deepEqual(JSON.parse(baseline),{...fixture,name:'Fictional before opt-in'})
  assert.equal(await inspect(page),null)
  await page.click('[data-step=study]')
  await expand(page)
  assert.match(await page.innerText('#recovery'),/sensitive raw measurements.*same origin.*shared devices/s)
  await useButton(page,'Enable auto-save')
  await saved(page)
  const record=await inspect(page)
  assert.equal(record.snapshot,baseline)
  assert.equal(record.count,2)
  assert.deepEqual(Object.keys(record.stamp).sort(),['at','id'])
  assert.doesNotMatch(record.snapshot,/blob:|synthetic-marker|empty-fixture|cameraConsent/)
  const title='Fictional updated · '+width
  await edit(page,title)
  await saved(page)
  assert.match(await page.innerText('#saveStudy'),/•/)
  const expected=JSON.stringify({...fixture,name:title})
  assert.equal((await inspect(page)).snapshot,expected)
  await capture(page,'saved-'+width)
  let dirty=false
  page.once('dialog',d=>{dirty=d.type()==='beforeunload';return d.accept()})
  await page.reload()
  assert.ok(dirty,'auto-save must not suppress the warning for unexported changes')
  await page.locator('#draftRestore').waitFor()
  assert.equal(await page.evaluate(()=>window.bodyReads),0,'read only the timestamp and revision until explicit restore')
  assert.equal(await page.inputValue('#name'),'')
  assert.doesNotMatch(await page.innerText('#bench'),/Fictional updated|Synthetic speed/)
  await capture(page,'available-'+width)
  await useButton(page,'Restore draft')
  await page.locator('#notice').filter({hasText:'Reattach any videos'}).waitFor()
  assert.equal(await page.evaluate(()=>window.bodyReads),1)
  assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector('#recovery summary')),true)
  assert.equal(await page.inputValue('#name'),title)
  assert.match(await page.innerText('#draftLabel'),/Auto-save off/)
  assert.equal(await exported(page),expected)
  await page.click('[data-step=sources]')
  assert.doesNotMatch(await page.innerText('.source'),/· attached/)
  await page.click('[data-step=study]')
  await expand(page)
  await useButton(page,'Resume auto-save')
  await saved(page)
  await useButton(page,'Turn off auto-save')
  await edit(page,'Only in memory')
  assert.equal((await inspect(page)).snapshot,expected)
  await page.click('[data-step=study]')
  await expand(page)
  assert.match(await dialog(page,'#draftRestore',false),/unsaved/)
  assert.equal(await page.inputValue('#name'),'Only in memory')
  await dialog(page,'#draftDelete',false)
  assert.equal((await inspect(page)).snapshot,expected)
  await dialog(page,'#draftDelete',true)
  await ready(page)
  assert.equal((await inspect(page)).count,0)
  assert.equal(await exported(page),JSON.stringify({...fixture,name:'Only in memory'}))
  await page.reload()
  await ready(page)
  assert.equal(await page.locator('#draftRestore').isVisible(),false)
  assert.equal(await page.evaluate(()=>window.mediaCalls),0)
  await page.close()
  console.log('PASS '+width+'px · default off, explicit restore after reload, raw/quality/freeze/export parity, no media retention, disable, dirty and delete guards')
 }
 const denied=await open(390,()=>Object.defineProperty(window,'indexedDB',{get(){throw new DOMException('Denied','SecurityError')}}))
 await denied.locator('#draftError').filter({hasText:'unavailable'}).waitFor()
 await capture(denied,'unavailable')
 await edit(denied,'Volatile study')
 assert.equal(JSON.parse(await exported(denied)).name,'Volatile study')
 await denied.close()
 const page=await open()
 await ready(page)
 await expand(page)
 await useButton(page,'Enable auto-save')
 assert.equal(await inspect(page),null,'blank startup has no saved content')
 await edit(page,'Preserve A')
 await saved(page)
 await page.click('#draftStatus')
 await page.evaluate(()=>{
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(value,key){
   if(key==='stamp')throw new DOMException('Simulated full disk','QuotaExceededError')
   return put.call(this,value,key)
  }
 })
 await edit(page,'Local changes B')
 await page.locator('#draftStatus').filter({hasText:'Check recovery'}).waitFor()
 assert.equal(JSON.parse((await inspect(page)).snapshot).name,'Preserve A')
 await page.click('#draftStatus')
 assert.match(await page.innerText('#draftError'),/storage is full/)
 assert.equal(JSON.parse(await exported(page)).name,'Local changes B')
 await page.click('#newStudy')
 assert.equal(await page.locator('#draftEnable').isVisible(),false)
 await edit(page,'Another study')
 assert.equal(JSON.parse((await inspect(page)).snapshot).name,'Preserve A')
 await page.close()
 console.log('PASS blocked storage, atomic quota rollback, manual export fallback, new study cannot overwrite existing draft')

 const context=await browser.newContext()
 const first=await open(1280,null,context)
 await ready(first)
 await expand(first)
 await useButton(first,'Enable auto-save')
 await edit(first,'First tab')
 await saved(first)
 await first.click('#draftStatus')
 const second=await open(1280,null,context)
 await useButton(second,'Restore draft')
 await second.locator('#notice').filter({hasText:'Draft restored'}).waitFor()
 await expand(second)
 await useButton(second,'Resume auto-save')
 await saved(second)
 await edit(second,'New revision')
 await saved(second)
 await second.click('#draftStatus')
 await edit(first,'Stale save')
 await first.locator('#draftStatus').filter({hasText:'Check recovery'}).waitFor()
 assert.equal(JSON.parse((await inspect(first)).snapshot).name,'New revision')
 assert.equal(JSON.parse(await exported(first)).name,'Stale save')
 await first.click('#draftStatus')
 assert.match(await first.innerText('#draftError'),/another tab/)
 await dialog(first,'#draftDelete',true)
 await ready(first)
 await edit(second,'Attempted resurrection')
 await second.locator('#draftStatus').filter({hasText:'Check recovery'}).waitFor()
 assert.equal((await inspect(second)).count,0,'a stale tab cannot recreate a deleted draft')
 await context.close()
 console.log('PASS two-tab overwrite and deletion conflicts preserve the active study and the latest local revision')

 const damaged=await open()
 await ready(damaged)
 await damaged.locator('#files').setInputFiles({name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
 await damaged.locator('[aria-current=step][data-step=review]').waitFor()
 await damaged.click('[data-step=study]')
 await expand(damaged)
 await useButton(damaged,'Enable auto-save')
 await saved(damaged)
 await damaged.click('[data-step=sources]')
 await damaged.locator('section.source input[type=number]').evaluate(field=>{
  for(const start of [4,5,6]){
   field.value=String(start)
   field.dispatchEvent(new Event('change'))
  }
 })
 await saved(damaged)
 const recent=JSON.parse((await inspect(damaged)).snapshot)
 assert.equal(recent.sources[0].videoStart,6,'rapid edits to an active source must save the latest value')
 recent.freeze.text=recent.freeze.text.replace('Single synthetic fixture','Undeclared changes')
 await damaged.evaluate(({name,snapshot})=>new Promise((resolve,reject)=>{
  const open=indexedDB.open(name)
  open.onsuccess=()=>{
   const db=open.result,tx=db.transaction('draft','readwrite')
   tx.objectStore('draft').put(snapshot,'snapshot')
   tx.oncomplete=()=>{db.close();resolve()}
   tx.onabort=()=>reject(tx.error)
  }
 }),{name,snapshot:JSON.stringify(recent)})
 await damaged.click('[data-step=study]')
 await expand(damaged)
 await useButton(damaged,'Turn off auto-save')
 await useButton(damaged,'Restore draft')
 await damaged.locator('#draftError').filter({hasText:'Could not restore'}).waitFor()
 assert.deepEqual(JSON.parse(await exported(damaged)),{...fixture,sources:[{...fixture.sources[0],videoStart:6}]})
 await damaged.close()
 console.log('PASS coalesced rapid edits, damaged frozen-plan rejection and preservation of the open study')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
