import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/phone-orbit/',import.meta.url));
mkdirSync(dir,{recursive:true});
const modes=['Manual','Steering Support','Pedal Support','Combined Support'];
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
const cdp=await page.context().newCDPSession(page);
page.setDefaultTimeout(15000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const time=async()=>Number(await el('#time').inputValue());
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const tap=async s=>{await el(s).tap();await paint()};
const toggleSpin=async()=>{await tap('#viewButton');await tap('#spin');await tap('#viewClose')};
let last=3.7,mode=modes[3];

async function running(){
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause','Playback stopped');
 assert.equal(await el('#partList [aria-pressed=true]').getAttribute('data-part'),'orbit');
 assert.equal(await el('#supportMenu [aria-pressed=true]').getAttribute('data-support'),mode);
 const t=await time();
 assert.ok(t>=last,'Time went backwards from '+last+' to '+t);
 last=t;
}

// Verify the actual hit target, including clipping and overlaps with floating panels.
async function reachable(selectors){
 const issues=await page.evaluate(list=>list.filter(s=>{
  const node=document.querySelector(s),r=node.getBoundingClientRect();
  return r.width<8||r.height<8||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
   !node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),selectors);
 assert.deepEqual(issues,[],'Unreachable controls at '+JSON.stringify(page.viewportSize())+': '+issues.join(', '));
}

// Only the driver's WebGL viewport counts, excluding animated HTML controls.
async function pixels(){
 const result=await page.evaluate(()=>{
  const source=document.getElementById('webgl'),base=source.getBoundingClientRect();
  const r=document.getElementById('viewer').getBoundingClientRect();
  const sx=source.width/base.width,sy=source.height/base.height;
  const c=document.createElement('canvas');c.width=144;c.height=90;
  const context=c.getContext('2d');
  context.drawImage(source,(r.x-base.x)*sx,(r.y-base.y)*sy,r.width*sx,r.height*sy,0,0,144,90);
  return btoa(String.fromCharCode(...context.getImageData(0,0,144,90).data));
 });
 const data=Buffer.from(result,'base64');
 assert.ok(new Set(data).size>40,'Blank 3D scene');
 return data;
}

// Use the projected shoulder and foot markers as a scale check independent
// of the car outline. A larger canvas alone shouldn't pass this test.
async function bodySpan(){
 return page.evaluate(()=>{
  const c=document.querySelector('#graphics'),w=c.width,h=c.height;
  const data=c.getContext('2d').getImageData(0,0,w,h).data;
  let shoulder=h,shoe=0;
  for(let i=0;i<data.length;i+=4){
   if(data[i+3]<120)continue;
   const y=Math.floor(i/(4*w)),r=data[i],g=data[i+1],b=data[i+2];
   if(b>165&&r<60&&g>85&&g<155)shoulder=Math.min(shoulder,y);
   if(r>235&&g>180&&g<225&&b<130)shoe=Math.max(shoe,y);
  }
  return (shoe-shoulder)*c.clientHeight/h;
 });
}

async function rotate(width,height){
 const t=await time();
 await page.setViewportSize({width,height});
 await paint();
 assert.equal(await page.evaluate(()=>matchMedia('(orientation: landscape)').matches),width>height);
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>t+.1,t);
 await running();
 await reachable(['#play','#time','#supportButton','#alertButton','#viewButton','#expandDriver']);
 await pixels();
 await shot(width+'x'+height);
}

async function switchModes(width){
 for(const next of modes){
  await tap('#supportButton');
  assert.equal(await el('#supportMenu [data-support]').count(),4);
  await reachable(modes.map(name=>'#supportMenu [data-support="'+name+'"]'));
  const view=await el('#viewer').boundingBox(),menu=await el('#supportMenu').boundingBox();
  assert.ok(menu.x>=view.x+view.width*.65,'Mode picker obscures the driver');
  if(next===modes[0])await shot(width+'-choices');
  await tap('#supportMenu [data-support="'+next+'"]');
  mode=next;
  assert.equal(await el('#supportMenu').isVisible(),false);
  await running();
 }
}

async function touchOrbit(){
 await toggleSpin();
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 const before=await pixels();
 const r=await el('#viewer').boundingBox(),x=r.x+r.width*.4,y=r.y+r.height*.54;
 const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y,id:1}]});
 await touch('touchStart',0);
 for(let i=1;i<=6;i++)await touch('touchMove',i*r.height*.035);
 await touch('touchEnd');
 await paint();
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'false','Finger drag did not take over from auto-orbit');
 const after=await pixels();
 assert.ok(before.reduce((sum,v,i)=>sum+Math.abs(v-after[i]),0)/before.length>1,'Touch drag did not rotate the 3D scene');
 await running();
 await shot('844-touch-rotation');
}

try{
 await page.goto(new URL('?view=orbit&mode=Combined%20Support&time=3.7',root).href,{timeout:90000});
 await el('body[data-ready=yes] #supportButton').waitFor({timeout:90000});
 await paint();
 await shot('portrait-before');
 assert.ok(await bodySpan()>165,'Driver too small in portrait');
 assert.ok(await el('#chapters').isHidden());
 await tap('#foldChapters');
 await tap('#showSignals');
 await tap('#play');
 await running();
 await rotate(844,390);
 assert.ok(await el('#chapters').isHidden());
 const normal=await bodySpan();
 assert.ok(normal>130,'Driver too small in landscape');
 await switchModes(844);
 const open=await el('#signals').isVisible();
 assert.ok(open);
 for(const show of [!open,open]){
  await tap('#expandDriver');
  assert.equal(await el('#signals').isVisible(),show);
  await running();
  await shot(show?'844-signals':'844-expanded');
  if(!show){
   await toggleSpin();
   await switchModes('844-expanded');
   assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
   await toggleSpin();
  }
 }
 await touchOrbit();
 await rotate(390,844);
 assert.ok(await el('#chapters').isVisible());
 await rotate(667,375);
 await switchModes(667);
 await rotate(568,320);
 await switchModes(568);
 await rotate(740,302);
 await switchModes(740);
 await tap('#foldChapters');
 assert.ok(await el('#chapters').isVisible());
 await rotate(932,430);
 assert.ok(await el('#chapters').isVisible());
 await tap('#foldChapters');
 await rotate(430,932);
 assert.ok(await el('#chapters').isVisible());
 await tap('#play');
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 // Exercise the share link exactly as a phone opened sideways would.
 await page.setViewportSize({width:844,height:390});
 await page.goto(new URL('?view=orbit&mode=Combined%20Support&time=3.7&signals=off',root).href,{timeout:90000});
 await el('body[data-ready=yes] #supportButton').waitFor({timeout:90000});
 await paint();
 assert.ok(await el('#signals').isHidden());
 // Compare the exact same paused pose. During a live mode change the right
 // foot itself is moving back and forth between the pedal and floor.
 const expanded=await bodySpan();
 assert.equal(await time(),3.7);
 await reachable(['#play','#time','#supportButton','#alertButton','#viewButton','#expandDriver']);
 await shot('shared-landscape');
 await tap('#showSignals');
 assert.ok(await el('#signals').isVisible());
 assert.equal(await time(),3.7);
 const withSignals=await bodySpan();
 console.log('Projected shoulder to shoe at 3.7 s',withSignals,'px, expanded',expanded,'px');
 assert.ok(expanded>withSignals*1.1,'Expand should enlarge the driver, even in landscape');
 assert.deepEqual(errors,[]);
 console.log('Phone orbit passed. Four modes, touch rotation, signals and continuous playback through '+last+' s. Screenshots in '+dir);
}finally{
 await browser.close();
}
