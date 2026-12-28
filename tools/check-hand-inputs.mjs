import {strict as assert} from 'node:assert';
import {mkdirSync} from 'node:fs';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const dir='tools/.checks/hand-inputs/';
mkdirSync(dir,{recursive:true});
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true});
page.setDefaultTimeout(16000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const el=s=>page.locator(s);
const shot=name=>page.screenshot({path:dir+engine+'-'+name+'.png',scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const seek=async t=>{await el('#time').fill(String(t));await paint()};
const contact=async (left,right,phase='')=>{
 assert.deepEqual(await el('#left,#right').allTextContents(),[left,right].map(v=>v?'On wheel':'Off wheel'));
 const banner=el('#orbitWarning');
 assert.equal(await banner.isVisible(),!!phase);
 if(phase)assert.equal(await banner.getAttribute('data-phase'),phase);
};
const openMode=async mode=>{await tap('#supportButton');await tap('[data-support="'+mode+'"]')};
try{
 await page.goto(new URL('?mode=Combined%20Support&hands=right&view=torso&time=1.62',root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 await paint();await contact(true,false);await shot('start');
 await tap('#showSignals');
 await tap('#handRight');await contact(true,true);
 await tap('#handLeft');await contact(false,true);await shot('left');
 await seek(6.37);await contact(false,true);
 assert.match(await el('#wheelAngle').textContent(),/left/);
 await tap('#handRight');await contact(false,false,'monitor');
 await seek(9.38);await contact(false,false,'request');
 await tap('#handLeft');await contact(true,false);
 await tap('#foldSignals');
 await tap('#alertButton');await shot('menu');await tap('#alertLeft');await contact(false,true);
 await tap('#alertButton');await tap('#alertRight');await contact(true,false);
 await tap('#alertButton');await tap('#alertHands');await contact(false,false,'monitor');
 await page.keyboard.press('h');await tap('[data-grip=left]');await contact(false,true);
 await tap('#closeGrip');
 await seek(16);await contact(false,true);
 for(const name of ['Manual','Pedal Support','Steering Support','Combined Support']){
  await openMode(name);await contact(false,true);assert.ok(await el('#gripButton').isVisible());
 }
 await tap('#alertButton');await tap('#alertGaze');
 await seek(19.2);await contact(false,true,'request');
 await tap('#gripButton');await tap('[data-grip=on]');await contact(true,true,'request');
 await tap('#closeGrip');await tap('#alertRespond');await contact(true,true);
 await seek(6);await contact(false,true);
 await seek(10);await contact(false,true);
 await page.setViewportSize({width:390,height:844});await paint();
 await tap('#alertButton');await shot('portrait');await tap('#alertRight');await contact(true,false);
 await page.setViewportSize({width:568,height:320});await paint();
 await tap('#full');await el('body.phone-focus').waitFor();
 await tap('#splitToggle');await tap('#gripButton');await shot('split');
 await tap('[data-grip=left]');await contact(false,true);
 await tap('#play');await tap('#gripButton');await tap('[data-grip=right]');
 await page.waitForFunction(()=>document.querySelector('#gripLabel').textContent==='Right off');
 await contact(true,false);await shot('playing');
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 await tap('#play');await tap('#focusExit');
 await el('body.phone-focus').waitFor({state:'detached'});
 assert.ok(await el('#toolbar #gripButton').isVisible());
 assert.deepEqual(errors,[]);
 console.log(engine,'Independent contacts, warning shortcuts and recovery, gaze, modes, rewind, mobile and live split passed.');
}catch(error){
 await shot('failure');console.log(errors);throw error;
}finally{await browser.close()}
