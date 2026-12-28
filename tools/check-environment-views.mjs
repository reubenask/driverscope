import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {sample} from '../motion.js';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const direct=new URL('?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=split',root).href;
const dir=fileURLToPath(new URL('./.checks/environment-views/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
const errors=[],photos=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s),value=s=>el(s).inputValue(),text=s=>el(s).innerText();
const scrub=async()=>Number(await value('#envScrub'));
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
async function choose(s,v){await el(s).selectOption(v);await paint();assert.equal(await value(s),v)}
async function seek(t){await el('#envScrub').fill(String(t));await paint();assert.equal(await scrub(),t)}
const split=['#envUpper','#envLower'];
const delta=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
const signals=()=>page.evaluate(()=>['envStamp','enSpeed','enSteering','enPedals','enGaze','enHead'].map(id=>document.getElementById(id).textContent));

// Sample both in one browser task so the playback clock cannot advance
// between reading the upper body and the pedals.
async function pixels(...selectors){
 const result=await page.evaluate(list=>list.map(selector=>{
  const c=document.createElement('canvas'),source=document.querySelector(selector);
  c.width=160;c.height=90;
  const ctx=c.getContext('2d');
  ctx.drawImage(source,0,0,c.width,c.height);
  return Array.from(ctx.getImageData(0,0,c.width,c.height).data);
 }),selectors);
 for(const [i,p] of result.entries()){
  const red=p.filter((_,k)=>k%4===0);
  assert.ok(Math.max(...red)-Math.min(...red)>25,selectors[i]+' is blank');
 }
 return result;
}
async function inView(name){
 assert.equal(await value('#envView'),name);
 assert.equal(await el('.enFeed:visible').count(),1,'One scenario must drive both panels');
 for(const [view,ids] of [['full',['#envWhole']],['split',split],['camera',['#envLens0','#envLeft']]]){
  for(const id of ids)assert.equal(await el(id).isVisible(),view===name,id+' in '+name);
 }
}
async function changeView(name){
 const before=await signals();
 await choose('#envView',name);
 await inView(name);
 assert.deepEqual(await signals(),before,'View switch changed the clock or driver pose');
}
async function checkOrbit(){
 const canvas=el('#envWhole');
 await canvas.scrollIntoViewIfNeeded();
 const before=await signals(),[home]=await pixels('#envWhole');
 const {x,y,width,height}=await canvas.boundingBox();
 await page.mouse.move(x+width*.35,y+height*.48);
 await page.mouse.down();
 await page.mouse.move(x+width*.68,y+height*.56,{steps:6});
 await page.mouse.up();await paint();
 const [turned]=await pixels('#envWhole');
 assert.ok(delta(home,turned)>1,'Dragging the full driver should rotate the scene');
 assert.deepEqual(await signals(),before,'Dragging the observer changed the driver');
 await click('#envRecenter');
 const [restored]=await pixels('#envWhole');
 assert.ok(delta(home,restored)<.3,'Recentering should recover the original framing');
 await click('#envTracking');
 assert.equal(await el('.enOverlay:visible').count(),0);
 await click('#envTracking');
 assert.equal(await el('.enOverlay:visible').count(),1);
 await click('#envSplit');await inView('split');
 assert.equal(await el('.enOverlay:visible').count(),2);
 const [upper,lower]=await pixels(...split);
 await el('#envLower').press('ArrowRight');await paint();
 const [fixed,rotated]=await pixels(...split);
 assert.ok(delta(upper,fixed)<.1&&delta(lower,rotated)>1,'Lower orbit must leave upper view alone');
 await el('#envLower').press('Home');await paint();
 const [resetLower]=await pixels('#envLower');
 assert.ok(delta(lower,resetLower)<.3,'Home restores the lower view');
 await click('#envSplit');await inView('full');
 assert.deepEqual(await signals(),before);
 console.log('Orbit and recenter mean RGBA deltas',delta(home,turned),delta(home,restored));
}
async function checkPlayback(){
 // Cross the scripted head turn and accelerator-to-brake transfer.
 await seek(225);
 const first=await pixels(...split);
 assert.ok(delta(...first)>2,'Split feeds duplicate the same image');
 await click('#envPlay');
 await page.waitForFunction(()=>document.querySelector('#envScrub').valueAsNumber>=279);
 await click('#envPlay');
 const frame=await scrub(),pose=sample(frame/30),paused=await signals();
 assert.ok(frame>=279&&frame<1139);
 assert.equal(await text('#enSpeed'),pose.speed.toFixed(1)+' km/h');
 assert.equal(await text('#enGaze'),pose.zone+' · '+pose.eyeState);
 assert.equal(await text('#enPedals'),'Human · '+Math.round(pose.throttle*100)+'% gas · '+Math.round(pose.brake*100)+'% brake');
 const second=await pixels(...split);
 const changes=second.map((bytes,i)=>delta(bytes,first[i]));
 assert.ok(changes.every(d=>d>.01),'Both feeds must move during playback, got '+changes);
 await seek(225);await seek(frame);
 const repeated=await pixels(...split);
 assert.deepEqual(await signals(),paused);
 for(const [i,bytes] of repeated.entries())assert.ok(delta(bytes,second[i])<.2,split[i]+' desynchronized on reverse seek');
 console.log('Synchronized replay at F'+frame+' with upper/lower mean RGBA deltas',changes);
}
async function capture(name){
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('html,#labStudio,#labBody,#environmentLab,.enFeed,#environmentLab :is(canvas,button,select,input[type=range])');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.className||n.tagName,r.left,r.right,n.clientWidth,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
 const shown=await value('#envView')==='split'?split:['#envWhole'];
 const boxes=await Promise.all(shown.map(id=>el(id).boundingBox()));
 assert.ok(boxes.every(b=>b&&b.width>=100&&b.height>=60),'Collapsed feed at '+name);
 if(boxes.length===2){
  const [a,b]=boxes;
  assert.ok(a.x+a.width<=b.x+1||a.y+a.height<=b.y+1,'Overlapping feeds at '+name);
 }
 // Keep the entire camera pair in the screenshot on compact screens.
 if(boxes.some(b=>b.y+b.height>page.viewportSize().height)){
  await el(shown[0]).evaluate(c=>c.scrollIntoView({block:'start',behavior:'instant'}));
  await el('#labBody').evaluate(body=>body.scrollTop-=body.querySelector('.enTransport').offsetHeight+8);await paint();
 }
 await pixels(...shown);
 await page.screenshot({path:dir+name+'.png',scale:'css'});photos.push(name+'.png');
 assert.deepEqual(errors,[]);
}

try{
 await page.goto(root,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#openLabs');await click('.labTabs [data-lab=environment]');
 await inView('full');
 assert.equal(await el('#envScrub').getAttribute('max'),'1139');
 await seek(282);await capture('replay-full');await checkOrbit();
 await changeView('split');await capture('replay-split');await checkPlayback();
 await changeView('camera');
 const available=await el('#envLens0').evaluate(select=>[...select.options].filter(o=>!o.hidden).map(o=>o.textContent));
 assert.deepEqual(available,['A1 / B1 · Upper body','B2 · Footwell']);
 await choose('#envLens0','A1');const [upper]=await pixels('#envLeft');
 await choose('#envLens0','B2');const [feet]=await pixels('#envLeft');
 assert.ok(delta(upper,feet)>2,'Changing to B2 must show the footwell');
 await changeView('full');await changeView('camera');
 assert.equal(await value('#envLens0'),'B2','Observer views should preserve the measured lens selection');
 await changeView('full');await click('#envContinuous');
 assert.equal(await el('#envScrub').getAttribute('max'),'600');
 await seek(312);assert.equal(await text('#enSpeed'),'40.5 km/h');
 for(const [device,width,height] of [['desktop',1440,900],['tablet',820,1180],['phone',390,844]]){
  await page.setViewportSize({width,height});await paint();
  await inView('full');await capture(device+'-full');
  await changeView('split');await capture(device+'-split');
  await changeView('full');assert.equal(await scrub(),312);
 }
 await page.goto(direct,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #environmentLab').waitFor({timeout:90000});
 await inView('split');assert.equal(await scrub(),298);
 assert.equal(await text('#enSpeed'),'49.9 km/h');await capture('phone-direct');
 await seek(312);await changeView('full');
 assert.equal(await text('#enSpeed'),'40.5 km/h');
 assert.deepEqual(errors,[]);
 console.log('Environment views passed via Labs and direct entry. Orbit drag, reset, shared playback, camera selection, desktop, tablet and phone.',{direct,dir,photos});
}catch(error){
 await page.screenshot({path:dir+'failure.png',scale:'css'}).catch(()=>{});
 throw error;
}finally{await browser.close()}
