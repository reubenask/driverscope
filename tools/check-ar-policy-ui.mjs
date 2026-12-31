import {studioBrowser} from './studio.mjs'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {readRecipe,recipeID} from '../ar-recipe.js'
import {relayExample} from '../ar-policy-panel.js'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-policy/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1440,height:940}})
 const errors=[]
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push(e.message))
 const q=s=>page.locator(s),click=s=>q(s).click(),set=(sel,value)=>q(sel).selectOption(value)
 const shot=async(name,el=page)=>el.screenshot({path:dir+name+'.png'})
 const status=()=>q('#arPolicyReadout').innerText()
 const choose=(key,value)=>set('[data-policy='+key+']',value)
 const time=t=>q('#arTime').fill(String(t))
 const noOverflow=async()=>{
  const clipped=await q('#labStudio').evaluate(d=>[d,...d.querySelectorAll('#arLab,#labBody,#arExperiments,#arExperiments label,#arExperiments select,#arExperiments button,#arPolicyCompare,#arPolicyCompare select,#arPolicyReadout')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+3).map(el=>[el.id,el.dataset.policy,el.scrollWidth,el.clientWidth]))
  assert.deepEqual(clipped,[])
 }
 await page.goto(new URL('?lab=ar',root).href,{timeout:90000})
 await q('#arRoad').waitFor({timeout:90000})
 await click('#arExperiments > summary')
 await choose('policy','adaptive')
 await choose('zone','away')
 assert.match(await status(),/Away · priority/)
 const quality=q('[data-policy=quality]')
 await quality.fill('40');await quality.blur()
 assert.match(await status(),/Fallback/)
 await click('#arConnected > summary')
 await click('#arRelayExample')
 assert.equal(await q('#arID').innerText(),recipeID(relayExample()))
 assert.equal(await q('#arRoad').getAttribute('data-road-view'),'3d')
 assert.match(await status(),/cyclist · confirmed · 200 ms/)
 assert.match(await q('#arNow').innerText(),/Relay/)
 await shot('hidden',q('#arRoad'))
 await time(17)
 assert.match(await status(),/corroborated/)
 await shot('emerged',q('#arRoad'))
 await time(15)
 for(const v of ['uncertain','conflict','missing','gap']){
  await choose('relay',v)
  assert.match(await status(),new RegExp(v==='gap'?'stale':v))
 }
 await choose('relay','confirmed')
 const [save]=await Promise.all([page.waitForEvent('download'),click('#arFile')])
 const bytes=await save.createReadStream(),chunks=[]
 for await(const chunk of bytes)chunks.push(chunk)
 const json=Buffer.concat(chunks)
 assert.deepEqual(readRecipe(JSON.parse(json.toString())),relayExample())
 await choose('relay','missing')
 await q('#arLoad').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:json})
 await page.waitForFunction(()=>document.getElementById('arPolicyReadout').innerText.includes('confirmed'))
 await click('#arOptics > summary')
 const unique=new Set()
 for(const v of ['cluster','hud','band','spatial']){
  await choose('cockpit',v)
  unique.add(await q('#arRoad').evaluate(c=>c.toDataURL()))
  await shot(v,q('#arRoad'))
 }
 assert.equal(unique.size,4)
 await choose('cockpit','hud')
 for(const [width,height] of [[1440,940],[1024,768],[844,390],[390,844],[320,740]]){
  await page.setViewportSize({width,height})
  await q('[data-policy=cockpit]').scrollIntoViewIfNeeded()
  await noOverflow()
  await shot('controls-'+width)
 }
 await page.setViewportSize({width:1440,height:940})
 const id=await q('#arID').innerText()
 await click('[data-page=compare]')
 for(const [key,val] of [['relay','off'],['cockpit','band'],['policy','priority']]){
  await set('#arCompareBy',key)
  await set('#arCompareChoice',val)
  assert.equal(await q('#arAlt').inputValue(),'quiet')
  if(key==='relay')assert.equal(await q('.arWindscreens').evaluate(root=>{const [a,b]=root.querySelectorAll('canvas');return a.toDataURL()===b.toDataURL()}),false)
  await shot('compare-'+key)
 }
 for(const [width,height] of [[390,844],[844,390],[1024,768],[1440,940]]){
  await page.setViewportSize({width,height})
  await noOverflow()
 }
 await click('[data-page=build]')
 assert.equal(await q('#arID').innerText(),id)
 assert.deepEqual(errors,[])
 console.log('PASS researcher controls, gaze fallback, hidden cyclist, message states, saved recipe, four matched displays, comparison and five screen layouts')
}finally{await browser.close()}
