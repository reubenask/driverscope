import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {studioBrowser} from './studio.mjs';
import {icon} from '../icons.js';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const browser=await studioBrowser();
const dir='tools/.checks/alignment/';
mkdirSync(dir,{recursive:true});
const errors=[],seen=new Set();
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2,reducedMotion:'reduce'});
 const el=s=>page.locator(s);
 const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
 const click=async s=>{await el(s).click();await paint()};
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(root,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({timeout:90000});
 await page.evaluate(()=>document.fonts.ready);
 // A centered SVG box can still contain a visibly off-center drawing.
 const glyphs=['down','fold','weather','wxCloudy','wxRain','seat','cone','arms','legs','head','closed','mirror','hand','compareData','toTop','upload'];
 const offset=await page.evaluate(entries=>{
  const host=document.createElement('div');
  host.style.cssText='position:fixed;visibility:hidden';
  document.body.append(host);
  const issues=[];
  for(const [key,markup] of entries){
   host.innerHTML=markup;
   const {x,y,width,height}=host.firstChild.getBBox();
   if(Math.abs(x+width/2-12)>.5||Math.abs(y+height/2-12)>.5)issues.push(key);
  }
  host.remove();
  return issues;
 },glyphs.map(key=>[key,icon(key)]));
 assert.deepEqual(offset,[],'Drawing outside the center of its 24 × 24 box');
 async function inspect(scope,width){
  await paint();
  const result=await page.evaluate(scope=>{
   const controls=[],issues=[];
   const live=s=>[...document.querySelectorAll(scope+' '+s)].filter(e=>e.checkVisibility()&&e.getClientRects().length);
   const ctx=document.createElement('canvas').getContext('2d');
   for(const e of live('select')){
    const name=e.id||e.getAttribute('aria-label'),s=getComputedStyle(e);
    controls.push(name);
    const pad=parseFloat(s.paddingRight);
    const available=e.clientWidth-pad-parseFloat(s.paddingLeft);
    ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
    const text=[...e.options].map(o=>o.label).sort((a,b)=>ctx.measureText(b).width-ctx.measureText(a).width)[0]??'';
    const need=ctx.measureText(text).width;
    if(!e.disabled&&(s.appearance!=='none'||s.backgroundImage==='none'||s.backgroundPositionY!=='50%'||pad<20))
     issues.push([name,'arrow',s.appearance,s.backgroundPosition,pad]);
    // Native select text has extra inset on small touch screens. Keep
    // two digits fully visible even in the final column of the time grid.
    const required=e.closest('#alertTimes')?Math.ceil(need)+2:need-1;
    if(required>available)issues.push([name,text,Math.ceil(need),available]);
    if(e.getBoundingClientRect().right>innerWidth+1)issues.push([name,'overflow']);
   }
   for(const svg of live('button svg')){
    const button=svg.closest('button');
    const s=getComputedStyle(button);
    if(s.flexDirection==='column'||s.display==='grid')continue;
    const icon=svg.getBoundingClientRect(),b=button.getBoundingClientRect();
    const name=button.id||button.innerText.trim()||button.className;
    const delta=(icon.top+icon.bottom-b.top-b.bottom)/2;
    if(Math.abs(delta)>.8)issues.push([name,'vertical',delta]);
    if(!button.innerText.trim()&&button.querySelectorAll('svg').length===1){
     const dx=(icon.left+icon.right-b.left-b.right)/2;
     if(Math.abs(dx)>.8)issues.push([name,'horizontal',dx]);
    }
   }
   if(scope==='body'){
    for(const item of live('header button')){
     if(item.getBoundingClientRect().right>innerWidth+1)issues.push([item.id,'header overflow']);
    }
    const center=e=>{const r=document.querySelector(e).getBoundingClientRect();return r.top+r.height/2};
    if(document.querySelector('.logo').getClientRects().length&&Math.abs(center('.logo')-center('.wordmark'))>.5)
     issues.push(['identity','logo and name have different centers']);
   }
   return {issues,controls};
  },scope);
  for(const id of result.controls)seen.add(id);
  for(const entry of result.issues)errors.push([width,scope,...entry]);
 }
 const sizes=[[1440,900],[1024,768],[844,390],[720,900],[501,865],[390,844],[360,780],[320,690]];
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});
  await inspect('body',width);
  if(width===844||width===1440)await page.screenshot({path:dir+'viewer-'+width+'.png',scale:'css'});
  if(width===1440||width===390)await page.screenshot({path:dir+'header-'+width+'.png',clip:{x:0,y:0,width,height:130}});
  await click('#alertButton');
  await inspect('#alertMenu',width);
  await click('#alertClose');
  await click('#weatherButton');
  if(!await el('#changingWeather').evaluate(e=>e.open))await click('#changingWeather summary');
  await el('#wxResponse').selectOption('fixed');
  await inspect('#weatherMenu',width);
  if(width===1440)await el('#weatherMenu').screenshot({path:dir+'weather.png'});
  await el('#wxResponse').focus();
  await page.keyboard.press('m');
  assert.equal(await el('#wxResponse').inputValue(),'modeled');
  await click('#weatherButton');
 }
 await click('#toolsButton');await click('#group-observe');await click('#tool-cameras');
 await el('#camStudy[data-complete=yes]').waitFor({timeout:90000});
 for(const view of ['cameras','interaction','comprehension','sync','synthetic','environment']){
  if(view!=='cameras')await click('[data-lab="'+view+'"]');
  if(view==='environment'){
   for(const mode of ['split','camera','full']){
    await el('#envView').selectOption(mode);
    for(const [width,height] of sizes){
     await page.setViewportSize({width,height});
     await inspect('#environmentLab',width);
    }
   }
   await click('#envFiles');await inspect('#environmentLab',320);
   await page.screenshot({path:dir+'single-files-320.png',scale:'css'});
   await page.keyboard.press('Escape');
   await click('#envCompare');
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await inspect('#envResults',width);
   }
   await click('#envBack');
   await click('#envContinuous');
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await inspect('#environmentLab',width);
   }
   await click('#envCompare');
   for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await inspect('#envResults',width);
   }
   await click('#envBack');await click('#envScripted');
   await click('.enGuide summary');await click('#envViews');await click('#envBaselineMode');
  }
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   await inspect('#labStudio',width);
   if(width===390||width===1440||width===320){
    await page.screenshot({path:dir+view+'-'+width+'.png',scale:'css'});
   }
  }
 }
 await click('.enGuide summary');
 await inspect('#labStudio',320);
 await el('#envReference').selectOption('match');
 assert.equal(await el('#envReference').inputValue(),'match');
 await page.emulateMedia({forcedColors:'active'});
 assert.equal(await el('#envReference').evaluate(e=>getComputedStyle(e).appearance),'auto');
 console.log('Checked controls',seen.size,[...seen]);
 if(errors.length)console.table(errors);
 assert.ok(seen.has('syProfile'));
 const timing=['alertProfile','alertFirst','alertSecond','alertThird','alertBrake',
  'alertGazeFirst','alertGazeSecond','alertGazeThird','alertGazeBrake'];
 for(const name of timing)assert.ok(seen.has(name),'Missing warning control '+name);
 const sessions=['cqParticipant','cqAttempt'];
 for(const key of sessions)assert.ok(seen.has(key),'Missing comprehension control '+key);
 assert.equal(seen.size,30+timing.length+sessions.length);
 assert.deepEqual(errors,[]);
 console.log('Control alignment passed in main viewer, weather and six labs at widths',sizes.map(s=>s[0]),'Keyboard and forced colors passed.');
}finally{await browser.close()}
