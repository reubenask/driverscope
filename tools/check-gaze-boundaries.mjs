import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/gaze-boundaries/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const el=id=>page.locator('#'+id);
const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
async function seek(t){
 await el('gzScrub').fill(String(t));
 await paint();
 assert.equal(+await el('gzStage').getAttribute('data-time'),t);
}
async function check(total,within,visit,ongoing){
 const result=await page.evaluate(()=>{
  const text=id=>document.getElementById(id).innerText;
  return [text('gzFix'),text('gzWithin'),text('gzVisit'),!document.getElementById('gzElapsed').hidden];
 });
 assert.deepEqual(result,[total,within,visit,ongoing],'Timing at '+await el('gzTime').innerText());
}
async function layout(name){
 const {width}=page.viewportSize();
 const labels=await el('gzMetrics').evaluate(panel=>{
  const metrics=['gzFix','gzWithin','gzVisit'].map(id=>document.getElementById(id));
  return metrics.map(metric=>{
   const label=metric.previousElementSibling;
   const box=label.getBoundingClientRect();
   return box.width>0&&box.top>=0&&box.bottom<=innerHeight+1&&label.scrollWidth<=label.clientWidth+1&&
    metric.getBoundingClientRect().bottom<=innerHeight+1&&panel.scrollWidth<=panel.clientWidth+1?label.textContent:null;
  });
 });
 assert.deepEqual(labels,['Total fixation duration','Fixation within visit','Visit duration'],'Visible labels at '+width);
 await page.screenshot({path:dir+width+'-'+name+'.png',scale:'css'});
}
try{
 const link='?experiment=visibility&study=gaze&time=5.45&visit=3&fixation=5';
 await page.goto(new URL(link,root).href,{timeout:90000});
 await page.locator('#gzStage[data-time="4.96"] #webgl').waitFor({timeout:90000});
 await paint();
 // The scene follows the midpoint. Durations stop at the frozen playhead.
 assert.equal(await el('gzAsOf').innerText(),'Durations at 5.45 s');
 assert.equal(await el('gzMidpoint').innerText(),'Midpoint 4.96 s');
 assert.equal(await el('gzFixations').locator('tbody td:nth-child(3)').innerText(),'0.97 s');
 await check('0.98 s','0.97 s','0.97 s',true);
 await layout('selected');
 await el('gzBack').click();await paint();
 assert.equal(await el('gzTime').innerText(),'5.45 s');
 await check('0.98 s','0.97 s','0.97 s',true);
 assert.equal(await el('gzWithinNote').innerText(),'0.01 s outside visit');
 const timingNote='A fixation can begin just before the visit is counted.';
 assert.equal(await el('gzTip').innerText(),timingNote);
 await el('gzInfo').click();
 assert.ok((await el('gzMethod').innerText()).includes(timingNote));
 await el('gzInfo').click();
 await el('gzByArea').click();await paint();
 await layout('rearview');
 await el('gzMap').click();await paint();
 await check('0.98 s','—','Free gaze',true);
 assert.equal(await el('gzWithinNote').innerText(),'Areas off');
 assert.notEqual(await el('gzTip').innerText(),timingNote);
 await layout('free');
 await el('gzMap').click();await paint();
 // Half-open bins. An existing event can have zero elapsed time at onset.
 for(const [t,total,within,visit,ongoing] of [
  [4.47,'0.00 s','—','—',true],
  [4.48,'0.01 s','0.00 s','0.00 s',true],
  [5.45,'0.98 s','0.97 s','0.97 s',true],
  [5.70,'—','—','1.22 s',false],
  [5.71,'—','—','—',false],
  [1.14,'—','—','1.14 s',false],
  [1.21,'0.00 s','0.00 s','1.21 s',true],
  [1.54,'0.33 s','0.33 s','1.54 s',true],
  [38,'1.10 s','1.10 s','1.10 s',false]
 ]){await seek(t);await check(total,within,visit,ongoing)}
 for(const t of [2.22,26.84]){
  await seek(t);await check('—','—','—',false);
  assert.equal(await el('gzWithinNote').innerText(),'Gaze unavailable');
 }
 await layout('closed');
 await el('gzByVisit').click();await paint();
 // #4 ends two bins after its visit. At 4.00 s only one has elapsed.
 for(const [t,id,total,overlap,visit,ongoing] of [
  [4,2,'1.69 s','1.68 s','1.68 s',true],
  [4.01,2,'1.70 s','1.68 s','1.68 s',false],
  [5.71,3,'1.23 s','1.22 s','1.23 s',false]
 ]){
  await seek(t);
  await el('gzHistory').locator('[data-visit="'+id+'"] button').click();await paint();
  await check(total,overlap,visit,ongoing);
  await el('gzBack').click();await paint();
 }
 await el('gzByArea').click();
 await seek(5.45);
 for(const [width,height] of [[390,844],[320,568],[568,320],[844,390]]){
  await page.setViewportSize({width,height});await paint();
  await check('0.98 s','0.97 s','0.97 s',true);
  await layout('rearview');
 }
 assert.deepEqual(errors,[]);
 console.log('Gaze timing passed · 5.45 s = 0.98 s total, 0.97 s in visit, 0.97 s visit. Verified onset, gap, closure, reverse seek, early/late clipping, direct inspection and five layouts.');
}finally{await browser.close()}
