import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
import {fresh} from '../ar-drive.js'
import {makeRecipe,toCode} from '../ar-recipe.js'
import Papa from 'papaparse'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href,dir='tools/.checks/ar/',errors=[]
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message))
 const el=(s,o)=>page.locator(s,o),click=s=>el(s).click(),button=(name,exact=true)=>page.getByRole('button',{name,exact}),shot=n=>page.screenshot({path:dir+n+'.png'})
 const go=async q=>{await page.goto(new URL(q,root).href,{timeout:90000});await el('body[data-ready=yes]').waitFor({timeout:90000})}
 await go('?time=2')
 await click('#toolsButton');await click('#group-interaction');await el('#tool-ar').waitFor();await shot('menu');await click('#tool-ar');await click('#arStudy');await el('#arLab').waitFor()
 assert.ok(await el('#arLab [data-page=drive]').isVisible(),'Drive action available beside the study controls')
 assert.equal(await el('#arLab [data-page=build]').getAttribute('aria-pressed'),'true')
 const id=await el('#arID').innerText()
 await el('#arTime').fill('26');await shot('build')
 const row=el('.arRow',{hasText:'Person crossing'});await row.getByRole('button',{name:'Detected'}).click()
 assert.equal(await row.locator('> span').innerText(),'Missed detection');assert.ok(await row.getByRole('button',{name:'Allow cue'}).isDisabled());assert.notEqual(await el('#arID').innerText(),id)
 await row.getByRole('button',{name:'Detected'}).click();assert.equal(await el('#arID').innerText(),id)
 await button('Cyclist').click();await el('#arRest').selectOption('unshown');await shot('alone');await click('#arEvery')
 await click('#arStart');assert.match(await el('#arIssue').innerText(),/participant code/)
 console.log('PASS menu, switches, one item alone')
 // A link brings back the same setup, and a damaged link does no harm.
 const setup=fresh();setup.items.lead={road:true,car:false,driver:false};const recipe=makeRecipe(setup,[3],'line')
 await go('?lab=ar&recipe='+toCode(recipe));await el('#arLab').waitFor();assert.match(await el('#arNote').innerText(),/loaded/);assert.equal(await el('.arRow').first().locator('> span').innerText(),'Missed detection')
 // One stop as a participant
 const remember=el('#arRemember')
 const options=el('details:not([open]):has(#arRemember)>summary')
 if(await options.count())await options.first().click()
 assert.equal(await remember.isChecked(),false)
 await remember.check()
 await el('#arPractice').uncheck()
 await el('#arPerson').fill('P01');await click('#arStart');await shot('begin');await button('Begin').click();await page.keyboard.press('Escape');assert.ok(await el('.arRun').isVisible())
 await el('.arLine').waitFor({timeout:40000});assert.equal(await el('.arStage').isVisible(),false);assert.doesNotMatch(await el('.arRun').innerText(),/No AR|Line only|marker|misses|setup/i)
 assert.equal(await el('.arRun .arOwners').count(),0)
 const box=await el('.arLine button').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await shot('tap')
 assert.ok(await el('.arRun .arForward').isDisabled())
 await button('Car').click();await click('.arRun .primary')
 assert.ok(await button('Continue').isDisabled())
 const group=name=>page.getByRole('group',{name});await group('Car: did the car').getByRole('button',{name:'Yes'}).click();await group('Was there anything').getByRole('button',{name:'No',exact:true}).click();await group('What would you').getByRole('button',{name:'Slow down'}).click()
 const confidence=page.getByRole('slider',{name:'How sure'})
 assert.ok(await button('Continue').isDisabled());await confidence.fill('80')
 assert.ok(await button('Continue').isDisabled())
 const choose=(where,name)=>group(where).getByRole('button',{name,exact:true}).click()
 await choose('Who controlled steering','Driver')
 assert.ok(await button('Continue').isDisabled())
 await choose('Who controlled the pedals','Unsure')
 assert.ok(await button('Continue').isEnabled())
 await choose('Was there anything','Unsure')
 assert.ok(await confidence.isDisabled());assert.ok(await button('Continue').isEnabled())
 await choose('Was there anything','No')
 assert.ok(await button('Continue').isDisabled(),'a changed answer needs its own confidence')
 await confidence.fill('80');await shot('belief');await button('Continue').click()
 await click('.arQuit');assert.doesNotMatch(await el('.arRun').innerText(),/P01|Assumed the car/);await button('Researcher · Review results').click();await el('.arStop').waitFor();await shot('results');assert.match(await el('.arStop').innerText(),/Recalled · Assumed the car detected it/)
 const download=async name=>{
  const [file]=await Promise.all([page.waitForEvent('download'),button(name).click()])
  return readFileSync(await file.path(),'utf8')
 }
 const csv=Papa.parse(await download('Save all as CSV'),{header:true,skipEmptyLines:true})
 assert.deepEqual(csv.errors,[])
 const lead=csv.data.find(row=>row.participant==='P01'&&row.item==='lead')
 assert.ok(lead)
 assert.deepEqual(['in_road','car_noticed','shown_as','true_place','reported','reported_kind','reported_place'].map(k=>lead[k]),['yes','no','nothing','ahead','yes','car','ahead'])
 const data=JSON.parse(await download('Save backup'))
 const run=(data.runs??data).find(r=>r.participant==='P01')
 assert.equal(run.finished,false)
 assert.equal(run.stops.length,1)
 const [answer]=run.stops
 assert.deepEqual([answer.t,answer.shownTime,answer.steering,answer.pedals,answer.missed,answer.missedSure,answer.sure],[3,3,'Driver','Unsure','No',80,80])
 assert.ok([answer.firstMs,answer.beliefMs,answer.totalMs].every(x=>Number.isInteger(x)&&x>=0))
 assert.ok(answer.firstMs+answer.beliefMs<=answer.totalMs+1)
 console.log('PASS exact stop frame, delayed authority questions, separate uncertainty, revised confidence, timings and backup')
 await go('?lab=ar&recipe=broken');assert.match(await el('#arNote').innerText(),/damaged/);await click('[data-page=results]');assert.match(await el('.arBar').innerText(),/P01/)
 console.log('PASS link, participant run, results, CSV and saved after reload')
 for(const [w,h] of [[1024,768],[390,844],[844,390]]){
  await page.setViewportSize({width:w,height:h});await click('[data-page=build]');await shot('build-'+w)
  const wide=await page.evaluate(()=>[...document.querySelectorAll('#labBody,#arLab,.labTabs,.labTabs button,#arLab button,#arLab select')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>(e.id||e.textContent)+' '+e.scrollWidth+'>'+e.clientWidth));assert.deepEqual(wide,[],'too wide at '+w)
 }
 assert.deepEqual(errors,[]);console.log('PASS three screen sizes, no page errors')
}finally{await browser.close()}
