import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {captureAt,decodeTrace,encodeTrace} from '../environment-study.js';

const url=process.env.PREVIEW_URL || new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/scenarios/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.setDefaultTimeout(30000);
const el=s=>page.locator(s),value=s=>el(s).inputValue();
const frame=async()=>Number(await value('#envScrub'));
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
async function choose(s,v){await el(s).selectOption(v);await paint();assert.equal(await value(s),v)}
async function seek(n){await el('#envScrub').fill(String(n));await paint();assert.equal(await frame(),n)}
async function pressed(s,on){assert.equal(await el(s).getAttribute('aria-pressed'),String(on),s)}
async function editor(side){
 await click('[data-edit="'+side+'"]');
 for(const id of ['A','B'])await pressed('[data-edit="'+id+'"]',id===side);
 assert.equal(await el('#envExport [data-editor]').textContent(),side);
}
async function periods(a,b){
 for(const [side,period] of [['A',a],['B',b]]){
  const feed='.enFeed[data-side="'+side+'"]';
  assert.equal(await value(feed+' #envLight'+side),period);
  assert.match(await el(feed+' .enSky').textContent(),new RegExp('^'+period+'\\b'));
 }
}
async function state(){
 return page.evaluate(()=>({
  frame:document.querySelector('#envScrub').value,
  settings:Array.from(document.querySelectorAll('[data-compare]'),row=>[row.cells[1].textContent,row.cells[2].textContent]),
  lenses:Array.from(document.querySelectorAll('#envLens0,#envLens1'),s=>s.value),
  script:document.querySelector('#envModel').textContent,
  geometry:document.querySelector('#envGeometry').textContent
 }));
}
async function mode(base=null){
 const neutral=base===null;
 await pressed('#envExplore',neutral);await pressed('#envBaselineMode',!neutral);
 assert.equal(await el('#envBaseline').isVisible(),!neutral);
 const summary=await el('#envDifference').textContent();
 const flags=await el('.enFeed .enFlags b:visible').evaluateAll(ns=>ns.map(n=>n.closest('.enFeed').dataset.side));
 assert.deepEqual(flags,neutral?[]:[base]);
 if(neutral){
  assert.doesNotMatch(summary,/[AB] − [AB]|[+−]\d/);
  assert.equal(await el('.enCompare :is(#envDelta,td:last-child):visible').count(),0);
 }else{
  const direction=base==='A'?'B − A':'A − B';
  assert.equal(await value('#envBaseline'),base);
  assert.ok(summary.includes(direction),summary);
  assert.equal(await el('#envDelta').textContent(),direction);
 }
}
async function rain(delta){
 assert.equal(await frame(),119);
 await periods('Day','Night');
 assert.equal(await value('#envWeatherA'),'Clear');assert.equal(await value('#envWeatherB'),'Rain');
 const values=await el('[data-compare="rain"] td:visible').allTextContents();
 assert.deepEqual(values,delta?['0%','80%',delta]:['0%','80%']);
}
async function report(side){
 await editor(side);
 const event=page.waitForEvent('download');
 await click('#envExport');
 const file=await event;
 assert.ok(file.suggestedFilename().endsWith('-'+side+'.json'));
 const json=readFileSync(await file.path(),'utf8'),trace=decodeTrace(json);
 assert.equal(encodeTrace(trace),json,'Noncanonical export '+side);
 return trace;
}
async function capture(name){
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('#labStudio,#labBody,#environmentLab,.enStrategy,.enFeed,.enCompare,.enCompare table,#environmentLab :is(canvas,button,select,input[type=range])');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.className,r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
}

try{
 await page.goto(new URL('?example=transition',url).href,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#openLabs');await click('.labTabs [data-lab=environment]');
 await el('#labStudio[open] #environmentLab').waitFor();
 await click('.enGuide summary');await click('#envViews');
 await click('#env119');await mode();await periods('Day','Night');
 assert.equal(await value('#envReference'),'independent');
 await click('#env120');assert.equal(await frame(),120);await periods('Night','Day');
 await seek(119);
 const originalA=await report('A'),originalB=await report('B');
 for(const trace of [originalA,originalB])assert.equal(trace.schema,'driverscope.environment.v1');

 await choose('#envWeatherA','Clear');await pressed('[data-edit="A"]',true);
 await choose('#envWeatherB','Rain');await pressed('[data-edit="B"]',true);
 await click('#envVisor');
 await editor('A');assert.equal(await el('#envVisor').isChecked(),false);
 await editor('B');assert.equal(await el('#envVisor').isChecked(),true);
 await click('.enCompare summary');await mode();await rain();
 const edited=await state();
 await capture('desktop-explore');

 // Direction changes only the readout. Both replays keep their own settings.
 await click('#envBaselineMode');await choose('#envBaseline','A');
 await mode('A');await rain('+80 pp');assert.deepEqual(await state(),edited);
 await capture('desktop-baseline');
 await el('.enCompare').screenshot({path:dir+'desktop-difference.png',scale:'css'});
 await choose('#envBaseline','B');await mode('B');await rain('−80 pp');
 assert.deepEqual(await state(),edited);
 await choose('#envReference','match');
 assert.equal(await el('#envWeatherA').isDisabled(),true);
 assert.equal(await value('#envWeatherA'),'Rain');
 assert.equal(await el('#envGeometry [data-sightline=blocked]').count(),4);
 await choose('#envReference','independent');
 assert.equal(await el('#envWeatherA').isDisabled(),false);
 assert.equal(await el('#envGeometry [data-sightline=blocked]').count(),2);
 assert.deepEqual(await state(),edited);
 await click('#envExplore');await mode();await rain();assert.deepEqual(await state(),edited);

 // Play through the real capture boundary and reverse seek without rebuilding the replays.
 await click('#envPlay');
 await page.waitForFunction(()=>document.querySelector('#envScrub').valueAsNumber>=123);
 await click('#envPlay');
 const paused=await frame();
 assert.ok(paused>=123&&paused<1139);await paint();assert.equal(await frame(),paused);
 await periods('Night','Day');await seek(119);
 await rain();assert.deepEqual(await state(),edited);
 for(const [side,original,level] of [['A',originalA,0],['B',originalB,80]]){
  const trace=await report(side);
  assert.equal(trace.schema,'driverscope.environment.v2');
  const replay=captureAt(trace,119);
  assert.equal(replay.event.frame,119);assert.equal(replay.event.settings.rain,level);
  assert.equal(replay.event.settings.visor,side==='B');
  assert.deepEqual(replay.original.settings,captureAt(original,119).event.settings);
  for(const n of [118,120])assert.deepEqual(captureAt(trace,n).event,captureAt(original,n).event);
 }

 // Switch labs with a different active editor, baseline and camera.
 await choose('#envLens1','B2');assert.equal(await value('#envLens0'),'A1');
 await click('#envBaselineMode');await choose('#envBaseline','A');await mode('A');
 const before=await state();
 await click('.labTabs [data-lab=interaction]');
 assert.equal(await el('#environmentLab').isVisible(),false);
 await click('.labTabs [data-lab=environment]');
 await mode('A');await pressed('[data-edit="B"]',true);
 assert.deepEqual(await state(),before);
 await choose('#envLens1','A1');
 await page.setViewportSize({width:390,height:844});await paint();
 await click('.enCompare summary');await rain('+80 pp');
 await capture('phone-baseline');
 await choose('#envBaseline','B');await mode('B');await rain('−80 pp');
 await el('.enCompare').screenshot({path:dir+'phone-difference.png',scale:'css'});
 await el('#envExplore').tap();await paint();await mode();await rain();
 assert.deepEqual(await state(),edited);
 await capture('phone-explore');
 await choose('#envLightB','Dusk');await choose('#envWeatherB','Snow');
 await periods('Day','Dusk');assert.equal(await value('#envWeatherA'),'Clear');
 await page.setViewportSize({width:320,height:690});await paint();await capture('small');
 await click('#envOrbit');
 await el('#labStudio').waitFor({state:'hidden'});
 assert.equal(await el('#weatherButton').getAttribute('data-period'),'Dusk');
 await click('#weatherButton');
 assert.match(await el('[data-weather=Trace]').innerText(),/Follow scenario B/);
 assert.equal(await value('#weatherSnow'),'82');
 await click('#weatherLab');await periods('Day','Dusk');
 await page.setViewportSize({width:1440,height:900});
 const deep=new URL(url);deep.search='?lab=environment&example=transition&frame=180&baseline=B';
 await page.goto(deep.href,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #envDifference').waitFor({timeout:90000});
 await paint();await mode('B');await periods('Night','Day');
 assert.equal(await frame(),180);
 await capture('baseline-link');
 await click('#envPlay');const start=await frame();
 await choose('#envBaseline','A');await mode('A');
 await click('#envExplore');await mode();
 assert.equal(await el('#envPlay').getAttribute('aria-label'),'Pause scenario');
 await click('#envPlay');
 assert.ok(await frame()>start,'Switching comparisons stopped playback');
 await capture('explore-link');
 // Load a second independent sequence. Only its own transition moves to F180.
 await editor('B');
 const other=JSON.parse(encodeTrace(originalB));
 other.events[1].frame=180;other.events[1].time=6;
 await el('#envImport').setInputFiles({name:'synthetic-B.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(other))});
 await page.waitForFunction(()=>document.querySelector('#envNotice').innerText.includes('into scenario B'));
 await seek(119);await periods('Day','Night');
 await seek(120);await periods('Night','Night');
 await editor('A');
 await seek(179);await periods('Night','Night');
 await seek(180);await periods('Night','Day');
 await seek(179);await periods('Night','Night');
 assert.equal(encodeTrace(await report('A')),encodeTrace(originalA));
 assert.equal(encodeTrace(await report('B')),encodeTrace(other));
 assert.deepEqual(errors,[]);
 console.log('Scenario pair passed via '+url+'. Explore, baseline ±80 pp, F119/120 playback, independent exports, lab return and phone controls.',{dir});
}finally{await browser.close()}
