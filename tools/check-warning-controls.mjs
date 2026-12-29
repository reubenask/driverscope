import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=new URL('./.checks/warning-controls/',import.meta.url);
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const times=['#alertFirst','#alertSecond','#alertThird'];
const defaults=[3,5,10],custom=[2,4,8];

async function check(width,height,touch){
 const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(18000);
 const el=s=>page.locator(s);
 const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 const activate=async s=>{if(touch)await el(s).tap();else await el(s).click();await paint()};
 const shot=s=>page.screenshot({path:fileURLToPath(new URL(width+'-'+s+'.png',dir)),scale:'css'});
 const clock=async()=>Number(await el('#time').inputValue());
 const hands=async off=>assert.deepEqual(await el('#left,#right').allTextContents(),Array(2).fill(off?'Off wheel':'On wheel'));
 const timings=async expected=>assert.deepEqual(await Promise.all(times.map(async id=>Number(await el(id).inputValue()))),expected);
 const on=async enabled=>assert.equal(await el('#alertActive').getAttribute('aria-pressed'),String(enabled));
 const phase=async name=>{
  assert.ok(await el('#orbitWarning').isVisible(),'No warning at '+await clock()+' s');
  assert.equal(await el('#orbitWarning').getAttribute('data-phase'),name,'Wrong phase at '+await clock()+' s');
 };
 async function seek(t,name){
  await el('#time').fill(String(t));await paint();
  assert.equal(await clock(),t);
  if(name)await phase(name);
 }
 async function reachable(...selectors){
  const blocked=await page.evaluate(list=>list.filter(s=>{
   const node=document.querySelector(s),r=node?.getBoundingClientRect();
   return !r||r.width<12||r.height<12||r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
    !node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),selectors);
  assert.deepEqual(blocked,[],width+'px hidden or covered controls: '+blocked.join(', '));
 }
 async function menu(){
  if(await el('#alertMenu').isHidden())await activate('#alertButton');
  assert.ok(await el('#alertMenu').isVisible());
  assert.ok(await el('#labStudio').isHidden(),'Warning controls opened a separate lab');
 }
 async function mode(name){
  await activate('#supportButton');
  const selector='#supportMenu [data-support="'+name+'"]';
  await activate(selector);
  assert.equal(await el(selector).getAttribute('aria-pressed'),'true');
 }
 try{
  await page.goto(String(root),{timeout:90000});
  await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
  await paint();await reachable('#supportButton','#alertButton','#play');await shot('home');
  assert.equal(await el('#supportMenu [aria-pressed=true]').getAttribute('data-support'),'Manual');
  assert.equal(await el('#supportMenu [data-support]').count(),4);
  assert.ok(await el('#alertMenu').isHidden());
  await menu();await on(true);await reachable('#alertActive',...times);await timings(defaults);await shot('manual');
  assert.match(await el('#alertTiming').textContent(),/Steering Support and Combined Support/);
  assert.ok(await el('#alertHands').isHidden());
  await activate('#alertActive');await on(false);await reachable(...times);await shot('off');
  await el('#alertFirst').selectOption('2');await paint();
  await activate('#alertButton');await mode('Pedal Support');
  await menu();await on(false);await reachable(...times);await timings([2,5,10]);
  await activate('#alertActive');await on(true);await shot('pedal');
  assert.match(await el('#alertInfo').textContent(),/0\.50 m/);
  assert.ok(await el('#alertGaze').isHidden());
  await el('#alertSecond').selectOption('4');await paint();
  await activate('#alertButton');await mode('Combined Support');
  await menu();await on(true);await timings([2,4,10]);
  await reachable('#alertActive',...times,'#alertHands','#alertGaze');
  await el('#alertThird').selectOption('8');await paint();
  await timings(custom);await shot('settings');
  assert.equal(await clock(),0,'Configuring warnings moved the simulation');

  // The main simulation runs the example. There is no separate trial clock.
  await activate('#alertHands');
  assert.ok(await el('#alertMenu').isHidden());
  await phase('monitor');await hands(true);
  await menu();await timings(custom);await reachable(...times);
  for(const id of times)assert.ok(await el(id).isDisabled());
  await activate('#alertButton');
  await reachable('#alertRespond','#play','#supportButton','#alertButton');
  assert.equal(await el('#play').getAttribute('aria-label'),'Play');
  await activate('#play');
  await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>0);
  await activate('#play');
  assert.ok(await clock()>0);
  for(const [t,name] of [[1.99,'monitor'],[2,'request'],[3.99,'request'],[4,'escalated'],[7.99,'escalated'],
   [8,'direct'],[12.99,'direct'],[13,'braking'],[18,'stopped']]){
   await seek(t,name);
   if(Number.isInteger(t)){await reachable('#alertRespond','#play');await shot(name)}
  }
  assert.equal(+await el('#velocity').textContent(),0);
  await seek(3,'request');await hands(true);
  await activate('#alertRespond');await hands(false);
  await seek(14);
  assert.ok(await el('#orbitWarning').isHidden(),'A timely response failed to cancel the old stop');
  assert.ok(+await el('#velocity').textContent()>0);

  // Disable monitoring partway through a separate gaze lapse. Rewinding
  // restores both the previous alert and the previous switch position.
  await mode('Steering Support');await menu();await timings(custom);await reachable(...times);
  await activate('#alertGaze');await seek(16,'monitor');await seek(17,'request');
  assert.match(await el('#gaze').textContent(),/away/i);await hands(false);
  await menu();await activate('#alertActive');await on(false);
  if(await el('#alertMenu').isVisible())await activate('#alertButton');
  await seek(24);
  assert.ok(await el('#orbitWarning').isHidden(),'Warnings continued after switching them off');
  await seek(15,'monitor');await on(true);
  await seek(24);await on(false);
  assert.ok(await el('#orbitWarning').isHidden());
  await activate('#toolsButton');await activate('#openLabs');
  await activate('#labStudio [data-lab=warnings]');
  await el('#warningLab').waitFor({state:'visible'});await shot('lab');
  await activate('#wrClose');
  assert.equal(await clock(),24,'Lab navigation moved the main clock');
  if(!touch){
   // Original shared replays used separate calendars. Hands had no
   // takeover stage. Neither one should display the new 3 / 5 / 10 s.
   for(const [trigger,values] of [['hands',['5','15','']],['gaze',['5','8','13']]]){
    await page.goto(new URL('?mode=Combined%20Support&warning='+trigger,root).href,{timeout:90000});
    await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
    await paint();await menu();await reachable(...times);
    const replayTimes=trigger==='hands'?times:['#alertGazeFirst','#alertGazeSecond','#alertGazeThird'];
    for(const [i,id] of replayTimes.entries()){
     assert.ok(await el(id).isDisabled());
     assert.equal(await el(id).inputValue(),values[i]);
    }
    await shot('legacy-'+trigger);
    if(trigger==='hands'){
     // End the old replay and start another lapse from the wheel picker.
     // Its actual deadlines must follow the now-editable controls.
     await activate('#alertClose');await seek(7,'request');
     await activate('#alertRespond');await menu();await timings(defaults);
     await activate('#alertClose');await activate('#gripButton');await activate('[data-grip=both]');
     if(await el('#gripMenu').isVisible())await activate('#closeGrip');
     await seek(9.99,'monitor');await seek(10,'request');await seek(12,'escalated');await seek(17,'direct');
     await seek(6,'request');await menu();
     assert.deepEqual(await Promise.all(times.map(id=>el(id).inputValue())),values);
    }
   }
  }
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height,'Warning settings, hands and gaze, timed stages, playback, rewind, response and Labs passed');
 }catch(error){
  await shot('failure').catch(()=>{});throw error;
 }finally{await page.close()}
}
try{
 await check(1366,840,false);
 await check(390,844,true);
 await check(844,390,true);
}finally{await browser.close()}
