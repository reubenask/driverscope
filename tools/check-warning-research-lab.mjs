import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir=fileURLToPath(new URL('./.checks/warnings/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const p=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true,deviceScaleFactor:1});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
p.setDefaultTimeout(20000);
const el=s=>p.locator(s);
const shot=n=>p.screenshot({path:dir+engine+'-'+n+'.png',scale:'css'});
const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const seek=async t=>{await el('#wrScrub').fill(String(t));await paint()};
async function csv(button){
 const file=p.waitForEvent('download');await tap(button);
 return readFileSync(await (await file).path(),'utf8').trim().split('\r\n');
}
async function inspect(study){
 for(const [width,height] of [[1366,840],[844,390],[390,844],[320,690]]){
  await p.setViewportSize({width,height});await paint();await shot(study+'-'+width);
  const clipped=await p.evaluate(()=>{
   const errors=[];
   for(const node of document.querySelectorAll('#labBody,#wrResearch button,#wrRows,.wrOutcome,.wrSheet,#wrCueDisplay,.wrHead button')){
    const r=node.getBoundingClientRect();
    if(r.width&&(r.left< -2||r.right>innerWidth+2||node.scrollWidth>node.clientWidth+2))
     errors.push([node.id||node.textContent,r.width,node.scrollWidth]);
   }
   return errors;
  });
  assert.deepEqual(clipped,[],study+' '+width);
 }
 await p.setViewportSize({width:1366,height:840});await paint();
}
// Test the chime condition without sending audio to the computer speakers.
await p.addInitScript(()=>{
 window.cueSounds=0;
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(node,...args){
  if(node===this.context.destination&&this instanceof GainNode){
   const silent=this.context.createGain();
   silent.gain.value=0;connect.call(silent,node);window.cueSounds++;
   return connect.call(this,silent);
  }
  return connect.call(this,node,...args);
 };
});
try{
 await p.goto(new URL('?lab=warnings&trigger=hands&time=30',root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});await paint();
 const pixels=state=>p.evaluate(state=>new Promise((resolve,reject)=>{
  const panel=document.querySelector('#warningLab');
  const stop=performance.now()+8000;
  function detect(){
   if(performance.now()>stop)return reject(Error('Hazards never reached '+state));
   if(panel.dataset.hazards!==state)return requestAnimationFrame(detect);
   const c=document.querySelector('#wrScene canvas:not(.enOverlay)');
   const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let orange=0,painted=0;
   for(let i=0;i<d.length;i+=4){
    if(d[i]>228&&d[i+1]>115&&d[i+2]<110)orange++;
    if(d[i+3])painted++;
   }
   if(!painted)return requestAnimationFrame(detect);
   resolve(orange);
  }
  detect();
 }),state);
 const lit=await pixels('on');
 await shot('steady-wheel');
 assert.equal(await el('#wrPulse').getAttribute('aria-pressed'),'false');
 await tap('#wrPulse');
 const off=await pixels('off'),on=await pixels('on');
 console.log('Amber pixel counts at standstill, reduced, dim, lit',lit,off,on);
 assert.ok(lit>off+10&&on>off+10);
 await seek(25);await pixels('on');await pixels('off');
 await seek(24);assert.equal(await el('#warningLab').getAttribute('data-hazards'),null);
 await tap('#wrSound');
 await tap('#wrStudy');
 await inspect('comparison');
 const exported=await csv('#wrExportCompare');
 assert.equal(exported.length,5);assert.match(exported[4],/,225,0,stopped$/);
 await tap('[data-trigger=gaze]');
 await el('#wrProfile').selectOption('gb');
 assert.match(await el('#wrRows').innerText(),/Driver steering/);
 for(const [index,phase] of ['recovered','recovered','takeover','stopped'].entries()){
  await tap(`[data-replay="${index}"]`);await seek(28);
  assert.equal(await el('#warningLab').getAttribute('data-phase'),phase);
  await tap('#wrStudy');
 }
 await tap('#wrParticipant');
 await inspect('cue');
 await tap('#wrVisual');assert.equal(await el('#wrStart').isDisabled(),true);
 await tap('#wrHaptic');await tap('#wrStart');await tap('#wrTap');
 assert.equal(await el('#wrResult').innerText(),'Early tap');
 await tap('#wrStart');await el('#wrIllustration.haptic').waitFor();
 assert.equal(await el('#wrIllustration.light').isVisible(),false);
 await shot('haptic');await tap('#wrTap');
 assert.match(await el('#wrResult').innerText(),/ ms$/);
 await tap('#wrHaptic');await tap('#wrAudio');await tap('#wrStart');
 await p.waitForFunction(()=>window.cueSounds>0);
 assert.equal(await el('#wrIllustration').getAttribute('class'),'');
 await tap('#wrTap');assert.match(await el('#wrResult').innerText(),/ ms$/);
 await tap('#wrAudio');await tap('#wrVisual');await tap('#wrStart');
 await el('#wrIllustration.light').waitFor();await shot('visual');
 await p.waitForFunction(()=>document.querySelector('#wrResult').innerText==='No response');
 await tap('#wrStart');await tap('#wrStart');
 assert.equal(await el('#wrResult').innerText(),'Interrupted');
 const records=await csv('#wrExportTaps');
 assert.equal(records.length,6);
 assert.deepEqual(records.slice(1).map(r=>r.split(',')[records[0].split(',').indexOf('status')]),['early','responded','responded','missed','interrupted']);
 await shot('cue-log');
 await tap('#wrStudy');await tap('#wrRestart');
 assert.equal(await el('#warningLab').getAttribute('data-phase'),'ready');
 assert.deepEqual(errors,[]);
 console.log(engine,'Warning studies passed. Verified 3D wheel pixels, blink, reduced motion, four matched replays, independent cue trials, two CSVs and four viewports.');
}finally{await browser.close()}
