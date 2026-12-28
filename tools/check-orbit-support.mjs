import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/orbit-support/',import.meta.url));
mkdirSync(dir,{recursive:true});
const modes=['Manual','Steering Support','Pedal Support','Combined Support'];
const desktop={width:1280,height:720};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true});
page.setDefaultTimeout(20000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s);
const time=async()=>Number(await el('#time').inputValue());
const playing=async()=>await el('#play').getAttribute('aria-label')==='Pause';
const spin=async()=>await el('#spin').getAttribute('aria-pressed')==='true';
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const mode=i=>el('#supportMenu [data-support="'+modes[i]+'"]');
async function click(locator,touch=false){
 if(touch)await locator.tap();else await locator.click();
 await paint();
}
async function selected(i){
 assert.deepEqual(await el('#supportMenu [aria-pressed=true]').evaluateAll(nodes=>nodes.map(b=>b.dataset.support)),[modes[i]]);
 assert.ok(await el('#supportLabel').isVisible());
 assert.equal((await el('#supportButton').innerText()).trim().replace(/\s+/g,' '),modes[i]);
 assert.equal(await el('#partList [aria-pressed=true]').getAttribute('data-part'),'orbit');
}
async function menu(touch=false){
 await click(el('#supportButton'),touch);
 assert.equal(await el('#supportButton').getAttribute('aria-expanded'),'true');
 assert.equal(await el('#supportMenu').isVisible(),true);
 assert.equal(await el('#supportMenu [data-support]').count(),4);
}
async function choose(i,touch=false){
 const running=await playing(),spinning=await spin(),t=await time();
 await menu(touch);
 await click(mode(i),touch);
 await selected(i);
 assert.equal(await el('#supportButton').getAttribute('aria-expanded'),'false');
 assert.equal(await el('#supportMenu').isVisible(),false);
 assert.equal(await playing(),running,'Mode switch interrupted playback');
 assert.equal(await spin(),spinning,'Mode switch changed auto-orbit');
 if(running)assert.ok(await time()>=t,'Mode switch rewound playback');
 else assert.equal(await time(),t,'Paused mode switch changed time');
}
async function progress(seconds){
 const after=await time()+seconds;
 await page.waitForFunction(t=>document.querySelector('#time').valueAsNumber>=t,after);
 assert.ok(await playing(),'Drive stopped unexpectedly');
}
async function pose(i,braking=false){
 const hands=await el('#gripLabel').textContent(),foot=await el('#rightFoot').textContent();
 if(i===1||i===3){
  assert.equal(hands,'Both on',modes[i]+' hands: '+hands);
  for(const id of ['#handLeft','#handRight'])assert.equal(await el(id).getAttribute('aria-pressed'),'true');
 }
 assert.equal(foot==='Resting',i===2||i===3,modes[i]+' right foot: '+foot);
 if(braking){
  if(i===0||i===2)assert.equal(hands,'Both on');
  if(i===0||i===1)assert.equal(foot,'Brake');
  assert.equal(await el('#brake').textContent(),'68%','Applied brake command must persist');
  for(const id of ['#gripButton','#handRight','#handLeft'])assert.ok(await el(id).isEnabled());
  assert.equal(await el('#pedalLabel').textContent(),i>=2?'System input':'Pedal travel');
  assert.equal(await el('#rightCount').textContent(),i>=2?'System control':'6 total contacts');
 }
}
// Only inspect the rendered WebGL scene. A label, overlay or control change
// must never be enough to pass a pose or orbit check.
async function pixels(){
 const result=await page.evaluate(()=>{
  const source=document.getElementById('webgl'),base=source.getBoundingClientRect();
  const r=document.getElementById('viewer').getBoundingClientRect();
  const sx=source.width/base.width,sy=source.height/base.height;
  const c=document.createElement('canvas');c.width=144;c.height=90;
  const context=c.getContext('2d');
  context.drawImage(source,(r.x-base.x)*sx,(r.y-base.y)*sy,r.width*sx,r.height*sy,0,0,144,90);
  return btoa(String.fromCharCode(...context.getImageData(0,0,144,90).data));
 });
 const data=Buffer.from(result,'base64');
 assert.ok(new Set(data).size>40,'Blank 3D scene');
 return data;
}
const delta=(a,b)=>a.reduce((sum,value,i)=>sum+Math.abs(value-b[i]),0)/a.length;
async function mobile(width,height){
 await page.setViewportSize({width,height});await paint();
 await choose(0,true);await pose(0,true);
 await menu(true);
 const issues=await page.evaluate(()=>{
  const errors=[];
  const viewLabel=document.querySelector('#viewButton span'),viewIcon=document.querySelector('#viewButton i');
  if(viewLabel.offsetWidth<2&&!viewIcon.offsetWidth)errors.push('Missing view label and icon');
  const last=document.querySelector('#supportMenu button:last-child').getBoundingClientRect();
  if(last.bottom>document.querySelector('footer').getBoundingClientRect().top+1)errors.push('Last mode underneath playback controls');
  for(const s of ['#supportButton','#supportMenu','#alertButton','#time','#gripButton','#expandDriver','#layerButton','#weatherButton','#viewButton']){
   const node=document.querySelector(s),r=node.getBoundingClientRect();
   if(r.left< -2||r.top< -2||r.right>innerWidth+2||r.bottom>innerHeight+2||r.width<8||r.height<8||node.scrollWidth>node.clientWidth+2)errors.push([s,r.toJSON(),node.scrollWidth,node.clientWidth]);
  }
  return errors;
 });
 await shot(width+'-menu');
 assert.deepEqual(issues,[],width+'px support controls');
 await click(mode(3),true);await selected(3);await pose(3,true);
 assert.equal(await time(),33.2);
 await shot(width+'-combined');
}
try{
 await page.goto(new URL('?view=orbit&mode=Combined%20Support&time=33.2',root).href,{timeout:90000});
 await el('body[data-ready=yes] #supportButton').waitFor({timeout:90000});await paint();
 assert.equal(await time(),33.2);assert.equal(await playing(),false);
 await selected(3);await pose(3,true);
 const original=await pixels();
 await menu();await shot('desktop-menu');await page.keyboard.press('Escape');await paint();
 assert.equal(await el('#supportMenu').isVisible(),false);
 const frames=[];
 for(const i of [0,1,2,3]){
  await choose(i);await pose(i,true);frames.push(await pixels());
  await shot(modes[i].toLowerCase().replaceAll(' ','-'));
 }
 // At the braking event all four modes now have both hands on the wheel.
 // Compare steering authority at the script's right-hand release instead.
 const release=[];
 await el('#time').fill('21.75');await paint();
 for(const i of [0,1,2,3]){
  await choose(i);await pose(i);
  assert.equal(await el('#gripLabel').textContent(),i===1||i===3?'Both on':'Right off');
  release.push(await pixels());
 }
 await el('#time').fill('33.2');await paint();
 const changes=[delta(release[0],release[1]),delta(release[2],release[3]),
  delta(frames[0],frames[2]),delta(frames[1],frames[3])];
 console.log('Matched-time WebGL deltas for hands, then foot',changes);
 assert.ok(changes.every(d=>d>.02),'Switching one axis left the driver unchanged');
 assert.ok(delta(original,frames[3])<.2,'Paused round trip changed the original pose');
 for(const [w,h] of [[390,844],[320,690],[844,390],[667,375],[568,320],[1024,768]])await mobile(w,h);
 await page.setViewportSize(desktop);await paint();
 await el('#time').fill('1');await paint();
 await click(el('#play'));await progress(.35);await pose(3);
 await choose(0);await progress(1);await pose(0);
 const before=await pixels(),t=await time(),r=await el('#viewer').boundingBox();
 const x=r.x+r.width*.42,y=r.y+r.height*.54;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+r.width*.21,y-r.height*.11,{steps:6});await page.mouse.up();
 await progress(.65);
 assert.ok(await time()>t);
 const moved=delta(before,await pixels());
 assert.ok(moved>2,'Drag failed to rotate the playing 3D view');
 await choose(1);await progress(1);await pose(1);
 assert.ok(delta(before,await pixels())>moved*.45,'Mode change reset the manually chosen angle');
 await shot('dragged-steering');
 await click(el('#viewButton'));await click(el('#spin'));assert.ok(await spin());
 for(const i of [2,3,0]){
  await choose(i);await progress(1);await pose(i);
  assert.ok(await spin(),'Spin stopped after '+modes[i]);
 }
 await click(el('#play'));assert.equal(await playing(),false);
 await click(el('#viewButton'));await click(el('#spin'));assert.equal(await spin(),false);
 await el('#time').fill('26.84');await paint();
 assert.equal(await el('#eyes').textContent(),'Closed');
 await choose(3);
 assert.equal(await el('#gaze').textContent(),'Rearview mirror');
 assert.equal(await el('#closedChapter').textContent(),'Mirror recheck');
 await click(el('#showSignals'));assert.ok(await el('#signals').isVisible());
 await click(el('#expandDriver'));await choose(2);await pose(2);
 assert.ok(await el('#signals').isHidden());
 // The two views share a mode without overwriting each other's clocks.
 await click(el('#toolsButton'));
 await click(el('#openLabs'));await click(el('.labTabs [data-lab=interaction]'));
 assert.equal(await el('[data-mode="Pedal Support"]').getAttribute('aria-pressed'),'true');
 await click(el('[data-mode="Combined Support"]'));await click(el('#labClose'));
 await selected(3);await pose(3);assert.equal(await time(),26.84);
 // A shared single-hand preset overrides the scripted hand during support.
 await page.goto(new URL('?hands=left&view=orbit&mode=Combined%20Support&time=21.75',root).href,{timeout:90000});
 await el('body[data-ready=yes] #supportButton').waitFor({timeout:90000});await paint();
 assert.equal(await el('#gripLabel').textContent(),'Left off');
 assert.equal(await el('#rightFoot').textContent(),'Resting');
 assert.ok(await el('#orbitWarning').isHidden());
 assert.ok(await el('#gripMenu').isHidden());
 assert.ok(await el('#gripButton').isEnabled());
 await menu();await click(mode(0));
 assert.equal(await el('#gripLabel').textContent(),'Left off');
 // Long drives have their own pose and clock. Do not fall back to the
 // 38-second clip, even when changing assistance during the rain event.
 await page.goto(new URL('?view=orbit&event=Rain&after=120&elapsed=150&mode=Steering%20Support',root).href,{timeout:90000});
 await el('body[data-ready=yes] #supportButton').waitFor({timeout:90000});await paint();
 assert.equal(await time(),150);await selected(1);await pose(1);
 const speed=await el('#velocity').textContent();
 await choose(3);await pose(3);assert.equal(await el('#velocity').textContent(),speed);
 await shot('continuous-combined');
 await click(el('#play'));await choose(0);await progress(1);await pose(0);
 assert.ok(await time()>150);await click(el('#play'));
 // A mode selection at the end of a run must survive the next Play.
 // Test the ordinary drive and auto-orbit using the same two wheel turns.
 for(const rotate of [false,true]){
  await page.goto(new URL('?mode=Combined%20Support&time=38',root).href,{timeout:90000});
  await el('body[data-ready=yes]').waitFor({timeout:90000});
  await choose(0);
  if(rotate){await click(el('#viewButton'));await click(el('#spin'));await click(el('#viewClose'))}
  await click(el('#play'));
  await page.waitForFunction(()=>+document.querySelector('#time').value<3&&document.querySelector('#wheelAngle').textContent.includes('6°'));
  await selected(0);assert.equal(await spin(),rotate);await pose(0);
  const first=await el('#wheelAngle').textContent();
  await page.waitForFunction(()=>+document.querySelector('#time').value>5&&document.querySelector('#wheelAngle').textContent.includes('5°'));
  const second=await el('#wheelAngle').textContent();
  assert.ok(first.includes('right')&&second.includes('left'),first+' then '+second);
  await selected(0);assert.equal(await spin(),rotate);await pose(0);
  await click(el('#play'));
  console.log('Manual restart',rotate?'360°':'fixed',first,second);
 }
 // A two-hand demonstration followed by a steering handover must not
 // leave the rim centered indefinitely when the driver resumes command.
 await click(el('#gripButton'));await click(el('[data-grip=both]'));
 await page.waitForFunction(()=>document.querySelector('#gripLabel').textContent==='Both off');
 await choose(3);await choose(0);await el('#time').fill('11.24');await paint();
 assert.equal(await el('#gripLabel').textContent(),'Both on');
 assert.match(await el('#wheelAngle').textContent(),/6° right/);
 assert.deepEqual(errors,[]);
 console.log('Orbit support passed at',root,'Captures in',dir);
}finally{await browser.close()}
