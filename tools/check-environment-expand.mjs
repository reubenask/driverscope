import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const drive=new URL('?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=split',root).href;
const dir=fileURLToPath(new URL('./.checks/environment-expand/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
const errors=[],feeds=['#envUpper','#envLower'];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const clock=async()=>Number(await el('#envScrub').inputValue());
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
async function click(s){await el(s).click();await paint()}
async function open(url){
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #envUpper').waitFor({timeout:90000});
 await paint();
}
async function expanded(on){
 await el('#envExpand[aria-expanded="'+on+'"]').waitFor({timeout:5000});
 assert.equal(await el('#environmentLab.enExpanded').count(),Number(on));
 assert.equal(await el('#envView').inputValue(),'split');
 assert.equal(await el('#labStudio[open]').isVisible(),true);
 await paint();
}
async function moving(){
 assert.equal(await el('#envPlay').getAttribute('aria-label'),'Pause scenario');
 await page.waitForFunction(t=>document.querySelector('#envScrub').valueAsNumber>t,await clock(),{timeout:10000});
}
async function drag(s,sign){
 const {x,y,width,height}=await el(s).boundingBox();
 await page.mouse.move(x+.5*width,y+.5*height);await page.mouse.down();
 await page.mouse.move(x+(.5+.18*sign)*width,y+.54*height,{steps:5});
 await page.mouse.up();await paint();
}

// Inspect the scene underneath the tracking overlays. Compare like-sized
// frames so the change of aspect ratio cannot pass as a change of angle.
async function pixels(selectors=feeds){
 const frames=await page.evaluate(selectors=>selectors.map(s=>{
  const c=document.createElement('canvas');c.width=96;c.height=64;
  const ctx=c.getContext('2d');
  ctx.drawImage(document.querySelector(s),0,0,c.width,c.height);
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  return btoa(String.fromCharCode(...data));
 }),selectors);
 return frames.map((f,i)=>{
  const bytes=Buffer.from(f,'base64'),red=bytes.filter((_,k)=>k%4===0);
  assert.ok(Math.max(...red)-Math.min(...red)>25,selectors[i]+' is blank');
  return bytes;
 });
}
async function road(){
 assert.equal(await el('.enRoad:visible').count(),1,'One shared road for both views');
 return (await pixels(['.enFeed:not([hidden]) .enRoad']))[0];
}
async function weatherAt(t,sky,speed){
 await el('#envScrub').fill(String(t));await paint();
 assert.equal(await clock(),t);
 assert.equal(await el('.enFeed:visible .enSky').innerText(),'Day · '+sky);
 assert.equal(await el('.enViewSpeed').innerText(),speed+' km/h');
 return road();
}
function compare(a,b,expected,step){
 for(const [i,s] of feeds.entries()){
  const d=a[i].reduce((sum,n,k)=>sum+Math.abs(n-b[i][k]),0)/a[i].length;
  assert.ok(expected[i]?d>1:d<.25,step+' '+s+' mean change '+d);
 }
}
async function layout(name,stacked=false){
 const issues=await page.evaluate(({feeds,stacked})=>{
  const rect=s=>document.querySelector(s).getBoundingClientRect();
  const issues=[];
  for(const s of [...feeds,'#envPlay','#envScrub','#envExpand','#envRecenter','#envTracking','#envExpand svg']){
   const r=rect(s),target=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   if(r.width<10||r.height<5||r.top< -1||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)issues.push(s+' outside view');
   if(!s.endsWith(' svg')&&!document.querySelector(s).contains(target))issues.push(s+' obscured');
  }
  const [a,b]=feeds.map(rect);
  const r=rect('.enFeed:not([hidden]) .enRoad');
  const width=document.querySelector('.enFeed:not([hidden]) .enRoad').width;
  if(Math.abs(width-Math.min(3840,r.width*devicePixelRatio))>1)issues.push('Road resolution does not match the display');
  if(r.height>innerHeight*.28)issues.push('Road occupies too much of the driver view');
  if(r.top< -1||r.bottom>Math.min(a.top,b.top)+1||r.height<32)issues.push('Weather missing above driver');
  if(r.left>Math.min(a.left,b.left)+2||r.right<Math.max(a.right,b.right)-2||r.left< -1||r.right>innerWidth+1)issues.push('Road must span both views');
  if(stacked){
   if(a.bottom>b.top+1||Math.abs(a.left-b.left)>2||Math.min(a.width,b.width)<innerWidth*.9)issues.push('Expected stacked panes');
  }else if(a.right>b.left+1||Math.abs(a.top-b.top)>2)issues.push('Expected side-by-side panes');
  if(Math.min(a.width,b.width)<innerWidth*.38||Math.min(a.height,b.height)<Math.min(innerHeight*.36,innerWidth*.4))issues.push('Panes too small');
  return issues;
 },{feeds,stacked});
 await shot(name);
 assert.deepEqual(issues,[],name);
 await pixels();await road();
}

try{
 await open(drive);await expanded(false);
 assert.equal(await clock(),298);
 await click('#envPlay');await click('#envExpand');await expanded(true);await moving();
 const native=await page.evaluate(()=>document.fullscreenElement?.id==='environmentLab');
 console.log('Native full screen active after click',native);
 await drag(feeds[0],1);await drag(feeds[1],-1);await moving();
 await click('#envPlay');
 const stopped=await clock(),turned=await pixels();
 await shot('rotated');
 await click('#envExpand');await expanded(false);
 assert.equal(await clock(),stopped);
 await click('#envExpand');await expanded(true);
 assert.equal(await clock(),stopped);
 compare(turned,await pixels(),[false,false],'Collapse and reopen');
 await click('#envRecenter');
 const home=await pixels(),pausedRoad=await road();
 compare(turned,home,[true,true],'Both drags during playback');
 await drag(feeds[0],1);
 const upper=await pixels();
 compare(home,upper,[true,false],'Upper drag');
 assert.ok(pausedRoad.equals(await road()),'Upper drag changed the paused road');
 await drag(feeds[1],-1);
 compare(upper,await pixels(),[false,true],'Lower drag');
 assert.ok(pausedRoad.equals(await road()),'Lower drag changed the paused road');
 assert.equal(await clock(),stopped);
 await click('#envTracking');assert.equal(await el('.enOverlay:visible').count(),0);
 await click('#envTracking');assert.equal(await el('.enOverlay:visible').count(),2);
 await click('#envRecenter');
 const clear=await weatherAt(298,'Clear','49.9');
 await layout('desktop-clear');
 const rain=await weatherAt(312,'Rain','40.5');
 await layout('desktop-rain');
 // Compare the upper quarter of the scene so moving lane markings alone cannot pass.
 const sky=clear.subarray(0,clear.length/4);
 const change=sky.reduce((sum,n,i)=>sum+Math.abs(n-rain[i]),0)/sky.length;
 assert.ok(change>5,'Clear and rainy sky look alike, mean RGBA change '+change);
 assert.ok(clear.equals(await weatherAt(298,'Clear','49.9')),'Reverse seek changed clear road pixels');
 assert.ok(rain.equals(await weatherAt(312,'Rain','40.5')),'Forward seek changed rainy road pixels');
 console.log('Clear and rainy road replay matched at 298 and 312 s. Mean sky RGBA change',change);
 await click('#envPlay');await click('#envExpand');await expanded(false);await moving();
 await click('#envPlay');
 assert.ok(await clock()>312);

 if(native){
  await click('#envExpand');await expanded(true);
  await page.evaluate(()=>document.exitFullscreen());
  await expanded(false);
 }
 // Some embedded browsers reject native requests. Playback stays usable.
 await page.evaluate(()=>{document.querySelector('#environmentLab').requestFullscreen=()=>Promise.reject(new Error('unavailable'))});
 await click('#envExpand');await expanded(true);await layout('inside-panel');
 await page.keyboard.press('Escape');await expanded(false);

 // Direct entry has no user gesture, so expanding must work in-page.
 await open(drive+'&expand=1');await expanded(true);assert.equal(await clock(),298);
 for(const [width,height] of [[3840,2160],[844,390],[568,320],[720,940],[390,844],[320,690]]){
  await page.setViewportSize({width,height});await paint();
  await layout(width+'x'+height);
  if(width<height){
   const before=await pixels();
   await click('#envStack');await layout('stacked-'+width,true);
   await click('#envStack');
   compare(before,await pixels(),[false,false],'Restore side by side');
  }
 }
 await page.keyboard.press('Escape');await expanded(false);
 assert.equal(await clock(),298);
 await page.setViewportSize({width:1440,height:900});
 await open(new URL('?lab=environment&frame=225&view=split&expand=1',root).href);
 await expanded(true);assert.equal(await clock(),225);
 await layout('replay');
 await click('#envPlay');await moving();
 await page.keyboard.press('Escape');await expanded(false);await moving();
 await click('#envPlay');
 assert.ok(await clock()>225);
 assert.deepEqual(errors,[]);
 console.log('Expanded driver views passed. Live rotation, independent panes, restored framing, responsive controls, direct entry and Escape across both clocks.',{drive,dir});
}catch(error){
 await shot('failure').catch(()=>{});
 throw error;
}finally{await browser.close()}
