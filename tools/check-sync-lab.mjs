import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {parseSignals,syntheticCSV,header} from '../sync-data.js';
import {eventCSV} from '../sync-events.js';
import {sync,syncCSV} from '../sync-study.js';

const url=new URL('../DriverScope.html?lab=sync',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/sync/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900},phone={width:390,height:844};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.setDefaultTimeout(15000);
const el=s=>page.locator(s),click=s=>el(s).click();
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
const time=async()=>Number(await el('#syncScrub').inputValue());
const defaults={selected:'brake',delayMs:350,factor:1,loss:'none'};
const model=(source,options=defaults)=>sync(parseSignals(source),options);
const clean=syntheticCSV('clean'),gaps=syntheticCSV('gaps');
const stream=id=>'#syncLab [data-stream="'+id+'"]';
async function upload(name,text){
 const event=page.waitForEvent('filechooser');await click('#importSignal');
 const chooser=await event;
 assert.equal(await chooser.element().getAttribute('id'),'syncFile');
 await chooser.setFiles({name,mimeType:'text/csv',buffer:Buffer.from(text)});
}

async function controls(options){
 const actual=await page.evaluate(()=>({
  selected:document.querySelector('#syncSelect').value,
  delayMs:+document.querySelector('#syncDelay').value,
  factor:+document.querySelector('#syncFactor').value,
  loss:document.querySelector('#syncLoss').value
 }));
 assert.deepEqual(actual,options);
}
async function inspect(study,t){
 await el('#syncScrub').fill(String(t));await paint();
 assert.equal(await time(),t);
 const i=Math.round((t-study.start)*20);
 assert.ok(Math.abs(study.times[i]-t)<1e-8);
 const actual=await el('#syncLab [data-stream]').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>{
  const read=kind=>{
   const {status,value}=node.querySelector('.'+kind+'Reading').dataset;
   return {status,value};
  };
  return [node.dataset.stream,{raw:read('raw'),aligned:read('aligned')}];
 })));
 assert.deepEqual(Object.keys(actual).sort(),study.rows.map(r=>r.id).sort());
 for(const row of study.rows)for(const kind of ['raw','aligned']){
  const got=actual[row.id][kind],want=row[kind][i],label=row.id+' '+kind+' at '+t;
  assert.equal(got.status,want.status,label);
  if(want.value==null)assert.equal(got.value,'',label+' stale value');
  else assert.ok(got.value!==''&&Math.abs(+got.value-want.value)<1e-7,label+' value');
 }
}
async function report(study){
 const event=page.waitForEvent('download');await click('#syncExport');
 const file=await event;
 assert.match(file.suggestedFilename(),/\.csv$/i);
 const csv=readFileSync(await file.path(),'utf8');
 assert.ok(csv===syncCSV(study),'Downloaded data differs from the configured study');
 const rows=csv.trimEnd().split(/\r?\n/).slice(1);
 const n=study.times.length;
 assert.equal(rows.length,n*study.rows.length);
 rows.forEach((line,i)=>{
  const [start,end,hz]=line.split(',');
  assert.equal(+start,study.times[i%n]);assert.equal(+end,study.times[i%n+1]??study.end);assert.equal(+hz,20);
 });
 return csv;
}
async function capture(name,size=desktop,bottom=false){
 await page.setViewportSize(size);await paint();
 await el('#labBody').evaluate((body,bottom)=>body.scrollTop=bottom?body.scrollHeight:0,bottom);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('#labStudio,#labBody,#syncLab,#syncLab :is([data-stream],button,select,.rawReading,.alignedReading)');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.dataset.stream||n.className,r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
}

// A single stream with deliberately distinct missing and unavailable bins.
// Importing it also exercises the selector when its old stream disappears.
const local=['channel,timestamp_s,clock,offset_ms,rate_hz,unit,value,status,source',
 ...Array.from({length:160},(_,i)=>'foot,'+(30+i/20).toFixed(2)+',scenario,0,20,%,'+
  (i===44?',missing':i===45?',unavailable':(i%50)+',ok')+',user')].join('\r\n');

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #syncLab').waitFor({timeout:90000});
 const baseline=model(clean);
 await controls(defaults);assert.equal(await time(),32.2);
 await capture('desktop');
 await click(stream('brake')+' .spGraph');await paint();
 assert.ok(Math.abs(await time()-34)<.06,'Chart midpoint');
 for(const t of [30,32.2,32.55,37.95])await inspect(baseline,t);
 const original=await report(baseline);
 await inspect(baseline,30);await click('#syncPlay');
 await page.waitForFunction(()=>document.querySelector('#syncScrub').valueAsNumber>30.2);
 await click('#syncPlay');await paint();
 const paused=await time();await paint();
 assert.equal(await time(),paused);assert.ok(paused>30&&paused<37.95);

 await el('#syncSelect').selectOption('speed');
 await el('#syncDelay').fill('700');await el('#syncFactor').selectOption('4');
 const slowed={selected:'speed',delayMs:700,factor:4,loss:'gap'};
 await el('#syncLoss').selectOption('gap');await paint();
 await controls(slowed);
 const gap=model(clean,slowed);
 const lost=gap.rows.find(r=>r.id==='speed').aligned.findIndex(s=>s.status==='dropped');
 assert.ok(lost>=0,'Gap should mark dropped readings');
 await inspect(gap,30+lost/20);await report(gap);
 await capture('gap');await capture('phone',phone);await capture('phone-signals',phone,true);
 await el('#syncLoss').selectOption('channel');
 const absent=model(clean,{...slowed,loss:'channel'});
 await inspect(absent,33.5);await report(absent);
 await capture('small',{width:320,height:690});
 await el('#syncLoss').selectOption('none');await el('#syncFactor').selectOption('2');
 await el('#syncExample').selectOption('gaps');await paint();
 const options={...slowed,factor:2,loss:'none'};
 await controls(options);
 const example=model(gaps,options);
 await inspect(example,33.2);await report(example);
 assert.equal(await el(stream('decel')+' .alignedReading').getAttribute('data-status'),'unaligned');
 const sampleFile=page.waitForEvent('download');await click('#sampleCSV');
 assert.ok(readFileSync(await (await sampleFile).path(),'utf8')===gaps,'Incorrect example download');
 await capture('example-gaps');

 await el('#syncDelay').fill('0');await el('#syncFactor').selectOption('1');
 await upload('local.csv',local);
 await el(stream('speed')).waitFor({state:'detached'});
 const importedOptions={...defaults,selected:'foot',delayMs:0};
 await controls(importedOptions);
 const imported=model(local,importedOptions);
 await inspect(imported,32.15);await inspect(imported,32.2);
 assert.equal(await el(stream('foot')+' .rawReading').getAttribute('data-status'),'missing');
 await inspect(imported,32.25);
 assert.equal(await el(stream('foot')+' .alignedReading').getAttribute('data-status'),'unavailable');
 await inspect(imported,32.3);
 const accepted=await report(imported);
 assert.ok(accepted.includes(',foot,user,'));
 await upload('bad.csv','wrong,header\nnot,a-signal');
 await el('#syncError[role=alert]').waitFor();
 assert.ok((await el('#syncError').innerText()).trim());
 await capture('invalid-import');
 assert.equal(await report(imported)===accepted,true,'Invalid upload replaced the accepted dataset');
 await click('#syncReset');await paint();
 await controls(defaults);assert.equal(await time(),32.2);
 assert.equal(await el('#syncExample').inputValue(),'clean');
 assert.equal(await el('#syncError').isVisible(),false);
 assert.ok(await report(baseline)===original,'Reset failed to reproduce the clean report');
 // An ordinary recording starting around 2 s used to yield a blank graph.
 const early=header+'\nspeed,2,scenario,0,20,m/s,10,ok,user\n';
 await upload('two.csv',early);
 await page.waitForFunction(()=>document.querySelector('#syncExample').value==='file');
 assert.equal(await el('#spStart').inputValue(),'2');
 assert.equal(await time(),2);
 assert.equal(await el(stream('speed')+' .alignedReading').getAttribute('data-value'),'36');
 assert.match(await el('#spOverlap').innerText(),/Overlap on 1 of 1/);
 await click('#spNext');assert.match(await el('#spOverlap').innerText(),/No overlap/);
 await click('#spPrev');assert.equal(await time(),2);
 // A native sample falling strictly between grid ticks stays inspectable.
 await upload('fast.csv',header+'\nspeed,2.023,scenario,0,100,m/s,9,ok,user\n');
 await el('#spOverlap').filter({hasText:'No usable grid readings'}).waitFor();
 await click('#spNative summary');
 assert.match(await el('#spOriginal').innerText(),/Recorded 2.023 s.*32.4 km\/h/);
 await upload('unknown.csv',header+'\nspeed,2,device,,20,m/s,7,ok,user\n');
 await el('#spOverlap').filter({hasText:'Alignment unavailable'}).waitFor();
 assert.equal(await el(stream('speed')+' .alignedReading').getAttribute('data-status'),'unaligned');
 assert.equal(await el(stream('speed')+' .rawReading').getAttribute('data-value'),'25.2');
 await capture('unknown-clock',phone);
 await click('#spNative summary');
 for(const at of [2,32]){
  const fixture=eventCSV(at);
  await upload('synthetic-events.csv',fixture);
  await page.waitForFunction(t=>document.querySelector('#spStart').value===String(t),at-2);
  const c={...defaults,selected:'foot',delayMs:0,start:at-2,end:at+6};
  const view=model(fixture,c);
  assert.match(await el('#spEvents').innerText(),/\+150 ms · after/);
  assert.match(await el('#spEvents').innerText(),/-100 ms · before/);
  await inspect(view,at+.5);
  assert.equal(await el(stream('foot')+' .alignedReading').getAttribute('data-status'),'missing');
  await report(view);
  const dl=page.waitForEvent('download');await click('#sampleCSV');
  assert.equal(readFileSync(await (await dl).path(),'utf8'),fixture);
  await capture('events-'+at);
  if(at===2){
   await capture('events-mobile',phone,true);
   await capture('events-small',{width:320,height:690});
  }
 }
 await el('#spStart').fill('30.25');await el('#spLength').fill('4');await click('#spApply');
 await el('#syncLoss').selectOption('gap');
 await inspect(model(eventCSV(32),{...defaults,delayMs:0,selected:'foot',loss:'gap',start:30.25,end:34.25}),32.25);
 assert.equal(await el(stream('foot')+' .alignedReading').getAttribute('data-status'),'dropped');
 await click('#spNext');assert.match(await el('#spOverlap').innerText(),/34.25, 38.25/);
 await click('#spNext');assert.match(await el('#spOverlap').innerText(),/No overlap/);
 await capture('no-overlap');
 await click('#spFit');assert.equal(await el('#spStart').inputValue(),'30');
 await el('#syncExample').selectOption('events');
 assert.equal(await time(),2.1);assert.match(await el('#spEvents').innerText(),/\+150 ms · after/);
 await el('#syncExample').selectOption('file');
 assert.equal(await el('#spStart').inputValue(),'30');
 assert.equal(await el('#syncLoss').inputValue(),'gap');
 await click('#syncReset');
 assert.ok(await el('#syncExample option[value=file]').isDisabled());
 await el('#labClose').tap();await el('#labStudio').waitFor({state:'hidden'});
 assert.deepEqual(errors,[]);
 console.log('Signal synchronization passed. Playback, alignment, sample rates, drops, local CSV import, error recovery, reset and mobile layouts.',dir);
}finally{await browser.close()}
