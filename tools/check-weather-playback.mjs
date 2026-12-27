import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {conditions,conditionPatch} from '../environment-weather.js';
const browser=await studioBrowser();
const base=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
const dir=fileURLToPath(new URL('./.checks/changing-weather/',import.meta.url));
mkdirSync(dir,{recursive:true});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const shot=n=>page.screenshot({path:dir+n+'.png',scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function load(s){
 await page.goto(new URL(s,base).href,{timeout:90000});
 await el('body[data-ready=yes] #weatherButton').waitFor({timeout:90000});
 await paint();
}
async function click(s){await el(s).click();await paint()}
async function menu(v=true){
 if(await el('#weatherMenu').isVisible()!==v)await click('#weatherButton');
}
async function seek(s){
 await menu();
 await el('#wxSeek').fill(String(s));await paint();
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 assert.ok(Math.abs(Number(await el('#time').inputValue())-s)<.02,'Driver time at '+s);
 return el('#wxNow').textContent();
}
const signals=()=>page.evaluate(()=>['gaze','eyes','wheelAngle','velocity','gas','brake'].map(id=>document.getElementById(id).textContent));
const pixels=()=>page.evaluate(()=>{
 const canvas=document.createElement('canvas');canvas.width=156;canvas.height=84;
 const ctx=canvas.getContext('2d');
 ctx.drawImage(document.getElementById('webgl'),0,0,156,84);
 return Array.from(ctx.getImageData(0,0,156,84).data);
});
const delta=(a,b)=>a.reduce((s,n,i)=>s+Math.abs(n-b[i]),0)/a.length;
const select=async(s,name)=>{await el(s).selectOption(name);await paint()};
async function fit(){
 const failures=await page.evaluate(()=>{
  const b=document.getElementById('weatherMenu'),r=b.getBoundingClientRect();
  return b.scrollWidth>b.clientWidth+2||r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<0;
 });
 assert.equal(failures,false);
}
try{
 // Returning to the optional lighting example at t=15 must recover Night.
 await load('?weather=Day&event=Rain&after=300&elapsed=305&example=transition');
 assert.equal(await el('#weatherButton').getAttribute('data-mode'),'Session');
 await shot('rain-305');
 await menu();
 assert.equal(await el('#wxNow').textContent(),'Rain · Day');
 assert.equal(await el('#wxElapsed').textContent(),'05:05 / 10:00');
 await shot('desktop');
 const rainy=await pixels(),pose=await signals();
 assert.equal(await seek(267),'Clear · Day');
 assert.notDeepEqual(await signals(),pose,'Driver repeated the earlier 38s pose');
 assert.ok(delta(rainy,await pixels())>.5);
 assert.equal(await seek(300),'Clear · Day');
 assert.equal(await seek(300.1),'Rain · Day');
 assert.equal(await seek(345),'Clear · Day');
 assert.equal(await seek(305),'Rain · Day');
 assert.ok(delta(rainy,await pixels())<.01);
 assert.deepEqual(await signals(),pose,'Reverse seek changed motion');
 await seek(312);
 const adapted=await signals();
 assert.equal(await el('#drivePhase').textContent(),'Holding speed');
 await select('#wxResponse','fixed');
 assert.equal(await el('#time').inputValue(),'312');
 const fixed=await signals();
 assert.ok(Math.abs(Number(fixed[3])-Number(adapted[3])-10)<.01);
 assert.equal(await el('#wxNow').textContent(),'Rain · Day');
 await menu(false);await click('#driveCompare');
 assert.deepEqual(await signals(),adapted);
 await shot('modeled');
 await seek(303.9);
 const adjacent=await pixels();
 await seek(304);
 const wrap=delta(adjacent,await pixels());
 assert.ok(wrap<15,'Unexpected large change at former boundary');
 await seek(303.9);await menu(false);
 await click('#play');
 await page.waitForFunction(()=>+document.getElementById('time').value>304.1);
 await click('#play');await menu();
 assert.match(await el('#wxElapsed').textContent(),/^05:0[4-8]/);
 await click('#wxJump');await menu();assert.match(await el('#wxElapsed').textContent(),/^04:5|^05:0/);
 await seek(599.9);await menu(false);await click('#play');
 await el('#play[aria-label=Play]').waitFor({timeout:6000});
 await menu();assert.equal(await el('#wxElapsed').textContent(),'10:00 / 10:00');
 await click('#wxRestart');await menu();assert.match(await el('#wxElapsed').textContent(),/^00:0/);
 await seek(0);await click('#wxStop');
 const before=await signals();
 for(const n of conditions){
  await click('#weatherMenu [data-condition="'+n+'"]');
  assert.equal(await el('#weatherMenu [data-condition="'+n+'"]').getAttribute('aria-pressed'),'true');
  for(const [k,v] of Object.entries(conditionPatch(n))){
   assert.equal(await el('#weather'+k[0].toUpperCase()+k.slice(1)).inputValue(),String(v));
  }
  assert.deepEqual(await signals(),before);
  await menu(false);await shot(n);await menu();
 }
 await click('#weatherMenu [data-condition=Snow]');
 await click('[data-weather=Night]');
 assert.equal(await el('#weatherSnow').inputValue(),'82');
 await click('#weatherLab');
 await el('#environmentLab').waitFor();
 await click('.enGuide summary');await click('#envViews');
 await select('#envReference','Clear');
 const sky=i=>el('.enSky').nth(i).textContent();
 assert.equal(await sky(0),'Night · Snow');assert.equal(await sky(1),'Night · Clear');
 await click('[data-period=Day]');
 await click('#environmentLab [data-condition=Rain]');
 assert.equal(await sky(0),'Day · Rain');assert.equal(await sky(1),'Day · Clear');
 await shot('comparison');
 await select('#envReference','Night');
 assert.equal(await sky(1),'Night · Rain');
 await select('#envReference','match');
 assert.equal(await sky(1),await sky(0));
 await click('#envOrbit');await menu();
 await click('#changingWeather summary');
 await select('#wxTarget','Snow');
 await el('#wxStart').fill('556');assert.ok(await el('#wxRun').isDisabled());
 await el('#wxStart').fill('300');await click('#wxRun');
 await seek(306);assert.equal(await el('#wxNow').textContent(),'Snow · Day');
 await select('#wxTarget','Surprise');await click('#wxRun');
 const first=await seek(15);
 assert.match(first,/Rain|Snow|Windy/);
 const p=await pixels();
 await click('#wxRestart');assert.equal(await seek(15),first);
 assert.ok(delta(p,await pixels())<.01);
 await click('#wxStop');await click('[data-weather=Trace]');
 assert.equal(await el('#weatherButton').getAttribute('data-mode'),'Trace');
 await seekDriver(15);
 for(const [width,height] of [[390,844],[320,690],[844,390]]){
  await page.setViewportSize({width,height});
  await menu();
  if(!await el('#changingWeather').evaluate(n=>n.open))await click('#changingWeather summary');
  await select('#wxTarget','Windy');await click('#wxRun');
  assert.equal(await seek(309),'Windy · Night');
  await fit();await shot('run-'+width);
  await click('#wxStop');
  await click('[data-weather=Trace]');
  await seekDriver(15);
 }
 async function seekDriver(t){await el('#time').fill(String(t));await paint()}
 assert.deepEqual(errors,[]);
 console.log('Weather playback passed. 5-minute rain, reverse seek, continuous driver across 304s, 10-minute endpoint, surprise replay, matched light and weather, phone and landscape. Boundary mean pixel delta',wrap);
} catch(error){
 await shot('failure');console.error(errors);throw error;
} finally{await browser.close()}
