import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {studioBrowser} from './studio.mjs';

const isolated=process.argv.includes('--isolated');
const base=isolated?'https://driverscope.test/':process.env.PREVIEW_URL||'http://127.0.0.1:5257/';
const dir='tools/.checks/modal-exchange/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser(),errors=[];
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 if(isolated)await p.route('https://driverscope.test/**',route=>{
  let path=new URL(route.request().url()).pathname.slice(1)||'index.html';
  if(['index.html','workbench.html'].includes(path))path='tools/.checks/modal-temp/'+path;
  else if(!/^assets\/[\w.-]+$/.test(path))return route.fulfill({status:404});
  return route.fulfill({path});
 });
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(18000);
 const q=s=>p.locator(s),click=s=>q(s).click();
 const go=s=>p.goto(new URL(s,base).href,{timeout:90000});
 const download=async s=>{
  const [item]=await Promise.all([p.waitForEvent('download'),click(s)]);
  return readFileSync(await item.path(),'utf8');
 };
 const file=(data,name='input.json')=>q('#cxFile').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(data)});
 async function inspect(target,name){
  for(const [width,height] of [[1440,900],[390,844],[844,390]]){
   await p.setViewportSize({width,height});
   const panel=q(target);await panel.scrollIntoViewIfNeeded();
   const clipped=await panel.evaluate(el=>[el,...el.querySelectorAll('button,select')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.tagName));
   assert.deepEqual(clipped,[],name+' @'+width);
   await p.screenshot({path:dir+name+width+'.png'});
  }
  await p.setViewportSize({width:1440,height:900});
 }
 // Stand-in local voice to verify dispatch and callback times without audio or networking.
 await p.addInitScript(()=>{
  const engine=Object.assign(new EventTarget(),{
   getVoices(){return [{lang:'en-US',localService:true}]},
   speak(u){window.requested=u.text;u.onstart()},cancel(){window.stopped=true}
  });
  Object.defineProperty(window,'speechSynthesis',{value:engine});
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
 });
 await go('?lab=warnings&study=cues');
 await click('#wrCockpit');await click('#wrWindshield');await click('#wrDashboard');await click('#wrSpeech');await click('#wrJudgment');
 await q('#wrSeed').fill('1');await q('#wrSize').selectOption('4');
 for(const [key,value] of [['Person','P01'],['Session','S01'],['Condition','C01']])await q('#wr'+key).fill(value);
 await inspect('#wrSetup','setup');
 await click('#wrPrepare');
 await inspect('#wrCueDisplay','ready');
 await click('#wrStart');
 await q('#wrRoadText:not(:empty)').waitFor();
 assert.equal(await q('#wrDashText').innerText(),'Hold the wheel');
 assert.equal(await p.evaluate(()=>window.requested),'Hold the wheel');
 await p.screenshot({path:dir+'cue.png'});
 await click('#wrTap');await q('#wrBelief').waitFor();
 assert.equal(await p.evaluate(()=>window.stopped),true);
 await inspect('#wrCueDisplay','belief');
 await q('#wrBeliefSteering').selectOption('unsure');
 await q('#wrBeliefPedals').selectOption('system');
 await click('#wrBelief button');await click('#wrStart');await click('#wrEndBlock');await click('#wrResearcher');
 const [header,row,interrupted]=(await download('#wrExportTaps')).trim().split('\r\n').map(s=>s.split(','));
 const r=Object.fromEntries(header.map((k,i)=>[k,row[i]]));
 assert.equal(r.status,'responded');assert.equal(r.steering_match,'');assert.equal(r.pedals_match,'true');
 assert.equal(r.speech_command,'local_request');assert.ok(+r.speech_start_callback_ms>=+r.cue_command_ms);
 assert.equal(r.physical_delivery,'unknown');assert.equal(interrupted[header.indexOf('status')],'interrupted');
 await go('?lab=ar&scene=doors');
 const recipe=await download('#arFile');
 await go('workbench.html?step=carla');
 await click('#cxLog');assert.equal(await q('#cxError').textContent(),'');await click('#cxDetails summary');
 const example=JSON.parse(await download('#cxSave'));
 assert.equal(example.mapping.exported_samples,59);
 assert.equal(example.mapping.ranges.length,2);
 await file(recipe);await q('#cxReplay').waitFor();
 const saved=await download('#cxSave');
 assert.deepEqual(JSON.parse(saved).payload,JSON.parse(recipe));
 await file(saved,'package.json');await q('#cxReplay').waitFor();
 assert.deepEqual(JSON.parse(await download('#cxExtract')),JSON.parse(recipe));
 assert.equal(await download('#cxSave'),saved);
 const road=await download('#cxRoad'),catalog=await download('#cxPath');
 const counts=await p.evaluate(([r,t])=>{
  const xml=s=>new DOMParser().parseFromString(s,'application/xml');
  return [xml(r).querySelectorAll('lane[type=driving]').length,xml(t).querySelectorAll('Vertex').length];
 },[road,catalog]);
 assert.deepEqual(counts,[6,301]);
 await inspect('.wc-exchange','exchange');
 await file('{"schema":"unsupported"}');await q('#cxError').waitFor();assert.equal(await q('#cxDetails').isVisible(),false);
 await file(JSON.stringify(example));await q('#cxAdd').waitFor();await click('#cxAdd');
 await q('#step').getByText(/CARLA · Synthetic route/).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS cockpit commands, mock local speech, judgments, interrupted CSV, AR Save setup → Workbench exchange → original JSON, XML parsing, rejection, restored observer, three layouts');
}finally{await browser.close()}
