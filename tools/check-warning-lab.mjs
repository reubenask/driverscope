import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/warnings/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const p=await browser.newPage({viewport:{width:1366,height:840},hasTouch:true,deviceScaleFactor:1,isMobile:true});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.setDefaultTimeout(18000);
const el=s=>p.locator(s);
const shot=n=>p.screenshot({path:dir+engine+'-'+n+'.png',scale:'css'});
const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const seek=async t=>{await el('#wrScrub').fill(String(t));await paint()};
const phase=async name=>el('#warningLab[data-phase="'+name+'"]').waitFor({state:'visible'});
const navigate=async query=>{
 await p.goto(new URL(query,root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 await paint();
};
const assertLayout=async (width,height)=>{
 await p.setViewportSize({width,height});await paint();
 const issues=await p.evaluate(()=>{
  const errors=[];
  for(const node of document.querySelectorAll('#warningLab button,#warningLab select,#wrScene,#wrScrub,#wrStatus,#wrPrompt,#wrNext,#wrRoad,#labBody')){
   const r=node.getBoundingClientRect();
   if(!r.width)continue;
   if(r.left< -2||r.right>innerWidth+2||node.scrollWidth>node.clientWidth+2||r.top< -1||
    r.bottom>innerHeight+1&&(!node.dataset.event||innerHeight>=700||innerWidth>innerHeight))
     errors.push([node.id||node.dataset.event||node.textContent,r.x,r.y,r.width,r.height,node.scrollWidth,node.clientWidth]);
  }
  return errors;
 });
 await shot(width+'-'+height);
 assert.deepEqual(issues,[],width+'×'+height);
};
// Inspect real Web Audio samples in a silent test branch without sending
// test tones to the computer speakers. Keep the scheduling API untouched.
await p.addInitScript(()=>{
 window.warnProbe={output:0,tones:0};
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(node,...args){
  if(node===this.context.destination&&this instanceof GainNode){
   const analyzer=this.context.createAnalyser();
   analyzer.fftSize=4096;
   const data=new Float32Array(analyzer.fftSize);
   const monitor=this.context.createGain();
   monitor.gain.value=0;
   connect.call(analyzer,monitor);connect.call(monitor,node);
   const start=this.context.currentTime;
   const read=()=>{
    analyzer.getFloatTimeDomainData(data);
    for(const n of data)window.warnProbe.output=Math.max(window.warnProbe.output,Math.abs(n));
    if(this.context.state!=='closed'&&this.context.currentTime-start<.8)requestAnimationFrame(read);
   };
   requestAnimationFrame(read);
   return connect.call(this,analyzer);
  }
  return connect.call(this,node,...args);
 };
 const start=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(...args){
  window.warnProbe.tones++;return start.apply(this,args);
 };
});
try{
 await navigate('?mode=Steering%20Support&time=2.25');
 await tap('#toolsButton');await tap('#openLabs');await tap('.labTabs [data-lab=warnings]');await phase('ready');
 assert.equal(await el('#wrMode').inputValue(),'Steering Support');
 assert.equal(await el('#warningLab').getAttribute('data-color'),'green');
 await tap('#wrBack');await tap('#axWarnings');await phase('ready');
 await el('#wrDelay').selectOption('10');await seek(9.99);await phase('monitor');
 await seek(10);await phase('request');await shot('hands');
 assert.equal(await el('#warningLab').getAttribute('data-color'),'amber');
 const intensity=()=>el('#wrLamp').evaluate(n=>n.style.getPropertyValue('--intensity'));
 const high=await intensity();await seek(10.75);assert.notEqual(await intensity(),high);
 await tap('#wrPulse');assert.equal(await intensity(),high);
 await tap('#wrPulse');
 await tap('#wrPlay');
 await p.waitForFunction(()=>window.warnProbe.tones>=4&&window.warnProbe.output>.001);
 await tap('#wrPlay');
 const audio=await p.evaluate(()=>window.warnProbe);
 assert.ok(audio.output<.20);
 console.log('Chime rendered and measured before the test mute',audio);
 await tap('#wrSound');
 await seek(20);await phase('escalated');
 await tap('#wrReturn');await phase('recovered');await tap('#wrPlay');
 assert.equal(await el('#wrHands').innerText(),'Hands on wheel');
 await seek(30);await phase('recovered');
 assert.equal(await el('#wrSpeed').innerText(),'36.0');
 await seek(5);await phase('monitor');
 await tap('[data-trigger=gaze]');await phase('ready');
 assert.equal(await el('#wrDelay').inputValue(),'5');
 assert.equal(await el('#wrDelay').isDisabled(),true);
 await tap('[data-event=direct]');await phase('direct');
 assert.equal(await el('#warningLab').getAttribute('data-color'),'red');
 await tap('#wrReturn');
 await p.waitForFunction(()=>document.querySelector('#wrEyes').textContent==='Road ahead');
 await phase('direct');
 await tap('#wrTake');await phase('takeover');await tap('#wrPlay');
 await seek(19);await phase('takeover');
 assert.match(await el('#wrAuthority').innerText(),/Driver/);
 assert.equal(await p.evaluate(()=>window.warnProbe.tones),audio.tones,'Sound while muted');
 await el('#wrMode').selectOption('Combined Support');
 await el('#wrProfile').selectOption('gb');
 await seek(18);await phase('direct');
 await seek(23);await phase('braking');
 assert.equal(await el('#wrHazard').isVisible(),true);
 await seek(25.5);assert.equal(await el('#wrSpeed').innerText(),'18.0');
 await seek(28);await phase('stopped');
 assert.equal(await el('#wrSpeed').innerText(),'0.0');
 await shot('stopped');
 await seek(12.99);await phase('escalated');assert.equal(await el('#wrHazard').isVisible(),false);
 await tap('[data-event=direct]');
 for(const [w,h] of [[1366,840],[1024,650],[768,1024],[390,844],[320,690],[844,390],[667,375],[568,320]])await assertLayout(w,h);
 await tap('#wrClose');
 assert.equal(await el('#time').inputValue(),'2.25');
 await p.setViewportSize({width:844,height:390});await tap('#full');await tap('#splitToggle');
 await tap('#alertButton');assert.ok(await el('#alertActive').isVisible());
 assert.ok(await el('#warningLab').isHidden());await tap('#alertClose');
 assert.ok(await el('#phoneCockpit').isVisible());
 await tap('#phonePerspective');assert.ok(await el('#phoneRoad').isVisible());
 await tap('#phonePerspective');assert.ok(await el('#phoneCockpit').isVisible());
 await tap('#focusExit');
 await p.setViewportSize({width:1280,height:760});
 await navigate('?lab=warnings&trigger=gaze&profile=un&time=4.8');
 await phase('monitor');
 await tap('#wrRate');await tap('#wrPlay');
 for(const stage of ['request','escalated','direct','braking','stopped'])await phase(stage);
 await p.waitForFunction(()=>document.querySelector('#wrScrub').valueAsNumber===24);
 assert.equal(await el('#wrHazard').isVisible(),true);
 assert.equal(await el('#wrSpeed').innerText(),'0.0');
 await tap('#wrRestart');
 assert.equal(await el('#wrHazard').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log(engine,'Warning simulation passed for both entry points, phone split, live audio, light, intervention, reset, all 8 layouts and a complete unanswered run.');
}finally{await browser.close()}
