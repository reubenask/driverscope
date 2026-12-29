import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const live=process.argv.includes('--live');
const url=live?'https://reubenask.github.io/driverscope/':new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/coverage/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const errors=[];
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
page.on('pageerror',e=>errors.push(e.message));
const el=selector=>page.locator(selector);
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const shot=name=>page.screenshot({path:dir+(live?'live-':'')+name+'.png',scale:'css'});
const time=async()=>Number(await el('#time').inputValue());
const settings=()=>page.evaluate(()=>['sensorX','sensorY','sensorZ','sensorFov'].map(id=>document.getElementById(id).valueAsNumber));
const points=['leftEye','rightEye','leftHand','rightHand','leftFoot','rightFoot'];
async function statuses(){
 const result=await el('#coverage [data-landmark]').evaluateAll(nodes=>Object.fromEntries(nodes.map(b=>[b.dataset.landmark,b.dataset.status])));
 for(const key of points)assert.ok(['visible','blocked','outside'].includes(result[key]),key+' status: '+result[key]);
 return result;
}
async function mount(id,touch=false){
 const button=el('#coverage button[data-mount="'+id+'"]');
 if(touch)await button.tap();else await button.click();
 await paint();
 return statuses();
}
async function active(on){
 await el('#coverage').waitFor({state:on?'visible':'hidden'});
 assert.equal(await el('#coverageToggle').getAttribute('aria-pressed'),String(on));
 if(on)await el('#sensorMarks').waitFor({state:'visible'});
 await paint();
}

// Sample the shared WebGL surface underneath the overlays. Moving a marker or
// changing a label alone must not count as a changed camera image.
async function pixels(selector='#sensorMarks'){
 return el(selector).evaluate(region=>{
  const source=document.getElementById('webgl'),base=source.getBoundingClientRect(),r=region.getBoundingClientRect();
  const sx=source.width/base.width,sy=source.height/base.height;
  const tiny=document.createElement('canvas');
  tiny.width=96;tiny.height=64;
  const ctx=tiny.getContext('2d');
  ctx.drawImage(source,(r.left-base.left)*sx,(r.top-base.top)*sy,r.width*sx,r.height*sy,0,0,96,64);
  return Array.from(ctx.getImageData(0,0,96,64).data);
 });
}
const difference=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
async function drag(x,y,dx,dy){
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up();
 await paint();
}
async function checkLayout(width,height){
 await page.setViewportSize({width,height});
 await paint();
 const size=width+'x'+height;
 await shot(size);
 const issues=await page.evaluate(()=>{
  const issues=[];
  const rect=s=>document.querySelector(s).getBoundingClientRect();
  const mark=rect('.wordmark'),controls=rect('.header-right'),header=document.querySelector('header');
  if(mark.right>controls.left+2||controls.right>innerWidth+2||header.scrollWidth>header.clientWidth+2)issues.push('header overflow');
  for(const s of ['#toolsButton','#coverage','#viewer','#sensorMarks','#time']){
   const r=rect(s);
   if(r.width<8||r.height<8||r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2)issues.push(s+' '+JSON.stringify(r));
  }
  const feed=rect('#sensorMarks'),panel=rect('#coverage');
  if(feed.width<80||feed.height<44||feed.left<panel.left-2||feed.right>panel.right+2||feed.top<panel.top-2||feed.bottom>panel.bottom+2)issues.push('feed clipped or too small');
  for(const selector of ['.parts','.orbit-tools','#coverageTools','#toolbar','#coverage']){
   const box=rect(selector);
   for(const other of ['.parts','.orbit-tools','#coverageTools','#toolbar','#coverage']){
    if(other<=selector)continue;
    const b=rect(other);
    if(Math.min(box.right,b.right)>Math.max(box.left,b.left)+1&&Math.min(box.bottom,b.bottom)>Math.max(box.top,b.top)+1)
     issues.push(selector+' overlaps '+other);
   }
  }
  for(const s of ['[data-landmark=rightFoot]','[data-aim=feet]','#sensorNote']){
   const r=rect(s);if(r.height>0&&r.bottom>panel.bottom+1)issues.push(s+' clipped by '+Math.round(r.bottom-panel.bottom));
  }
  return issues;
 });
 assert.deepEqual(issues,[],size);
 await statuses();
 const image=await pixels();
 assert.ok(image.filter((v,i)=>i%4===3&&v>64).length>80,size+' has a blank feed');
}

try{
 const response=await page.goto(url,{timeout:90000});
 if(live)assert.ok(response.ok(),'Pages HTTP '+response.status());
 await el('body[data-ready=yes]').waitFor({timeout:90000});
 await active(false);
 await el('#time').fill('5.45');
 await el('#toolsButton').click();
 await el('#group-observe').click();
 await el('#coverageToggle').click();
 await active(true);
 assert.equal(await time(),5.45);
 await el('#time').fill('0');
 const dash=await mount('dashboard');
 assert.equal(dash.leftEye,'visible');assert.equal(dash.rightEye,'visible');
 assert.equal(dash.leftFoot,'outside');assert.equal(dash.rightFoot,'outside');
 const defaults=await settings(),front=await pixels();
 await shot('dashboard');
 for(const id of ['mirror','pillar','footwell']){
  const status=await mount(id);
  assert.notDeepEqual(await settings(),defaults,id+' did not change the mounting position');
  assert.ok(difference(front,await pixels())>1,id+' did not change the view');
  if(id==='footwell')assert.ok([status.leftFoot,status.rightFoot].includes('visible'),'No visible foot in footwell');
  await shot(id);
  if(id==='pillar'){
   const right=el('[data-landmark=rightHand]');
   await right.click();await paint();
   assert.equal(await el('#sensorNote').innerText(),'Right palm · Blocked by steering wheel');
   await shot('selected');
   await el('#time').fill('13.6');await paint();
   assert.equal((await statuses()).rightEye,'blocked');
   await el('[data-landmark=rightEye]').click();await paint();await shot('glance');
   await el('#time').fill('0');await paint();
   for(const id of ['#coneToggle','#pointsToggle']){
    await el(id).click();assert.equal(await el(id).getAttribute('aria-pressed'),'false');
   }
   await page.keyboard.press('t');await paint();
   assert.equal(await el('#pointsToggle').getAttribute('aria-pressed'),'true');
   assert.equal(await el('#coneToggle').getAttribute('aria-pressed'),'true');
  }
 }
 // Reset restores the selected mount. Return to Dash before testing edits.
 await mount('dashboard');
 assert.deepEqual(await settings(),defaults);
 for(const [selector,range] of [['#sensorX',[-55,55]],['#sensorY'],['#sensorZ'],['#sensorFov',[25,105]]]){
  const slider=el(selector),before=await pixels();
  const [min,max,current]=await slider.evaluate(s=>[+s.min,+s.max,s.valueAsNumber]);
  if(range)assert.deepEqual([min,max],range);
  await slider.fill(String(current<(min+max)/2?max:min));await paint();
  assert.ok(difference(before,await pixels())>.5,selector+' did not affect the paused feed');
  assert.equal(await time(),0);
  await el('#resetSensor').click();await paint();
  assert.deepEqual(await settings(),defaults,selector+' was not reset');
 }
 await el('#cameraPin').waitFor({state:'visible'});
 const pin=await el('#cameraPin').boundingBox();
 await drag(pin.x+pin.width/2,pin.y+pin.height/2,48,-32);
 assert.notDeepEqual((await settings()).slice(0,3),defaults.slice(0,3),'Dragging camera did not move it');
 assert.ok(difference(front,await pixels())>.5,'Dragging camera did not change the feed');
 await shot('repositioned');
 await el('#resetSensor').click();await paint();

 const driver=await pixels('#viewer'),sensor=await pixels();
 const viewer=await el('#viewer').boundingBox();
 await drag(viewer.x+viewer.width*.42,viewer.y+viewer.height*.56,115,22);
 assert.ok(difference(driver,await pixels('#viewer'))>1,'Orbit did not move the driver view');
 assert.deepEqual(await settings(),defaults,'Orbit changed camera placement');
 assert.ok(difference(sensor,await pixels())<1,'Orbit moved the independent camera view');
 assert.equal(await time(),0);
 await shot('orbit');
 await el('#time').fill('5.45');await paint();
 assert.ok(difference(sensor,await pixels())>.5,'Camera did not follow the timeline');
 await el('#play').click();
 await page.waitForFunction(()=>Number(document.getElementById('time').value)>5.7);
 await el('#play').click();await paint();
 const paused=await time();
 await el('#closeCoverage').click();await active(false);
 assert.equal(await time(),paused);
 await el('#toolsButton').click();
 await el('#group-observe').click();
 await el('#coverageToggle').click();await active(true);
 assert.equal(await time(),paused);
 await el('#home').click();
 await el('#time').fill('0');await mount('dashboard');
 for(const [width,height] of [[1440,900],[1280,720],[1024,768],[768,1024],[960,602],[844,390],[667,375],[320,568],[320,690],[360,780],[390,844],[3840,2160],[1920,1080]]){
  await checkLayout(width,height);
  if(await el('#tuneSensor').isVisible()){
   await el('#tuneSensor').tap();await paint();
   await el('[data-aim=wheel]').tap();await paint();
   assert.equal(await el('[data-aim=wheel]').getAttribute('aria-pressed'),'true');
   await shot('tuning-'+width);
   assert.equal(await el('#coverage').evaluate(p=>p.scrollHeight>p.clientHeight+1),false,'Adjustment panel overflow at '+width);
   await el('#resetSensor').tap();await el('#tuneSensor').tap();await paint();
   assert.equal(await el('[data-aim=face]').getAttribute('aria-pressed'),'true');
  }
  if(width===390){
   await el('#time').fill('33.4');
   const feet=await mount('footwell',true);
   assert.ok([feet.leftFoot,feet.rightFoot].includes('visible'));
   await shot('mobile-braking');
   await el('#toolsButton').tap();
   await el('#group-observe').tap();
   await el('#coverageToggle').tap();await active(false);
   assert.equal(await time(),33.4);
   await el('#toolsButton').tap();
   await el('#group-observe').tap();
   await el('#coverageToggle').tap();await active(true);
   await el('#time').fill('0');await mount('dashboard',true);
  }
 }
 await mount('pillar');
 await el('[data-landmark=rightHand]').click();await paint();
 await el('#toolsButton').click();
 await el('#present').click();await paint();
 const saving=page.waitForEvent('download',{timeout:60000});
 await el('#snapshot').click();
 const file=dir+(live?'live-export':'export')+'.png';
 await (await saving).saveAs(file);
 const png=readFileSync(file);
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[3840,2160]);
 if(!live&&process.argv.includes('--still'))copyFileSync(file,new URL('../DriverScope 4K coverage.png',import.meta.url));
 await el('#leaveShow').click();await paint();
 await el('#toolsButton').click();
 await el('#group-observe').click();
 await el('#coverageToggle').click();await active(false);
 await page.setViewportSize({width:1366,height:768});
 await page.goto(url+'?coverage=pillar&point=rightEye&time=12.7',{timeout:90000});
 await el('body[data-ready=yes]').waitFor({timeout:90000});
 await active(true);
 assert.equal(await time(),12.7);
 assert.equal(await el('[data-landmark=rightEye]').getAttribute('aria-pressed'),'true');
 for(const [t,expect] of [[12.70,'visible'],[12.73,'visible'],[12.77,'blocked'],[12.80,'blocked'],[13.6,'blocked'],[14,'visible']]){
  await el('#time').fill(String(t));await paint();
  assert.equal((await statuses()).rightEye,expect);
  await shot('eye-'+Math.round(t*100));
 }
 await page.keyboard.press('c');await active(false);
 assert.deepEqual(errors,[]);
 console.log('Camera coverage, independent orbit, playback and responsive layouts passed',url);
}catch(error){
 await shot('failure').catch(()=>{});
 if(errors.length)console.error(errors);
 throw error;
}finally{await browser.close()}
