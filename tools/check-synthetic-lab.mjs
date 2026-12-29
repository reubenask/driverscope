import {studioBrowser} from './studio.mjs';
import {mkdirSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {signalCSV,study} from '../synthetic-study.js';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir='tools/.checks/audit/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const el=s=>p.locator(s),click=s=>el(s).click();
 const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 async function capture(name){
  await paint();
  await p.screenshot({path:dir+'synthetic-'+name+'.png',scale:'css'});
 }
 async function checkCSV(profile,seed){
  const pending=p.waitForEvent('download');
  await click('#syExport');const file=await pending;
  assert.ok(file.suggestedFilename().endsWith('.csv'));
  const bytes=readFileSync(await file.path(),'utf8');
  const expected=signalCSV(study(profile,seed));
  if(bytes!==expected){
   const pos=[...bytes].findIndex((c,i)=>c!==expected[i]);
   assert.fail('download differs at '+pos+' '+JSON.stringify([bytes,expected].map(s=>s.slice(Math.max(0,pos-35),pos+48))));
  }
 }
 async function size(width,height){
  await p.setViewportSize({width,height});await paint();
  const problems=await p.evaluate(()=>Array.from(document.querySelectorAll(
   '#labBody, #labStudio, .labBar, .labTabs, .labTabs button, #syLab, #syLab .labIntro, #syLab button'
  )).filter(e=>e.scrollWidth>e.clientWidth+1||e.tagName==='BUTTON'&&e.scrollHeight>e.clientHeight+1)
   .map(e=>[e.id||e.className,e.textContent.trim().slice(0,30),e.scrollWidth,e.clientWidth]));
  await capture(width);
  assert.deepEqual(problems,[],'overflow at '+width+' '+JSON.stringify(problems));
  if(width>=720||height>=568){
   const play=await el('#syPlay').boundingBox();
   assert.ok(play.y+play.height<=height,'Player clipped at '+width+' by '+height);
  }
 }
 await p.goto(new URL('?lab=synthetic&profile=Distracted&seed=42&frame=900',root).href);
 await el('#syView canvas:first-child').waitFor({timeout:90000});await paint();
 assert.equal(await el('#syCue').textContent(),'Brake lights on');
 assert.equal(await el('#syScrub').inputValue(),'900');
 await capture('cue');
 await checkCSV('Distracted',42);
 await el('#syScrub').fill('899');await paint();
 assert.equal(await el('#syCue').textContent(),'Following');
 await p.getByRole('button',{name:/Brake onset/}).click();await paint();
 assert.equal(await el('#syScrub').inputValue(),'936');
 assert.equal(await el('#syNow strong:last-child').textContent(),'<0.1%');
 await p.getByRole('button',{name:/Right hand off/}).click();await paint();
 assert.equal(await el('#syScrub').inputValue(),'611');
 assert.equal(await el('#syGrip').textContent(),'Right off');
 await el('#syScrub').fill('610');await paint();
 assert.equal(await el('#syGrip').textContent(),'Both on');
 await p.getByRole('button',{name:/Phone target/}).click();await paint();
 assert.equal(await el('#syGaze').textContent(),'Phone target');
 const before=await el('#syScrub').inputValue();
 await click('#syPlay');
 const box=await el('#syView canvas:first-child').boundingBox();
 await p.mouse.move(box.x+box.width*.5,box.y+box.height*.52);
 await p.mouse.down();await p.mouse.move(box.x+box.width*.73,box.y+box.height*.42,{steps:5});await p.mouse.up();
 await p.waitForFunction(f=>Number(document.getElementById('syScrub').value)>Number(f),before);
 await click('#syPlay');await capture('orbit');
 await click('#syReset');
 await el('#syProfile').selectOption('Drowsy');
 await el('#sySeed').fill('0');await el('#sySeed').press('Tab');
 assert.ok(await el('#syError').isVisible());
 assert.ok(await el('#syExport').isDisabled());
 await el('#sySeed').fill('34');await el('#sySeed').press('Tab');await click('#syNext');
 assert.ok(await el('#syError').isHidden());
 assert.equal(await el('#sySeed').inputValue(),'35');
 await p.getByRole('button',{name:/Sustained closure/}).click();await paint();
 assert.equal(await el('#syGaze').textContent(),'Closed');
 await checkCSV('Drowsy',35);
 await el('#syProfile').selectOption('Original');await paint();
 assert.equal(await el('#sySeed').isDisabled(),true);
 assert.match(await el('#sySummary').textContent(),/No cue/);
 await checkCSV('Original',42);
 await el('#syProfile').selectOption('Attentive');await checkCSV('Attentive',35);
 await el('#syScrub').fill('1139');await click('#syPlay');
 await p.waitForFunction(()=>+document.getElementById('syScrub').value<500);
 await click('#syPlay');
 await el('#syProfile').selectOption('Distracted');
 await el('#syScrub').fill('542');
 for(const [w,h] of [[1366,768],[1024,768],[860,740],[806,700],[721,520],[720,900],[390,844],[360,740],[320,568],[844,390]])await size(w,h);
 await size(1440,900);
 await click('.syMethods summary');assert.equal(await el('.syMethods[open] a').count(),3);
 await click('[data-lab=environment]');await paint();await click('[data-lab=synthetic]');await paint();
 assert.equal(await el('#syScrub').inputValue(),'542');
 await click('#labClose');await paint();
 assert.equal(await el('#time').inputValue(),'0');
 await click('#toolsButton');await click('#group-scenarios');await click('#tool-synthetic');await el('#syLab').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Verified local entry, cue ±1 frame, profile controls, 4 CSV downloads, play, rotation, replay, 11 layouts, methods and tab restoration.');
}finally{await browser.close()}
