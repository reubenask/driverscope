import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {webkit} from 'playwright';
import {studioBrowser} from './studio.mjs';

const engine=process.argv.includes('--webkit')?'webkit':'chromium';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/profile-player/';
mkdirSync(dir,{recursive:true});
const browser=engine==='webkit'?await webkit.launch():await studioBrowser();
const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true,deviceScaleFactor:1});
page.setDefaultTimeout(16000);
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
await page.addInitScript(()=>{
 if(!window.AudioNode)return;
 const connect=AudioNode.prototype.connect;
 AudioNode.prototype.connect=function(node,...args){
  return node===this.context.destination?node:connect.call(this,node,...args);
 };
});

// Independent expectations for the two policy examples and an edited run.
const rows={
 hands:['#alertFirst','#alertSecond','#alertThird','#alertBrake'],
 gaze:['#alertGazeFirst','#alertGazeSecond','#alertGazeThird','#alertGazeBrake']
};
const fields=[...rows.hands,...rows.gaze];
const schedules={
 un:{hands:[5,15,'',25],gaze:[5,8,13,18]},
 gb:{hands:[5,15,'',25],gaze:[5,8,13,23]},
 custom:{hands:[2,5,10,16],gaze:[3,6,11,17]}
};
const el=s=>page.locator(s);
const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).tap();await paint()};
const select=async(s,value)=>{await el(s).selectOption(String(value));await paint()};
const shot=name=>page.screenshot({path:dir+engine+'-'+name+'.png',scale:'css'});
const menu=async()=>{if(await el('#alertMenu').isHidden())await tap('#alertButton')};
const resize=async(width,height)=>{await page.setViewportSize({width,height});await paint()};
async function seek(t,phase){
 await el('#time').fill(String(t));await paint();
 assert.equal(+await el('#time').inputValue(),t);
 const banner=el('#orbitWarning');
 const actual=await banner.isVisible()?await banner.getAttribute('data-phase'):null;
 assert.equal(actual,phase??null,'Unexpected phase at '+t+' s');
}
async function profile(name,locked=false,expected=schedules[name]){
 const controls=await page.evaluate(ids=>ids.map(id=>{
  const c=document.querySelector(id);
  return {value:c.value,locked:c.disabled};
 }),['#alertProfile',...fields]);
 assert.deepEqual(controls[0],{value:name,locked});
 assert.deepEqual(controls.slice(1),[...expected.hands,...expected.gaze].map(v=>({
  value:String(v),locked:locked||name!=='custom'
 })),name+' timing or lock state');
}
async function reachable(ids){
 const blocked=await page.evaluate(ids=>ids.filter(id=>{
  const node=document.querySelector(id),r=node?.getBoundingClientRect();
  return !r||r.width<12||r.height<12||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
   !node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 }),ids);
 assert.deepEqual(blocked,[],'Unreachable controls at '+page.viewportSize().width+' px');
}
try{
 await page.goto(new URL('?mode=Combined%20Support',root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 await menu();
 await profile('custom',false,{hands:[3,5,10,15],gaze:[3,5,10,15]});
 await reachable(['#alertProfile',...fields,'#alertHands','#alertGaze']);
 await select('#alertBrake',60);
 assert.match(await el('#alertTiming').textContent(),/32 s.*Continuous drive/);
 await select('#alertFirst',2);await select('#alertBrake',16);
 assert.doesNotMatch(await el('#alertTiming').textContent(),/Continuous drive/);
 await select('#alertGazeSecond',6);await select('#alertGazeThird',11);await select('#alertGazeBrake',17);
 await profile('custom');await shot('desktop-custom');

 // Time-travel through actual profile edits. Both user-defined schedules
 // should still be there after switching to a fixed example and back.
 for(const [t,name] of [[.1,'un'],[.2,'gb'],[.3,'custom']]){
  await seek(t);await select('#alertProfile',name);await profile(name);
 }
 for(const [t,name] of [[.15,'un'],[.25,'gb'],[.3,'custom']]){
  await seek(t);await profile(name);
 }
 await seek(.5);await tap('#alertLeft');await seek(28);
 assert.equal(await el('#left').textContent(),'Off wheel');
 assert.equal(await el('#right').textContent(),'On wheel');

 // Each edit at 0.4 s replaces the prior branch. All six lapses begin
 // paused at exactly 1 s so no hand or head transition shifts the timer.
 for(const trigger of ['hands','gaze'])for(const name of ['un','gb','custom']){
  await seek(.4);await menu();await select('#alertProfile',name);await profile(name);
  await seek(1);await tap(trigger==='hands'?'#alertHands':'#alertGaze');
  await menu();await profile(name,true);
  await reachable(['#alertRespond','#alertPrompt','#alertStage','#alertProfile']);
  if(trigger==='gaze'&&name==='un')await shot('desktop-un-locked');
  await tap('#alertClose');
  const [first,urgent,takeover,brake]=schedules[name][trigger];
  await seek(1+first,'request');await seek(1+urgent,'escalated');
  if(takeover!=='')await seek(1+takeover,'direct');
  await seek(1+brake-.01,takeover===''?'escalated':'direct');
  await seek(1+brake,'braking');await seek(1+brake+5,'stopped');
  assert.equal(+await el('#velocity').textContent(),0);
  console.log(engine,name,trigger,'braking after',brake,'s, stopped after',brake+5,'s');
 }

 await seek(.3);await resize(320,690);await menu();await profile('custom');
 await reachable(['#alertProfile',...fields,'#alertHands','#alertGaze']);
 await shot('narrow-custom');
 await resize(390,844);await menu();await profile('custom');
 await reachable(['#alertProfile',...fields,'#alertHands','#alertGaze']);
 await select('#alertProfile','gb');await profile('gb');await shot('portrait-gb');
 await tap('#alertClose');await resize(568,320);await tap('#full');
 await el('body.phone-focus').waitFor({state:'attached'});
 await menu();await reachable(['#alertProfile']);await profile('gb');
 await select('#alertProfile','custom');await profile('custom');await shot('landscape-custom');
 // On short screens, a panel may scroll internally. Its final input and
 // lapse triggers must still be operable while the viewer stays full screen.
 for(const id of ['#alertGazeBrake','#alertGaze']){
  await el(id).scrollIntoViewIfNeeded();await reachable([id]);
 }
 await tap('#alertGaze');await tap('#play');
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber>.5);
 await tap('#play');await reachable(['#alertButton','#alertRespond','#play']);
 await menu();await reachable(['#alertRespond','#alertPrompt','#alertStage','#alertProfile']);
 await shot('landscape-live');
 await tap('#alertRespond');await tap('#alertClose');
 await tap('#focusExit');await el('body.phone-focus').waitFor({state:'detached'});
 // The review link should expose the actual picker. A parked edit is
 // setup for the next drive, not a change lost on pressing Play.
 await resize(390,844);
 await page.goto(new URL('?mode=Combined%20Support&warningProfile=un&warnings=open',root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});await paint();
 await reachable(['#alertProfile','#alertGaze']);await profile('un');
 await tap('#alertClose');await seek(38);await menu();await select('#alertProfile','gb');
 await tap('#alertClose');await tap('#play');
 await page.waitForFunction(()=>document.getElementById('time').valueAsNumber<5);
 await tap('#play');await menu();await profile('gb');
 await tap('#alertGaze');await seek(15,'direct');await menu();
 await profile('gb',true);await reachable(['#alertRespond','#alertPrompt','#alertStage','#alertProfile']);
 await shot('portrait-takeover');
 await tap('#alertRespond');await tap('#alertClose');await seek(28);
 assert.ok(+await el('#velocity').textContent()>0,'Taking over from the menu failed to prevent braking');
 assert.deepEqual(errors,[]);
 console.log(engine,'Warning profiles, recovery of custom values, rewind, one hand, six stop sequences and touch controls passed.');
}catch(error){
 await shot('failure').catch(()=>{});console.error(errors);throw error;
}finally{await browser.close()}
