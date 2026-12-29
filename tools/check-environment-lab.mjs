import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {decodeTrace,encodeTrace,eventAt,syntheticTrace} from '../environment-study.js';

// Exercise the normal Labs entry from the local preview or the packaged viewer.
const url=process.env.PREVIEW_URL || new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/environment/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900},phone={width:390,height:844};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.setDefaultTimeout(30000);
const el=s=>page.locator(s),text=s=>el(s).innerText();
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
const frame=async()=>Number(await el('#envScrub').inputValue());
async function seek(index){
 await el('#envScrub').fill(String(index));await paint();
 assert.equal(await frame(),index);
}
async function inspect(index,period,captured,arrival){
 assert.equal(await frame(),index);
 assert.ok((await text('#envPeriod')).includes(period),'Wrong sky at frame '+index);
 for(const [selector,expect] of [['#envStamp',captured],['#envArrival',arrival]]){
  const display=await text(selector);
  const values=display.match(/\d+(?:\.\d+)?/g) || [];
  assert.ok(values.some(v=>Math.abs(+v-expect)<.0051),selector+' at '+index+' expected '+expect+' s, got '+display);
 }
 assert.match(await text('#envActual'),/not recorded/i);
}
async function signals(){
 const model=await text('#envModel'),geometry=await el('#envGeometry').textContent();
 assert.ok(model.trim()&&geometry.trim(),'Empty telemetry or visibility result');
 return {frame:await frame(),model,geometry,actual:await text('#envActual'),
  left:await el('#envLens0').inputValue(),right:await el('#envLens1').inputValue()};
}
async function pixels(selector){
 const bytes=await el(selector).evaluate(canvas=>{
  const preview=document.createElement('canvas');preview.width=128;preview.height=72;
  const ctx=preview.getContext('2d');
  ctx.drawImage(canvas,0,0,128,72);
  return btoa(String.fromCharCode(...ctx.getImageData(0,0,128,72).data));
 });
 const rgb=Buffer.from(bytes,'base64');
 assert.ok(new Set(rgb).size>40,'Blank rendering '+selector);
 return rgb;
}
const delta=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
async function report(){
 const event=page.waitForEvent('download');
 await click('#envExport');
 const download=await event;
 assert.match(download.suggestedFilename(),/\.json$/i);
 const json=readFileSync(await download.path(),'utf8');
 assert.equal(json,encodeTrace(decodeTrace(json)),'Noncanonical environment export');
 return json;
}
async function upload(json,name='synthetic.json'){
 const previous=await el('#envNotice').textContent();
 await el('#envImport').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(json)});
 await page.waitForFunction(before=>{
  const notice=document.getElementById('envNotice').textContent;
  return notice.trim()&&notice!==before;
 },previous);
 await paint();
}
async function capture(name,size=desktop,bottom=false){
 await page.setViewportSize(size);await paint();
 await el('#labBody').evaluate((body,end)=>body.scrollTop=end?body.scrollHeight:0,bottom);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('#labStudio,#labBody,.labTabs button,#environmentLab,#environmentLab :is(canvas,button,select,input[type=range])');
  return [...nodes].filter(node=>node.getClientRects().length).flatMap(node=>{
   const r=node.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||node.scrollWidth>node.clientWidth+2
    ?[[node.id||node.dataset.lab||node.className,r.x,r.width,node.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
}

try{
 await page.goto(new URL('?example=transition',url).href,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#group-scenarios');await click('#tool-environment');
 await el('#labStudio[open] #environmentLab').waitFor();
 await click('.enGuide summary');await click('#envViews');
 await click('#env119');await inspect(119,'Day',119/30,4.1);
 const baseline=await signals();
 assert.equal(await text('#envLux b'),'not recorded');
 assert.equal(await el('#envGeometry [data-sightline=visible]').count(),8);
 assert.equal(baseline.left,baseline.right);
 assert.equal(await el('#envReference').inputValue(),'independent');
 assert.equal(await el('#envLightB').inputValue(),'Night');
 const day=await pixels('#envLeft'),night=await pixels('#envRight');
 const lighting=delta(day,night);
 assert.ok(lighting>1,'Lighting did not affect the actual matched camera canvases');
 await capture('desktop');
 await el('#envReference').selectOption('auto');await paint();
 assert.equal(await text('#envReference option:checked'),'Auto · Night');
 await click('#env120');await inspect(120,'Night',4,4.02);
 assert.equal(await text('#envReference option:checked'),'Auto · Day');
 await capture('night');
 await el('#envReference').selectOption('Night');await paint();
 assert.ok(delta(await pixels('#envLeft'),await pixels('#envRight'))<.2,'Matched night cameras differ');
 // A pinned view isolates ordinary motion across the programmed lighting cut.
 const differences=[];
 let previous;
 for(const n of [118,119,120,121]){
  await seek(n);
  const next=await pixels('#envRight');
  if(previous)differences.push(delta(previous,next));
  previous=next;
 }
 assert.ok(differences.every(d=>d<lighting/2),'Unexpected cut in the fixed reference view');
 console.log('Pinned Night mean absolute RGBA differences, 118–121',differences);
 await el('#envReference').selectOption('auto');await paint();
 await seek(119);await inspect(119,'Day',119/30,4.1);
 assert.deepEqual(await signals(),baseline,'Seeking back did not recover the same state');
 assert.ok(delta(day,await pixels('#envLeft'))<1,'Day view changed after reverse seek');
 assert.equal(await report(),encodeTrace(syntheticTrace()));

 // At fixed capture time, change only the rendering inputs.
 for(const period of ['Dawn','Dusk','Night','Day']){
  await click('[data-period="'+period+'"]');
  assert.ok((await text('#envPeriod')).includes(period));
  assert.deepEqual(await signals(),baseline,period+' changed the script or camera geometry');
 }
 const road='.enFeed:first-child .enRoad';
 const dry=await pixels(road);
 await el('#envRain').fill('72');await paint();
 assert.ok(delta(dry,await pixels(road))>1,'No rain on the outdoor view');
 await el('#envInterior').fill('80');await paint();
 assert.ok(delta(day,await pixels('#envLeft'))>.15,'No modeled cabin light change');
 assert.deepEqual(await signals(),baseline,'Rain or cabin light changed the simulation');
 await el('#envVisor').check();await paint();
 assert.equal(await el('#envGeometry [data-sightline=visible]').count(),4);
 assert.equal(await el('#envGeometry [data-sightline=blocked]').filter({hasText:'Sun visor'}).count(),4);
 assert.equal((await signals()).model,baseline.model);
 await capture('weather');
 const edited=await report(),event=eventAt(decodeTrace(edited),119);
 assert.equal(event.frame,119);assert.equal(event.edited,true);
 assert.equal(event.settings.interior,80);assert.equal(event.settings.rain,72);assert.equal(event.settings.visor,true);
 assert.equal(edited,await report(),'Repeated exports differ');
 await click('#envReset');
 assert.equal(await report(),encodeTrace(syntheticTrace()));
 await upload(edited);
 assert.equal(edited,await report(),'Edit lost in round trip');
 await seek(119);
 assert.ok(await el('#envVisor').isChecked());
 assert.equal(await el('#envRain').inputValue(),'72');
 const broken=JSON.parse(edited);broken.events[1].time=0;
 await upload(JSON.stringify(broken),'invalid-time.json');
 assert.match(await text('#envNotice'),/time|invalid|reject|frame/i);
 assert.equal(edited,await report(),'Rejected import changed the active trace');

 const custom=syntheticTrace();
 custom.source='Synthetic light fixture';
 custom.events[0].cabinLux=0;
 custom.events[1].frame=180;custom.events[1].time=6;
 custom.events[1].cabinLux=12.5;
 await upload(JSON.stringify(custom),'light.json');
 assert.equal(await text('#envLux b'),'0 lx');
 assert.equal(await text('#env119'),'F179');
 await click('#env120');
 assert.equal(await frame(),180);
 assert.equal(await text('#envLux b'),'12.5 lx');
 await el('#envDash').fill('90');await paint();
 assert.equal(await text('#envLux b'),'12.5 lx');
 await seek(181);
 assert.equal(await text('#envLux b'),'not recorded');
 assert.match(await text('#envArrival'),/not recorded/i);
 await click('.enInside summary');
 assert.ok((await text('#envGeometry')).includes('Mount'));
 await capture('geometry',desktop,true);
 await click('.enInside summary');

 await click('#envReset');await seek(119);
 await el('#envReference').selectOption('Day');await paint();
 const upper=await pixels('#envRight');
 const choices=await el('#envLens1').evaluate(s=>Array.from(s.options,o=>o.value));
 assert.deepEqual(choices.slice(0,3),['A1','B1','B2']);
 await el('#envLens1').selectOption('B2');await paint();
 const lens=delta(upper,await pixels('#envRight'));
 assert.ok(lens>1,'Switching camera did not change the right feed');
 assert.equal(await frame(),119);
 assert.ok(delta(day,await pixels('#envLeft'))<1,'Swapping the right camera changed the left feed');
 await capture('cameras');
 await seek(650); // The scripted right hand is fully off the rim.
 const manualGrip=await pixels('#envLeft');
 assert.equal(await text('#envChapter option:checked'),'Hand off');
 await el('#envMode').selectOption('Steering Support');await paint();
 assert.match(await text('#enSteering'),/Machine/);
 assert.match(await text('#enPedals'),/Human/);
 assert.equal(await text('#envChapter option:checked'),'Hands on wheel');
 assert.ok(delta(manualGrip,await pixels('#envLeft'))>.15,'Steering Support still released the hand');
 await seek(995);
 const braking=await signals();
 await click('[data-period="Dusk"]');
 await el('#envShirt').selectOption('Ivory');
 await el('#envSnow').fill('60');await el('#envFog').fill('42');await paint();
 assert.deepEqual(await signals(),braking);
 await capture('braking');
 await click('.labTabs [data-lab=interaction]');
 assert.equal(await el('[data-mode="Steering Support"]').getAttribute('aria-pressed'),'true');
 await click('.labTabs [data-lab=environment]');
 assert.deepEqual(await signals(),braking);
 assert.equal(await el('#envShirt').inputValue(),'Ivory');
 await el('#envMode').selectOption('Manual');await paint();
 await seek(1139);await seek(0);await click('#envPlay');
 await page.waitForFunction(()=>document.getElementById('envScrub').valueAsNumber>=4);
 await click('#envPlay');
 const paused=await frame();await paint();
 assert.ok(paused>=4&&paused<1139);assert.equal(await frame(),paused);

 await click('#envReset');await seek(119);
 await capture('phone',phone);
 await el('#env120').tap();await paint();await inspect(120,'Night',4,4.02);
 await capture('phone-controls',phone,true);
 await click('#envTop');
 assert.equal(await el('#labBody').evaluate(body=>body.scrollTop),0);
 await capture('small',{width:320,height:690});
 await capture('landscape',{width:844,height:390});
 await capture('tablet',{width:740,height:580});
 await capture('large',{width:1920,height:1080});
 await click('.enInside summary');await click('#envEditCamera');
 await click('[data-side=A] .editLens');
 await el('#sensorFov').fill('68');await paint();
 await click('#openLabs.applying');await click('.labTabs [data-lab=environment]');
 assert.equal(await frame(),120);
 assert.equal(await text('.enFeed:first-child .enFov'),'68° FOV');
 await el('#envLens1').selectOption('Viewer1');await paint();
 assert.equal(await text('.enFeed:last-child .enFov'),'68° FOV');
 await capture('custom-lens');
 await el('#labClose').tap();await el('#labStudio').waitFor({state:'hidden'});
 const link=new URL(url);link.search='?lab=environment&example=transition&frame=119';
 await page.goto(link.href,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #envStamp').waitFor({timeout:90000});
 await paint();await inspect(119,'Day',119/30,4.1);
 assert.equal(await el('#envLens0').inputValue(),'A1');
 assert.deepEqual(errors,[]);
 console.log('Environment lab passed via '+url+'. Late frame 119, night 120, reverse seek, fixed telemetry, camera selection, controls, replay, JSON and layouts.',
  {lightDelta:lighting.toFixed(2),lensDelta:lens.toFixed(2),dir});
}finally{await browser.close()}
