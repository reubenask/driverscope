import {studioBrowser} from './studio.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const server=createServer((req,res)=>{
 const resource=decodeURIComponent(req.url.split('?')[0]).replace(/^\/driverscope\//,'')||'index.html';
 if(!['index.html','assets/driver.glb','assets/seat.glb','assets/driver-portrait.png','DriverScope vehicle concept.png','assets/favicon.svg','assets/preview.png'].includes(resource)){
  res.writeHead(404).end();return;
 }
 const mime={html:'text/html; charset=utf-8',glb:'model/gltf-binary',svg:'image/svg+xml',png:'image/png'};
 res.writeHead(200,{'Content-Type':mime[resource.split('.').at(-1)]}).end(readFileSync(resource));
});
const live=process.argv.includes('--live');
if(!live){server.listen(0,'127.0.0.1');await once(server,'listening')}
const publicUrl='https://reubenask.github.io/driverscope/';
const url=live?publicUrl:'http://127.0.0.1:'+server.address().port+'/driverscope/';
const browser=await studioBrowser();
try{
 const errors=[],files=[];
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',deviceScaleFactor:2});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.url().startsWith('blob:'))return;files.push(r.url());console.log(r.status(),r.url().slice(0,100))});
 const response=await page.goto(url,{timeout:60000});
 assert.equal(response.status(),200);
 await page.waitForSelector('body[data-ready=yes]',{timeout:60000});
 assert.ok(await page.getByRole('img',{name:'DriverScope',exact:true}).isVisible());
 assert.ok(await page.evaluate(async()=>{
   await document.fonts.ready;
   return [...document.fonts].some(f=>f.family==='Roboto'&&f.status==='loaded') &&
    ['#viewButton','#signals h1','#wheelAngle','#clock','#chapters button'].every(
     s=>getComputedStyle(document.querySelector(s)).fontFamily.startsWith('Roboto'));
 }), 'Roboto must load and apply to controls and readouts');
 assert.equal(files.filter(url=>url.endsWith('.glb')).length,2);
 assert.ok(!files.some(url=>url.endsWith('.png')));
 // The previous live release predates sharing cards. Always test new local builds.
 const card=await page.evaluate(()=>Object.fromEntries([...document.head.querySelectorAll('meta[property^="og:"]')].map(m=>[m.getAttribute('property'),m.content])));
 if(!live||card['og:image']){
   assert.equal(await page.getAttribute('link[rel=icon]','href'),'./assets/favicon.svg');
   assert.equal(card['og:title'],'DriverScope');
   assert.ok(card['og:description']&&card['og:image:alt']);
   assert.equal(card['og:image'],publicUrl+'assets/preview.png');
   assert.deepEqual([card['og:image:width'],card['og:image:height']],['1200','630']);
   // Decode both files on the tested host, never fetch production from a local check.
   const sizes=await page.evaluate(async()=>Promise.all(['assets/favicon.svg','assets/preview.png'].map(async path=>{
     const image=new Image();image.src=path;await image.decode();
     return [image.naturalWidth,image.naturalHeight];
   })));
   assert.ok(sizes[0][0]>0&&sizes[0][1]>0);
   assert.deepEqual(sizes[1],[1200,630]);
 }
 mkdirSync('tools/.checks',{recursive:true});
 const shot=name=>page.screenshot({path:'tools/.checks/'+(live?'live':'web')+'-'+name+'.png',scale:'css'});
 const parts=page.locator('#partList button');
 assert.equal(await parts.count(),8);
 await shot('phone');
 const inspect=async part=>{
   if(!await part.isVisible())await page.tap('#foldParts');
   await part.tap();
   assert.equal(await part.getAttribute('aria-pressed'),'true');
 };
 for(const part of await parts.all()){
   await inspect(part);
 }
 await inspect(parts.first());
 await page.tap('#showSignals');
 assert.ok(await page.isVisible('#phoneAngle'));
 await page.tap('#foldChapters');
 await page.tap('#closedChapter');
 await page.waitForFunction(()=>document.getElementById('closedTravel').textContent==='0.59 s · 5.8 m');
 assert.equal(await page.textContent('#eyes'),'Closed');
 await shot('phone-closure');
 await page.locator('#time').fill('33.4');
 await page.waitForFunction(()=>document.getElementById('brake').textContent==='68%');
 assert.equal(await page.textContent('#rightCount'),'6 total contacts');
 assert.equal(await page.textContent('#closedTravel'),'1.58 s · 15.4 m');
 await shot('phone-braking');
 await page.locator('#time').fill('0');
 await page.locator('#closedTravel').waitFor({state:'hidden'});
 assert.equal(await page.textContent('#closedChapter'),'Eyes closed');
 assert.equal(await page.getAttribute('#closedTravel','aria-label'),null);
 await page.tap('#play');
 await page.waitForFunction(()=>Number(document.querySelector('#time').value)>1);
 await page.tap('#play');
 await page.tap('.legend [data-track=legs]');
 assert.ok(!await page.isChecked('#toggle-legs'));
 await page.tap('.legend [data-track=legs]');
 await page.tap('#toolsButton');
 await page.tap('#vehicle');
 await page.waitForFunction(()=>document.querySelector('#vehicleImage').naturalWidth>0);
 await page.tap('#referenceSwitch');
 await page.waitForFunction(()=>document.querySelector('#portraitReference').naturalWidth>0);
 await page.tap('#closeVehicle');
 for(const [width,height] of [[320,690],[375,812],[430,932],[844,390],[1024,768],[1258,1165],[1440,900]]){
   await page.setViewportSize({width,height});
   if(await page.getAttribute('#foldParts','aria-expanded')==='false'&&await page.isVisible('#foldParts'))await page.tap('#foldParts');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
   const metrics=await page.evaluate(()=>{
     const panel=document.querySelector('.parts'),r=panel.getBoundingClientRect();
     return {width:r.width,height:r.height,over:[...document.querySelectorAll('#partList button')].filter(b=>b.scrollWidth>b.clientWidth+1).map(b=>b.textContent)};
   });
   console.log(width,height,metrics);
   assert.ok(await page.evaluate(()=>{
     const mark=document.querySelector('.wordmark').getBoundingClientRect();
     const controls=document.querySelector('.header-right').getBoundingClientRect();
     return mark.width>100&&mark.right<controls.left&&controls.right<=innerWidth;
   }), 'Wordmark and controls must fit the header at '+width+'px');
   assert.deepEqual(metrics.over,[]);
   // The short phone layout starts with scenarios tucked away. Reopen
   // them using the same control as a viewer before checking each readout.
   if(await page.getAttribute('#foldChapters','aria-expanded')==='false')await page.tap('#foldChapters');
   assert.ok(await page.isVisible('#chapters'));
   await page.locator('#time').fill('28.5');
   await page.locator('#closedTravel').waitFor({state:'visible'});
   assert.ok(await page.evaluate(()=>{
    const b=document.querySelector('#closedChapter');
    return b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.clientHeight+1;
   }),'Closure readout must fit at '+width+'px');
   if(width===320||width===844)await shot('closure-'+width);
   if(width<=430){
    await page.locator('#time').fill('17.55');
    await page.waitForFunction(()=>document.querySelector('#gaze').textContent==='Instruments');
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#signals .row')].every(
      el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1
    )),'Signal readout must fit at '+width+'px');
    if(width===320)await shot('instruments-'+width);
   }
   await page.locator('#time').fill('1.1');
   await page.locator('#closedTravel').waitFor({state:'hidden'});
   if(width>=1100)assert.ok(metrics.width<=112);
   if(width===1440){
    const plot=page.locator('#traceTime'),box=await plot.boundingBox();
    assert.ok(box?.width>150);
    await page.touchscreen.tap(box.x+box.width*33.4/38,box.y+box.height/2);
    await page.waitForFunction(()=>document.getElementById('brake').textContent==='68%');
    assert.ok(Math.abs(Number(await page.inputValue('#time'))-33.4)<.25);
    await page.locator('#time').fill('9.5');
    await page.waitForFunction(()=>document.getElementById('traceTime').value==='9.5');
    assert.equal(await page.textContent('#brake'),'14%');
    await shot('chart');
   }
   if(width===1258||width===844||width===320)await shot(width);
 }
 assert.deepEqual(errors,[]);
 console.log('Passed playback, Inspect, tracking, images and screen checks for',url);
}finally{
 await browser.close();
 if(server.listening)server.close();
}
