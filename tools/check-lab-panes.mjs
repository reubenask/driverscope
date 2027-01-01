import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {studioBrowser} from './studio.mjs';
import {bodyOnly} from '../wet-replay-fixtures.js';
import {writeJSON} from '../wet-io.js';

// Use the real file picker with a synthetic source carrying both landmarks
// and a logged scalar. Nothing has to be added to the shipped examples.
const fixture=bodyOnly(),body=fixture.sources[0];
body.channels.push({column:body.headers.length,key:'head_yaw',unit:'deg',type:'scalar',validityIndex:null});
body.headers.push('Yaw');
body.rows.forEach((row,i)=>row.push(i/20));
const data=writeJSON(fixture);
const root=process.env.PREVIEW_URL||new URL('../index.html',import.meta.url);
const out='tools/.checks/lab-panes/';
mkdirSync(out,{recursive:true});
const browser=await studioBrowser();
async function exercise(phone){
 const viewport=phone?{width:390,height:844}:{width:1366,height:890};
 const page=await browser.newPage({viewport,hasTouch:phone,isMobile:phone,deviceScaleFactor:1,reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(15000);
 const el=s=>page.locator(s);
 const snap=name=>page.screenshot({path:out+viewport.width+'-'+name+'.png',scale:'css'});
 const go=path=>page.goto(new URL(path,root).href,{timeout:90000});
 const refresh=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
 const click=async s=>{if(phone)await el(s).tap();else await el(s).click();await refresh()};
 const visible=async(...selectors)=>{for(const s of selectors)assert.ok(await el(s).isVisible(),s+' is hidden')};
 const hidden=async s=>assert.ok(await el(s).isHidden(),s+' is visible');
 const sideBySide=async(a,b,stack=phone)=>{
  const [l,r]=await Promise.all([a,b].map(s=>el(s).boundingBox()));
  assert.ok(l&&r&&[l,r].every(item=>item.width>120&&item.height>70&&item.x>=-1&&item.x+item.width<=viewport.width+1));
  assert.ok(stack?l.y+l.height<=r.y+1:l.x+l.width<=r.x+1,a+' and '+b+' layout');
 };
 const download=async selector=>{
  const [file]=await Promise.all([page.waitForEvent('download'),click(selector)]);
  return readFileSync(await file.path(),'utf8');
 };
 try{
  await go('workbench.html');
  await el('#files').setInputFiles({name:'generated.json',mimeType:'application/json',buffer:Buffer.from(data)});
  await el('.wr-room[data-pane-count="2"]').waitFor();
  const time=()=>el('[data-time]').inputValue();
  await el('[data-time]').fill('2');await el('[data-time]').press('Enter');await refresh();
  await sideBySide('.wrc-stage','.wrc-maps');
  await click('.wrc-orbit button[aria-label="Zoom in"]');
  const canvas=()=>el('.wrc-stage canvas').evaluate(c=>c.toDataURL());
  const before=await canvas();
  await click('[data-pane-focus=maps]');
  await visible('.wrc-maps','.wr-tracks','[data-seek]');await hidden('.wrc-stage');
  await click('[data-graphs]');await hidden('.wr-tracks');await visible('[data-seek]');
  await click('[data-graphs]');await click('.wr-view-picker [data-pane-restore]');
  assert.equal(await time(),'2');assert.ok(await canvas()===before,'Zoomed 3D pose changed after restore');
  await snap('review');
  await click('[data-play]');await click('[data-pane-hide=maps]');
  await page.waitForFunction(()=>+document.querySelector('[data-time]').value>2.1);
  await click('[data-play]');await hidden('.wrc-maps');
  await click('[data-pane-toggle=maps]');
  assert.ok(Math.abs(parseFloat(await el('[data-signal=head_yaw] b').innerText())-Number(await time()))<.16);
  await el('.wrc-tools select').selectOption('1');await hidden('.wrc-stage');await hidden('.wr-view-picker .vp-bar');
  await el('.wrc-tools select').selectOption('0');await visible('.wr-view-picker .vp-bar');
  assert.deepEqual(JSON.parse(await download('#saveStudy')),JSON.parse(data));
  await go('?experiment=visibility&study=gaze&time=5.45');
  await el('body[data-ready=yes] #gzObserver').waitFor({timeout:90000});
  await sideBySide('#gzDriver','#gzObserver',false);
  const gazeTime=()=>el('#gzStage').getAttribute('data-time');
  const start=await gazeTime();
  const totals=await el('#gzTotals').innerText();
  const csv=await download('#exExport');
  const focus='#gzStage [data-pane-focus=driver]';
  await el(focus).press('Enter');await refresh();
  await hidden('#gzObserver');await visible('#gzDriver','#gzMetrics','#gzTotals','#gzScrub');
  await snap('gaze-focus');
  await click('#gzViews');await click('#gzAnalytics');
  await hidden('#gzMetrics');await hidden('#gzTotals');await visible('#gzScrub');
  await click('#gzPaneBar [data-pane-restore]');await sideBySide('#gzDriver','#gzObserver');
  await click('#gzAnalytics');
  await page.keyboard.press('Escape');await hidden('#gzViewMenu');
  await visible('#gzObserver','#gzDriver','#gzTotals');
  assert.equal(await gazeTime(),start);
  assert.equal(await el('#gzTotals').innerText(),totals);
  assert.equal(await download('#exExport'),csv);
  await click('#gzPlay');await click('#gzStage [data-pane-hide=driver]');
  await page.waitForFunction(t=>+document.querySelector('#gzStage').dataset.time>+t+.05,start);
  await click('#gzPlay');await hidden('#gzDriver');await visible('#gzObserver');
  const paused=await gazeTime();
  await page.setViewportSize({width:844,height:390});await refresh();
  await visible('#gzObserver','#gzScrub');await hidden('#gzDriver');
  await page.setViewportSize(viewport);await click('#gzStage [data-pane-focus=observer]');
  await sideBySide('#gzDriver','#gzObserver',false);assert.equal(await gazeTime(),paused);
  await snap('gaze-pair');
  if(phone){
   for(const [width,height] of [[320,568],[568,320],[844,390]]){
    await page.setViewportSize({width,height});await refresh();
    for(const pane of await el('#gzStage .vp-item').all()){
     const a=await pane.locator('.gzBadge').boundingBox(),b=await pane.locator('.vp-actions').boundingBox();
     assert.ok(a.x+a.width<=b.x||a.y>=b.y+b.height,'Label overlaps controls at '+width);
    }
   }
   await page.setViewportSize(viewport);await refresh();
  }
  await go('?lab=environment&drive=continuous&minutes=10&event=Rain&after=300&elapsed=298&view=full-lower');
  await el('body[data-ready=yes] #envWhole').waitFor({timeout:90000});
  await sideBySide('#envWhole','#envLower');
  const env=s=>'#envObserver [data-pane-'+s+']';
  await click(env('focus=lower'));await hidden('#envWhole');await visible('#envLower','#envScrub');
  assert.equal(await el('#envView').inputValue(),'lower');
  await click(env('focus=lower'));await sideBySide('#envWhole','#envLower');
  await el('#envView').selectOption('full-upper');await refresh();
  await sideBySide('#envWhole','#envUpper');await hidden('#envLower');
  assert.equal(await el('#envScrub').inputValue(),'298');
  await el('#envObserver').evaluate(node=>node.scrollIntoView({block:'center'}));await refresh();await snap('environment');
  await click('#envPlay');await click(env('hide=whole'));
  await page.waitForFunction(()=>+document.querySelector('#envScrub').value>298);
  await click('#envPlay');await hidden('#envWhole');await visible('#envUpper');
  assert.equal(await el('#envView').inputValue(),'upper');
  assert.deepEqual(errors,[]);
  console.log('PASS',viewport.width,'Workbench import, zoom, controls and unchanged export. Gaze focus, metrics, time, export and resize. Environment pairings and playback.');
 }catch(error){await snap('failure').catch(()=>{});console.error(errors);throw error}
 finally{await page.close()}
}
try{await exercise(false);await exercise(true)}finally{await browser.close()}
