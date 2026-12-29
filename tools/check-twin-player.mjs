import {studioBrowser} from './studio.mjs';
import {webkit} from 'playwright';
import {strict as assert} from 'node:assert';
import {mkdirSync,readFileSync} from 'node:fs';
import {parseTwinCSV} from '../twin-data.js';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/twin-player/';
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const csv=readFileSync('examples/synthetic-drive.csv','utf8');
const drive=parseTwinCSV(csv);
const file=(text,name='local-drive.csv')=>({name,mimeType:'text/csv',buffer:Buffer.from(text)});
const errors=[];
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true,deviceScaleFactor:1});
page.setDefaultTimeout(15000);
page.on('pageerror',e=>errors.push(e.message));
const el=s=>page.locator(s);
const shot=name=>page.screenshot({path:dir+engine+'-'+name+'.png',scale:'css'});
const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
const tap=async sel=>{await el(sel).tap();await paint()};
const open=async query=>{
 await page.goto(new URL(query,root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({timeout:90000});await paint();
};
const text=s=>el(s).textContent();
const time=async()=>Number(await el('#time').inputValue());
const running=async()=>await el('#play').getAttribute('aria-label')==='Pause';
async function sample(t){
 await el('#time').fill(String(t));await paint();
 assert.ok(Math.abs((await time())-t)<.00001);
 const s=drive.sample(t);
 assert.equal(await text('#brake'),Math.round(s.brake*100)+'%');
 assert.equal(await text('#gas'),Math.round(s.throttle*100)+'%');
 assert.equal(await text('#velocity'),s.speed.toFixed(1));
 assert.equal(await text('#rightFoot'),s.feet.right.state);
 assert.equal(await text('#leftFoot'),'Footrest');
 assert.equal(await text('#left'),s.leftRelease>.12?'Off wheel':'On wheel');
 assert.equal(await text('#right'),s.rightRelease>.12?'Off wheel':'On wheel');
 assert.equal(await text('#clock'),t.toFixed(2)+' s');
 const a=Number((s.steer*180/Math.PI).toFixed(1));
 assert.equal(await text('#wheelAngle'),Math.abs(a)+'°'+(a<0?' left':a>0?' right':''));
 assert.equal(await text('#twinWheelValue'),Math.abs(a)+'°'+(a<0?' L':a>0?' R':''));
 assert.equal(await running(),false);
}
const pixels=async()=>Buffer.from(await page.evaluate(()=>{
 const c=document.createElement('canvas');c.width=128;c.height=80;
 const x=c.getContext('2d');x.drawImage(document.getElementById('webgl'),0,0,128,80);
 return btoa(String.fromCharCode(...x.getImageData(0,0,128,80).data));
}),'base64');
const delta=(a,b)=>a.reduce((r,n,i)=>r+Math.abs(n-b[i]),0)/a.length;
async function targets(...selectors){
 const bad=await page.evaluate(list=>list.filter(s=>{
  const e=document.querySelector(s),r=e.getBoundingClientRect();
  return r.width<12||r.height<12||r.left< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||r.top< -1||
   e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2||
   !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),selectors);
 assert.deepEqual(bad,[],'Blocked controls at '+page.viewportSize().width+': '+bad.join(' '));
}
async function imported(){
 await el('#twinDialog').waitFor({state:'hidden'});
 await el('.twinDrive #twinSource').waitFor();
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber>.10);
 assert.equal(await running(),true);await tap('#play');
 assert.equal(await text('#twinSource'),'CSV replay');
 assert.equal(await el('#time').getAttribute('max'),'24');
}
try{
 await open('?mode=Combined%20Support&time=4.5');
 await tap('#toolsButton');await tap('#group-signals');await tap('#openTwin');await shot('import');
 const [download]=await Promise.all([page.waitForEvent('download'),tap('#saveTwin')]);
 assert.equal(readFileSync(await download.path(),'utf8'),csv);
 await el('#twinFile').setInputFiles(await download.path());await imported();
 assert.ok(await el('#supportButton').isHidden()&&await el('#alertButton').isHidden());
 assert.equal(await el('#handRight').isDisabled(),true);
 await sample(2);await shot('whole');
 await tap('#twinWheel');const first=await pixels();
 await sample(5);const other=await pixels();
 assert.ok(delta(first,other)>.2,'Wheel did not move between turns');
 await sample(7);await shot('hand');
 await sample(14.5);await sample(2);const again=await pixels();
 assert.ok(delta(first,again)<.2,'Backwards seek changed the wheel pose');
 await tap('#next');assert.equal(await time(),2.05);
 await tap('#prev');assert.equal(await time(),2);
 await tap('#twinFoot');await sample(8.5);const gas=await pixels();
 await sample(9);const transit=await pixels();await shot('transfer');
 await sample(10.5);const brake=await pixels();
 assert.ok(delta(gas,transit)>.2&&delta(transit,brake)>.2,'Foot image did not follow transfer');
 await sample(12);await sample(19.5);await sample(21);await shot('brake');
 await tap('#runHistory');await el('#twinSeek').fill('9.017');await tap('#twinJump button[type=submit],#twinJump button:not([type])');
 assert.ok(Math.abs(await time()-9.017)<.00001);
 await tap('#twinSource');await el('#twinFile').setInputFiles(file(csv.replace('0.05,','0,')));
 await el('#twinError').waitFor();
 assert.match(await text('#twinError'),/increase/);await shot('error');await tap('#twinClose');
 await sample(2);await tap('#twinWheel');
 const reversed=csv.trim().split('\n').map((line,i)=>{
  if(!i)return line;
  const cells=line.split(',');cells[1]=-Number(cells[1]);return cells.join(',');
 }).join('\n');
 await tap('#twinSource');await el('#twinFile').setInputFiles(file(reversed));await imported();
 await el('#time').fill('2');await paint();
 assert.equal(await text('#wheelAngle'),'9° left');
 const diff=delta(first,await pixels());
 assert.ok(diff>.2,'Edited wheel input did not affect the rendered scene');
 console.log('CSV round trip, eight channels, transfer, invalid replacement, reverse seek and edited 3D steering passed. Pixel change',diff.toFixed(2));
 await tap('#twinExit');
 assert.equal(await time(),4.5);assert.equal(await el('#time').getAttribute('max'),'38');
 assert.equal(await text('#supportLabel'),'Combined Support');
 assert.ok(await el('#supportButton').isVisible());
 await tap('#toolsButton');await tap('#group-signals');await tap('#openTwin');await tap('#tryTwin');
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber>.15);
 assert.ok(await running());await tap('#twinSpeed');
 await tap('#viewButton');await tap('#spin');await tap('#viewClose');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 const started=await time();
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>t+.2,started);
 await tap('#viewButton');await tap('#spin');await tap('#viewClose');
 await sample(23.95);await tap('#play');
 await page.waitForFunction(()=>document.querySelector('#time').valueAsNumber===24);
 assert.ok(!await running());assert.equal(await text('#velocity'),'0.0');
 await tap('#play');assert.ok(await time()<2);await tap('#play');await sample(2);
 for(const [width,height] of [[390,844],[320,568],[844,390],[568,320]]){
  await page.setViewportSize({width,height});await paint();await shot('view-'+width);
  await targets('#viewButton','#twinSource','#twinExit','#play','#time','#expandDriver');
  if(await el('#twinBar').isHidden())await tap('#foldChapters');
  await targets(...['Wheel','Foot','Grip','Brake','Gas','Speed'].map(id=>'#twin'+id));
  if(width===390){await tap('#twinSource');await shot('mobile-source');await tap('#twinClose')}
  if(width===844||width===568){
   await tap('#viewButton');await tap('#viewCamerasToggle');await tap('#openSplitView');
   await el('body.phone-pair').waitFor();await paint();
   await targets('#twinSource','#play','#focusExit');
   await tap('#play');await shot('split-'+width);assert.ok(await running());
   await tap('#play');await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});
   await sample(9);
  }
  await tap('#foldChapters');
 }
 await tap('#twinExit');
 await page.setViewportSize({width:1280,height:800});
 await open('?lab=sync');
 await el('#syncFile').setInputFiles(file(csv));
 await imported();await sample(21);await tap('#twinExit');
 await open('?replay=synthetic&time=7&view=hands');
 assert.equal(await text('#right'),'Off wheel');assert.equal(await time(),7);
 await shot('deep-link');
 await tap('#twinSource');await el('#twinExample').selectOption('one-hand');
 const [oneHand]=await Promise.all([page.waitForEvent('download'),tap('#saveTwin')]);
 assert.equal(readFileSync(await oneHand.path(),'utf8'),readFileSync('examples/synthetic-one-hand.csv','utf8'));
 await tap('#tryTwin');await el('#twinDialog').waitFor({state:'hidden'});await paint();
 await el('#time').fill('10');await paint();
 assert.equal(await text('#left'),'On wheel');assert.equal(await text('#right'),'Off wheel');
 await tap('#twinSource');assert.match(await text('#twinSample'),/System steers/);
 await el('#twinFile').setInputFiles(await oneHand.path());await imported();
 for(const [t,released] of [[2,true],[7,false],[10,true],[14,false],[18,true],[23,false],[5,true]]){
  await el('#time').fill(String(t));await paint();
  assert.equal(await text('#left'),'On wheel');
  assert.equal(await text('#right'),released?'Off wheel':'On wheel');
  assert.ok(await el('#orbitWarning').isHidden());
 }
 await open('?replay=one-hand&time=2&view=torso');
 assert.equal(await text('#right'),'Off wheel');assert.equal(await time(),2);
 await shot('one-hand');await tap('#twinSource');
 assert.equal(await el('#twinExample').inputValue(),'one-hand');
 assert.match(await text('#twinSample'),/System steers/);await tap('#twinClose');
 assert.deepEqual(errors,[]);
 console.log(engine,'rotating, standstill, phone, split, restored prior mode, Signal sync import and shared link passed');
} catch(e){await shot('failure');console.log('Page errors',errors);throw e} finally{await browser.close()}
