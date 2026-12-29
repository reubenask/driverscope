import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {createSpeedProfile} from '../continuous-speed.js';
import {weatherSequence} from '../weather-sequence.js';

const browser=await studioBrowser();
const url=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
const dir=fileURLToPath(new URL('./.checks/continuous-drive/',import.meta.url));
mkdirSync(dir,{recursive:true});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const shot=n=>page.screenshot({path:dir+n+'.png',scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const value=async id=>Number(await el('#'+id).inputValue());
const text=id=>el('#'+id).textContent();
const click=async id=>{await el('#'+id).click();await paint()};
const select=async(id,name)=>{await el('#'+id).selectOption(String(name));await paint()};
const seek=async(t,id='time')=>{
 await el('#'+id).fill(String(t));await paint();
 assert.equal(await value('time'),t);
 assert.equal(await value('traceTime'),t);
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
};
async function menu(){
 if(!(await el('#weatherMenu').isVisible()))await click('weatherButton');
 if(!await el('#changingWeather').evaluate(n=>n.open))await click('changingWeather summary');
}
async function open(query){
 await page.goto(new URL(query,url).href,{timeout:90000});
 await el('body[data-ready=yes] #weatherButton').waitFor({timeout:90000});
 await paint();
}
async function fit(width,height){
 await page.setViewportSize({width,height});await paint();
 const bad=await page.evaluate(()=>{
  const issues=[];
  const inside=n=>{
   const r=n.getBoundingClientRect();
   if(r.width&&r.height&&(r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||n.clientWidth+2<n.scrollWidth))issues.push(n.id||n.className);
  };
  for(const n of document.querySelectorAll('#driveBar,#driveBar>*,#driveLength,#time,#weatherButton,#viewer'))inside(n);
  return issues;
 });
 assert.deepEqual(bad,[],width+' × '+height);
 await shot(width+'x'+height);
}
try{
 await open('?weather=Day');
 assert.equal(await el('#time').getAttribute('max'),'38');
 await click('showSignals');
 await click('foldChapters');
 for(const minutes of [1,5,10,17,30]){
  await menu();
  await select('wxDuration',minutes);
  await select('wxTarget','Rain');
  const duration=minutes*60,after=await value('wxStart');
  assert.ok(after>=0&&after<=duration-45);
  const profile=createSpeedProfile(weatherSequence({target:'Rain',start:after,duration}),true,duration);
  await click('wxRun');
  assert.ok(!(await el('#chapters').isVisible()));
  assert.equal(await el('#time').getAttribute('max'),String(duration));
  for(const t of [0,37.98,38,38.02,after+7,duration-1,duration,after+4]){
   await seek(t,t===38?'traceTime':'time');
   const v=profile(t);
   assert.equal(await text('driveSpeed'),v.speed.toFixed(1));
   assert.equal(await text('velocity'),v.speed.toFixed(1));
   assert.equal(await text('gas'),Math.round(v.throttle*100)+'%');
   assert.equal(await text('driveDistance'),(v.distance/1000).toFixed(2)+' km');
   assert.equal(await text('drivePhase'),v.phase);
   assert.equal(await el('#stopPanel').isVisible(),false);
  }
  await seek(duration-.1);
  await click('play');
  await el('#play[aria-label=Play]').waitFor({timeout:6000});
  assert.equal(await value('time'),duration);
  console.log(minutes+' min',await text('clock'),await text('driveDistance'));
 }
 await seek(307);
 for(const dims of [[320,690],[390,844],[430,932],[610,360],[844,390],[768,1024],[1112,767],[1440,900]])await fit(...dims);
 await click('next');assert.ok(await value('time')>307);
 await click('prev');assert.ok(await value('time')<307);
 await click('foldChapters');assert.equal(await el('#driveBar').isVisible(),false);
 await click('foldChapters');assert.ok(await el('#driveBar').isVisible());
 await seek(1786);
 await click('toolsButton');
 await click('present');
 if(await el('#autoCamera').getAttribute('aria-pressed')!=='true')await click('autoCamera');
 await shot('late-camera');
 const download=page.waitForEvent('download',{timeout:60000});
 await click('snapshot');
 const png=await download;
 await png.saveAs(dir+'continuous-4k.png');
 const bytes=readFileSync(dir+'continuous-4k.png');
 assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[3840,2160]);
 assert.equal(await value('time'),1786);
 await click('leaveShow');await click('driveExit');
 assert.ok(await el('#chapters').isVisible());
 assert.equal(await el('#traceTime').getAttribute('max'),'38');
 await seek(36);assert.equal(await text('velocity'),'0');
 await open('?weather=Night&condition=Rain&event=Steady&minutes=3&elapsed=120&response=fixed');
 assert.equal(await text('clock'),'02:00');assert.equal(await text('driveLength'),'/ 03:00');
 assert.equal(await el('#driveJump').isDisabled(),true);
 const base=Number(await text('driveSpeed'));
 await click('driveCompare');
 assert.ok(Math.abs(Number(await text('driveSpeed'))-base+10)<.01);
 await click('toolsButton');
 await click('group-observe');await click('coverageToggle');await el('[data-mount=dual]').click();await paint();
 await seek(165);await shot('dual');
 await click('viewButton');await click('spin');await click('play');
 await page.waitForFunction(()=>Number(document.getElementById('time').value)>165.45);
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 await click('play');assert.ok(await el('#viewMenu').isVisible());
 await click('spin');await click('viewClose');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'false');
 assert.deepEqual(errors,[]);
 console.log('Continuous drive passed. Durations, synchronized speed, distance and pose controls, responsive layouts, late automatic camera, 4K, steady conditions, dual orbit and 38s restore.');
}catch(e){await shot('failure');console.error(errors);throw e}finally{await browser.close()}
