// End-to-end pose checks. Sample rendered pixels as well as command flags:
// changing the chart alone used to pass the interaction regression tests.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/interaction-poses/',import.meta.url));
mkdirSync(dir,{recursive:true});
const modes=['Manual','Steering Support','Pedal Support','Combined Support'];
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
page.setDefaultTimeout(20000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const mode=i=>page.locator('#authorityLab [data-mode="'+modes[i]+'"]');
const play=page.locator('#authorityPlay'),slider=page.locator('#authorityScrub');
const time=async()=>Number(await slider.inputValue());
async function seek(t){await slider.fill(String(t));await paint();assert.equal(await time(),t)}
async function choose(i){
 await mode(i).click();await paint();
 assert.equal(await mode(i).getAttribute('aria-pressed'),'true');
 const source=page.locator('#authorityLab [data-owner="machine"]');
 assert.equal(await source.getAttribute('data-steering'),String(i===1||i===3));
 assert.equal(await source.getAttribute('data-pedals'),String(i===2||i===3));
}
async function progress(seconds){
 const after=await time()+seconds;
 await page.waitForFunction(t=>document.querySelector('#authorityScrub').valueAsNumber>=t,after);
 assert.match(await play.getAttribute('aria-label'),/Pause/);
}
async function frame(){
 const info=await page.evaluate(()=>{
  // Sample only the 3D surfaces. Text labels and status badges must never
  // be able to satisfy a motion assertion.
  const c=document.createElement('canvas');
  c.width=128;c.height=72;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const pixels=selector=>{
   ctx.clearRect(0,0,c.width,c.height);
   ctx.drawImage(document.querySelector('#authorityLab '+selector),0,0,c.width,c.height);
   return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
  };
  return {body:pixels('.driverCam'),feet:pixels('.pedalCam'),
   output:[...document.querySelectorAll('#authorityLab [data-owner="output"] [data-value]')].map(e=>e.textContent),
   grip:document.querySelector('#axGrip').textContent,foot:document.querySelector('#axFoot').textContent,
   gaze:document.querySelector('#axGaze').textContent};
 });
 for(const key of ['body','feet']){
  info[key]=Buffer.from(info[key],'base64');
  assert.ok(new Set(info[key]).size>40,'Blank '+key+' view');
 }
 assert.equal(info.output.length,5);
 return info;
}
// Mean absolute RGBA delta. Restrict each probe to the relevant part of
// the camera. The footwell's upper half may contain moving pedal faces.
function delta(field,top,bottom,left=0,right=128){
 return (a,b)=>{
  let sum=0;
  for(let y=top;y<bottom;y++)for(let n=(128*y+left)*4;n<(128*y+right)*4;n++){
   sum+=Math.abs(a[field][n]-b[field][n]);
  }
  return sum/(4*(right-left)*(bottom-top));
 };
}
const arms=delta('body',27,58),head=delta('body',0,30),shoe=delta('feet',40,72,48);
function independentAxis(label,compare,manual,supported,other,both){
 const changed=Math.min(compare(manual,supported),compare(other,both));
 const matched=Math.max(compare(manual,other),compare(supported,both));
 console.log(label,'min change',changed.toFixed(3),'max matched',matched.toFixed(3));
 assert.ok(changed>1,label+' did not visibly respond to its owner');
 // Allow incidental shadows and a resting hand following a moving knee.
 assert.ok(matched<changed*.4,label+' changed with the wrong owner');
}
try{
 await page.goto(new URL('?lab=interaction&time=33.2',root).href,{timeout:90000});
 await page.locator('body[data-ready=yes] #labStudio[open] #authorityLab').waitFor({timeout:90000});
 const frames=[];
 for(const i of [0,1,2,3]){
  await choose(i);
  assert.equal(await time(),33.2);
  frames.push(await frame());
  assert.deepEqual(frames[i].output,frames[0].output,'Mode changed vehicle response');
  await shot(modes[i].toLowerCase().replaceAll(' ','-'));
 }
 const [manual,steering,pedals,combined]=frames;
 independentAxis('Shoe',shoe,manual,pedals,steering,combined);
 for(const [i,s] of frames.entries()){
  assert.equal(s.grip,i===1||i===3?'Hands on wheel':'Wheel · Both on');
  assert.equal(s.foot.includes('Right foot resting'),i===2||i===3);
 }
 // Only human steering modes play the scripted right-hand release.
 await seek(21.75);
 const release=[];
 for(const i of [0,1,2,3]){
  await choose(i);release.push(await frame());
  assert.equal(release[i].grip,i===1||i===3?'Hands on wheel':'Wheel · Right off');
  assert.deepEqual(release[i].output,release[0].output);
 }
 independentAxis('Arms',arms,...release);
 await seek(1.62);const forward=await frame();
 assert.equal(forward.foot,combined.foot,'Resting foot label followed applied brake');
 await seek(13.6);const mirror=await frame();
 await shot('combined-right-mirror');
 assert.ok(head(forward,mirror)>.4,'Combined Support froze the mirror check');
 assert.match(mirror.gaze,/right/i);
 await seek(26.84);
 assert.doesNotMatch((await frame()).gaze,/closed|unavailable/i);
 await choose(0);await seek(1.62);const driving=await frame();
 const moving=shoe(driving,manual),parked=shoe(forward,combined);
 console.log('Shoe movement across pedal changes, driving vs resting',moving.toFixed(3),parked.toFixed(3));
 assert.ok(moving>1&&parked<moving*.2,'Resting foot followed pedal changes');
 await choose(2);const pedalCruise=await frame();
 assert.ok(shoe(pedalCruise,pedals)<moving*.2,'Pedal Support foot moved during braking');

 // Select support before pressing play, then change ownership mid-drive.
 await seek(0);await choose(3);await play.click();await progress(.35);
 assert.equal((await frame()).grip,combined.grip);
 for(const i of [0,1,2,0,3]){
  const prior=await time();
  await choose(i);assert.ok(await time()>=prior,'Mode switch rewound playback');
  await progress(1.15);
  const current=await frame();
  assert.equal(current.grip===combined.grip,i===1||i===3);
  assert.equal(current.foot===combined.foot,i===2||i===3);
 }
 // Interrupt an in-flight transition twice. The final choice wins.
 await choose(0);await choose(2);await choose(3);await progress(1.2);
 await play.click();await paint();
 const paused=await time(),switched=await frame();
 await paint();assert.equal(await time(),paused);
 assert.equal(switched.grip,combined.grip);assert.equal(switched.foot,combined.foot);
 assert.ok(shoe(switched,combined)<moving*.2,'Rapid switching left the foot on a pedal');
 await seek(33.2);
 for(const [width,height] of [[1280,720],[1366,768],[1024,650],[1024,600],[390,844],[320,690],[844,390],[667,375]]){
  await page.setViewportSize({width,height});await paint();
  await mode(0).tap();await paint();const before=await frame();
  await mode(3).tap();await paint();const after=await frame();
  const fills=await page.locator('#authorityLab [data-mode]').evaluateAll(buttons=>
   buttons.map(b=>getComputedStyle(b).backgroundColor));
  assert.equal(new Set(fills.slice(0,3)).size,1,'An inactive mode still appears highlighted');
  assert.notEqual(fills[3],fills[0]);
  assert.equal(before.grip,'Wheel · Both on');
  assert.equal(after.grip,'Hands on wheel');
  assert.ok(shoe(before,after)>1,'Touch mode change did not reach footwell camera');
  assert.deepEqual(before.output,after.output);
  const view=await page.locator('#authorityLab .axViews').boundingBox();
  const body=await page.locator('#labBody').boundingBox();
  assert.ok(view.y+view.height<=body.y+body.height,'Cameras cut off at '+width+'×'+height);
  if(width>880&&height>640){
   const data=await page.locator('.axData').boundingBox();
   assert.ok(data.y+data.height<=body.y+body.height,'Plots cut off at '+width+'×'+height);
   const plots=await page.locator('.axTrace svg').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
   assert.ok(plots.length===5&&plots.every(h=>h>=28),'Missing command plot');
  }
  await shot('combined-'+width+(width===1024?'-'+height:''));
 }
 assert.deepEqual(errors,[]);
 console.log('Interaction poses passed at',root,'Captures in',dir);
}finally{await browser.close()}
