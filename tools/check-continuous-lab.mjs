import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {summarizeDriveCSV} from '../continuous-analysis.js';

const url=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const direct=new URL('?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298',url).href;
const dir=fileURLToPath(new URL('./.checks/continuous-lab/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
page.setDefaultTimeout(30000);
const errors=[],photos=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s),value=s=>el(s).inputValue(),text=s=>el(s).innerText();
const elapsed=async()=>Number(await value('#envScrub'));
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
async function choose(s,v){await el(s).selectOption(v);await paint();assert.equal(await value(s),v)}
async function seek(t){await el('#envScrub').fill(String(t));await paint();assert.equal(await elapsed(),t)}
async function checkTransition(){
 const delta=(a,b)=>a.reduce((s,n,i)=>s+Math.abs(n-b[i]),0)/a.length;
 const pixels=async t=>{
  await seek(t);
  return page.evaluate(()=>['.enRoad','#envWhole'].map(selector=>{
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=selector==='.enRoad'?32:90;
   const ctx=canvas.getContext('2d');
   ctx.drawImage(document.querySelector(selector),0,0,canvas.width,canvas.height);
   return Array.from(ctx.getImageData(0,0,canvas.width,canvas.height).data);
  }));
 };
 let peak=[0,0];
 for(const t of [300,302,304,343,345]){
  const before=await pixels(t-.1),at=await pixels(t),after=await pixels(t+.1),again=await pixels(t);
  for(let i=0;i<2;i++){
   peak[i]=Math.max(peak[i],delta(before[i],at[i]),delta(at[i],after[i]));
   assert.ok(delta(again[i],at[i])<.1,'Seek changed '+(i?'driver':'road')+' at '+t);
  }
 }
 console.log('Largest mean RGBA change across sampled 0.1 s weather boundaries (road, driver)',peak);
 assert.ok(peak.every(value=>value>0&&value<15),'Unexpected image discontinuity');
}
async function setup(minutes,target,after,response){
 assert.equal(await el('.enFeed:visible').count(),1);
 assert.equal(await value('#envDuration'),String(minutes));
 assert.equal(await value('#envTarget'),target);
 assert.equal(await value('#envAfter'),String(after));
 assert.equal(await value('#envResponse'),response);
 assert.equal(await el('#envScrub').getAttribute('max'),String(minutes*60));
}
async function sample(t,speed,gas,delta){
 assert.equal(await elapsed(),t);
 assert.equal(await el('.enFeed:visible').count(),1);
 assert.equal(await text('#enSpeed'),speed+' km/h','Speed at '+t+' s');
 assert.match(await text('#enPedals'),new RegExp('\\b'+gas+'%'),'Accelerator at '+t+' s');
 const change=await text('#envLiveDelta');
 assert.equal(change.match(/[−-]?\d+\.\d/)?.[0],delta,'Live change at '+t+' s: '+change);
}
async function download(button,ext){
 await click('#envFiles');
 const [file]=await Promise.all([page.waitForEvent('download'),click(button)]);
 assert.ok(file.suggestedFilename().endsWith(ext),file.suggestedFilename());
 return readFileSync(await file.path(),'utf8');
}
function checkCSV(csv){
 const parsed=summarizeDriveCSV(csv);
 assert.deepEqual([parsed.duration,parsed.hz,parsed.target,parsed.start,parsed.response,parsed.dry],
  [600,5,'Rain',300,'modeled',false]);
 const [header,...rows]=csv.trimEnd().split(/\r?\n/);
 assert.equal(rows.length,3000,'600 s at 5 Hz, excluding the endpoint');
 const keys=header.split(',');
 for(const name of ['sample','time_s','speed_kmh','rain_pct','sample_hz'])assert.ok(keys.includes(name),name);
 const number=(cells,name)=>{
  const raw=cells[keys.indexOf(name)];
  assert.ok(raw.trim()&&Number.isFinite(Number(raw)),name+' at sample '+cells[0]);
  return Number(raw);
 };
 let sum=0;
 for(const [i,row] of rows.entries()){
  const cells=row.split(',');
  assert.equal(cells.length,keys.length,'CSV width at sample '+i);
  assert.equal(number(cells,'sample'),i);
  assert.equal(number(cells,'time_s'),i/5);
  if(i===0)assert.equal(number(cells,'sample_hz'),5);
  const speed=number(cells,'speed_kmh'),rain=number(cells,'rain_pct');
  if(i<=1500||i>=1725)assert.equal(rain,0);
  if(i>=1520&&i<=1705)assert.equal(rain,80);
  if(i===1560)assert.equal(speed.toFixed(1),'40.5');
  sum+=speed;
 }
 const mean=(sum/rows.length).toFixed(2);
 assert.equal(mean,'47.76');
 assert.equal(parsed.meanSpeed.toFixed(2),mean);
 return mean;
}
async function capture(name){
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});photos.push(name+'.png');
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('html,#labStudio,#labBody,#environmentLab,.enFeed,#envResults,#envDriveChart,#environmentLab :is(canvas,button,select,input[type=range]),#envResults :is(button,select,table,th,td)');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.className||n.tagName,r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
 assert.deepEqual(errors,[]);
}
async function results(mean){
 await click('#envCompare');await el('#envResults').waitFor();
 assert.equal(await el('.enFeed:visible').count(),0);
 await el('#envDriveChart').waitFor();
 const row=el('#envResults [data-metric=meanSpeed]:visible td');
 const cells=(await row.allTextContents()).map(s=>s.trim().replace(/\s+/g,' '));
 // 45 s at a 10 km/h reduction, including balanced onset and recovery ramps.
 assert.deepEqual(cells,['48.51 km/h',mean+' km/h','−0.75 km/h']);
 assert.match(await text('#envDriveChart .enDrivePeak'),/−10\.00 km\/h.*05:11\.6/);
 assert.equal(await el('[data-drive-range=focus]').getAttribute('aria-pressed'),'true');
}
async function inspectChart(){
 await click('[data-drive-range=full]');
 assert.equal(await el('[data-drive-range=full]').getAttribute('aria-pressed'),'true');
 const slider=el('#envDriveChart [role=slider]');
 await page.mouse.move(2,2);
 await slider.press('End');
 assert.equal(await slider.getAttribute('aria-valuenow'),'599.8');
 assert.equal(await text('.enDriveDelta'),'0.00 km/h');
 await click('[data-drive-range=focus]');
 await page.mouse.move(2,2);
 // The first sample on the slowdown plateau is 311.6 s. Two samples later
 // the chart must agree with the live readout checked at 312 s.
 await slider.press('ArrowRight');await slider.press('ArrowRight');
 assert.equal(await slider.getAttribute('aria-valuenow'),'312');
 assert.equal(await text('.enDriveRain'),'80%');
 assert.equal(await text('.enDriveDelta'),'−10.00 km/h');
}

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#group-scenarios');await click('#tool-environment');
 await el('#labStudio[open] #environmentLab').waitFor();
 assert.equal(await el('#envScrub').getAttribute('max'),'1139');
 await click('#envContinuous');await setup(10,'Rain',300,'modeled');
 await click('#envOnset');await sample(298,'49.9',31,'0.0');
 await click('#envPlay');
 await page.waitForFunction(()=>document.querySelector('#envScrub').valueAsNumber>300);
 await click('#envPlay');
 const paused=await elapsed();
 assert.ok(paused>300&&paused<600);
 await paint();assert.equal(await elapsed(),paused,'Pause must hold the elapsed time');
 await checkTransition();
 for(const [t,speed,gas,delta] of [
  [300,'49.5',31,'0.0'],[312,'40.5',28,'−10.0'],[357,'47.1',32,'0.0'],
  [298,'49.9',31,'0.0'],[312,'40.5',28,'−10.0']
 ]){
  await seek(t);await sample(t,speed,gas,delta);
 }
 const rainCSV=await download('#envCsv','.csv'),mean=checkCSV(rainCSV);
 const json=await download('#envExport','.json');
 const saved=JSON.parse(json);
 await choose('#envDuration','30');
 assert.equal(await el('#envScrub').getAttribute('max'),'1800');
 await seek(1799);
 await choose('#envDuration','1');
 await choose('#envTarget','Snow');
 await el('#envAfter').fill('8');await el('#envAfter').press('Tab');await paint();
 await setup(1,'Snow',8,'modeled');
 await click('#envOnset');assert.equal(await elapsed(),6);
 await seek(20);await sample(20,'37.0',26,'−13.1');
 await choose('#envResponse','fixed');
 await seek(20);await sample(20,'50.2',30,'0.0');
 await capture('desktop-weather-only');
 const snowCSV=await download('#envCsv','.csv');
 await click('#envCompare');
 assert.match(await text('.enDrivePeak'),/match throughout/);
 await click('#envBack');

 // Restore over a different program so a failed import cannot pass by retaining the defaults.
 await el('#envImport').setInputFiles({name:'rain.json',mimeType:'application/json',buffer:Buffer.from(json)});
 await page.waitForFunction(()=>document.querySelector('#envDuration').value==='10');
 await paint();await setup(10,'Rain',300,'modeled');
 await seek(312);await sample(312,'40.5',28,'−10.0');
 assert.deepEqual(JSON.parse(await download('#envExport','.json')),saved,'Setup round trip');
 await click('#envOrbit');await el('#labStudio').waitFor({state:'hidden'});
 await el('body.weatherRun #driveBar').waitFor();
 assert.equal(await el('#time').getAttribute('max'),'600');
 assert.equal(Number(await value('#time')),312);
 assert.equal(await text('#driveSpeed'),'40.5');
 await click('#toolsButton');await click('#group-scenarios');await click('#tool-environment');await el('#labStudio[open] #environmentLab').waitFor();
 await setup(10,'Rain',300,'modeled');await sample(312,'40.5',28,'−10.0');
 // Closing a lab entered from an active 360 drive must preserve its edits.
 await choose('#envResponse','fixed');await click('#labClose');
 await el('#labStudio').waitFor({state:'hidden'});await paint();
 assert.equal(await text('#driveSpeed'),'50.5');
 await click('#play');await click('#toolsButton');await click('#group-scenarios');await click('#tool-environment');
 await page.waitForFunction(()=>document.querySelector('#envScrub')?.valueAsNumber>312.1);
 await click('#envPlay');
 await setup(10,'Rain',300,'fixed');
 await choose('#envResponse','modeled');await seek(312);
 await results(mean);
 const [speedFile]=await Promise.all([page.waitForEvent('download'),click('#envSpeedCSV')]);
 const speeds=readFileSync(await speedFile.path(),'utf8').trimEnd().split(/\r?\n/);
 assert.equal(speeds.length,3001);
 assert.equal(+speeds[1561].split(',')[4],-10);
 async function importCSV(which,csv){
  await el('#env'+which+'File').setInputFiles({name:'local.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await paint();
 }
 await importCSV('Test',snowCSV);
 await el('#envDataError').waitFor();
 assert.equal(await value('#envTestRun'),'current');
 await importCSV('Base',rainCSV);
 await page.waitForFunction(()=>document.querySelector('#envBaseRun').value==='file');
 assert.match(await text('.enDrivePeak'),/match throughout/);
 await choose('#envBaseRun','example');await click('#envBack');

 for(const [name,width,height] of [['desktop',1440,900],['tablet',820,1180],['phone',390,844]]){
  await page.setViewportSize({width,height});await paint();
  await capture(name);
  assert.ok(await el('#envLiveDelta').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight),'Live speed change visible at '+width);
  await results(mean);await inspectChart();await capture(name+'-comparison');
  await click('#envBack');await sample(312,'40.5',28,'−10.0');
 }
 await click('#envScripted');
 assert.equal(await el('#envScrub').getAttribute('max'),'1139');
 await seek(119);assert.equal(await el('.enFeed:visible').count(),1);
 await page.goto(direct,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #environmentLab').waitFor({timeout:90000});
 await setup(10,'Rain',300,'modeled');await sample(298,'49.9',31,'0.0');
 await capture('phone-direct');
 await page.goto(direct+'&compare=data',{timeout:90000});
 await el('#envDriveChart .enDrivePeak').waitFor({timeout:90000});
 assert.match(await text('.enDrivePeak'),/−10\.00 km\/h.*05:11\.6/);
 await click('#envBack');await sample(298,'49.9',31,'0.0');
 console.log('Continuous lab passed via '+url+'. Play/pause, reverse seek, Rain, Snow, weather only, JSON restore, 3,000 CSV samples at 5 Hz, −0.75 km/h mean change, 360° round trip, 38 s restore and direct entry.',{direct,dir,photos});
}catch(error){
 await page.screenshot({path:dir+'failure.png',scale:'css'}).catch(()=>{});
 console.error(errors);throw error;
}finally{await browser.close()}
