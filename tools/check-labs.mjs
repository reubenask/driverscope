import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {keys} from '../coverage-study.js';

const url=new URL('../DriverScope.html?lab=cameras',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/labs/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const desktop={width:1440,height:900},phone={width:390,height:844};
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',err=>{console.error(err);errors.push(err.message)});
page.setDefaultTimeout(15000);
const el=s=>page.locator(s),click=s=>el(s).click();
const side=id=>'#camStudy [data-side='+id+']';
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
const bin=async()=>Number(await el('#camScrub').inputValue());
async function ready(){
 await el('dialog#labStudio[open] #camStudy[data-complete=yes]').waitFor({timeout:90000});
 await paint();
}
async function seek(n){
 await el('#camScrub').fill(String(n));await paint();
 assert.equal(await bin(),n);
 const t=(n/10).toFixed(1)+' s';
 assert.equal(await el('#camTime').innerText(),t);
 for(const id of ['A','B'])assert.ok((await el(side(id)+' .camNow').innerText()).startsWith(t),'Clock mismatch '+id);
}
async function layout(size,name){
 await page.setViewportSize(size);await paint();await shot(name);
 const issues=await page.evaluate(()=>{
  const issues=[];
  for(const selector of ['#labStudio','#labBody','#camStudy','#camStudy [data-side]','#camStudy canvas.feed']){
   for(const node of document.querySelectorAll(selector)){
    const r=node.getBoundingClientRect();
    if(r.width<60||r.left< -2||r.right>innerWidth+2||node.scrollWidth>node.clientWidth+2)
     issues.push([selector,r.x,r.width,node.scrollWidth,node.clientWidth]);
   }
  }
  return issues;
 });
 assert.deepEqual(issues,[],name+' clipping');
}

// Read both displayed images in one browser task, independently of the clock label.
async function feeds(){
 const values=await page.evaluate(()=>{
  const tiny=document.createElement('canvas');tiny.width=128;tiny.height=72;
  const ctx=tiny.getContext('2d',{willReadFrequently:true});
  return ['A','B'].map(id=>{
   const source=document.querySelector('#camStudy [data-side='+id+'] canvas.feed');
   ctx.clearRect(0,0,128,72);ctx.drawImage(source,0,0,128,72);
   const pixels=ctx.getImageData(0,0,128,72).data;
   return btoa(String.fromCharCode(...pixels));
  });
 });
 return values.map((value,i)=>{
  const data=Buffer.from(value,'base64');
  assert.ok(new Set(data).size>40,'Blank feed '+i);
  return data;
 });
}
const difference=(a,b)=>a.reduce((sum,n,i)=>sum+Math.abs(n-b[i]),0)/a.length;

async function download(){
 const event=page.waitForEvent('download');
 await click('#exportPair');
 const file=await event;
 assert.match(file.suggestedFilename(),/\.csv$/i);
 return readFileSync(await file.path(),'utf8');
}
function verifyReport(csv,counts){
 const [header,...lines]=csv.trimEnd().split(/\r?\n/);
 const columns=header.split(',');
 const rows=lines.map(line=>{
  const values=line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  assert.equal(values.length,columns.length);
  return Object.fromEntries(columns.map((k,i)=>[k,values[i]]));
 });
 const meta=Object.fromEntries(rows.filter(r=>r.row_type==='metadata').map(r=>[r.metadata_key,r.metadata_value]));
 assert.ok(meta.scenario_version&&meta.units&&meta.geometry&&meta.statuses);
 assert.deepEqual([meta.sample_hz,meta.bin_count,meta.duration_s],['10','380','38']);
 const cams=rows.filter(r=>r.row_type==='camera');
 const samples=rows.filter(r=>r.row_type==='sample');
 assert.equal(samples.length,(counts.A+counts.B+2)*keys.length*380);
 const failures=[];
 for(const id of ['A','B']){
  const lenses=cams.filter(c=>c.setup===id);
  assert.equal(lenses.length,counts[id]);
  for(const lens of lenses){
   for(const k of columns.slice(columns.indexOf('position_x_m'),columns.indexOf('far_m')+1))
    assert.ok(lens[k]&&Number.isFinite(+lens[k]),'Missing '+id+' '+k);
  }
  for(const key of keys){
   const series=[...lenses.map(c=>c.camera),'union'].map(camera=>{
    const points=samples.filter(s=>s.setup===id&&s.landmark===key&&s.camera===camera);
    assert.equal(points.length,380,id+' '+key+' '+camera);
    points.forEach((p,i)=>{
     assert.equal(+p.bin_start_s,i/10);assert.equal(+p.bin_end_s,(i+1)/10);
     assert.match(p.required,/^(true|false)$/);
    });
    return points.map(p=>p.status);
   });
   const union=series.pop();
   union.forEach((status,i)=>{
    const expected=['visible','invalid','unknown','blocked','outside'].find(s=>series.some(cam=>cam[i]===s));
    assert.equal(status,expected,id+' '+key+' union at bin '+i);
   });
   const first=union.findIndex(s=>s==='blocked'||s==='outside');
   if(first!==-1)failures.push({id,key,first});
  }
 }
 return {cams,failures};
}

async function fallback(){
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...rest){
   return type==='webgl2'?null:original.call(this,type,...rest);
  };
 });
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=fallback] #fallback').waitFor({timeout:60000});
 assert.match(await el('#fallbackTitle').innerText(),/3D unavailable/);
 assert.ok(await el('#fallbackRetry').isVisible());
 assert.ok(await page.evaluate(()=>[...document.querySelectorAll('body > :is(header,main,footer,dialog)')].every(e=>e.inert&&e.hidden)));
 assert.equal(await el('#fallback .fbScenes button').count(),8);
 await click('#fallbackPlay');
 await page.waitForFunction(()=>document.querySelector('#fallbackTime').valueAsNumber>0);
 await click('#fallbackPlay');
 await el('#fallbackTime').fill('26.84');
 assert.equal(await el('#fallback .fbScenes [aria-current=true]').innerText(),'Eyes closed');
 for(const size of [desktop,phone]){
  await page.setViewportSize(size);await paint();await shot('fallback-'+size.width);
  assert.ok(await el('#fallback').evaluate(root=>root.scrollWidth<=root.clientWidth+1));
 }
}

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({timeout:90000});
 await ready();
 for(const id of ['A','B']){
  assert.equal(await el(side(id)+' canvas.feed').count(),1);
  const labels=await el(side(id)+' button[data-key]').evaluateAll(nodes=>nodes.map(n=>n.dataset.key));
  assert.deepEqual(labels.sort(),[...keys].sort());
 }
 await seek(0);const start=await feeds();
 await layout(desktop,'desktop');
 const previewB=el(side('B')+' .viewLens');
 assert.equal(await el(side('A')+' .camScope strong').textContent(),'Single lens');
 assert.equal(await el(side('B')+' .camScope strong').textContent(),'Dual-lens union');
 assert.equal(await previewB.inputValue(),'1');
 assert.ok(difference(...start)>1,'Duplicated upper and footwell feeds');
 await previewB.selectOption('0');await paint();
 assert.ok(difference(...await feeds())<.15,'Identical lens and pose rendered differently');
 await previewB.selectOption('1');await paint();
 await seek(332);const stop=await feeds();
 for(let i=0;i<2;i++)assert.ok(difference(start[i],stop[i])>.01,'Static camera '+i);
 await shot('braking');
 await seek(379);await seek(0);
 await click('#camPlay');
 await page.waitForFunction(()=>document.querySelector('#camScrub').valueAsNumber>=3);
 await click('#camPlay');await paint();
 const paused=await bin(),played=await feeds();
 await seek(332);await seek(paused);
 const replay=await feeds();
 for(let i=0;i<2;i++)assert.ok(difference(played[i],replay[i])<.15,'Mismatched replay at bin '+paused+' camera '+i);

 const original=await download();
 const {cams,failures}=verifyReport(original,{A:1,B:2});
 assert.ok(failures.length,'Expected a sample blind interval');
 const {id,key,first}=failures[0];
 const row=side(id)+' button[data-key='+key+']';
 await el(row+' .heat').click();await paint();
 assert.ok(Math.abs(await bin()-190)<=2,'Heatmap midpoint');
 await click(side(id)+' .firstFail');await paint();
 assert.equal(await bin(),first);
 await shot('inspection');
 await click(side(id)+' .nextGap');await paint();
 assert.ok(await bin()>first);
 await click(side(id)+' .previousGap');await paint();
 assert.equal(await bin(),first);
 const beforeResize=await feeds();
 await layout(phone,'phone');
 const afterResize=await feeds();
 for(let i=0;i<2;i++)assert.ok(difference(beforeResize[i],afterResize[i])<8,'Feed crop changed on resize '+i);
 await click('#camSplit');await paint();
 await shot('phone-paired');
 assert.equal(await el('#camStrip canvas:visible').count(),2);
 await click('#camSplit');
 await el(side('B')+' button[data-key=rightFoot] .heat').tap();await paint();
 assert.ok(Math.abs(await bin()-190)<=3,'Touch inspection');
 await shot('phone-event');
 await layout(desktop,'comparison');

 await click(side('A')+' button.editLens');
 await el('#labStudio').waitFor({state:'hidden'});
 await el('#coverage #sensorFov').waitFor();
 const fov=Number(await el('#sensorFov').inputValue());
 assert.equal(fov,+cams.find(c=>c.setup==='A').vertical_fov_deg);
 const changed=fov>55?45:80;
 await el('#sensorFov').fill(String(changed));await paint();await shot('edit');
 await click('#openLabs.applying');await ready();
 const edited=verifyReport(await download(),{A:1,B:2});
 assert.equal(+edited.cams.find(c=>c.setup==='A').vertical_fov_deg,changed);
 assert.deepEqual(edited.cams.filter(c=>c.setup==='B'),cams.filter(c=>c.setup==='B'));
 await click(side('B')+' button.cameraCount');await ready();
 assert.equal(await el(side('B')+' .camScope strong').textContent(),'Single lens');
 await click(side('B')+' .camConfig summary');
 const optional=side('B')+' [data-need=leftEye]';
 await click(optional);
 assert.equal(await el(optional).getAttribute('aria-pressed'),'false');
 const saved=await download();verifyReport(saved,{A:1,B:1});
 assert.ok(saved.includes('summary,B,union,leftEye,false,'));
 await click('#savePair');
 await click('#resetPairLab');await ready();
 assert.ok(await download()===original,'Reset did not restore the original report');
 await click('#labClose');await el('#labStudio').waitFor({state:'hidden'});
 await click('#toolsButton');await click('#group-observe');await click('#tool-cameras');await ready();
 await click('#restorePair');await ready();
 assert.ok(await download()===saved,'Saved setup did not reproduce the report');
 await click(side('A')+' button.editLens');
 for(const [key,value] of [['X',0],['Y',72],['Z',86]])await el('#sensor'+key).fill(String(value));
 await click('#openLabs.applying');await ready();
 assert.match(await el(side('A')+' .camWarning').innerText(),/invalid.*dashboard/i);
 assert.match(await download(),/sample,A,union,leftEye,true,0,0.1,invalid/);
 await fallback();
 assert.deepEqual(errors,[]);
 console.log('Camera lab passed. Matched playback, 380-bin CSV, lens edits, saved pairs, desktop, mobile and 2D fallback.',dir);
}finally{await browser.close()}
