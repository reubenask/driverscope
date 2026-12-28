import assert from 'node:assert/strict';
import {studioBrowser} from './studio.mjs';

const offline=new URL('../DriverScope.html',import.meta.url);
const home=new URL(process.env.PREVIEW_URL||offline);
home.search=home.hash='';
const deepLink=base=>new URL('?view=face&mode=Combined%20Support&time=13.6&signals=off#inspect',base).href;
const browser=await studioBrowser();
const errors=[];
try{
 // The wordmark remains available on narrow phones where the eye icon folds away.
 for(const [part,width,height] of [['.logo',1280,720],['.wordmark',360,780]]){
  const phone=width<600;
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone});
  page.on('pageerror',err=>errors.push(err.message));
  const el=sel=>page.locator(sel);
  const ready=()=>el('body[data-ready=yes] #brandHome').waitFor({timeout:90000});
  const view=()=>el('#partList [aria-pressed=true]').getAttribute('data-part');
  const mode=()=>el('#supportMenu [aria-pressed=true]').getAttribute('data-support');
  await page.goto(deepLink(home),{timeout:90000});
  await ready();
  assert.equal(await view(),'face');
  assert.equal(await mode(),'Combined Support');
  assert.equal(await el('#time').inputValue(),'13.6');
  assert.equal(await el('a#brandHome').evaluate(a=>a.href),home.href);
  const target=el('#brandHome '+part);
  if(phone)await target.tap();else await target.click();
  await page.waitForURL(home.href,{timeout:90000});
  await ready();
  assert.equal(page.url(),home.href);
  assert.equal(await view(),'orbit');
  assert.equal(await mode(),'Manual');
  assert.equal(await el('#time').inputValue(),'0');
  assert.equal(await el('#play').getAttribute('aria-label'),'Play');
  assert.ok(await el('#signals').isHidden()&&await el('#showSignals').isVisible());
  await page.close();
  console.log(part,'returned to the default viewer at',home.href);
 }

 // Force the recovery page to exercise its separate copy of the brand.
 const page=await browser.newPage();
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(()=>{
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   return type==='webgl2'?null:get.call(this,type,...args);
  };
 });
 await page.goto(deepLink(offline),{timeout:90000});
 await page.locator('#fallback a.fbBrand').waitFor({timeout:60000});
 for(const selector of ['a#brandHome','#fallback a.fbBrand']){
  assert.equal(await page.locator(selector).evaluate(a=>a.href),offline.href);
 }
 assert.deepEqual(errors,[]);
 console.log('Offline and fallback home links both preserve the file path.');
}finally{await browser.close()}
