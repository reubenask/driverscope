import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/home-navigation/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const main=['#brandHome','#toolsButton','#full','#viewButton','#weatherButton','#supportButton','#alertButton',
 '#gripButton','#expandDriver','#foldParts','#showSignals','.legend #layerButton','#play','#foldChapters'];
const tools=['openLabs','experimental','coverageToggle','openTwin','toolsReview','present','vehicle','help'];

async function check(width,height,mobile){
 const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
  reducedMotion:'reduce',deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(9000);
 const el=s=>page.locator(s);
 const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 const activate=async s=>{if(mobile)await el(s).tap();else await el(s).click();await paint()};
 const shot=s=>page.screenshot({path:dir+width+'-'+s+'.png',scale:'css'});
 const open=async s=>(await el(s).getAttribute('aria-expanded'))==='true';
 const clock=()=>el('#time').evaluate(input=>input.valueAsNumber);
 // Visibility alone doesn't catch clipped or overlaid controls.
 async function reachable(selectors){
  const blocked=await page.evaluate(list=>list.filter(s=>{
   const e=document.querySelector(s),r=e?.getBoundingClientRect();
   return !r||r.width<14||r.height<14||r.top< -1||r.left< -1||r.bottom>innerHeight+1||r.right>innerWidth+1||
    !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),selectors);
  assert.deepEqual(blocked,[],width+'px hidden or covered controls: '+blocked.join(', '));
 }
 try{
  await page.goto(root,{timeout:90000});
  await el('body[data-ready=yes]').waitFor({timeout:90000});
  await paint();await shot('home');
  await reachable(main);
  for(const s of ['#signals','#chapters','#toolsMenu','#layerMenu','#viewMenu','#spin','#alertMenu'])assert.ok(await el(s).isHidden(),s+' open by default');
  await activate('#viewButton');
  const viewHead=['#viewMenu #spin','#viewClose','#viewCamerasToggle','#viewPartsToggle'];
  const group=async id=>{
   assert.ok(await open('#viewButton'));
   for(const name of ['viewCameras','viewParts']){
    assert.equal(await open('#'+name+'Toggle'),id===name);
    assert.equal(await el('#'+name).isVisible(),id===name);
   }
  };
  await group(null);await reachable(viewHead);
  await activate('#spin');await group(null);await shot('view');
  assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
  await activate('#spin');
  assert.equal(await el('#spin').getAttribute('aria-pressed'),'false');
  await activate('#viewCamerasToggle');await group('viewCameras');
  await activate('#viewCameras [data-view=side]');
  await activate('#viewCameras [data-view=top]');
  assert.equal(await el('body').getAttribute('data-view'),'top');
  await group('viewCameras');await shot('angles');
  await activate('#viewPartsToggle');await group('viewParts');
  await activate('#play');
  const start=await clock();
  for(const id of ['face','arms','legs','hands','eyes','pedals','torso','orbit']){
   await activate('#viewParts [data-view='+id+']');
   await group('viewParts');
   assert.equal(await el('body').getAttribute('data-view'),id);
   assert.equal(await el('#viewParts [aria-pressed=true]').getAttribute('data-view'),id);
   assert.equal(await el('#play').getAttribute('aria-label'),'Pause');
   if(['face','legs','orbit'].includes(id))await shot('selection-'+id);
  }
  assert.ok(await clock()>start,'Switching views stalled playback');
  await activate('#play');
  const frozen=await clock();
  await activate('#spin');await activate('#viewParts [data-view=torso]');
  assert.equal(await el('#spin').getAttribute('aria-pressed'),'true');
  await activate('#spin');await group('viewParts');
  await activate('#viewPartsToggle');await group(null);
  await activate('#viewClose');assert.ok(await el('#viewMenu').isHidden());
  await activate('#viewButton');await group(null);
  await activate('#viewCamerasToggle');await activate('#viewCameras [data-view=orbit]');
  assert.equal(await clock(),frozen);
  await activate('#viewButton');assert.ok(await el('#viewMenu').isHidden());
  await el('#time').fill('0');await paint();
  const inspect=await el('#foldParts').boundingBox(),signals=await el('#showSignals').boundingBox();
  assert.ok(inspect.x<width/2&&signals.x>width/2,'Inspect and signals should flank the model');
  if(!mobile)assert.ok(await open('#foldParts'),'Desktop Inspect collapsed by default');

  await el('#toolsButton').press('Enter');
  await el('#toolsMenu').waitFor();
  assert.ok(await open('#toolsButton'));
  await reachable(tools.map(id=>'#toolsMenu #'+id));
  await shot('tools');
  await page.keyboard.press('Escape');
  assert.ok(await el('#toolsMenu').isHidden()&&!await open('#toolsButton'));
  await activate('#toolsButton');await activate('#help');
  assert.ok(await el('#guide').isVisible()&&await el('#toolsMenu').isHidden(),'Help did not replace Tools');
  await activate('#guide #close');

  await activate('#showSignals');
  assert.ok(await el('#signals').isVisible());
  await reachable(['#foldSignals','#play']);
  await shot('signals');
  await activate('#foldSignals');
  assert.ok(await el('#signals').isHidden());

  for(const mode of ['Steering Support','Combined Support','Pedal Support','Manual']){
   await activate('#supportButton');await activate('#supportMenu [data-support="'+mode+'"]');
   const auto=mode==='Steering Support'||mode==='Combined Support';
   await reachable(main.filter(s=>!auto||s!=='#gripButton'));
   assert.equal(await el('#gripButton').isHidden(),auto,'Wrong grip visibility in '+mode);
   assert.equal(await el('#supportMenu [aria-pressed=true]').getAttribute('data-support'),mode);
   const drive=await el('#supportButton').boundingBox(),alert=await el('#alertButton').boundingBox();
   const gap=alert.x-(drive.x+drive.width);
   assert.ok(Math.abs(drive.y-alert.y)<2&&gap>=-1&&gap<24,'Warnings should sit beside the mode picker in '+mode);
   assert.ok(await el('#supportLabel').isVisible());
   assert.equal((await el('#supportButton').innerText()).replace(/\s+/g,' ').trim(),mode);
   assert.ok(await el('#supportLabel').evaluate(b=>b.scrollWidth<=b.clientWidth+1&&b.scrollHeight<=b.parentElement.clientHeight));
   if(mode==='Combined Support')await shot('support');
  }

  await activate('#layerButton');
  await el('#layerMenu').waitFor();await shot('layers');
  await activate('#tracking');
  assert.equal(await el('#tracking').isChecked(),false);
  await page.keyboard.press('Escape');
  await reachable(['.legend #layerButton']);
  await activate('#layerButton');await activate('#tracking');
  assert.equal(await el('#tracking').isChecked(),true);
  await page.keyboard.press('Escape');

  await activate('#foldChapters');
  assert.ok(await el('#chapters').isVisible());
  await activate('#foldChapters');
  assert.ok(await el('#chapters').isHidden());
  const unfolded=await open('#foldParts');
  if(!unfolded)await activate('#foldParts');
  await activate('#partList [data-part=face]');
  assert.equal(await el('body').getAttribute('data-view'),'face');
  assert.ok(await open('#foldParts'),'Inspect closed after a single selection');
  await activate('#partList [data-part=orbit]');
  if(await open('#foldParts')!==unfolded)await activate('#foldParts');

  // An outside press should both dismiss Tools and start playback.
  await activate('#toolsButton');await activate('#play');
  assert.ok(await el('#toolsMenu').isHidden());
  await activate('#expandDriver');
  assert.equal(await el('#expandDriver').getAttribute('aria-pressed'),'true');
  await shot('expanded');
  const t=await clock();
  await activate('#expandDriver');
  assert.equal(await el('#expandDriver').getAttribute('aria-pressed'),'false');
  assert.ok(await el('#signals').isHidden(),'Restore opened previously folded signals');
  assert.equal(await el('#play').getAttribute('aria-label'),'Pause','Expansion interrupted playback');
  await page.waitForFunction(t=>document.getElementById('time').valueAsNumber>t+.05,t);
  await activate('#play');
  await reachable(main);
  assert.deepEqual(errors,[]);
  console.log(width+'×'+height,'Tools, Inspect, signals, layers, timeline and live expansion passed');
 }catch(error){
  await shot('failure').catch(()=>{});throw error;
 }finally{await page.close()}
}
try{
 await check(1280,720,false);
 await check(390,844,true);
 await check(844,390,true);
}finally{await browser.close()}
