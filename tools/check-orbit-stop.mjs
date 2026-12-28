import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/orbit-stop/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const p=await browser.newPage({viewport:{width:1366,height:840},isMobile:true,hasTouch:true,deviceScaleFactor:1});
p.setDefaultTimeout(60000);
const errors=[];
p.on('pageerror',err=>errors.push(err.message));
p.on('console',m=>{if(m.type()==='error'&&/shader error|THREE\.WebGLProgram/i.test(m.text()))errors.push(m.text())});
const el=s=>p.locator(s);
const tap=s=>el(s).tap();
const phase=name=>el('#orbitWarning[data-phase="'+name+'"]').waitFor({state:'visible'});
const shot=name=>p.screenshot({path:dir+engine+'-'+p.viewportSize().width+'-'+name+'.png',scale:'css'});
const read=()=>p.evaluate(()=>[document.getElementById('time').valueAsNumber,+document.getElementById('velocity').textContent]);
const indicator=()=>el('#orbitWarning').getAttribute('data-hazards');
// Read the actual WebGL pixels, excluding HTML warning and tracking overlays.
// In the default and shared inspection views the nose is on the right.
async function exposure(state,checkPixels=true){
 const result=await p.waitForFunction(([want,pixels])=>{
  if(document.getElementById('orbitWarning').dataset.hazards!==want)return false;
  if(!pixels)return true;
  const gl=document.getElementById('webgl'),canvas=document.createElement('canvas');
  canvas.width=gl.width;canvas.height=gl.height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(gl,0,0);
  const data=ctx.getImageData(gl.width*.58,gl.height*.27,gl.width*.42,gl.height*.53).data;
  let amber=0;
  for(let i=0;i<data.length;i+=4)if(data[i]>228&&data[i+1]>70&&data[i+1]<246&&data[i+2]<140)amber++;
  return {amber};
 },[state,checkPixels],{timeout:8000});
 const sample=await result.jsonValue();
 await result.dispose();
 return sample.amber;
}
async function flashCycle(pixels){
 const a=await exposure('on',pixels),b=await exposure('off',pixels),c=await exposure('on',pixels);
 if(pixels){
  console.log(engine,'Amber pixels on/off/on',a,b,c);
  assert.ok(Math.min(a,c)>b+25,'Missing or unsynchronized vehicle lamp');
 }
}
// Exercise the real warning sequence without sending any audio to the speakers.
await p.addInitScript(()=>{
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(node,...args){
  return node===this.context.destination?node:connect.call(this,node,...args);
 };
});

async function exercise(phone){
 const query=phone?'mode=Steering%20Support&warning=gaze&event=Rain&after=120&elapsed=120':
  'mode=Combined%20Support&warning=hands&weather=Day';
 const onset=phone?138:25;
 if(phone)await p.setViewportSize({width:844,height:390});
 const url=new URL('?view=orbit&'+query,root);
 if(process.env.PREVIEW_VERSION)url.searchParams.set('v',process.env.PREVIEW_VERSION);
 await p.goto(url.href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 await tap('#speed');await tap('#speed');
 assert.equal(await el('#speed').textContent(),'2×');
 if(phone){
  await tap('#full');await tap('#splitToggle');await el('#phoneRoad').waitFor();
 }else{
  await tap('#loop');assert.equal(await el('#loop').getAttribute('aria-pressed'),'true');
 }
 await tap('#play');await phase('request');
 assert.equal(await indicator(),null,'Lights started before emergency braking');
 assert.equal(await el('#orbitWarning').getAttribute('data-color'),'amber');
 await phase('escalated');
 if(phone)await phase('direct');
 await phase('braking');
 const [start,entry]=await read();
 assert.ok(start>=onset&&start<onset+2&&entry>0,'Unexpected brake onset at '+start);
 assert.equal(await el('#alertRespond').textContent(),'Take over');
 if(phone)await tap('#alertRespond');
 // Pause by simulated time so screenshots and slow GPU frames cannot
 // consume the remainder of the stop while we inspect the readouts.
 await p.waitForFunction(t=>document.getElementById('time').valueAsNumber>=t,onset+2.6);
 await el('#play').evaluate(b=>b.click());
 await phase('braking');
 const mid=await read();
 assert.ok(mid[1]>0&&mid[1]<entry,'Vehicle did not slow before standstill');
 assert.equal(await el('#alertPrompt').textContent(),'Emergency stop');
 assert.equal(parseFloat(await el('#alertStage').textContent()),mid[1]);
 assert.equal(await el('#gas').textContent(),'0%');
 assert.ok(parseInt(await el('#brake').textContent())>0);
 assert.equal(await el('#pedalLabel').textContent(),'System input');
 assert.equal(await el('#rightFoot').textContent(),'Resting');
 await flashCycle(!phone);
 assert.deepEqual(await el('#left,#right').allTextContents(),Array(2).fill(phone?'On wheel':'Off wheel'));
 if(phone){
  assert.match(await el('#phoneWeather').textContent(),/Rain/);
  assert.equal(parseFloat(await el('#phoneRoadSpeed').textContent()),mid[1]);
  assert.equal(await el('#supportButton').getAttribute('data-short'),'Pedal');
 }
 await shot('braking');
 assert.deepEqual(await read(),mid,'Braking advanced while paused');
 await tap('#play');await phase('stopped');
 const end=await read();
 assert.ok(end[0]>=onset+5&&end[0]<onset+7,'Unexpected standstill at '+end[0]);
 assert.equal(end[1],0);
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 assert.equal(await el('#brake').textContent(),'Hold');
 assert.match(await el('#alertPrompt').textContent(),/^Stopped in \d+\.\d m$/);
 assert.equal(await el('#alertRespond').textContent(),'Restart');
 await flashCycle(!phone);
 if(phone){
  assert.equal(parseFloat(await el('#phoneRoadSpeed').textContent()),0);
  assert.equal(await el('#alertPrompt').textContent(),'Stopped in '+await el('#driveBase').textContent());
  const road=()=>el('#phoneRoad').evaluate(c=>c.toDataURL());
  const still=await road();
  await el('#phoneUpper').press('ArrowRight');await el('#phoneFeet').press('ArrowLeft');
  assert.ok(still===await road(),'Orbiting a stopped vehicle moved the road');
 }
 await shot('stopped');
 assert.deepEqual(await read(),end,'Vehicle left standstill without a restart');
 await tap('#alertRespond');
 await el('#orbitWarning').waitFor({state:'hidden'});
 assert.equal(await indicator(),null,'Restart left the hazards on');
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 await p.waitForFunction(()=>+document.getElementById('velocity').textContent>0&&
  document.getElementById('time').valueAsNumber<5);
 console.log(engine,phone?'Gaze, rain, split, late steering takeover':'Hands, daylight, repeat enabled',{start,entry,mid,end});
}
async function inspect(){
 const url=new URL('?view=orbit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop',root);
 if(process.env.PREVIEW_VERSION)url.searchParams.set('v',process.env.PREVIEW_VERSION);
 await p.emulateMedia({reducedMotion:'reduce'});
 await p.goto(url.href,{timeout:90000});
 await phase('stopped');
 const end=await read();
 assert.deepEqual(end,[30,0]);
 assert.equal(await el('#alertPulse').getAttribute('aria-pressed'),'false');
 await p.evaluate(()=>new Promise(resolve=>{
  const node=document.getElementById('orbitWarning');
  const m=new MutationObserver(()=>{m.disconnect();resolve(false)});
  m.observe(node,{attributes:true,attributeFilter:['data-hazards']});
  setTimeout(()=>{m.disconnect();resolve(node.dataset.hazards==='on')},1050);
 })).then(steady=>assert.ok(steady,'Reduced motion did not hold steady amber'));
 await shot('inspect');
 await tap('#alertButton');await tap('#alertPulse');await tap('#alertClose');
 await tap('#full');
 await flashCycle(true);
 const canvas=()=>el('#webgl').evaluate(c=>c.toDataURL());
 await exposure('on',false);
 const before=await canvas();
 await p.mouse.move(350,204);await p.mouse.down();
 await p.mouse.move(545,188,{steps:10});await p.mouse.up();
 await flashCycle(false);
 assert.notEqual(await canvas(),before,'Could not rotate the held pose');
 assert.deepEqual(await read(),end);
 await shot('rotated');await tap('#focusExit');
 await el('#time').fill('33.4');
 await el('#orbitWarning').waitFor({state:'hidden'});
 assert.equal(await indicator(),null,'Seeking to scheduled braking left hazards active');
 console.log(engine,'Held preview, motion preference, phone orbit and seek passed');
}
try{
 await exercise(false);
 await exercise(true);
 await inspect();
 assert.deepEqual(errors,[]);
}catch(error){
 await shot('failure').catch(()=>{});
 throw error;
}finally{await browser.close()}
