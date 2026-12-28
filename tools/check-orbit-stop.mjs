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
// The lower split region excludes the driver's-eye pane and its dashboard.
const regions={front:[.58,.27,.42,.53],split:'phoneUpper',rim:[.22,.04,.56,.47]};
async function exposure(state,region){
 const result=await p.waitForFunction(([want,rect])=>{
  if(document.getElementById('orbitWarning').dataset.hazards!==want)return false;
  if(!rect)return true;
  const gl=document.getElementById('webgl'),canvas=document.createElement('canvas');
  canvas.width=gl.width;canvas.height=gl.height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(gl,0,0);
  const box=gl.getBoundingClientRect();
  const pane=typeof rect==='string'&&document.getElementById(rect).getBoundingClientRect();
  const [x,y,w,h]=pane?[(pane.left-box.left)/box.width,(pane.top-box.top)/box.height,
   pane.width/box.width,pane.height/box.height]:rect;
  const data=ctx.getImageData(gl.width*x,gl.height*y,gl.width*w,gl.height*h).data;
  let amber=0;
  for(let i=0;i<data.length;i+=4)if(data[i]>228&&data[i+1]>70&&data[i+1]<246&&data[i+2]<140)amber++;
  return {amber};
 },[state,regions[region]],{timeout:8000});
 const sample=await result.jsonValue();
 await result.dispose();
 return sample.amber;
}
async function flashCycle(region){
 const a=await exposure('on',region),b=await exposure('off',region),c=await exposure('on',region);
 if(region){
  console.log(engine,region,'amber pixels on/off/on',a,b,c);
  assert.ok(Math.min(a,c)>b+25,'Missing or unsynchronized lamp in '+region);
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
  await tap('#full');await tap('#splitToggle');await el('#phoneCockpit').waitFor();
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
 await flashCycle(phone?'split':'front');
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
 if(phone){
  assert.equal(parseFloat(await el('#phoneRoadSpeed').textContent()),0);
  assert.equal(await el('#alertPrompt').textContent(),'Stopped in '+await el('#driveBase').textContent());
  await tap('#phonePerspective');await el('#phoneRoad').waitFor();
  assert.ok(await el('#phoneRoad').evaluate(c=>c.width>=c.clientWidth),'Road showed before its first draw');
  const road=()=>el('#phoneRoad').evaluate(c=>c.toDataURL());
  const feet=()=>el('#webgl').evaluate(gl=>{
   const c=document.createElement('canvas');
   const pane=document.getElementById('phoneFeet').getBoundingClientRect();
   const box=gl.getBoundingClientRect();
   c.width=Math.floor(pane.width*gl.width/box.width);
   c.height=Math.floor(pane.height*gl.height/box.height);
   c.getContext('2d').drawImage(gl,c.width-gl.width,c.height-gl.height);
   return c.toDataURL();
  });
  const still=await road(),held=await feet();
  await flashCycle('split');
  assert.ok(held===await feet(),'Wheel signal changed the stationary footwell');
  await el('#phoneUpper').press('ArrowRight');await el('#phoneFeet').press('ArrowLeft');
  assert.ok(still===await road(),'Orbiting a stopped vehicle moved the road');
 }else await flashCycle('front');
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
 // Entering full screen resizes (and clears) the WebGL buffer. Wait for
 // the resized scene to paint before sampling any of the three flashes.
 await el('#focusControls').waitFor();
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
 await flashCycle('front');
 const canvas=()=>el('#webgl').evaluate(c=>c.toDataURL());
 await exposure('on');
 const before=await canvas();
 await p.mouse.move(350,204);await p.mouse.down();
 await p.mouse.move(545,188,{steps:10});await p.mouse.up();
 await flashCycle();
 assert.ok(await canvas()!==before,'Could not rotate the held pose');
 assert.deepEqual(await read(),end);
 await shot('rotated');
 await tap('#bodyButton');await tap('#bodyMenu [data-body=hands]');
 await el('body[data-view=hands]').waitFor({state:'attached'});
 assert.ok(await el('#bodyMenu').isVisible());
 await tap('#bodyButton');
 // The picker updates before the 570 ms camera transition finishes.
 // Compare successive flashes from the same settled projection.
 await p.evaluate(()=>new Promise(done=>{
  const start=performance.now();
  requestAnimationFrame(function tick(t){if(t-start>=610)done(true);else requestAnimationFrame(tick)});
 }));
 await flashCycle('rim');
 assert.deepEqual(await read(),end);
 await shot('wheel');await tap('#focusExit');
 // Scrubbing within an intervention now restores the same stop.
 await el('#time').fill('29');
 await phase('braking');
 assert.deepEqual(await read(),[29,3.6]);
 await el('#time').fill('30');await phase('stopped');
 await tap('#alertRespond');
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
