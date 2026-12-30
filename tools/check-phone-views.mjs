import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/phone-views/',import.meta.url));
mkdirSync(dir,{recursive:true});
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
page.setDefaultTimeout(10000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const shot=name=>page.screenshot({path:dir+engine+'-'+page.viewportSize().width+'-'+name+'.png',scale:'css'});
const time=async()=>Number(await el('#time').inputValue());
const mode=()=>el('#supportMenu [aria-pressed=true]').getAttribute('data-support');
const native=()=>page.evaluate(()=>Boolean(document.fullscreenElement||document.webkitFullscreenElement));
const selected=()=>el('#linesMenu [aria-pressed=true]').evaluateAll(list=>list.map(b=>b.dataset.line));
const lines={
 orbit:['gaze','head','arms','legs','face','hands'],torso:['gaze','head','arms','face','hands'],
 face:['gaze','head','face'],eyes:['gaze','head','face'],arms:['arms','hands'],
 hands:['arms','hands'],legs:['legs'],pedals:['legs'],cockpit:['hands'],ar:[],aerial:[]
};
async function checkMenu(){
 assert.equal(await el('#bodyButton').getAttribute('aria-expanded'),'true');
 const choices=await el('#bodyMenu [data-body]:visible').evaluateAll(list=>list.map(b=>b.dataset.body));
 assert.deepEqual(choices.sort(),Object.keys(lines).sort());
 const blocked=await page.evaluate(()=>{
  const targets=document.querySelectorAll('#bodyMenu [data-body],#bodyButton,#play,#focusExit,#supportButton,#linesButton,#focusTracking,#spin');
  return [...targets].filter(b=>{
   const r=b.getBoundingClientRect();
   return r.width<32||r.height<32||r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||
    !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }).map(b=>b.id||b.dataset.body);
 });
 assert.deepEqual(blocked,[],'Unreachable controls: '+blocked.join(', '));
}
async function choose(id){
 await tap('#bodyMenu [data-body="'+id+'"]');
 assert.equal(await el('#bodyButton').getAttribute('aria-expanded'),'true');
 assert.ok(await el('#bodyMenu').isVisible());
 assert.equal(await el('#bodyMenu [aria-pressed=true]').getAttribute('data-body'),id);
 if(id!=='cockpit')assert.equal(await el('#partList [aria-pressed=true]').getAttribute('data-part'),id);
 assert.equal(await el('body').getAttribute('data-view'),id);
 const keys=await el('#linesMenu [data-line]').evaluateAll(list=>list.filter(b=>!b.hidden).map(b=>b.dataset.line));
 assert.deepEqual(keys.sort(),[...lines[id]].sort(),id+' tracking options');
 // Camera moves take 570 ms. Capture the settled projection, including when paused.
 await page.evaluate(()=>new Promise(done=>{
  const start=performance.now();
  requestAnimationFrame(function tick(t){if(t-start>=610)done(true);else requestAnimationFrame(tick)});
 }));
}
// Check the model itself, independently of moving overlays and HTML captions.
async function scene(){
 const pixels=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=80;c.height=45;
  const ctx=c.getContext('2d');
  ctx.drawImage(document.querySelector('#webgl'),0,0,c.width,c.height);
  return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
 });
 const data=Buffer.from(pixels,'base64');
 assert.ok(new Set(data).size>32,'Blank 3D surface');
 return data;
}
async function check(width,height,support){
 await page.setViewportSize({width,height});
 const url=new URL('?view=orbit&time=1&signals=off',root);
 url.searchParams.set('mode',support);
 await page.goto(url.href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 await tap('#full');
 await el('body.phone-focus').waitFor();
 const isNative=await native();
 if(engine==='chromium'&&width===844)assert.ok(isNative);
 if(width===568)assert.ok(!isNative);
 await tap('#bodyButton');await checkMenu();await shot('menu');
 await tap('#supportButton');
 assert.ok(await el('#bodyMenu').isHidden()&&await el('#supportMenu').isVisible());
 await tap('#bodyButton');
 assert.ok(await el('#supportMenu').isHidden()&&await el('#bodyMenu').isVisible());
 await tap('#linesButton');
 assert.ok(await el('#bodyMenu').isHidden()&&await el('#linesMenu').isVisible());
 await tap('#linesMenu [data-line=gaze]');
 await tap('#bodyButton');
 assert.ok(await el('#linesMenu').isHidden()&&await el('#bodyMenu').isVisible());
 await page.touchscreen.tap(width*.54,height*.48);await paint();
 assert.ok(await el('#bodyMenu').isHidden()&&await el('#focusControls').isVisible());
 assert.equal(await time(),1);
 await tap('#play');
 let before=await scene();
 await tap('#bodyButton');
 for(const id of ['torso','face','eyes','arms','hands','legs','pedals','cockpit','orbit']){
  const t=await time();
  await choose(id);
  assert.ok(await time()>t,id+' interrupted playback');
  assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
  assert.equal(await mode(),support);
  assert.equal(await native(),isNative);
  assert.ok(await el('body.phone-focus #focusControls').isVisible());
  if(id==='orbit')assert.deepEqual(await selected(),['gaze']);
  const after=await scene();
  const change=before.reduce((sum,n,i)=>sum+Math.abs(n-after[i]),0)/after.length;
  assert.ok(change>1,id+' left the same projection on screen');
  before=after;
  await shot(id);
 }
 await tap('#bodyButton');
 assert.equal(await el('#bodyButton').getAttribute('aria-expanded'),'false');
 assert.ok(await el('#bodyMenu').isHidden());
 await tap('#play');
 const paused=await time();
 await tap('#spin');
 await tap('#bodyButton');await choose('hands');await tap('#bodyButton');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 const spinning=await scene();
 if(engine==='chromium'){
  const cdp=await page.context().newCDPSession(page);
  for(let i=0;i<=6;i++){
   await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
    touchPoints:[{x:width*.4+i*height*.045,y:height*.5,id:1}]});
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  await paint();
  assert.equal(await el('#spin').getAttribute('aria-pressed'),'false','Drag should take over the hands view');
  assert.ok(!(await scene()).equals(spinning),'Dragging the paused hands view did not rotate it');
 }else await tap('#spin');
 await tap('#bodyButton');await choose('pedals');await tap('#bodyButton');
 assert.equal(await time(),paused);
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 await tap('#focusExit');
 await el('body.phone-focus').waitFor({state:'detached'});
 await page.waitForFunction(()=>!document.fullscreenElement&&!document.webkitFullscreenElement);
 assert.equal(await time(),paused);
 assert.equal(await mode(),support);
 assert.equal(await el('#partList [aria-pressed=true]').getAttribute('data-part'),'pedals');
 await paint();
 await shot('restored');
 const inspect=await el('.parts').boundingBox(),card=await el('#stopPanel').boundingBox();
 const view=await el('#viewButton').boundingBox();
 assert.ok(inspect.y>=view.y+view.height+3,'Inspect overlaps the top toolbar');
 assert.ok(card.y>=inspect.y+inspect.height+4,'Inspect overlaps the pedal controls');
 console.log(engine,width+'×'+height,support,'all nine views passed, exit at',paused);
}
try{
 await check(844,390,'Manual');
 // Simulate a phone browser without the native Fullscreen API.
 await page.addInitScript(()=>{
  for(const name of ['requestFullscreen','webkitRequestFullscreen']){
   Object.defineProperty(Element.prototype,name,{value:undefined});
  }
 });
 await check(568,320,'Combined Support');
 assert.deepEqual(errors,[]);
 console.log('Body view captures in '+dir);
}finally{await browser.close()}
