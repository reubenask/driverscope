import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {decodeTrace,encodeTrace} from '../environment-study.js';

const url=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/single/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
page.setDefaultTimeout(30000);
const errors=[],photos=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s),value=s=>el(s).inputValue();
const frame=async()=>Number(await value('#envScrub'));
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
async function choose(s,v){await el(s).selectOption(v);await paint();assert.equal(await value(s),v)}
async function seek(n){await el('#envScrub').fill(String(n));await paint();assert.equal(await frame(),n)}
async function feed(side,period,weather){
 const card='.enFeed[data-side="'+side+'"]:visible';
 assert.equal(await el(card).count(),1,'Expected visible feed '+side);
 assert.equal(await value(card+' #envLight'+side),period);
 assert.equal(await value(card+' #envWeather'+side),weather);
 assert.equal(await el(card+' .enSky').textContent(),period+' · '+weather);
}
async function single(n,side='A',period='Day',weather='Clear'){
 assert.equal(await frame(),n);
 assert.equal(await el('.enFeed:visible').count(),1);
 await feed(side,period,weather);
 assert.equal(await el('#environmentLab :is([data-edit],.enStrategy,.enCompare):visible').count(),0);
 assert.doesNotMatch(await el('#environmentLab').innerText(),/\b(?:Editing|Scenario)\s+[AB]\b/i);
}
async function download(button,extension){
 await click('#envFiles');
 const [file]=await Promise.all([page.waitForEvent('download'),click(button)]);
 assert.ok(file.suggestedFilename().endsWith(extension),file.suggestedFilename());
 return readFileSync(await file.path(),'utf8');
}
function checkCSV(csv){
 // The analysis table has only numeric fields and comma-free script labels.
 const [header,...rows]=csv.split('\r\n');
 assert.equal(rows.pop(),'','Expected a final CRLF');
 assert.equal(rows.length,1140);
 const names=header.split(',');
 const columns=['frame','time_s','replay_rain_pct','replay_period','driver_source'].map(key=>{
  const i=names.indexOf(key);assert.ok(i>=0,'Missing CSV column '+key);return i;
 });
 for(const [n,row] of rows.entries()){
  const cells=row.split(',');
  assert.equal(cells.length,names.length,'CSV width at F'+n);
  const [frame,time,rain,period,source]=columns.map(i=>cells[i]);
  assert.equal(frame,String(n));
  assert.ok(time!==''&&Math.abs(Number(time)-n/30)<1e-6,'CSV time at F'+n);
  assert.equal(rain,'80');
  assert.equal(period,n<180?'Day':'Dusk','CSV period at F'+n);
  assert.equal(source,'simulation');
 }
}
async function capture(name){
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 photos.push(name+'.png');
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('html,#labStudio,#labBody,#environmentLab,.enFeed,.enStrategy,.enCompare,#environmentLab :is(canvas,button,select,input[type=range])');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.className||n.tagName,r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
 assert.deepEqual(errors,[]);
}

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#openLabs');await click('.labTabs [data-lab=environment]');
 await el('#labStudio[open] #environmentLab').waitFor();
 await single(0);await capture('desktop-default');
 await click('#envFiles');await el('#envActions').waitFor();
 await page.keyboard.press('Escape');await paint();
 assert.equal(await el('#envActions').isVisible(),false);
 await single(0);
 for(const n of [119,120,1139,0]){await seek(n);await single(n)}

 await choose('#envWeatherA','Rain');
 await click('#envPlay');
 await page.waitForFunction(()=>document.querySelector('#envScrub').valueAsNumber>=5);
 await click('#envPlay');
 const paused=await frame();
 assert.ok(paused>=5&&paused<1139);await paint();await single(paused,'A','Day','Rain');
 await seek(180);await choose('#envLightA','Dusk');
 await single(180,'A','Dusk','Rain');
 const json=await download('#envExport','.json'),trace=decodeTrace(json);
 assert.equal(encodeTrace(trace),json);
 assert.deepEqual(trace.events.map(e=>[e.frame,e.settings.period,e.settings.rain]),[[0,'Day',80],[180,'Dusk',80]]);
 checkCSV(await download('#envCsv','.csv'));

 // Keep a new, steady Snow scenario while reloading the earlier Rain timeline beside it.
 await click('#envFiles');await click('#envReset');await single(0);
 await seek(1139);await single(1139);await seek(0);
 await choose('#envWeatherA','Snow');await single(0,'A','Day','Snow');
 await click('.enGuide summary');await click('#envViews');
 assert.equal(await el('.enFeed:visible').count(),2);
 assert.equal(await el('#envExplore:visible').getAttribute('aria-pressed'),'true');
 await feed('A','Day','Snow');
 await click('[data-edit=B]');
 assert.equal(await el('[data-edit=B]').getAttribute('aria-pressed'),'true');
 await el('#envImport').setInputFiles({name:'rain.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await page.waitForFunction(()=>document.querySelector('#envNotice').innerText.includes('into scenario B'));
 await seek(179);await feed('B','Day','Rain');
 await seek(180);await feed('A','Day','Snow');await feed('B','Dusk','Rain');
 await capture('desktop-compare');
 await click('#envCompare');await single(180,'B','Dusk','Rain');
 assert.equal(await download('#envExport','.json'),json,'Single export must follow the active scenario');

 await click('#envOrbit');await el('#labStudio').waitFor({state:'hidden'});
 assert.equal(Number(await value('#time')),6);
 assert.equal(await el('#weatherButton').getAttribute('data-mode'),'Trace');
 assert.equal(await el('#weatherButton').getAttribute('data-period'),'Dusk');
 await click('#weatherButton');assert.equal(await value('#weatherRain'),'80');
 await click('#weatherLab');await single(180,'B','Dusk','Rain');
 await click('.labTabs [data-lab=interaction]');
 assert.equal(await el('#environmentLab').isVisible(),false);
 await click('.labTabs [data-lab=environment]');
 for(const [name,width,height] of [['desktop',1440,900],['tablet',820,1180],['phone',390,844],['small',320,690],['landscape',844,390]]){
  await page.setViewportSize({width,height});await paint();
  await single(180,'B','Dusk','Rain');await capture(name);
 }
 console.log('Single scenario passed via '+url+'. Steady F0–1139, F180 transition, JSON round trip, 1140 CSV rows, opt-in pair, Orbit and lab return.',{dir,photos});
}finally{await browser.close()}
