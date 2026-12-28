import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/phone-split/',import.meta.url));
mkdirSync(dir,{recursive:true});
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;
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
const panes=['#phoneUpper','#phoneFeet'],spins=['#upperSpin','#feetSpin'];
const pressed=s=>el(s).getAttribute('aria-pressed');

async function split(on){
 assert.equal(await pressed('#focusControls #splitToggle'),String(on));
 assert.equal(await el('#phoneSplit').isVisible(),on);
 assert.equal(await el('#spin').isVisible(),!on);
 if(!on)return;
 assert.match(await el('#bodyButton').textContent(),/Split view/);
 const [left,right]=await Promise.all(panes.map(s=>el(s).boundingBox()));
 const {width,height}=page.viewportSize();
 assert.ok(left.x+left.width<=right.x+1&&right.x+right.width<=width+1,'Overlapping or clipped views');
 for(const r of [left,right])assert.ok(r.width>width*.4&&Math.abs(r.height-height*.55)<=1,'Expected 55% of height for the lower views');
 const blocked=await page.evaluate(list=>list.filter(s=>{
  const b=document.querySelector(s),r=b?.getBoundingClientRect();
  return !r||r.width<28||r.height<28||r.left< -1||r.top< -1||r.bottom>innerHeight+1||r.right>innerWidth+1||
   !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),[...panes,...spins,'#play','#focusExit','#supportButton','#splitToggle','#bodyButton','#linesButton','#focusTracking']);
 assert.deepEqual(blocked,[],'Unreachable controls: '+blocked.join(', '));
}
async function tracking(on){
 assert.equal(await el('#focusTracking').getAttribute('aria-checked'),String(on));
 const overlays=el('#phoneSplit .enPane canvas.enOverlay');
 assert.equal(await overlays.count(),2);
 for(let i=0;i<2;i++){
  const layer=overlays.nth(i);
  assert.equal(await layer.isVisible(),on);
  if(on)assert.ok(await layer.evaluate(c=>{
   const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height);
   let count=0;
   for(let j=3;j<data.length;j+=4)if(data[j]>100)count++;
   return count>50;
  }),panes[i]+' missing tracking marks');
 }
}
// Compare the two 3D surfaces independently. Ignore labels and tracking marks.
async function frames(){
 return Promise.all(panes.map(async s=>{
  const pixels=await el(s).evaluate(surface=>{
   const c=document.createElement('canvas');c.width=80;c.height=64;
   const ctx=c.getContext('2d');
   const gl=document.querySelector('#webgl'),box=gl.getBoundingClientRect(),r=surface.getBoundingClientRect();
   const x=gl.width/box.width,y=gl.height/box.height;
   ctx.drawImage(gl,(r.x-box.x)*x,(r.y-box.y)*y,r.width*x,r.height*y,0,0,c.width,c.height);
   return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
  });
  const data=Buffer.from(pixels,'base64');
  assert.ok(new Set(data).size>30,s+' blank');
  return data;
 }));
}
const delta=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
async function gesture(index,pinch=false){
 const pane=el(panes[index]);
 if(cdp){
  const r=await pane.boundingBox();
  for(let i=0;i<=6;i++){
   const offsets=pinch?[-1,1].map(sign=>sign*(.11+i*.014)):[-.12+i*.04];
   const touchPoints=offsets.map((offset,j)=>({x:r.x+r.width*(.5+offset),y:r.y+r.height*.5,id:j+1}));
   await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints});
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else await pane.press('ArrowRight');
 await paint();
}
async function isolated(index,pinch=false){
 const before=await frames();
 await gesture(index,pinch);
 const after=await frames();
 assert.ok(delta(before[index],after[index])>1,panes[index]+' failed to '+(pinch?'zoom':'rotate'));
 assert.ok(delta(before[1-index],after[1-index])<.25,'One camera moved the other');
 assert.ok(await el('#focusControls').isVisible(),'Gesture toggled controls');
}
async function select(name){
 await tap('#supportButton');
 await tap('#supportMenu [data-support="'+name+'"]');
 assert.equal(await mode(),name);
}
async function hands(left=true){
 assert.deepEqual(await el('[data-hand]').evaluateAll(list=>list.map(b=>b.getAttribute('aria-pressed'))),[String(left),'true'],
  (await mode())+' should preserve the selected contact');
}
async function running(after){
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause','Playback stopped');
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>t+.05,after);
}
async function check(width,height,support,other){
 await page.setViewportSize({width,height});
 // Start the compact screen from a shared hand exercise. Crossing 25 s
 // must not dismiss split or change the explicit release preset.
 const startTime=width===568?24.6:21.5;
 const url=new URL(width===568?'?hands=left&signals=off':'?view=orbit&signals=off',root);
 url.searchParams.set('time',startTime);
 url.searchParams.set('mode',support);
 await page.goto(url.href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 await tap('#full');await el('body.phone-focus').waitFor();
 const isNative=await native();
 if(cdp&&width===844)assert.ok(isNative);
 if(width===568)assert.ok(!isNative);
 await tap('#splitToggle');await split(true);
 assert.equal(await mode(),support);
 for(const name of [support,other]){
  if(name===other)await select(name);
  await hands(width!==568);await shot(name.split(' ')[0].toLowerCase());
 }
 // The body menu covers part of the upper-body canvas.
 await tap('#bodyButton');await tap(panes[1]);
 assert.ok(await el('#bodyMenu').isHidden()&&await el('#focusControls').isVisible());
 await tap(panes[0]);assert.ok(await el('#focusControls').isHidden());
 await tap(panes[1]);await split(true);
 await tracking(false);await tap('#focusTracking');await tracking(true);
 await shot('tracking');
 await tap('#focusTracking');await tracking(false);
 const original=await frames();
 for(let i=0;i<2;i++){
  await isolated(i);
  if(cdp)await isolated(i,true);
 }
 await shot('independent');
 const rotated=await frames();
 for(let i=0;i<2;i++){
  await el(panes[i]).dblclick();await paint();
  const reset=await frames();
  assert.ok(delta(original[i],reset[i])<.25,panes[i]+' failed to return to its initial view');
  if(i===0)assert.ok(delta(rotated[1],reset[1])<.25,'Reset moved the other camera');
 }
 assert.equal(await time(),startTime,'Camera gestures changed paused time');
 await tap('#play');
 let start=await time();
 for(let i=0;i<2;i++){
  await tap(spins[i]);
  assert.equal(await pressed(spins[i]),'true');
  assert.equal(await pressed(spins[1-i]),'false');
  await tap(spins[i]);await gesture(i);
  await running(start);start=await time();
 }
 await select(support);await running(start);
 if(width===568)await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber>=25);
 await hands(width!==568);await split(true);
 await tap('#gripButton');await tap('[data-grip=on]');
 await page.waitForFunction(()=>document.querySelector('#gripLabel').textContent==='Both on');
 await hands();await split(true);await running(start);
 assert.ok(await el('#orbitWarning').isHidden());
 assert.equal(await native(),isNative);
 await tap('#play');
 const paused=await time();
 await tap('#splitToggle');await split(false);
 await tap('#splitToggle');await split(true);
 await tap('#bodyButton');await tap('#bodyMenu [data-body=torso]');await split(false);
 assert.equal(await el('body').getAttribute('data-view'),'torso');
 await tap('#splitToggle');await split(true);
 assert.equal(await time(),paused);
 if(width===844)await tap('#focusExit');
 else await page.setViewportSize({width:height,height:width});
 await el('body.phone-focus').waitFor({state:'detached'});
 await page.waitForFunction(()=>!document.fullscreenElement&&!document.webkitFullscreenElement);
 assert.ok(await el('#phoneSplit').isHidden()&&await el('#play').isVisible());
 assert.equal(await time(),paused);
 assert.equal(await mode(),support);
 console.log(engine,width+'×'+height,support,'independent views, tracking, live mode switch and exit passed at',paused);
}
try{
 await check(844,390,'Steering Support','Combined Support');
 await page.addInitScript(()=>{
  for(const name of ['requestFullscreen','webkitRequestFullscreen'])Object.defineProperty(Element.prototype,name,{value:undefined});
 });
 await check(568,320,'Combined Support','Steering Support');
 assert.deepEqual(errors,[]);
 console.log('Split captures in '+dir);
}finally{await browser.close()}
