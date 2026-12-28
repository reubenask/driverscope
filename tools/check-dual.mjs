import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const live=process.argv.includes('--live');
const url=(live?'https://reubenask.github.io/driverscope/':new URL('../DriverScope.html',import.meta.url).href)+'?coverage=dual&time=0';
const dir=fileURLToPath(new URL('./.checks/dual/',import.meta.url));
mkdirSync(dir,{recursive:true});
const file=name=>dir+(live?'live-':'')+name+'.png';
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
const el=selector=>page.locator(selector);
const shot=name=>page.screenshot({path:file(name),scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const time=async()=>Number(await el('#time').inputValue());
const feeds=['#upperMarks','#lowerMarks'];
const pins=['#cameraPin','#lowerPin'];
async function seek(t){
 await el('#time').fill(String(t));await paint();
 assert.equal(await time(),t);
}
async function mode(dual){
 await paint();
 assert.equal(await el('#coverage').isVisible(),true);
 assert.equal(await el('#coverageToggle').getAttribute('aria-pressed'),'true');
 for(const id of ['dual','mirror']){
  assert.equal(await el('[data-mount='+id+']').getAttribute('aria-pressed'),String((id==='dual')===dual),id+' mount');
 }
 for(const s of [...feeds,'#sensorMarks']){
  assert.equal(await el(s).isVisible(),s==='#sensorMarks'?!dual:dual,s+' visibility');
 }
}
async function readings(expected){
 for(const [name,value] of Object.entries(expected)){
  assert.equal((await el('#dual'+name).textContent()).trim(),value,name+' at '+await time()+' s');
 }
}

// Both feeds use subregions of a single WebGL canvas. Sample below the
// annotations so that animated markers alone cannot pass a motion check.
async function pixels(selectors=feeds){
 const images=await page.evaluate(selectors=>{
  const source=document.getElementById('webgl'),base=source.getBoundingClientRect();
  const sx=source.width/base.width,sy=source.height/base.height;
  const tiny=document.createElement('canvas');
  tiny.width=96;tiny.height=54;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  return selectors.map(s=>{
   const r=document.querySelector(s).getBoundingClientRect();
   ctx.clearRect(0,0,96,54);
   ctx.drawImage(source,(r.left-base.left)*sx,(r.top-base.top)*sy,r.width*sx,r.height*sy,0,0,96,54);
   const data=ctx.getImageData(0,0,96,54).data;
   let solid=0,min=255,max=0;
   for(let i=0;i<data.length;i+=4){
    if(data[i+3]<128)continue;
    solid++;min=Math.min(min,data[i]);max=Math.max(max,data[i]);
   }
   if(solid<100||max-min<15)throw Error('Blank image under '+s+' at '+innerWidth+'×'+innerHeight);
   return btoa(String.fromCharCode(...data));
  });
 },selectors);
 return images.map(image=>Buffer.from(image,'base64'));
}
const difference=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
function compare(before,after,changed,step){
 feeds.forEach((s,i)=>{
  const d=difference(before[i],after[i]);
  assert.ok(changed[i]?d>.35:d<.15,step+' '+s+' should '+(changed[i]?'change':'stay still')+', mean difference '+d.toFixed(3));
 });
}
async function drag(selector,dx,dy,u=.5,v=.5){
 const rect=await el(selector).boundingBox();
 assert.ok(rect,selector+' is hidden');
 const x=rect.x+rect.width*u,y=rect.y+rect.height*v;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();
 await paint();
}
async function layout(width,height){
 await page.setViewportSize({width,height});await paint();
 const name=width+'x'+height;
 await shot(name);
 const issues=await page.evaluate(feeds=>{
  const rect=s=>document.querySelector(s).getBoundingClientRect();
  const issues=[],panel=rect('#coverage');
  for(const s of ['#viewer','#coverage','#toolsButton','#time','[data-mount=dual]',...feeds]){
   const r=rect(s);
   if(r.width<8||r.height<8||r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)issues.push(s+' off screen');
  }
  for(const s of feeds){
   const r=rect(s);
   if(r.width<80||r.height<44||r.left<panel.left-1||r.top<panel.top-1||r.right>panel.right+1||r.bottom>panel.bottom+1)issues.push(s+' clipped or too small');
  }
  const [a,b]=feeds.map(rect);
  if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)issues.push('overlapping feeds');
  const tools=rect('#coverageTools');
  if(tools.right>panel.left+1&&tools.bottom>panel.top+1)issues.push('legend touches panel');
  if(rect('#dualBrake').bottom>panel.bottom)issues.push('clipped telemetry');
  return issues;
 },feeds);
 assert.deepEqual(issues,[],name);
 const [upper,lower]=await pixels();
 assert.ok(difference(upper,lower)>3,name+' duplicated camera image');
 const t=await time();
 await el('#expandPair').tap();await paint();await shot('large-'+name);
 assert.equal(await el('#expandPair').getAttribute('aria-expanded'),'true');
 const after=await pixels();
 assert.ok(difference(...after)>3,name+' zoom duplicated camera image');
 for(const s of ['#upperMarks','#lowerMarks','#dualBrake','#dualGaze','#expandPair']){
  const r=await el(s).boundingBox();
  assert.ok(r&&r.y>=0&&r.y+r.height<=height&&r.x>=0&&r.x+r.width<=width,s+' out of bounds in enlarged '+name);
 }
 await el('#expandPair').tap();await paint();
 assert.equal(await time(),t);
 assert.equal(await el('#expandPair').getAttribute('aria-expanded'),'false');
}
async function export4K(){
 await el('#toolsButton').click();
 await el('#present').click();await paint();
 const download=page.waitForEvent('download',{timeout:60000});
 await el('#snapshot').click();
 const path=file('export');
 await (await download).saveAs(path);
 const png=readFileSync(path);
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160]);
 // Inspect the actual composited export surface, excluding rounded corners
 // and labels. Both 302 × 169.875 windows should contain detailed imagery.
 const counts=await el('#projector').evaluate(canvas=>{
  const ctx=canvas.getContext('2d');
  return [90,400].map(y=>{
   const {data}=ctx.getImageData((925+10)*3,(y+10)*3,282*3,149*3);
   let dark=0;
   for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]<540)dark++;
   return dark/(data.length/4);
  });
 });
 counts.forEach((ratio,i)=>assert.ok(ratio>.03,feeds[i]+' is blank in 4K export'));
 if(!live&&process.argv.includes('--still'))copyFileSync(path,new URL('../DriverScope 4K dual.png',import.meta.url));
 await el('#leaveShow').click();await paint();
}

try{
 const response=await page.goto(url,{timeout:90000});
 if(live)assert.ok(response.ok(),'Pages HTTP '+response.status());
 await el('body[data-ready=yes]').waitFor({timeout:90000});
 await mode(true);
 assert.equal(await time(),0);
 await readings({Gaze:'Road ahead',Eyes:'Open',Grip:'Both on',Gas:'28%',Brake:'0%'});
 await layout(1440,900);

 const original=await pixels();
 await drag(pins[0],42,20);
 const moved=await pixels();
 compare(original,moved,[true,false],'Upper pin');
 await drag(pins[1],-42,-20);
 compare(moved,await pixels(),[false,true],'Lower pin');
 await shot('repositioned');
 await el('#resetPair').click();await paint();
 compare(original,await pixels(),[false,false],'Reset both mounts');

 const [driver]=await pixels(['#viewer']);
 await drag('#viewer',115,22,.42,.56);
 assert.ok(difference(driver,(await pixels(['#viewer']))[0])>1,'Orbit did not move the driver view');
 compare(original,await pixels(),[false,false],'Orbit');
 assert.equal(await time(),0);
 await shot('orbit');
 await el('#home').click();await paint();

 await seek(5.45);await readings({Gaze:'Rearview mirror'});
 await seek(26.84);await readings({Eyes:'Closed'});
 await shot('closed');
 await seek(33);await shot('brake');
 for(const t of [20.73,20.77,20.80,20.83,20.87]){
  await seek(t);await shot('transfer-'+Math.round(t*100));
  assert.equal(await el('#upperCount').innerText(),t>20.75&&t<20.85?'3/4':'4/4');
  assert.equal(await el('#lowerCount').innerText(),'2/2');
 }
 await seek(20);
 const before=await pixels();
 await el('#play').click();
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>=20.7);
 await el('#play').click();await paint();
 const paused=await time();
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 compare(before,await pixels(),[true,true],'Playback');
 assert.equal(await time(),paused);
 await seek(21.75);
 await readings({Gaze:'Road ahead',Eyes:'Open',Grip:'Right off',Gas:'0%',Brake:'11%'});
 const released=await pixels();
 compare(before,released,[true,true],'Scrub');
 await shot('hand-off');
 await seek(20);compare(before,await pixels(),[false,false],'Scrub back');
 await seek(21.75);compare(released,await pixels(),[false,false],'Scrub forward');

 for(const [width,height] of [[1280,720],[768,1024],[844,390],[320,690],[390,844]]){
  await layout(width,height);
 }
 await el('[data-mount=mirror]').tap();await mode(false);
 await pixels(['#sensorMarks']);
 assert.equal(await el('#lowerPin').isVisible(),false);
 await el('[data-mount=dual]').tap();await mode(true);
 assert.equal(await time(),21.75);
 await pixels();
 await page.setViewportSize({width:1440,height:900});await paint();
 await export4K();
 assert.equal(await time(),21.75);
 await mode(true);
 await page.goto(url.replace('time=0','time=20&expand=1'),{timeout:90000});
 await el('body[data-ready=yes]').waitFor({timeout:90000});await paint();
 assert.equal(await el('#expandPair').getAttribute('aria-expanded'),'true');
 const big=await pixels();await el('#play').click();
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>=20.75);
 await el('#play').click();await paint();
 compare(big,await pixels(),[true,true],'Expanded playback');
 const stopped=await time();await page.keyboard.press('Escape');await paint();
 assert.equal(await time(),stopped);
 assert.equal(await el('#expandPair').getAttribute('aria-expanded'),'false');
 await mode(true);
 assert.deepEqual(errors,[]);
 console.log('Dual coverage, playback, independent cameras, responsive layouts and 4K export passed',url);
}catch(error){
 await shot('failure').catch(()=>{});
 if(errors.length)console.error(errors);
 throw error;
}finally{await browser.close()}
