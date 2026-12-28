import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/phone-fullscreen/',import.meta.url));
mkdirSync(dir,{recursive:true});
const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap({timeout:6000});await paint()};
const line=key=>'#linesMenu [data-line="'+key+'"]';
const capture=name=>page.screenshot({path:dir+engine+'-'+page.viewportSize().width+'-'+name+'.png',scale:'css'});
const time=async()=>Number(await el('#time').inputValue());
const chosen=()=>el('#linesMenu [aria-pressed=true]').evaluateAll(list=>list.map(b=>b.dataset.line));
const available=()=>el('#linesMenu [data-line]:visible').evaluateAll(list=>list.map(b=>b.dataset.line));
const pick=async(...keys)=>{for(const key of keys)await tap(line(key))};
async function checkMenu(){
 assert.equal(await el('#linesButton').getAttribute('aria-expanded'),'true');
 const blocked=await el('#linesMenu').evaluate(menu=>{
  const problems=[];
  if(menu.scrollHeight>menu.clientHeight+1||menu.scrollWidth>menu.clientWidth+1)problems.push('clipped');
  for(const button of [...menu.querySelectorAll('button'),document.querySelector('#supportButton'),document.querySelector('#linesButton'),document.querySelector('#focusTracking')]){
   if(button.hidden)continue;
   const r=button.getBoundingClientRect();
   if(r.height<32||r.width<40||r.top<0||r.bottom>innerHeight||!button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))problems.push(button.id||button.dataset.line);
  }
  return problems;
 });
 assert.deepEqual(blocked,[]);
}
async function overlay(){
 return el('#graphics').evaluate(canvas=>{
  const {width:w,height:h}=canvas;
  const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const visible={upper:0,lower:0,blue:0,gold:0};
  let xMin=w,yMin=h,xMax=0,yMax=0;
  for(let i=0;i<data.length;i+=4){
   if(data[i+3]<70)continue;
   const x=i/4%w,y=Math.floor(i/4/w);
   xMin=Math.min(x,xMin);yMin=Math.min(y,yMin);xMax=Math.max(x,xMax);yMax=Math.max(y,yMax);
   visible[i<4*w*h*.54?'upper':'lower']++;
   if(data[i+2]>170&&data[i]<70&&data[i+1]<155)visible.blue++;
   if(data[i]>200&&data[i+1]>150&&data[i+2]<135)visible.gold++;
  }
  return {...visible,bounds:[xMin,yMin,xMax,yMax]};
 });
}
async function enter(query){
 await page.goto(new URL(query,root).href,{timeout:90000});
 await el('body[data-ready=yes] #full').waitFor({timeout:90000});
 await tap('#full');
 await el('body.phone-focus').waitFor();
 await tap('#linesButton');
 await checkMenu();
}
try{
 await enter('?view=orbit&time=3.7&signals=off');
 assert.deepEqual(await chosen(),[]);
 await pick('gaze');
 await capture('gaze');
 assert.deepEqual(await chosen(),['gaze']);
 const gaze=await overlay();
 console.log('Gaze only',gaze);
 assert.ok(gaze.upper>100&&gaze.lower===0&&gaze.blue===0&&gaze.gold===0);
 await tap('#linesClear');
 assert.ok(await el('#graphics').isHidden());
 await pick('arms','legs');
 assert.deepEqual(await chosen(),['arms','legs']);
 const limbs=await overlay();
 console.log('Arms and legs',limbs);
 assert.ok(limbs.blue>60&&limbs.gold>40);
 await capture('limbs');
 await tap('#focusTracking');
 assert.ok(await el('#graphics').isHidden());
 await tap('#focusTracking');
 assert.deepEqual(await chosen(),['arms','legs']);
 await checkMenu();
 // Switching between GPU and software antialiasing can change edge pixel counts.
 const restored=await overlay();
 console.log('Restored',restored);
 assert.ok(restored.blue>60&&restored.gold>40);
 assert.ok(restored.bounds.every((n,i)=>Math.abs(n-limbs.bounds[i])<=1));
 assert.equal(await time(),3.7);
 await page.touchscreen.tap(345,160);await paint();
 assert.ok(await el('#linesMenu').isHidden());
 assert.ok(await el('#focusControls').isVisible());
 await tap('#linesButton');
 await tap('#supportButton');
 assert.ok(await el('#linesMenu').isHidden());
 await tap('#linesButton');
 assert.ok(await el('#supportMenu').isHidden());
 await tap('#focusExit');
 for(const key of ['gaze','head','arms','legs','hands','face'])assert.ok(await el('#toggle-'+key).isChecked());
 await tap('#full');await tap('#linesButton');
 assert.deepEqual(await chosen(),['arms','legs']);
 await tap('#linesAll');
 assert.deepEqual(await chosen(),await available());
 await capture('everything');
 for(const name of ['head','face','hands','arms','legs']){
  await tap('#linesClear');await pick(name);
  assert.deepEqual(await chosen(),[name]);
  const marks=await overlay();
  console.log(name,marks.upper,marks.lower);
  assert.ok(marks.upper+marks.lower>8,'Missing '+name+' overlay');
  if(name==='legs')assert.equal(marks.upper,0);
  else assert.equal(marks.lower,0);
 }
 await pick('legs');
 assert.deepEqual(await chosen(),[]);
 assert.ok(await el('#graphics').isHidden());
 await tap('#focusExit');

 // The late scenario includes pedal callouts which must disappear with the legs.
 await page.setViewportSize({width:568,height:320});
 await enter('?view=orbit&time=32.5');
 await pick('gaze');await capture('braking');
 const late=await overlay();
 console.log('Gaze during braking',late);
 assert.ok(late.upper>100&&late.lower===0&&late.blue===0&&late.gold===0);
 const modeBox=await el('#supportButton').boundingBox();
 assert.ok(late.bounds[2]<modeBox.x,'Mode button obscures the gaze target');
 await tap('#linesAll');await capture('braking-all');
 await tap('#linesButton');await tap('#play');
 const t=await time();
 await tap('#linesButton');await tap('#linesClear');await pick('arms','legs');
 await checkMenu();await capture('playing');
 assert.ok(await time()>t);
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 await tap('#linesButton');await tap('#play');
 await tap('#linesButton');
 await page.setViewportSize({width:390,height:844});
 await el('body.phone-focus').waitFor({state:'detached'});
 assert.ok(await el('#linesMenu').isHidden());
 assert.ok(await el('#tracking').isChecked());
 await page.setViewportSize({width:844,height:390});
 await enter('?view=pedals&time=32');
 assert.deepEqual(await available(),['legs']);
 await pick('legs');
 assert.ok((await overlay()).gold>20);
 await capture('feet');
 await tap('#focusExit');
 await enter('?view=face&time=2.6');
 assert.deepEqual(await available(),['gaze','head','face']);
 await pick('face');await capture('eyes');
 assert.ok((await overlay()).upper>20);
 // Closed lids suppress the marker without clearing the selection.
 await tap('#focusExit');
 await el('#time').fill('26.8');await paint();
 await tap('#full');await tap('#linesButton');
 assert.deepEqual(await chosen(),['face']);
 const closed=await overlay();
 assert.equal(closed.upper+closed.lower,0);
 await tap('#focusExit');await el('#time').fill('29');await paint();
 await tap('#full');
 assert.deepEqual(await chosen(),['face']);
 assert.ok((await overlay()).upper>20);
 assert.deepEqual(errors,[]);
 console.log(engine,'passed full-screen line selection and restoration');
}finally{await browser.close()}
