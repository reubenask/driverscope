import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/audit/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const el=s=>page.locator(s);
 const value=async(s='#time')=>Number(await el(s).inputValue());
 const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
 async function open(query,base=root,ready='yes'){
  await page.goto(new URL(query,base).href,{timeout:90000});
  await el('body[data-ready="'+ready+'"]').waitFor({timeout:90000});
  await paint();
 }
 const playback=async(label)=>assert.equal(await el('#play').getAttribute('aria-label'),label);
 await open('?time=5.45');
 assert.equal(await value(),5.45);
 assert.equal(await el('#gaze').innerText(),'Rearview mirror');
 await el('#viewButton').press('Space');
 await el('#spin').press('Space');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 await playback('Play');
 assert.equal(await el('#viewButton').getAttribute('aria-expanded'),'true');
 await page.keyboard.press('Space');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'false');
 await page.keyboard.press('Escape');
 assert.ok(await el('#viewButton').evaluate(b=>b===document.activeElement));
 await el('#layerButton').press('Space');
 await el('#tracking').press('Space');
 assert.equal(await el('#tracking').isChecked(),false);
 await page.keyboard.press('Escape');
 await el('#toolsButton').press('Space');
 await el('#help').press('Space');
 assert.equal(await el('#guide li').count(),3);
 await el('#guide summary').first().press('Space');
 assert.ok(await el('#guide details[open]').isVisible());
 await shot('help-desktop');
 await page.keyboard.press('Escape');
 await playback('Play');
 assert.equal(await value(),5.45);
 await el('#viewer').click({position:{x:120,y:140}});
 await page.keyboard.down('Space');
 await page.keyboard.down('Space');
 await page.keyboard.up('Space');
 await playback('Pause');
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber>5.45);
 await page.keyboard.press('Space');await playback('Play');
 console.log('Time-only link, native buttons, checkbox, expandable Help, click and held Space passed.');

 await page.setViewportSize({width:320,height:568});
 await open('?time=500');
 assert.equal(await value(),38);
 assert.equal(await el('#showSignals').getAttribute('aria-expanded'),'false');
 assert.ok(await el('#signals').isHidden());
 await shot('short-portrait');
 await el('#showSignals').click();await paint();
 assert.ok(await el('#signals').isVisible());
 await el('#toolsButton').click();
 await el('#help').click();
 await shot('help-phone');
 assert.ok(await el('#guide').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 await page.setViewportSize({width:844,height:390});
 await open('?view=orbit&time=invalid');
 assert.equal(await value(),0);
 assert.equal(await el('#foldChapters').getAttribute('aria-expanded'),'false');
 assert.ok(await el('#chapters').isHidden());
 await shot('short-landscape');
 await el('#foldChapters').click();await paint();
 assert.ok(await el('#chapters').isVisible());
 await open('?event=Rain&elapsed=150&view=orbit&time=2');
 assert.equal(await value(),150);
 assert.ok(await el('#driveExit').isVisible());
 console.log('Clamping, invalid time, both short-screen folds and independent continuous drive clock passed.');

 // Exercise the real packaged web build using only local files. The browser
 // intercepts every request for this origin, including the two model streams.
 const hosted='http://127.0.0.1:8137/';
 await page.route(hosted+'**',async route=>{
  const asset=new URL(route.request().url()).pathname.slice(1)||'index.html';
  if(!['index.html','assets/driver.glb','assets/seat.glb','assets/favicon.svg'].includes(asset))return route.abort();
  await route.fulfill({path:fileURLToPath(new URL('../'+asset,import.meta.url))});
 });
 await page.addInitScript(()=>{
  window.progress=[];
  new MutationObserver(()=>{
   const label=document.getElementById('loadProgress')?.textContent?.trim();
   if(label&&label!==window.progress.at(-1))window.progress.push(label);
  }).observe(document,{subtree:true,childList:true});
 });
 await page.setViewportSize({width:1280,height:720});
 await open('?experiment=fit&time=32.52',hosted);
 assert.equal(await value('#exScrub'),32.52);
 assert.equal(await value(),0);
 const measured=await page.evaluate(()=>window.progress.filter(s=>s.endsWith('%')).map(parseFloat));
 assert.equal(measured.at(-1),100,'Both model files downloaded');
 assert.ok(measured.every((n,i)=>n>=0&&n<=100&&(!i||n>=measured[i-1])));
 await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type==='webgl2'?null:get.call(this,type,...args);
  };
 });
 await open('?time=13.6',hosted,'fallback');
 assert.equal(await value('#fallbackTime'),13.6);
 assert.match(await el('#fallback').innerText(),/connection.*Retry 3D.*WebGL 2/);
 await shot('recovery');
 assert.deepEqual(errors,[]);
 console.log('Web model progress, independent experiment clock and 2D recovery passed.');
}finally{await browser.close()}
