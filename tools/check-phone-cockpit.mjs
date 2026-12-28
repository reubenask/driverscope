import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const url=new URL('?view=orbit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop',root);
if(process.env.PREVIEW_VERSION)url.searchParams.set('v',process.env.PREVIEW_VERSION);
const dir=fileURLToPath(new URL('./.checks/phone-cockpit/',import.meta.url));
mkdirSync(dir,{recursive:true});
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'no-preference'});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.setDefaultTimeout(12000);
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const shot=name=>page.screenshot({path:dir+engine+'-'+page.viewportSize().width+'-'+name+'.png',scale:'css'});
const time=async()=>Number(await el('#time').inputValue());
const panes=['#phoneCockpit','#phoneUpper','#phoneFeet'];

async function layout(){
 const [eye,upper,feet]=await Promise.all(panes.map(s=>el(s).boundingBox()));
 assert.ok(eye&&upper&&feet,'All three views must be visible');
 assert.ok(eye.y<=1&&eye.height>=70&&eye.y+eye.height<=upper.y+1,'Cockpit must be above the driver views');
 const {width,height}=page.viewportSize();
 if(width/height<=.8)assert.ok(upper.y+upper.height<=feet.y+1&&feet.width>=width-1,'Expected stacked views');
 else assert.ok(Math.abs(upper.y-feet.y)<=1&&upper.x+upper.width<=feet.x+1,'Expected side-by-side driver views');
 const blocked=await page.evaluate(ids=>ids.filter(id=>{
  const e=document.querySelector(id),r=e.getBoundingClientRect();
  return r.width<28||r.height<28||r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
   !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),['#phonePerspective','#play','#splitToggle','#supportButton','#focusExit','#alertRespond','#phoneUpper','#phoneFeet',
     '#upperSpin','#feetSpin','#linesButton','#focusTracking','#alertButton','#bodyButton']);
 assert.deepEqual(blocked,[],'Clipped or blocked controls '+blocked);
 assert.equal(await el('#phonePerspective').getAttribute('aria-pressed'),'true');
 assert.equal(await el('#phoneRoadSpeed').innerText(),'0 km/h');
 assert.ok(await el('#phoneRoad').isHidden(),'Road-only illustration obscures the 3D cockpit');
}

// Sample all three surfaces on the same display frame. The warning badge,
// tracking lines and weather labels cannot contribute to the pixel counts.
async function frame(phase){
 const result=await page.waitForFunction(([ids,phase])=>{
  if(phase&&document.querySelector('#orbitWarning').dataset.hazards!==phase)return false;
  const gl=document.querySelector('#webgl'),box=gl.getBoundingClientRect();
  return ids.map(id=>{
   const pane=document.querySelector(id),r=pane.getBoundingClientRect();
   const c=document.createElement('canvas');c.width=r.width;c.height=r.height;
   const ctx=c.getContext('2d');
   const sx=gl.width/box.width,sy=gl.height/box.height;
   ctx.drawImage(gl,(r.x-box.x)*sx,(r.y-box.y)*sy,r.width*sx,r.height*sy,0,0,c.width,c.height);
   const data=ctx.getImageData(0,0,c.width,c.height).data;
   let amber=0;
   for(let i=0;i<data.length;i+=4){
    if(data[i]>228&&data[i+1]>70&&data[i+1]<246&&data[i+2]<140&&data[i+3]>100)amber++;
   }
   const small=document.createElement('canvas');small.width=80;small.height=48;
   const out=small.getContext('2d');out.drawImage(c,0,0,80,48);
   return {amber,pixels:btoa(String.fromCharCode(...out.getImageData(0,0,80,48).data))};
  });
 },[panes,phase]);
 const samples=await result.jsonValue();await result.dispose();
 return samples.map(({amber,pixels},i)=>{
  const data=Buffer.from(pixels,'base64');
  assert.ok(new Set(data).size>30,panes[i]+' blank');
  return {amber,data};
 });
}
const delta=(a,b)=>a.data.reduce((sum,n,i)=>sum+Math.abs(n-b.data[i]),0)/a.data.length;

async function inspect(){
 await layout();
 const on=await frame('on'),off=await frame('off'),again=await frame('on');
 for(const i of [0,1]){
  console.log(engine,page.viewportSize().width,panes[i],'amber on/off/on',on[i].amber,off[i].amber,again[i].amber);
  assert.ok(Math.min(on[i].amber,again[i].amber)>off[i].amber+10,'Missing synchronized wheel flash in '+panes[i]);
 }
 assert.ok(delta(on[2],off[2])<.25,'Blinking moved the footwell');
 await shot('held');
 await tap('#phonePerspective');
 assert.equal(await el('#phonePerspective').getAttribute('aria-pressed'),'false');
 assert.ok(await el('#phoneRoad').isVisible()&&await el('#phoneCockpit').isHidden());
 await shot('road');
 await tap('#phonePerspective');
 await layout();
 const restored=await frame('on');
 for(let i=0;i<3;i++)assert.ok(delta(again[i],restored[i])<.25,'Switching perspective changed '+panes[i]);
 assert.equal(await time(),30,'Top camera switch changed the standstill time');
}
try{
 await page.goto(url.href,{timeout:90000});
 await el('#orbitWarning[data-phase=stopped]').waitFor({timeout:90000});
 await tap('#full');await tap('#splitToggle');
 await inspect();
 for(const i of [1,2]){
  const before=await frame('on');
  await el(panes[i]).press('ArrowRight');await paint();
  const after=await frame('on');
  assert.ok(delta(before[i],after[i])>1,'Could not rotate '+panes[i]);
  for(const j of [0,3-i])assert.ok(delta(before[j],after[j])<.25,'Rotating '+panes[i]+' changed '+panes[j]);
 }
 await page.setViewportSize({width:568,height:320});await paint();
 await inspect();
 await tap('#alertRespond');
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber<5);
 const restarted=await frame();
 await tap('#phonePerspective');await tap('#phonePerspective');
 await tap('#supportButton');await tap('#supportMenu [data-support="Steering Support"]');
 // Let the scripted 0.8 s handover finish on the simulation clock.
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>t+.9,await time());
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 assert.equal(await el('#supportMenu [aria-pressed=true]').getAttribute('data-support'),'Steering Support');
 assert.ok(await el('#phoneCockpit').isVisible());
 await tap('#play');await shot('moving');
 const driving=await frame();
 assert.ok(delta(restarted[0],driving[0])>1,'Driver’s view stayed frozen while driving');
 assert.ok(delta(restarted[2],driving[2])>1,'Returning pedal control did not move the driver’s foot');
 await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});
 assert.ok(await el('#phoneSplit').isHidden());
 // The link opens a tab-filling review even without a native full-screen
 // gesture. An upright phone must still show all three live views.
 url.searchParams.set('view','split');
 await page.setViewportSize({width:390,height:844});
 await page.goto(url.href,{timeout:90000});
 await el('#orbitWarning[data-phase=stopped]').waitFor({timeout:90000});
 for(const [width,height] of [[390,844],[320,690],[740,970],[1366,800]]){
  await page.setViewportSize({width,height});await paint();await layout();
  await frame('on');await shot('linked');
 }
 await tap('#focusExit');await tap('#viewButton');
 assert.ok(await el('#openSplitView').isHidden());
 await tap('#viewCamerasToggle');await tap('#openSplitView');
 await layout();assert.equal(await time(),30);
 assert.deepEqual(errors,[]);
 console.log(engine,'Driver’s-eye split passed. Matched hazard flashes, independent lower cameras, live toggling, support switch and phone layouts.');
}catch(error){
 await shot('failure').catch(()=>{});
 throw error;
}finally{await browser.close()}
