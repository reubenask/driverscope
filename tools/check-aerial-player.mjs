import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/aerial-player/';
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true,deviceScaleFactor:1});
page.setDefaultTimeout(18000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(/WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
await page.addInitScript(()=>{
 window.chimes=0;
 if(!(window.AudioContext||window.webkitAudioContext))return;
 const start=OscillatorNode.prototype.start,connect=AudioNode.prototype.connect;
 OscillatorNode.prototype.start=function(...args){window.chimes++;return start.apply(this,args)};
 AudioNode.prototype.connect=function(node,...args){
  return node===this.context.destination?node:connect.call(this,node,...args);
 };
});

const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const shot=name=>page.screenshot({path:dir+engine+'-'+name+'.png',scale:'css'});
const tap=async s=>{await el(s).tap();await paint()};
const seek=async t=>{await el('#time').fill(String(t));await paint()};
const mode=async name=>{await tap('#supportButton');await tap('[data-support="'+name+'"]')};
const resize=async (width,height)=>{await page.setViewportSize({width,height});await paint()};
const running=async()=>await el('#play').getAttribute('aria-label')==='Pause';
const near=(actual,expected,tolerance=.001)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<tolerance,actual+' != '+expected);
const manual='Manual',pedal='Pedal Support';
const aerial=el('canvas#aerial');
async function view(id,focus=false){
 const button=focus?'#bodyButton':'#viewButton';
 if(await el(button).getAttribute('aria-expanded')!=='true')await tap(button);
 if(!focus&&await el('#viewCameras').isHidden())await tap('#viewCamerasToggle');
 await tap(focus?'[data-body='+id+']':'#viewCameras [data-view='+id+']');
 assert.equal(await el('body').getAttribute('data-view'),id);
 assert.equal(await aerial.isVisible(),id==='aerial');
 if(await el(button).getAttribute('aria-expanded')==='true')await tap(focus?button:'#viewClose');
}
async function sample(expectedMode,t){
 assert.ok(await aerial.isVisible());
 // Sample the slider and the painted frame together during playback.
 const s=await aerial.evaluate(c=>({...c.dataset,clock:document.querySelector('#time').valueAsNumber}));
 assert.equal(s.mode,expectedMode);
 near(+s.time,s.clock,.011);
 if(t!=null)near(s.clock,t);
 if(expectedMode!==manual&&expectedMode!==pedal){
  assert.equal(s.clearance,'','No lane observations in '+expectedMode);
  return s;
 }
 for(const field of ['offset','heading','clearance']){
  assert.ok(s[field]?.trim()&&Number.isFinite(+s[field]),'Missing '+field);
  s[field]=Number(s[field]);
 }
 // Outer tyre at the worst axle. Heading is in radians and positive to the right.
 near(s.clearance,1.8-Math.abs(s.offset)-.9*Math.cos(s.heading)-1.45*Math.abs(Math.sin(s.heading)),.003);
 return s;
}
async function image(){
 return aerial.evaluate(source=>{
  const c=document.createElement('canvas');c.width=128;c.height=80;
  const ctx=c.getContext('2d');ctx.drawImage(source,0,0,c.width,c.height);
  return Array.from(ctx.getImageData(0,0,c.width,c.height).data);
 });
}
const difference=(a,b)=>a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
const advance=t=>page.waitForFunction(t=>Number(document.getElementById('aerial').dataset.time)>t,t);
try{
 await page.goto(new URL('?view=aerial&mode=Manual&time=11',root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});await paint();
 assert.equal(await el('body').getAttribute('data-view'),'aerial');
 assert.equal(await running(),false);
 const right=await sample(manual,11);
 near(right.offset,.98033);near(right.clearance,-.11132);
 const crossing=await image();await shot('manual-right');
 await seek(25.5);const left=await sample(manual,25.5);
 near(left.offset,-.86566);near(left.clearance,-.00632);await shot('manual-left');
 assert.ok(difference(crossing,await image())>.25,'Lateral drift did not change the rendered canvas');
 await seek(10);await tap('#play');await advance(11);await tap('#play');
 assert.equal(await page.evaluate(()=>window.chimes),0);
 assert.ok(await el('#orbitWarning').isHidden());
 await seek(11);near((await sample(manual,11)).offset,right.offset);
 await seek(0);await mode(pedal);await seek(11);
 const corrected=await sample(pedal,11);
 near(corrected.offset,.43289);near(corrected.clearance,.46012);
 assert.ok(difference(crossing,await image())>.25,'Matched Manual and Pedal Support frames are identical');
 await shot('pedal-right');
 await resize(1280,720);await tap('#alertButton');await shot('warning-dimensions');
 const panel=await el('#alertMenu').boundingBox();
 assert.ok(panel.x>900&&panel.x+panel.width<=1280,'Warning panel covers the right dimension or exceeds the viewport');
 await tap('#alertClose');await resize(1366,840);
 await seek(25.5);const correctedLeft=await sample(pedal,25.5);
 near(correctedLeft.offset,-.44474);near(correctedLeft.clearance,.45517);await shot('pedal-left');
 await seek(11);await view('top');await view('cockpit');await view('aerial');
 assert.equal(await running(),false);
 near((await sample(pedal,11)).offset,corrected.offset);
 await tap('#showSignals');await shot('signals');await tap('#foldSignals');
 if(engine==='chromium'){
  await tap('#toolsButton');await tap('#present');
  for(const name of ['aerial','orbit']){
   if(name==='orbit')await page.keyboard.press('1');
   const [snap]=await Promise.all([page.waitForEvent('download'),tap('#snapshot')]);
   const bytes=readFileSync(await snap.path());
   assert.equal(bytes.readUInt32BE(16),3840);assert.equal(bytes.readUInt32BE(20),2160);
   const frame=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=448;c.height=280;
    const ctx=c.getContext('2d');ctx.drawImage(document.querySelector('#projector'),0,282,2688,1680,0,0,448,280);
    const pixels=ctx.getImageData(0,0,448,280).data;
    return {image:c.toDataURL(),red:pixels.filter((v,i)=>i%4===0&&v>45).length};
   });
   assert.ok(frame.red>12000,'4K frame has a black overlay');
   writeFileSync(dir+name+'-4k.png',Buffer.from(frame.image.split(',')[1],'base64'));
  }
  await tap('#leaveShow');await view('aerial');
  await tap('#toolsButton');await tap('#group-observe');await tap('#coverageToggle');
  assert.ok(await aerial.isHidden());
  assert.equal(await el('body').getAttribute('data-view'),'orbit');
  await tap('#closeCoverage');await view('aerial');await sample(pedal,11);
 }
 await mode(manual);
 const handover=await sample(manual,11);
 near(handover.offset,corrected.offset);near(handover.heading,corrected.heading);
 await mode('Steering Support');await sample('Steering Support',11);await shot('unavailable');
 await seek(0);await mode(manual);await seek(8);await tap('#play');
 await advance(8.15);await view('cockpit');await view('aerial');await mode(pedal);
 assert.ok(await running(),'Camera or mode change paused the drive');
 const moving=await sample(pedal);await advance(moving.clock+.15);
 await tap('#play');const paused=await sample(pedal);await paint();await sample(pedal,paused.clock);
 await seek(0);await mode(pedal);await seek(11);
 await resize(390,844);await sample(pedal,11);await shot('portrait');
 await view('top');await view('aerial');await sample(pedal,11);
 await resize(568,320);await sample(pedal,11);await shot('landscape');
 assert.equal(await el('#viewButton span').evaluate(s=>getComputedStyle(s).textAlign),'center');
 await tap('#full');await el('body.phone-focus').waitFor();
 assert.match(await el('#viewer').getAttribute('aria-label'),/Fixed aerial/);
 await view('cockpit',true);await view('aerial',true);await sample(pedal,11);await shot('fullscreen');
 await tap('#alertButton');await shot('timer-fullscreen');
 for(const [i,t] of [3,5,10].entries()){
  const field=el(['#alertFirst','#alertSecond','#alertThird'][i]);
  assert.ok(await field.isVisible());assert.equal(await field.inputValue(),String(t));
 }
 await tap('#alertClose');
 await tap('#play');await advance(11.1);await tap('#splitToggle');
 assert.ok(await aerial.isHidden(),'Aerial canvas covers the split cameras');
 await shot('split');await tap('#splitToggle');assert.ok(await running());
 const resumed=await sample(pedal);assert.ok(resumed.clock>11.1);
 await mode(manual);assert.ok(await running());await advance(resumed.clock+.1);
 await tap('#play');await sample(manual);await tap('#focusExit');
 await el('body.phone-focus').waitFor({state:'detached'});
 assert.match(await el('#viewer').getAttribute('aria-label'),/Fixed aerial/);
 assert.deepEqual(errors,[]);
 console.log(engine,'Aerial drift on both sides, automatic correction, silent Manual, handover, seek, camera changes, phone and split passed');
}catch(error){await shot('error');console.log(errors);throw error}finally{await browser.close()}
