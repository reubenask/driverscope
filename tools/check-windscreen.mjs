import {moments} from '../ar-scenes.js'
import {studioBrowser} from './studio.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-city/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:910},hasTouch:true})
 page.setDefaultTimeout(13000)
 const q=s=>page.locator(s),click=s=>q(s).click(),paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 const shot=async n=>{await paint();await page.screenshot({path:dir+n+'.png'})}
 const time=()=>q('#time').inputValue()
 const seek=async t=>{await q('#time').fill(String(t));await paint()}
 const scene=async name=>{await q('#arExperience').selectOption(name);await shot(name)}
 const hash=async()=>createHash('sha256').update(await q('#webgl').evaluate(c=>c.toDataURL())).digest('hex')
 const clear=async selector=>{
  const blocked=await page.locator(selector).evaluateAll(list=>list.filter(el=>{
    const r=el.getBoundingClientRect()
    if(!r.width)return false
    return r.x<0||r.y<0||r.right>innerWidth+1||r.bottom>innerHeight+1||!el.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5))
  }).map(e=>e.id||e.textContent))
  assert.deepEqual(blocked,[],selector+' unreachable '+blocked)
 }
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-800))}})
 await page.goto(new URL('?time=1.2',root).href,{timeout:90000})
 await q('body[data-ready=yes]').waitFor({timeout:80000})
 const original=await q('#webgl').elementHandle()
 await click('#toolsButton');await click('#group-interaction');await click('#tool-ar')
 await q('#windscreenBar').waitFor()
 await shot('city');assert.equal(await time(),'1.2')
 const baseline=await hash()
 await click('[data-glass=off]');await shot('clear')
 assert.notEqual(await hash(),baseline,'HUD off should change the view')
 await click('[data-glass=map]');await shot('map')
 await click('[data-glass=route]');await paint()
 assert.equal(await hash(),baseline,'on/off must preserve the frame')
 await seek(1.23);assert.notEqual(await hash(),baseline)
 await seek(1.2);assert.equal(await hash(),baseline,'seek should be deterministic')
 assert.equal(await q('#arExperience option').count(),24)
 for(const [name,at] of Object.entries(moments)){
  if(name==='city')continue
  await scene(name)
  assert.equal(Number(await time()),at,name+' moment')
 }
 for(const [sceneName,t] of [['left',9.4],['right',13.37],['mirror',5.04]]){
  await q('#arExperience').selectOption(sceneName)
  await seek(t)
  await shot(sceneName+'-check')
  const still=await hash()
  await seek((t+.04).toFixed(2))
  assert.notEqual(await hash(),still)
  await seek(t)
  assert.equal(await hash(),still,sceneName+' mirror must seek consistently')
 }
 await scene('city')
 assert.equal(Number(await time()),moments.mirror,'City retains the current time')
 console.log('PASS all scene selections')
 await seek(1.2)
 await click('#arStudy');await q('#arLab').waitFor()
 await click('[data-page=drive]');await paint()
 assert.equal(await time(),'1.2')
 await click('#play')
 await page.waitForFunction(()=>+document.getElementById('time').value>1.5)
 await click('#arExpand');await q('body.phone-focus').waitFor()
 await shot('full')
 await click('#play')
 const paused=await time()
 assert.ok(+paused>1.5)
 await click('#bodyButton');await click('[data-body=orbit]');await click('[data-body=ar]');await click('#bodyButton');await paint()
 assert.equal(await time(),paused)
 assert.ok(await original.evaluate(n=>n===document.querySelector('#webgl')))
 await click('#focusExit');await paint()
 await click('#viewButton');await click('#viewCamerasToggle');await click('#viewCameras [data-view=orbit]')
 await click('#viewCameras [data-view=ar]');await click('#viewClose');await paint()
 assert.equal(await time(),paused)
 console.log('PASS home canvas reused, setup, orbit, glass, deterministic seek, expanded playback')
 await seek(1.2)
 await scene('left')
 await click('#arExpand')
 await q('body.phone-focus').waitFor()
 const start=await time()
 const checks={}
 for(const name of ['Clear','Rain','Snow','Fog','Clear']){
  await q('#arWeather').selectOption(name)
  await shot('compare-'+name)
  assert.equal(await time(),start)
  if(checks[name])assert.equal(await hash(),checks[name])
  checks[name]=await hash()
 }
 assert.equal(new Set(Object.values(checks)).size,4)
 await click('#focusExit');await page.waitForFunction(()=>!document.fullscreenElement)
 await scene('city');await seek(1.2)
 await click('#weatherButton');await click('[data-weather=Night]');await click('#weatherClose');await shot('night')
 await click('#weatherButton');await click('[data-weather=Studio]');await click('#weatherClose')
 for(const [name,condition] of [['junction','Rain'],['deer','Snow'],['fog','Fog'],['turn','Rain']]){
  await q('#arExperience').selectOption(name)
  await paint()
  const at=await time()
  await click('#weatherButton');await click('[data-condition='+condition+']');await click('#weatherClose')
  await shot(name+'-'+condition)
  assert.equal(at,await time())
 }
 await click('#weatherButton');await click('[data-weather=Studio]');await click('#weatherClose')
 await q('#arExperience').selectOption('city')
 for(const t of [5.4,9.5,13.4,17.4,24,34]){await seek(t);await shot('head-'+t)}
 await seek(1.2)
 for(const [width,height] of [[1440,910],[1024,768],[844,390],[568,320],[390,844],[320,680]]){
  await page.setViewportSize({width,height})
  await shot('drive-'+width)
  assert.ok((await q('#windscreenBar').boundingBox()).height<70,'Scene picker must leave road clear')
  await clear('#windscreenBar button,#arExperience,#viewButton,#play')
  if(width===568||width===390){await q('#arExperience').selectOption('walk');await shot('walk-'+width)}
  await click('#arExpand');await q('body.phone-focus').waitFor()
  await shot('large-'+width)
  assert.ok((await q('#windscreenBar').boundingBox()).height<105)
  await clear('#windscreenBar button,#arExperience,#arWeather,#focusExit,#play,#bodyButton,#supportButton')
  await click('#focusExit')
  await page.waitForFunction(()=>!document.fullscreenElement&&!document.webkitFullscreenElement)
  await q('#arExperience').selectOption('city')
  await seek(1.2)
  console.log('PASS '+width)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
