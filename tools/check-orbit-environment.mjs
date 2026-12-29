import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const url=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/orbit-environment/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
page.setDefaultTimeout(30000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const time=async()=>Number(await el('#time').inputValue());
const delta=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
const spin=async()=>await el('#spin').getAttribute('aria-pressed')==='true';
const playing=async()=>await el('#play').getAttribute('aria-label')==='Pause';
async function click(s){await el(s).click();await paint()}
async function toggleSpin(){await click('#viewButton');await click('#spin');await click('#viewClose')}
async function fill(s,value){await el(s).fill(String(value));await paint()}
async function seek(t){await fill('#time',t);assert.equal(await time(),t)}
async function menu(wanted){
 if(await el('#weatherMenu').isVisible()!==wanted)await click('#weatherButton');
 assert.equal(await el('#weatherButton').getAttribute('aria-expanded'),String(wanted));
}
async function mode(expected,period){
 const actual=await el('#weatherButton').evaluate(b=>[b.dataset.mode,b.dataset.period]);
 assert.deepEqual(actual,[expected,period]);
 assert.equal((await el('#weatherButton span').textContent()).trim(),'Weather');
}
async function choose(period){
 await menu(true);
 await click('#weatherMenu [data-weather="'+period+'"]');
 await menu(false);
 if(period!=='Trace')await mode(period==='Studio'?'Studio':'Fixed',period);
}
async function signals(){
 return page.evaluate(()=>['gaze','eyes','yaw','pitch','wheelAngle','velocity','gas','brake','upperCount','lowerCount'].map(id=>document.getElementById(id).textContent));
}
// Read the rendered scene itself, excluding tracking marks, DOM controls and labels.
async function pixels(selector='#viewer'){
 const data=await page.evaluate(s=>{
  const crop=document.querySelector(s),source=s==='#viewer'?document.getElementById('webgl'):crop;
  const base=source.getBoundingClientRect(),r=crop.getBoundingClientRect();
  const sx=source.width/base.width,sy=source.height/base.height;
  const tiny=document.createElement('canvas');tiny.width=144;tiny.height=90;
  const c=tiny.getContext('2d');
  c.drawImage(source,(r.x-base.x)*sx,(r.y-base.y)*sy,r.width*sx,r.height*sy,0,0,144,90);
  return btoa(String.fromCharCode(...c.getImageData(0,0,144,90).data));
 },selector);
 const bytes=Buffer.from(data,'base64');
 assert.ok(new Set(bytes).size>40,'Blank image '+selector);
 return bytes;
}
async function drag(){
 const r=await el('#viewer').boundingBox();
 const x=r.x+r.width*.42,y=r.y+r.height*.55;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+r.width*.22,y-r.height*.12,{steps:6});
 await page.mouse.up();await paint();
}
async function layout(width,height,dual=false){
 await page.setViewportSize({width,height});await paint();
 const name=(dual?'coverage-':'')+width+'x'+height;
 await shot(name);
 await menu(true);
 await shot(name+'-menu');
 const issues=await page.evaluate(()=>{
  const errors=[];
  const b=s=>document.querySelector(s).getBoundingClientRect();
  for(const s of ['#weatherButton','#weatherMenu','#viewer','#time']){
   const r=b(s);
   if(r.width<8||r.height<8||r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)errors.push([s,r.toJSON()]);
  }
  const panel=document.getElementById('weatherMenu');
  if(panel.scrollWidth>panel.clientWidth+2)errors.push('Menu scrolls horizontally');
  const a=b('#weatherButton');
  for(const s of ['#viewButton','#layerButton','#supportButton','#alertButton','#expandDriver','#gripButton']){
   const r=b(s);
   if(Math.min(a.right,r.right)>Math.max(a.left,r.left)+1&&Math.min(a.bottom,r.bottom)>Math.max(a.top,r.top)+1)errors.push('Button overlaps '+s);
  }
  return errors;
 });
 assert.deepEqual(issues,[],name+' weather layout');
 await page.keyboard.press('Escape');await paint();
 assert.equal(await el('#weatherMenu').isVisible(),false);
}
async function exportNight(){
 const before=await time();
 await click('#toolsButton');
 await click('#present');
 const download=page.waitForEvent('download',{timeout:60000});
 await click('#snapshot');
 const file=dir+'night-4k.png';
 await (await download).saveAs(file);
 const png=readFileSync(file);
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160]);
 // Sample the upper scene region away from the HUD. The default studio
 // produces a light backdrop here, even if the driver is shaded.
 const darkFraction=await el('#projector').evaluate(canvas=>{
  const {data}=canvas.getContext('2d').getImageData(60,345,2500,430);
  let dark=0;
  for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]<480)dark++;
  return dark*4/data.length;
 });
 assert.ok(darkFraction>.25,'4K composition lost the night environment');
 await click('#leaveShow');assert.equal(await time(),before);
 return darkFraction;
}
async function returnToOrbit(frame,period){
 await click('#envOrbit');
 await el('#labStudio').waitFor({state:'hidden'});
 assert.ok(Math.abs(await time()-frame/30)<.011,'Frame lost when opening 360°');
 assert.equal(await playing(),false);
 await mode('Trace',period);
 if(await spin())await toggleSpin();
}

try{
 await page.goto(new URL('?example=transition',url).href,{timeout:90000});
 await el('body[data-ready=yes] #weatherButton').waitFor({timeout:90000});
 await click('#showSignals');
 await seek(5.45);
 const fixed=await signals(),studio=await pixels();
 const scenes={};
 for(const period of ['Day','Dawn','Dusk','Night']){
  await choose(period);
  assert.equal(await time(),5.45);
  assert.deepEqual(await signals(),fixed,period+' changed the script');
  scenes[period]=await pixels();
  assert.ok(delta(studio,scenes[period])>2,'Missing '+period+' environment');
  await shot(period.toLowerCase());
 }
 const lighting=delta(scenes.Day,scenes.Night);
 assert.ok(lighting>5,'No day/night separation');
 assert.ok(delta(scenes.Dawn,scenes.Dusk)>.2,'Identical dawn and dusk');
 await choose('Studio');
 assert.ok(delta(studio,await pixels())<.2,'Studio restoration mismatch');
 await choose('Day');
 await menu(true);
 for(const [slider,n] of [['Rain',76],['Fog',53],['Snow',90],['Interior',100]]){
  const before=await pixels();
  await fill('#weather'+slider,n);
  const d=delta(before,await pixels());
  assert.ok(d>.002,slider+' has no effect on WebGL');
  assert.equal(await time(),5.45);
  assert.deepEqual(await signals(),fixed,slider+' changed the script');
  console.log(slider+' mean RGBA difference '+d.toFixed(3));
 }
 await menu(false);await shot('mixed-weather');
 await choose('Trace');await seek(3.97);await mode('Trace','Day');
 const day=await pixels();
 await seek(4);await mode('Trace','Night');
 assert.ok(delta(day,await pixels())>5,'Missed transition at F120');
 await seek(3.97);await mode('Trace','Day');
 assert.ok(delta(day,await pixels())<.2,'Reverse seek did not restore the scene');

 await menu(true);await click('#weatherLab');
 await el('#environmentLab').waitFor();
 assert.equal(await el('#envScrub').inputValue(),'119');
 await click('.enGuide summary');await click('#envViews');
 await el('#envReference').selectOption('match');await paint();
 for(const [n,period] of [[119,'Day'],[120,'Night'],[119,'Day']]){
  await click('#env'+n);assert.equal(await el('#envPeriod').textContent(),period);
  assert.equal(await el('#envReference option:checked').textContent(),'Match A');
  assert.ok(delta(await pixels('#envLeft'),await pixels('#envRight'))<.2,'Match trace lights mismatch at F'+n);
 }
 await shot('matched-lab');
 await returnToOrbit(119,'Day');
 await seek(4);await mode('Trace','Night');

 // A local fixed appearance becomes an event only through the explicit lab action.
 await seek(6);await choose('Dusk');await menu(true);
 await fill('#weatherRain',65);await click('#weatherLab');
 assert.equal(await el('#envScrub').inputValue(),'180');
 assert.equal(await el('#envPeriod').textContent(),'Dusk');
 assert.equal(await el('#envRain').inputValue(),'65');
 assert.match(await el('#envOriginal').textContent(),/Night.*F120/);
 assert.match(await el('#envEvent').textContent(),/Replay override.*Dusk.*F180/);
 await returnToOrbit(180,'Dusk');
 await menu(true);
 assert.match(await el('#weatherInfo').textContent(),/Replay override.*Dusk.*Original weather.*Night/);
 await menu(false);
 await seek(5.96);await mode('Trace','Night');
 await seek(6);await mode('Trace','Dusk');
 const original=await pixels();
 await drag();
 const orbit=delta(original,await pixels());
 assert.ok(orbit>2,'Paused drag left the scene unchanged');
 assert.equal(await time(),6);await shot('dragged');
 await click('#play');await drag();
 assert.equal(await playing(),true,'Orbit paused playback');
 assert.ok(await time()>6);
 await toggleSpin();assert.ok(await spin());
 const running=await time();
 await page.waitForFunction(t=>document.getElementById('time').valueAsNumber>t+.3,running);
 assert.ok(await spin()&&await playing(),'Auto rotation interrupted playback');
 await toggleSpin();await click('#play');
 const paused=await time();await paint();assert.equal(await time(),paused);
 await menu(true);await click('#weatherLab');await click('#envPlay');await click('#envOrbit');
 assert.equal(await playing(),true,'Playback did not carry over from lab');
 await click('#play');if(await spin())await toggleSpin();
 await click('#home');await choose('Night');await seek(20.8);
 await click('#toolsButton');
 await click('#group-observe');await click('#coverageToggle');await click('[data-mount=dual]');
 const coverage=await signals();
 assert.deepEqual(coverage.slice(-2),['3/4','2/2']);
 await choose('Day');assert.deepEqual(await signals(),coverage);
 await choose('Night');assert.deepEqual(await signals(),coverage);
 await layout(1440,900,true);
 const darkFraction=await exportNight();
 await layout(390,844,true);await click('#closeCoverage');
 for(const [w,h] of [[320,690],[390,844],[768,1024],[844,390],[1440,900]])await layout(w,h);
 assert.deepEqual(errors,[]);
 console.log('Orbit weather passed via '+url+' · fixed telemetry, matched feeds and handoff, playback, reverse seek, dual coverage, 4K and responsive layouts.',{lighting,orbit,darkFraction,dir});
}catch(error){
 await shot('failure').catch(()=>{});
 if(errors.length)console.error(errors);
 throw error;
}finally{await browser.close()}
