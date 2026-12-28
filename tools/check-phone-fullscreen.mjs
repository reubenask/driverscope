import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/phone-fullscreen/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const cdp=await page.context().newCDPSession(page);
page.setDefaultTimeout(15000);
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const time=async()=>Number(await el('#time').inputValue());
const mode=()=>el('#supportMenu [aria-pressed=true]').getAttribute('data-support');
const modes=['Manual','Steering Support','Pedal Support','Combined Support'];
const choice=name=>'#supportMenu [data-support="'+name+'"]';
const controls=['#play','#spin','#supportButton','#focusExit','#focusTracking'];

async function tracking(on){
 assert.equal(await el('#focusTracking').getAttribute('aria-checked'),String(on));
 assert.equal(await el('#graphics').isVisible(),on);
 assert.ok(await el('body.phone-focus').isVisible());
 if(!on)return;
 // Verify the visible, resized annotation surface, not just the switch.
 const marks=await el('#graphics').evaluate(c=>{
  const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height);
  let count=0;
  for(let i=3;i<data.length;i+=4)if(data[i]>100)count++;
  return {count,width:c.clientWidth,height:c.clientHeight};
 });
 assert.ok(marks.count>150,'No tracking geometry painted');
 assert.equal(marks.width,page.viewportSize().width);
 assert.equal(marks.height,page.viewportSize().height);
}

async function reachable(selectors){
 const blocked=await page.evaluate(list=>list.filter(s=>{
  const n=document.querySelector(s),r=n?.getBoundingClientRect();
  return !r||r.width<16||r.height<16||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
   !n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),selectors);
 assert.deepEqual(blocked,[],'Unreachable controls: '+blocked.join(', '));
}

async function running(after){
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause','Playback stopped');
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>t+.05,after);
}

// Sample only the 3D surface. A moving HTML clock or button is insufficient.
async function scene(){
 const rgba=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=128;c.height=72;
  const ctx=c.getContext('2d');
  ctx.drawImage(document.querySelector('#webgl'),0,0,c.width,c.height);
  return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
 });
 const data=Buffer.from(rgba,'base64');
 assert.ok(new Set(data).size>40,'Missing 3D image');
 return data;
}

async function drag(width,height){
 await tap('#spin');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 const center=async()=>{await page.touchscreen.tap(width*.47,height*.49);await paint()};
 await center();
 assert.ok(await el('#focusControls').isHidden());
 await tracking(true);
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true','A tap cancelled auto rotation');
 await shot(width+'-tracking-only');
 await center();
 await reachable(controls);
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 const before=await scene(),t=await time();
 const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:height*.48,id:1}]});
 await touch('touchStart',width*.42);
 for(let i=1;i<=6;i++)await touch('touchMove',width*.42+height*.035*i);
 await touch('touchEnd');
 await paint();
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'false','Drag should take over from auto-orbit');
 const after=await scene();
 assert.ok(before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length>1,'Touch did not rotate the model');
 await running(t);
}

async function check(width,height,signals){
 await page.setViewportSize({width,height});
 await page.goto(new URL('?view=orbit&time=3.7&signals='+(signals?'on':'off'),root).href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 await paint();
 assert.equal(await el('#signals').isVisible(),signals);
 await tap('#play');
 const start=await time();
 await tap('#full');
 await el('body.phone-focus').waitFor();
 await running(start);
 assert.equal(await page.evaluate(()=>document.fullscreenElement),null);
 for(const s of ['body > header','body > footer','.parts','.legend','#signals','#graphics','.orbit-tools','#time']){
  assert.ok(await el(s).isHidden(),s+' should be hidden');
 }
 const r=await el('#viewer').boundingBox();
 assert.ok(r.width>=width*.95&&r.height>=height*.9,'Driver view should fill the landscape screen');
 await reachable(controls);
 await shot(width+'-focus');
 await tracking(false);
 const markTime=await time();
 await tap('#focusTracking');await tracking(true);
 await running(markTime);
 await shot(width+'-tracking');
 await drag(width,height);
 await shot(width+'-orbit');
 await tap('#supportButton');
 await page.touchscreen.tap(width*.4,height*.5);
 await paint();
 assert.ok(await el('#supportMenu').isHidden());
 await reachable(controls);
 for(const name of modes){
  const t=await time();
  await tap('#supportButton');
  assert.equal(await el('#supportMenu [data-support]').count(),4);
  await reachable(modes.map(choice));
  if(name===modes[0])await shot(width+'-modes');
  await tap(choice(name));
  assert.equal(await mode(),name);
  assert.ok(await el('#supportMenu').isHidden());
  await running(t);
 }
 await tap('#play');
 const paused=await time();
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 await tracking(true);
 await tap('#focusTracking');await tracking(false);
 await shot(width+'-paused');
 await page.touchscreen.tap(width*.5,height*.45);
 await paint();
 assert.ok(await el('#focusControls').isHidden());
 await page.touchscreen.tap(width*.5,height*.45);
 await paint();
 await reachable(controls);
 assert.equal(await time(),paused);
 await tap('#play');
 await running(paused);
 const t=await time();
 if(signals)await tap('#focusExit');
 else await page.setViewportSize({width:height,height:width});
 await el('body.phone-focus').waitFor({state:'detached'});
 await paint();
 await reachable(['#full','#time','#play','#viewButton','#supportButton','#alertButton']);
 assert.ok(await el('#spin').isHidden());
 await tap('#viewButton');await reachable(['#viewMenu #spin']);await tap('#viewButton');
 for(const s of ['body > header','body > footer','.parts','#graphics'])assert.ok(await el(s).isVisible(),s+' missing after exit');
 assert.equal(await el('#signals').isVisible(),signals);
 assert.ok(await el('#tracking').isChecked(),'Normal tracking was lost');
 assert.equal(await mode(),'Combined Support');
 await running(t);
 await tap('#play');
 await shot(width+'-restored');
 console.log(width+'×'+height,signals?'fullscreen denied, button exit':'fullscreen absent, portrait exit','passed at',await time());
}

try{
 // Enter through the real phone button in Chromium, then exercise the
 // browser's own exit event after a zoom and mode change on a paused pose.
 await page.goto(new URL('?view=orbit&mode=Combined%20Support&time=3.7&signals=off',root).href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 await tap('.legend [data-track=arms]');
 await page.keyboard.press('t');await paint();
 assert.ok(!await el('#tracking').isChecked());
 await tap('#full');
 await page.waitForFunction(()=>document.fullscreenElement===document.documentElement);
 await reachable(controls);
 await shot('native');
 await tap('#focusTracking');await tracking(true);
 assert.ok(!await el('#toggle-arms').isChecked());
 await shot('native-tracking');
 await page.keyboard.press('t');await paint();await tracking(false);
 await tap('#focusTracking');await tracking(true);
 assert.equal(await time(),3.7);
 await tap('#supportButton');
 await tap(choice('Pedal Support'));
 await page.touchscreen.tap(420,191);await paint();
 const before=await scene();
 for(const d of [60,65,70,75]){
  await cdp.send('Input.dispatchTouchEvent',{type:d===60?'touchStart':'touchMove',
   touchPoints:[{x:422-d,y:195,id:1},{x:422+d,y:195,id:2}]});
 }
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await paint();
 assert.ok(await el('#focusControls').isHidden(),'Pinching should not show the controls');
 const after=await scene();
 assert.ok(before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length>2,'Pinch did not zoom');
 await page.evaluate(()=>document.exitFullscreen());
 await el('body.phone-focus').waitFor({state:'detached'});
 assert.ok(await el('#graphics').isVisible());
 assert.ok(!await el('#tracking').isChecked(),'Full screen changed the main view');
 assert.ok(!await el('#toggle-arms').isChecked());
 assert.ok(await el('#signals').isHidden());
 assert.equal(await mode(),'Pedal Support');
 assert.equal(await time(),3.7);
 await tap('#full');await tracking(true);await tap('#focusExit');
 await page.waitForFunction(()=>!document.fullscreenElement);
 assert.ok(await el('#play').isVisible());
 console.log('Native full screen, pinch zoom, clock, mode and browser exit passed.');
 // Exercise both ways native fullscreen can fail without opening a native window.
 await page.addInitScript(()=>{
  const denied=new URLSearchParams(location.search).get('signals')!=='off';
  const reject=()=>Promise.reject(new DOMException('Fullscreen denied','NotAllowedError'));
  Object.defineProperty(document,'fullscreenEnabled',{value:denied});
  Object.defineProperty(Element.prototype,'requestFullscreen',{value:denied?reject:undefined});
  Object.defineProperty(Element.prototype,'webkitRequestFullscreen',{value:undefined});
 });
 await check(844,390,true);
 await check(568,320,false);
 assert.deepEqual(errors,[]);
 console.log('Phone fullscreen passed. Screenshots in '+dir);
}finally{await browser.close()}
