import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const drive=new URL('?view=orbit&event=Rain&minutes=10&after=300&elapsed=298&response=modeled&mode=Manual&signals=off',root);
const dir=fileURLToPath(new URL('./.checks/phone-road/',import.meta.url));
mkdirSync(dir,{recursive:true});
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const time=async()=>Number(await el('#time').inputValue());
const shot=name=>page.screenshot({path:dir+engine+'-'+name+'.png',scale:'css'});

// Sample only the illustration. Moving a camera or updating its overlay
// must not disturb a paused road, even during a rain shower.
async function road(){
 const pixels=await el('#phoneRoad').evaluate(source=>{
  // Compare every pixel at native resolution. Resampling the road to
  // a thumbnail adds a second, backend-dependent interpolation step.
  const c=document.createElement('canvas');c.width=source.width;c.height=source.height;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0);
  const rgba=ctx.getImageData(0,0,c.width,c.height).data;
  let bytes='';
  for(let i=0;i<rgba.length;i+=16384)bytes+=String.fromCharCode(...rgba.subarray(i,i+16384));
  return btoa(bytes);
 });
 const data=Buffer.from(pixels,'base64');
 assert.ok(new Set(data).size>30,'Blank road');
 return data;
}
async function cockpitSky(){
 const sky=await el('#phoneCockpit').evaluate(el=>{
  const gl=document.querySelector('#webgl'),box=gl.getBoundingClientRect(),r=el.getBoundingClientRect();
  const c=document.createElement('canvas');c.width=96;c.height=12;
  const ctx=c.getContext('2d');
  ctx.drawImage(gl,0,0,gl.width*r.width/box.width,gl.height*r.height/box.height*.16,0,0,c.width,c.height);
  return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
 });
 return Buffer.from(sky,'base64');
}
async function split(at,weather,speed){
 assert.equal(await time(),at);
 await tap('#full');await el('body.phone-focus').waitFor();
 await tap('#splitToggle');
 if(await el('#phoneCockpit').isVisible())await tap('#phonePerspective');
 await el('#phoneRoad').waitFor();
 const [r,left,right]=await Promise.all(['#phoneRoad','#phoneUpper','#phoneFeet'].map(s=>el(s).boundingBox()));
 const {width,height}=page.viewportSize();
 assert.ok(r.y<=1&&r.height>=32&&r.x<=1&&r.x+r.width>=width-1,'Road must span the top');
 assert.ok(left.x+left.width<=right.x+1&&Math.abs(left.y-right.y)<=1,'Expected side-by-side driver views');
 for(const pane of [left,right]){
  assert.ok(pane.y>=r.y+r.height-1&&pane.y+pane.height<=height+1,'Road overlaps or clips a view');
  assert.ok(pane.width>width*.4&&Math.abs(pane.height-height*.55)<=1,'Unexpected lower pane height');
 }
 for(const s of ['#phoneWeather','#phoneRoadSpeed','#play','#supportButton','#focusExit'])assert.ok(await el(s).isVisible(),s);
 assert.match(await el('#phoneWeather').innerText(),weather);
 assert.equal(await el('#phoneRoadSpeed').innerText(),speed+' km/h');
 assert.equal(await time(),at);
 return road();
}
async function exit(){
 const before=await time();
 await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});
 await page.waitForFunction(()=>!document.fullscreenElement&&!document.webkitFullscreenElement);
 assert.ok(await el('#phoneRoad').isHidden());
 assert.equal(await time(),before);
}
async function seek(at){
 await el('#time').fill(String(at));await paint();
 assert.equal(await time(),at);
}
try{
 await page.goto(drive.href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 const clear=await split(298,/Clear/i,'49.9');
 assert.equal(await el('#phoneResponse').innerText(),'Modeled');
 await shot('clear');
 await tap('#phoneUpper');
 assert.ok(await el('#phoneRoadInfo').isHidden());
 assert.ok(clear.equals(await road()),'Hiding controls changed the road');
 await tap('#phoneFeet');
 assert.ok(await el('#phoneRoadInfo').isVisible());
 await tap('#phonePerspective');
 const blue=await cockpitSky();
 await shot('cockpit-clear');
 await tap('#play');
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber>301);
 assert.match(await el('#phoneWeather').innerText(),/Rain/i);
 await tap('#play');
 const cloud=await cockpitSky();
 assert.ok(cloud.reduce((sum,n,i)=>sum+Math.abs(n-blue[i]),0)/cloud.length>3,'Sky unchanged in the driver’s-eye render');
 await shot('cockpit-rain');
 await tap('#phonePerspective');
 const paused=await time(),during=await road();
 for(const pane of ['#phoneUpper','#phoneFeet']){
  await el(pane).press('ArrowRight');await paint();
  assert.ok(during.equals(await road()),pane+' changed the paused road');
  assert.equal(await time(),paused);
 }
 await exit();await seek(307);
 await split(307,/Rain/i,'44.3');
 assert.equal(await el('#phoneAction').innerText(),'Slowing down');
 await shot('slowing');
 await exit();await seek(312);
 const rain=await split(312,/Rain/i,'40.5');
 await shot('rain');
 // Compare the sky so advancing lane markings alone cannot pass.
 const sky=clear.subarray(0,clear.length/4);
 const delta=sky.reduce((sum,n,i)=>sum+Math.abs(n-rain[i]),0)/sky.length;
 assert.ok(delta>5,'Rain did not change the sky');
 await exit();await seek(298);
 const rewind=await split(298,/Clear/i,'49.9');
 assert.equal(rewind.length,clear.length,'Road size changed on reverse seek');
 if(!clear.equals(rewind)){
  const width=await el('#phoneRoad').evaluate(e=>e.width);
  const changed=[];
  for(let i=0;i<clear.length;i+=4){
   const delta=Math.max(...clear.subarray(i,i+4).map((v,n)=>Math.abs(v-rewind[i+n])));
   if(delta)changed.push([delta,i/4%width,Math.floor(i/4/width)]);
  }
  console.log('Different pixels',changed.length,'Largest changes [delta, x, y]',changed.sort((a,b)=>b[0]-a[0]).slice(0,8));
 }
 assert.ok(clear.equals(rewind),'Reverse seek changed clear road pixels');
 await exit();await seek(312);
 if(!await el('#driveCompare').isVisible())await tap('#foldChapters');
 await tap('#driveCompare');
 assert.equal(await el('#driveCompare').getAttribute('aria-pressed'),'false');
 await page.setViewportSize({width:568,height:320});await paint();
 await split(312,/Rain/i,'50.5');
 assert.equal(await el('#phoneResponse').innerText(),'Weather only');
 await shot('compact-weather-only');await exit();
 assert.deepEqual(errors,[]);
 console.log(engine,'phone road passed. Rain onset, paused rotation, reverse seek, 40.5 modeled vs 50.5 weather-only km/h at 312 s.',dir);
}catch(error){
 await shot('failure').catch(()=>{});
 throw error;
}finally{await browser.close()}
