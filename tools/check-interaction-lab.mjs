import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {sample} from '../motion.js';
import {studioBrowser} from './studio.mjs';

const url=new URL('../DriverScope.html?lab=interaction',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/authority/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
page.setDefaultTimeout(15000);
const el=s=>page.locator(s),click=s=>el(s).click();
const paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const time=async()=>Number(await el('#authorityScrub').inputValue());
const moments=[0,5.45,9.5,13.6,17.55,21.75,26.84,33.2];
// Expected active human channels. The other source owns the complement.
const modes={'Manual':[true,true],'Steering Support':[false,true],
 'Pedal Support':[true,false],'Combined Support':[false,false]};
const modeButton=mode=>'#authorityLab button[data-mode="'+mode+'"]';
const channels=['steer','throttle','brake'];
function expected(t){
 const s=sample(t);
 return {steer:s.steer*180/Math.PI,throttle:100*s.throttle,brake:100*s.brake,speed:s.speed};
}
function near(actual,want,key,t,tolerance=.051){
 assert.ok(actual!==''&&Math.abs(Number(actual)-want)<=tolerance,
  key+' at '+t+' s, expected '+want+', received '+actual);
}
async function seek(t){
 await el('#authorityScrub').fill(String(t));await paint();assert.equal(await time(),t);
}
async function inspect(mode,t){
 const [steering,pedals]=modes[mode],want=expected(t);
 const {selected,rows}=await el('#authorityLab').evaluate(root=>({
  selected:[...root.querySelectorAll('button[data-mode][aria-pressed=true]')].map(b=>b.dataset.mode),
  rows:Object.fromEntries([...root.querySelectorAll('[data-owner]')].map(row=>[row.dataset.owner,{
   flags:[row.dataset.steering,row.dataset.pedals],
   values:Object.fromEntries([...row.querySelectorAll('[data-value]')].map(e=>[e.dataset.value,e.textContent.trim()]))
  }]))
 }));
 assert.deepEqual(selected,[mode]);
 const output=rows.output.values;
 for(const [key,target] of Object.entries(want)){
  const text=output[key].replace('−','-');
  near(text.match(/[+-]?\d+(?:\.\d+)?/)?.[0],target,key,t);
  assert.ok(text.includes(key==='speed'?'km/h':key==='steer'?'°':'%'),key+' units');
 }
 for(const owner of ['human','machine']){
  const active=owner==='human'?[steering,pedals]:[!steering,!pedals];
  assert.deepEqual(rows[owner].flags,active.map(String),mode+' '+owner+' flags');
  for(const key of channels)assert.equal(rows[owner].values[key],active[key==='steer'?0:1]?output[key]:'—',
   mode+' '+owner+' '+key+' at '+t+' s');
 }
 return output;
}
async function verifyCSV(mode){
 const event=page.waitForEvent('download');await click('#exportAuthority');
 const file=await event;
 assert.match(file.suggestedFilename(),/\.csv$/i);
 const [header,...lines]=readFileSync(await file.path(),'utf8').trimEnd().split(/\r?\n/);
 const columns=header.split(','),[steering,pedals]=modes[mode];
 assert.equal(lines.length,380);
 lines.forEach((line,i)=>{
  const fields=line.split(',');
  assert.equal(fields.length,columns.length);
  const r=Object.fromEntries(columns.map((key,j)=>[key,fields[j]]));
  const t=i/10,want=expected(t);
  assert.equal(r.mode,mode);assert.equal(r.source,'simulation');
  near(r.time_s,t,'time',t,0);
  near(r.output_speed_kmh,want.speed,'speed',t);
  assert.ok(r.output_acceleration_m_s2&&Number.isFinite(+r.output_acceleration_m_s2));
  for(const key of channels){
   const suffix=key==='steer'?'steer_deg_right_positive':key+'_pct';
   const out=r['output_'+suffix],axis=key==='steer'?'steering':'pedals';
   near(out,want[key],key,t);
   const human=key==='steer'?steering:pedals;
   for(const owner of ['human','machine']){
    const active=owner==='human'?human:!human;
    assert.equal(r[owner+'_'+axis+'_active'],String(active));
    // Inactive commands are numeric zero in the report, shown as a dash in the viewer.
    assert.equal(r[owner+'_'+suffix],active?out:'0',mode+' '+owner+' '+suffix+' at '+t);
   }
  }
 });
}
async function images(){
 const values=await page.evaluate(()=>{
  const tiny=document.createElement('canvas');tiny.width=128;tiny.height=72;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  return ['.driverCam','.pedalCam'].map(selector=>{
   const feed=document.querySelector('#authorityLab canvas'+selector);
   ctx.clearRect(0,0,128,72);ctx.drawImage(feed,0,0,128,72);
   const data=ctx.getImageData(0,0,128,72).data;
   return btoa(String.fromCharCode(...data));
  });
 });
 return values.map((value,i)=>{
  const data=Buffer.from(value,'base64');
  assert.ok(new Set(data).size>40,'Blank 3D view '+i);
  return data;
 });
}
const difference=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;
async function mobile(width,height){
 await page.setViewportSize({width,height});await paint();
 await el(modeButton('Steering Support')).tap();await paint();
 await inspect('Steering Support',33.2);
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 const name=width+'x'+height;
 await shot(name);
 const issues=await page.evaluate(()=>{
  const selectors=['#labStudio','#labBody','#authorityLab','#authorityLab canvas',
   '#authorityLab [data-owner]','#authorityLab button','#authorityChapter','#authorityScrub'];
  return [...document.querySelectorAll(selectors.join(','))].flatMap(node=>{
   const r=node.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||r.width<8||node.scrollWidth>node.clientWidth+2
    ?[[node.id||node.className||node.dataset.mode,r.x,r.width,node.scrollWidth,node.clientWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
 await el('#labBody').evaluate(body=>body.scrollTop=body.scrollHeight);await paint();
 await shot(name+'-signals');
}
try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #authorityLab').waitFor({timeout:90000});
 await paint();
 assert.equal(await el('#authorityLab button[data-mode]').count(),4);
 const chapter=el('#authorityChapter');
 assert.deepEqual(await chapter.evaluate(s=>Array.from(s.options,o=>Number(o.value))),moments);
 await click(modeButton('Manual'));
 let mirror;
 for(const t of moments){
  await chapter.selectOption(String(t));await paint();
  assert.equal(await time(),t);await inspect('Manual',t);
  if(t===5.45){mirror=await images();await shot('mirror')}
 }
 const braking=await images();
 assert.ok(difference(...braking)>1,'Duplicated driver and pedal feeds');
 for(let i=0;i<2;i++)assert.ok(difference(mirror[i],braking[i])>.01,'Unmoving 3D view '+i);
 const references=new Map();
 for(const mode of Object.keys(modes)){
  await click(modeButton(mode));await paint();
  assert.equal(await time(),33.2,'Changing authority moved the timeline');
  for(const t of [33.2,5.45,21.75,38,33.2]){
   await seek(t);
   const output=await inspect(mode,t);
   if(references.has(t))assert.deepEqual(output,references.get(t),'Output drift in '+mode);
   else references.set(t,output);
  }
  await shot(mode.toLowerCase().replaceAll(' ','-'));
  await verifyCSV(mode);
 }
 await seek(0);await click('#authorityPlay');
 await page.waitForFunction(()=>document.getElementById('authorityScrub').valueAsNumber>.2);
 await click('#authorityPlay');await paint();
 const paused=await time();await paint();assert.equal(await time(),paused);
 assert.ok(paused>0&&paused<38,'Playback did not pause');
 await click('#authorityLab [data-channel=brake] svg');await paint();
 near(await time(),19,'Trace midpoint',19,.15);
 await seek(33.2);
 for(const [w,h] of [[390,844],[320,690],[844,390]])await mobile(w,h);
 await el('#labClose').tap();await el('#labStudio').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('Interaction lab passed. Four control modes, eight chapter jumps, matched commands, 3D motion, playback, 1,520 exported samples and mobile layouts.',dir);
}finally{await browser.close()}
