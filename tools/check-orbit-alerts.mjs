import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/orbit-alerts/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const p=await browser.newPage({viewport:{width:1366,height:840},isMobile:true,hasTouch:true,deviceScaleFactor:1});
p.setDefaultTimeout(25000);
const errors=[];
p.on('pageerror',err=>errors.push(err.message));
const el=s=>p.locator(s);
const time=async()=>Number(await el('#time').inputValue());
const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const shot=name=>p.screenshot({path:dir+engine+'-'+p.viewportSize().width+'-'+name+'.png',scale:'css'});
const phase=name=>el('#orbitWarning[data-phase="'+name+'"]').waitFor({state:'visible'});
const until=t=>p.waitForFunction(t=>document.querySelector('#time').valueAsNumber>=t,t);
const tones=()=>p.evaluate(()=>window.probe.tones);
const intensity=()=>el('#alertLamp').evaluate(n=>n.style.getPropertyValue('--intensity'));
const hands=async off=>assert.deepEqual(await el('#left,#right').allTextContents(),Array(2).fill(off?'Off wheel':'On wheel'));
const resize=async(width,height)=>{await p.setViewportSize({width,height});await paint()};
async function load(query){
 await p.goto(new URL(query,root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 assert.equal(await el('#play').getAttribute('aria-label'),'Play');
 assert.equal(await tones(),0);
 await tap('#speed');await tap('#speed');
}
async function reachable(...selectors){
 const blocked=await p.evaluate(list=>list.filter(s=>{
  const b=document.querySelector(s),r=b?.getBoundingClientRect();
  return !r||!r.width||r.left< -1||r.top< -1||r.bottom>innerHeight+1||r.right>innerWidth+1||
   !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),selectors);
 assert.deepEqual(blocked,[],'Unreachable controls at '+p.viewportSize().width+'px: '+blocked.join(', '));
}
// Sample the rendered signal immediately before a silent test output.
await p.addInitScript(()=>{
 const probe=window.probe={tones:0,peak:0,level:0};
 const connect=AudioNode.prototype.connect,start=OscillatorNode.prototype.start;
 AudioNode.prototype.connect=function(node,...args){
  if(node!==this.context.destination)return connect.call(this,node,...args);
  const meter=this.context.createAnalyser(),mute=this.context.createGain();
  meter.fftSize=8192;mute.gain.value=0;
  connect.call(meter,mute);connect.call(mute,node);
  const data=new Float32Array(meter.fftSize),end=this.context.currentTime+1;
  const read=()=>{
   meter.getFloatTimeDomainData(data);
   let level=0;
   for(const v of data)level=Math.max(level,Math.abs(v));
   probe.level=level;probe.peak=Math.max(probe.peak,level);
   if(this.context.currentTime<end)requestAnimationFrame(read);
  };
  requestAnimationFrame(read);
  return connect.call(this,meter);
 };
 OscillatorNode.prototype.start=function(...args){probe.tones++;return start.apply(this,args)};
});
try{
 await load('?mode=Combined%20Support&time=2');
 await tap('#alertButton');
 if(engine==='chromium'){
  await el('#alertFirst').press('ArrowDown');await paint();
  assert.equal(await time(),2,'Changing a reminder jumped to a different chapter');
 }
 await el('#alertFirst').selectOption('3');
 await tap('#alertButton');
 await tap('#play');await until(10);
 assert.ok(await el('#orbitWarning').isHidden(),'Ordinary mirror checks triggered a warning');
 assert.equal(await tones(),0);
 await tap('#alertButton');await shot('menu');
 await reachable('#alertHands','#alertGaze','#alertSound','#alertPulse');
 const start=await time();
 await tap('#alertHands');await phase('monitor');
 assert.ok(await el('#alertMenu').isHidden());
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 await until(start+2);await hands(true);
 assert.equal(await tones(),0,'Early chime');
 await phase('request');
 assert.ok(await time()>=start+3);
 const lamp=await intensity();
 await p.waitForFunction(value=>document.querySelector('#alertLamp').style.getPropertyValue('--intensity')!==value,lamp);
 await p.waitForFunction(()=>window.probe.tones>=4&&window.probe.peak>.001);
 await tap('#play');await shot('hands');
 const paused=await time(),count=await tones(),frozen=await intensity();
 await p.waitForFunction(()=>window.probe.level<.0001);
 await tap('#viewButton');await tap('#spin');await tap('#viewClose');await paint();
 assert.equal(await time(),paused);assert.equal(await intensity(),frozen);assert.equal(await tones(),count);
 await tap('#play');await tap('#alertRespond');
 await el('#orbitWarning').waitFor({state:'hidden'});await hands(false);
 const quiet=await tones();await until(await time()+3.2);
 assert.equal(await tones(),quiet,'Chime continued after response');
 assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
 await tap('#play');await tap('#viewButton');await tap('#spin');await tap('#viewClose');
 await el('#time').fill('2');
 await tap('#alertButton');await tap('#alertGaze');await tap('#play');await phase('monitor');
 await until(4);assert.match(await el('#gaze').textContent(),/away/i);
 await el('#time').fill('1');await paint();
 assert.ok(await el('#orbitWarning').isHidden());
 assert.equal(await el('#gaze').textContent(),'Road ahead');

 // Test the same main-view clock in a continuous weather run.
 await resize(390,844);
 await load('?mode=Steering%20Support&warning=gaze&event=Rain&after=120&elapsed=150');
 assert.equal(await time(),150);
 await tap('#play');await phase('request');await phase('escalated');await tap('#play');
 assert.ok(await time()>=158);assert.ok(await tones()>=8);
 assert.match(await el('#gaze').textContent(),/away/i);await hands(false);
 await reachable('#alertRespond','#play','#supportButton');await shot('gaze');
 await resize(320,690);await reachable('#alertRespond','#play','#supportButton');await shot('gaze');
 await resize(844,390);await tap('#full');await tap('#splitToggle');
 await reachable('#alertRespond','#phoneUpper','#phoneFeet','#play');await shot('split');
 for(const w of [568,600,667,681,740,844]){
  await resize(w,w===568?320:390);
  await reachable('#alertRespond','#alertButton','#play','#supportButton','#bodyButton');
 }
 await tap('#play');await tap('#phoneFeet');
 assert.ok(await el('#focusControls').isHidden());
 await phase('direct');await shot('hidden-controls');
 await tap('#phoneUpper');await tap('#supportButton');await tap('[data-support="Pedal Support"]');
 assert.ok(await el('#alertButton').isVisible()&&await el('#orbitWarning').isHidden());
 assert.equal(await el('#alertBox').getAttribute('data-status'),'Active');
 assert.ok(await el('#lanePanel').isVisible());
 const off=await tones();await until(await time()+2);
 assert.equal(await tones(),off,'Chime continued without steering assistance');
 await tap('#supportButton');await tap('[data-support="Manual"]');
 assert.equal(await el('#alertBox').getAttribute('data-status'),'Standby');
 await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});

 await resize(568,320);
 await load('?mode=Combined%20Support&warning=hands');
 await tap('#full');await tap('#splitToggle');
 await tap('#alertButton');await shot('settings');
 await reachable('#alertSound','#alertPulse');
 for(const s of ['#alertSound','#alertPulse']){
  if(await el('#alertMenu').isHidden())await tap('#alertButton');
  await tap(s);assert.equal(await el(s).getAttribute('aria-pressed'),'false');
 }
 if(await el('#alertMenu').isVisible())await tap('#alertButton');
 await tap('#play');await phase('request');await hands(true);
 const steady=await intensity();await until(await time()+3.2);
 assert.equal(await intensity(),steady);assert.equal(await tones(),0);
 await reachable('#alertRespond','#play','#splitToggle','#supportButton');await shot('quiet');
 await tap('#alertRespond');await el('#orbitWarning').waitFor({state:'hidden'});await hands(false);
 await tap('#play');
 await tap('#alertButton');await tap('#alertGaze');
 await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});
 await tap('#toolsButton');await tap('#openLabs');await tap('.labTabs [data-lab=warnings]');
 await tap('#warningLab [data-trigger=gaze]');
 assert.equal(await el('#warningLab').getAttribute('data-trigger'),'gaze');
 assert.equal(await el('#wrSound').getAttribute('aria-pressed'),'false');
 assert.equal(await el('#wrPulse').getAttribute('aria-pressed'),'false');
 await tap('#wrPulse');await tap('#wrClose');
 await tap('#alertButton');
 assert.equal(await el('#alertPulse').getAttribute('aria-pressed'),'true');
 await tap('#alertButton');await tap('#play');
 await phase('direct');await tap('#alertRespond');
 await el('#supportButton[data-short=Pedal]').waitFor();
 await hands(false);assert.ok(await el('#orbitWarning').isHidden());
 assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
 assert.equal(await tones(),0);
 assert.deepEqual(errors,[]);
 console.log(engine,'Main-view warnings passed for both assisted modes, live chime and pulse, pause, recovery, seek, mode switches, weather, phone split and hidden controls. Captures in',dir);
}finally{await browser.close()}
