import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const url=new URL('?view=split&weather=Day&mode=Combined%20Support&warning=hands&inspect=stop',root);
if(process.env.PREVIEW_VERSION)url.searchParams.set('v',process.env.PREVIEW_VERSION);
const dir=fileURLToPath(new URL('./.checks/split-divider/',import.meta.url));
mkdirSync(dir,{recursive:true});
// Steady lamps let us compare the rendered cameras at the exact same instant.
const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
page.setDefaultTimeout(12000);
const el=s=>page.locator(s),divider=el('#splitDivider');
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const shot=name=>page.screenshot({path:dir+engine+'-'+page.viewportSize().width+'-'+name+'.png',scale:'css'});
const tap=async s=>{await el(s).tap();await paint()};
const key=async k=>{await divider.press(k);await paint()};
const clock=()=>el('#time').evaluate(e=>e.valueAsNumber);
const topHeight=()=>el('#phoneRoadStrip').evaluate(e=>e.clientHeight);

async function layout(held=true){
 const {width,height}=page.viewportSize();
 const [eye,upper,feet]=await Promise.all(['#phoneRoadStrip','#phoneUpper','#phoneFeet'].map(s=>el(s).boundingBox()));
 assert.ok(eye&&upper&&feet,'All three panels visible');
 assert.ok(eye.height>=80&&upper.height>=90&&feet.height>=90,'All three panels have usable heights');
 assert.ok(eye.y+eye.height<=upper.y+1&&feet.y+feet.height<=height+1,'No clipping');
 assert.ok(Math.abs(upper.height-feet.height)<=1,'Lower panels must share available height equally');
 if(width<height)assert.ok(upper.y+upper.height<=feet.y+1&&feet.width>=width-1,'Portrait stack');
 else assert.ok(Math.abs(upper.y-feet.y)<=1&&upper.x+upper.width<=feet.x+1,'Landscape pair');
 const blocked=await page.evaluate(ids=>ids.filter(id=>{
  const e=document.getElementById(id),r=e.getBoundingClientRect();
  return r.width<1||r.height<1||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
   !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),['splitDivider','phonePerspective','play','splitToggle','focusExit','supportButton','upperSpin','feetSpin',
     'phoneUpper','phoneFeet',...held?['alertRespond']:[]]);
 assert.deepEqual(blocked,[],'Obstructed controls at '+width+'px');
 const [min,value,max]=await divider.evaluate(e=>['min','now','max'].map(k=>Number(e.getAttribute('aria-value'+k))));
 assert.ok(min<=value&&value<=max&&min<max,'Invalid separator range');
 assert.ok(Math.abs(value-100*eye.height/height)<1,'Reported size disagrees with visible height');
 return {eye:eye.height,lower:upper.height};
}

// Drag off the initial handle and check the new height before releasing.
async function drag(amount,playing=false){
 const r=await divider.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
 const start=await topHeight(),t=await clock();
 if(cdp){
  for(let i=0;i<=4;i++)await cdp.send('Input.dispatchTouchEvent',{
   type:i?'touchMove':'touchStart',touchPoints:[{x,y:y+amount*i/4,id:1}]
  });
 }else{
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x,y+amount,{steps:4});
 }
 try{
  await paint();
  assert.ok(((await topHeight())-start)*Math.sign(amount)>5,'Drag did not resize live');
  if(playing){
   assert.equal(await el('#play').getAttribute('aria-label'),'Pause','Drag paused playback');
   await page.waitForFunction(t=>document.getElementById('time').valueAsNumber>t+.05,t);
  }
 }finally{
  if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.mouse.up();
 }
 await paint();
 assert.ok(await el('#focusControls').isVisible(),'Drag hid the playback controls');
 if(!playing)assert.equal(await clock(),t,'Drag moved paused playhead');
}

// Compare the lower 3D views at the same size before and after a round trip.
async function frames(){
 const samples=await page.evaluate(()=>{
  const gl=document.getElementById('webgl'),box=gl.getBoundingClientRect();
  const sx=gl.width/box.width,sy=gl.height/box.height;
  return ['phoneUpper','phoneFeet'].map(id=>{
   const r=document.getElementById(id).getBoundingClientRect();
   const c=document.createElement('canvas');c.width=80;c.height=48;
   const ctx=c.getContext('2d');
   ctx.drawImage(gl,(r.x-box.x)*sx,(r.y-box.y)*sy,r.width*sx,r.height*sy,0,0,c.width,c.height);
   return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
  });
 });
 return samples.map(v=>Buffer.from(v,'base64'));
}
const delta=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
try{
 await page.goto(url.href,{timeout:90000});
 await el('#orbitWarning[data-phase=stopped]').waitFor({timeout:90000});
 assert.equal(await divider.getAttribute('role'),'separator');
 for(const [width,height] of [[390,844],[844,390],[568,320]]){
  await page.setViewportSize({width,height});await paint();
  const initial=await layout();
  const defaultFraction=width>height ? .45 : .38;
  assert.ok(Math.abs(initial.eye-height*defaultFraction)<=1,'Unexpected default cockpit height');
  const original=await frames();
  await el('#phoneUpper').press('ArrowRight');await el('#phoneFeet').press('ArrowLeft');await paint();
  const rotated=await frames();
  await drag(.42*height);
  const high=await layout();await shot('larger');
  assert.ok(high.lower<initial.lower-5,'Lower panes did not shrink');
  await tap('#phonePerspective');assert.ok(await el('#phoneRoad').isVisible());
  assert.ok(Math.abs((await topHeight())-high.eye)<=1,'Road switch lost divider position');
  await tap('#phoneUpper');assert.ok(await divider.isHidden(),'Hidden controls left a handle visible');
  await tap('#phoneFeet');assert.ok(await divider.isVisible());
  await tap('#splitToggle');assert.ok(await divider.isHidden());
  await tap('#splitToggle');assert.ok(await divider.isVisible());
  assert.ok(Math.abs((await topHeight())-high.eye)<=1,'Reopening split lost the selected height');
  await drag(-.48*height);
  const low=await layout();await shot('smaller');
  assert.ok(low.lower>initial.lower+5,'Lower panes did not grow');
  await tap('#phonePerspective');assert.ok(await el('#phoneCockpit').isVisible());
  await key('Home');
  assert.ok(Math.abs((await topHeight())-initial.eye)<=1,'Failed to restore default');
  const restored=await frames();
  for(const i of [0,1]){
   assert.ok(delta(original[i],rotated[i])>1,'Expected a rotated lower camera');
   assert.ok(delta(rotated[i],restored[i])<.25,'Resize reset a lower camera');
  }
  await key('ArrowDown');assert.ok(await topHeight()>initial.eye+1);
  await key('ArrowUp');assert.ok(Math.abs((await topHeight())-initial.eye)<=1);
  if(width===568){
   await key('ArrowDown');
   await divider.tap();await divider.tap();await paint();
   assert.ok(Math.abs((await topHeight())-initial.eye)<=1,'Double-tap did not restore default');
  }
  assert.equal(await clock(),30);
  console.log(engine,width+'×'+height,'top heights min/default/max',low.eye,initial.eye,high.eye);
 }
 await tap('#alertRespond');
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber<5);
 await drag(36,true);await layout(false);await shot('playing');
 await tap('#phonePerspective');await drag(-48,true);
 await tap('#play');assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 assert.deepEqual(errors,[]);
 console.log(engine,'Live divider, camera retention, limits, keyboard, warning controls and road switch passed.');
}catch(error){
 await shot('failure').catch(()=>{});throw error;
}finally{await browser.close()}
