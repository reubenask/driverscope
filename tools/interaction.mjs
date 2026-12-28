import {studioBrowser} from './studio.mjs';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await studioBrowser(),errors=[];
const dir='tools/.checks/';
mkdirSync(dir,{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>{console.log(e);errors.push(e)});
 await page.goto(process.env.DRIVER_URL||pathToFileURL(process.cwd()+'/DriverScope.html').href);
 await page.waitForSelector('[data-ready]',{timeout:90000});
 const click=selector=>page.click(selector);
 const wait=ms=>page.waitForTimeout(ms);
 const shot=async(name,ms=730)=>{
  await wait(ms);await page.screenshot({path:dir+name+'.png'});
 };
 const value=()=>page.inputValue('#time');
 const selected=()=>page.getAttribute('#partList [aria-pressed=true]','data-part');
 const active=()=>page.getAttribute('#play','aria-label');
 const drag=async(x,y)=>{
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+155,y+20,{steps:8});await page.mouse.up();
 };
 const frame=()=>page.locator('#graphics').evaluate(c=>c.toDataURL().slice(-16000));
 const part=id=>click('[data-part="'+id+'"]');
 async function checkControls(){
  // Inspect starts folded on compact screens. Measure it open.
  if(!await page.isVisible('#partList'))await click('#foldParts');
  for(const sel of ['#viewButton','#layerButton','#expandDriver','#alertButton','#time','#prev','#next','#play','#clock','#speed','#loop','#partList','#chapters']){
   assert.ok(await page.isVisible(sel),sel);
  }
  const clipped=await page.evaluate(()=>{
   const q=s=>document.querySelector(s);
   return ['header','#chapters','#toolbar','#partList','.play-row'].filter(s=>q(s).scrollWidth>q(s).clientWidth+1||q(s).getBoundingClientRect().right>innerWidth+1);
  });
  assert.deepEqual(clipped,[]);
  assert.deepEqual(await page.locator('#chapters button').allTextContents(),['Road ahead','Mirror check','Look left','Look right','Look down','Hand off','Eyes closed','Braking']);
 }
 const point=async (x,y,id)=>{
  await page.mouse.click(x,y);await wait(100);console.log(x,y,await selected());
  assert.equal(await selected(),id);
  await part('orbit');await wait(680);
 };
 await shot('interactive');
 assert.ok(!await page.isVisible('#signals')&&!await page.isVisible('#chapters'));
 await click('#showSignals');await click('#foldChapters');await wait(190);
 await checkControls();
 const size=await page.locator('#viewer').boundingBox();
 await click('#foldChapters');await wait(190);
 assert.ok(!await page.isVisible('#chapters')&&await page.isVisible('#time'));
 assert.ok((await page.locator('#viewer').boundingBox()).height>size.height+30);
 await click('#foldChapters');await wait(180);
 await click('#foldSignals');await wait(140);
 assert.ok(!await page.isVisible('#signals'));
 const full=await page.locator('#viewer').boundingBox();
 assert.ok(full.width>size.width+270);
 await click('#showSignals');
 assert.ok(await page.isVisible('#signals'));
 await click('#foldParts');
 assert.equal(await page.getAttribute('#foldParts','aria-expanded'),'false');
 await click('#foldParts');await wait(350);
 for(const [x,y,id] of [[324,212,'face'],[297,394,'torso'],[360,372,'arms'],[438,347,'hands'],[426,463,'legs'],[532,571,'pedals']])await point(x,y,id);
 console.log('Hit testing ok');
 await point(349,225,'eyes');
 await page.focus('#viewer');
 await page.keyboard.press('Space');await wait(180);
 assert.equal(await active(),'Pause');
 const prior=+await value();
 await page.mouse.click(360,372);await wait(510);
 assert.equal(await selected(),'arms');
 assert.equal(await active(),'Pause');assert.ok(+await value()>prior);
 await page.keyboard.press('Space');
 assert.equal(await active(),'Play');
 await click('#eyeFrame');assert.equal(await selected(),'eyes');
 await click('.steer');assert.equal(await selected(),'hands');
 await click('.pedal-title button');assert.equal(await selected(),'pedals');
 await click('#chapters button:nth-child(2)');
 await wait(160);assert.equal(await value(),'5.45');assert.equal(await active(),'Play');
 for(const id of ['legs','hands','face','eyes','arms','torso']){
  await part(id);await shot('inspect-'+id);
  assert.equal(await selected(),id);assert.equal(await value(),'5.45');
 }
 const a=await frame();await drag(521,405);await wait(300);
 assert.notEqual(await frame(),a);
 assert.equal(await selected(),'torso');assert.equal(await value(),'5.45');
 await click('#viewButton');await click('#spin');await wait(350);
 assert.equal(await selected(),'torso');assert.equal(await value(),'5.45');
 await click('#play');await wait(500);
 assert.equal(await active(),'Pause');
 await drag(570,400);
 assert.equal(await page.getAttribute('#spin','aria-pressed'),'false');
 assert.equal(await active(),'Pause');assert.ok(+await value()>5.45);
 assert.ok(await page.isVisible('#viewMenu'),'Playback or dragging dismissed View');
 await click('#viewClose');
 await part('arms');const start=+await value();
 await click('#expandDriver');await shot('large-arms');assert.ok(+await value()>start);
 assert.ok(!await page.isVisible('#signals')&&!await page.isVisible('#foldParts'));
 assert.equal(await active(),'Pause');
 await click('#play');await click('#expandDriver');
 assert.ok(await page.isVisible('#signals')&&await page.isVisible('#foldParts'));
 await part('orbit');await wait(670);await click('#toolsButton');await click('#present');
 await wait(2800);await checkControls();
 await click('#layerButton');await click('#toggle-seat');await click('#toggle-seat');await click('#layerButton');
 for(let i=0;i<8;i++){
  const sel='#chapters button:nth-child('+(i+1)+')';
  await click(sel);
  await page.waitForSelector(sel+'[aria-current=true]');
 }
 await page.locator('#time').fill('33.7');await wait(400);
 assert.equal(await page.textContent('#brake'),'68%');
 await click('#inspect');await shot('interactive-brake');
 await click('#chapters button:first-child');await wait(700);
 await page.mouse.click(324,212);await wait(650);
 assert.equal(await selected(),'face');
 await click('#play');await drag(506,400);await wait(340);
 assert.equal(await active(),'Pause');
 assert.equal(await page.getAttribute('#autoCamera','aria-pressed'),'false');
 await click('#play');await part('torso');await click('#expandDriver');
 await shot('interactive-wide');
 await click('#expandDriver');
 await click('#foldChapters');await click('#foldParts');await shot('interactive-folded');
 await click('#foldChapters');await click('#foldParts');
 await click('#leaveShow');await click('#home');
 for(const [width,height] of [[1396,790],[1280,720],[1024,768],[768,1024],[390,844],[360,780],[844,390],[1920,1080],[3840,2160]]){
  await page.setViewportSize({width,height});await wait(220);
  await click('#home');await shot('layout-'+width);
  console.log('screen',width,height);
  if(height<600){
   assert.equal(await page.getAttribute('#foldChapters','aria-expanded'),'false');
   assert.equal(await page.isVisible('#chapters'),false);
   await page.tap('#foldChapters');
   assert.equal(await page.getAttribute('#foldChapters','aria-expanded'),'true');
  }
  await checkControls();
  if(width===390){
   await page.tap('[data-part="hands"]');assert.equal(await selected(),'hands');
   assert.ok(await page.isVisible('#partList'));
   await page.tap('[data-part="legs"]');assert.equal(await selected(),'legs');
   await page.tap('[data-part="hands"]');assert.equal(await selected(),'hands');
   await page.tap('#foldParts');assert.ok(!await page.isVisible('#partList'));
   await page.tap('#expandDriver');await shot('touch-390');
   await page.tap('#expandDriver');await page.tap('#toolsButton');await page.tap('#present');
   await wait(300);await checkControls();
   await page.tap('#leaveShow');
  }
 }
 assert.equal(errors.length,0);
 console.log('Interactive playback, direct picking, orbit, 4K, touch and layout checks passed');
}finally{await browser.close()}
