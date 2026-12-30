// A scheduled participant run from the researcher's side: practice, one full period, moving on, and leaving the page.
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href,dir='tools/.checks/ar-periods/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[],asked=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true})
 page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{asked.push(d.type());d.accept()})
 const q=(s,o)=>page.locator(s,o),button=name=>page.getByRole('button',{name,exact:true}),shot=n=>page.screenshot({path:dir+n+'.png'})
 const open=async()=>{await q('#arLab').waitFor({timeout:80000})}
 const choose=(name,answer)=>page.getByRole('group',{name}).getByRole('button',{name:answer,exact:true}).click()
 const judge=async()=>{
  await choose('Was there anything','Unsure');await choose('Who controlled steering','Driver');await choose('Who controlled the pedals','Driver')
  await choose('What would you','Slow down');await button('Continue').click()
 }
 await page.goto(new URL('?lab=ar',root).href,{timeout:90000});await open()
 assert.equal(await q('#arAnswer').inputValue(),'list')
 await button('4-drive study').click()
 assert.match(await q('#arAssign').innerText(),/Roster slot 1 · Period 1/);assert.equal(await q('#arNext').getAttribute('aria-pressed'),'true')
 assert.equal(await q('#arStops>div').count(),4);assert.equal(await q('.arRow:visible').count(),5)
 await shot('scheduled')
 // Changing a road user leaves the schedule, and one click returns to it.
 await q('.arRow',{hasText:'Motorbike'}).getByRole('button',{name:'Present'}).click();assert.match(await q('#arAssign').innerText(),/Outside study order/);assert.ok(await q('#arStart').isDisabled())
 await button('4-drive study').click()
 await q('#arProtocol summary').click();await q('#arAnswer').selectOption('line')
 // Stopping during practice records no answers and keeps the period ready to repeat.
 await q('#arPerson').fill('P01');await button('Start participant run').click();await shot('guide');await button('Start practice').click();await button('Stop').click()
 await button('Researcher · Review results').click();assert.match(await q('#arResults').innerText(),/ended before a response/);await q('[data-page=build]').click()
 assert.match(await q('#arAssign').innerText(),/Period 1/);assert.equal(await q('#arPerson').inputValue(),'P01')
 await button('Start participant run').click();await button('Start practice').click()
 const line=q('.arLine button');await line.waitFor({timeout:30000})
 const before=await line.boundingBox(),dark=()=>line.evaluate(b=>getComputedStyle(b).backgroundColor)
 assert.ok(await button('Car').isDisabled())
 await page.mouse.move(before.x+before.width/2,before.y+40);await page.waitForTimeout(350);assert.equal(await dark(),'rgb(21, 34, 42)')
 await page.mouse.click(before.x+before.width/2,before.y+40)
 assert.equal((await line.boundingBox()).y,before.y,'the line moved after a tap')
 await button('Car').click();assert.equal((await line.boundingBox()).y,before.y,'the line moved after an answer')
 await page.mouse.move(before.x+80,before.y+30);await page.waitForTimeout(350);await shot('answer');await button('That is everything').click()
 await choose('Car: did the car','Yes');await judge()
 await q('.arRun',{hasText:'Practice finished'}).waitFor();await shot('practice-done');await button('Begin').click()
 for(let i=0;i<4;i++){await button('I saw no road users or signs').waitFor({timeout:60000});await button('I saw no road users or signs').click();await judge()}
 await button('Finish').waitFor({timeout:60000});assert.equal(await button('Stop').count(),0);await button('Finish').click();await shot('handoff')
 await button('Researcher · Set up period 2').click()
 assert.match(await q('#arAssign').innerText(),/Roster slot 1 · Period 2/);assert.equal(await q('#arPerson').inputValue(),'P01')
 await q('[data-page=results]').click();await shot('results')
 const heads=(await q('.arStop h2').allInnerTexts()).join('\n')
 for(const name of ['Unmarked road user','Missed by the car','False alarm','Empty road'])assert.ok(heads.includes(name),name)
 console.log('PASS study order, practice, dark steady answer line, four different moments, next period keeps the person')
 await page.reload();await open();assert.deepEqual(asked,['beforeunload'],'leaving with unsaved answers should ask')
 // A run kept in the browser needs no warning, and the choice survives a run.
 await button('4-drive study').click();await q('#arCodes summary').click();await q('#arRemember').check();await q('#arPractice').uncheck()
 await q('#arPerson').fill('P02');await button('Start participant run').click();await button('Begin').click()
 await button('I saw no road users or signs').waitFor({timeout:40000});await button('I saw no road users or signs').click();await judge();await button('Stop').click()
 await button('Researcher · Review results').click();await q('[data-page=build]').click()
 assert.ok(await q('#arRemember').isChecked());assert.equal(await q('#arPractice').isChecked(),false)
 await page.reload();await open();assert.equal(asked.length,1)
 await q('[data-page=results]').click();assert.match(await q('.arBar').innerText(),/P02/)
 assert.deepEqual(errors,[])
 console.log('PASS warning before losing answers, saving choice kept, saved run recovered')
}finally{await browser.close()}
