import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';
import {decodeTrace,encodeTrace,preset} from '../environment-study.js';

const root=new URL(process.env.PREVIEW_URL || new URL('../DriverScope.html',import.meta.url));
const link=new URL(root);
link.search='?lab=environment&example=missing&frame=119';
const dir=fileURLToPath(new URL('./.checks/provenance/',import.meta.url));
mkdirSync(dir,{recursive:true});
const desktop={width:1440,height:900},phone={width:390,height:844};
const browser=await studioBrowser();
const page=await browser.newPage({viewport:desktop,hasTouch:true,reducedMotion:'reduce'});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.setDefaultTimeout(30000);
const el=s=>page.locator(s),text=s=>el(s).innerText();
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){
 if(['#envExport','#envReset'].includes(s))await el('#envFiles').click();
 if(['#env119','#env120'].includes(s)&&!await el(s).isVisible())await el('.enInfo').click();
 await el(s).click();await paint();
}
async function seek(n){await el('#envScrub').fill(String(n));await paint()}
async function settings(key,original,replay){
 const values=await el('[data-setting="'+key+'"] td').allTextContents();
 assert.deepEqual(values,[original,replay],key+' comparison at '+await text('#envStamp'));
}
async function detail(name){
 const panel=el('.enEvidence');
 await panel.scrollIntoViewIfNeeded();
 await panel.screenshot({path:dir+name+'.png',scale:'css'});
 assert.equal(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth+2),true);
}

async function inspect(frame,period,original){
 assert.equal(await el('#envScrub').inputValue(),String(frame));
 assert.match(await text('#envStamp'),new RegExp('F'+frame+'\\b'));
 assert.match(await text('#envSource'),/Synthetic/i);
 assert.equal((await text('#envPeriod')).trim(),period);
 const source=await text('#envOriginal'),replay=await text('#envEvent');
 if(original){
  assert.match(source,/Original weather.*Day.*F120\b/i);
 }else{
  assert.match(source,/Original weather\s*·\s*not recorded/i);
  assert.doesNotMatch(source,/Night|Day|Dusk/i);
 }
 if(period!=='Day'){
  assert.match(replay,/Replay override/i);
  assert.match(replay,new RegExp(period+'.*F'+(period==='Night'?0:120)+'\\b'));
 }
 if(frame===119||frame===120){
  const arrival=await text('#envArrival');
  assert.match(arrival,frame===119?/\b4\.10*\b/:/\b4\.020*\b/);
 }
 assert.equal(await text('#envLux b'),'not recorded');
 assert.match(await text('#envActual'),/not recorded/i);
}
async function report(){
 const event=page.waitForEvent('download');
 await click('#envExport');
 const download=await event;
 assert.match(download.suggestedFilename(),/\.json$/i);
 const json=readFileSync(await download.path(),'utf8');
 assert.equal(json,encodeTrace(decodeTrace(json)),'Export should be canonical');
 return json;
}
async function upload(json,name,valid=true){
 const previous=await el('#envNotice').textContent();
 await el('#envImport').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(json)});
 await page.waitForFunction(before=>{
  const notice=document.getElementById('envNotice').textContent;
  return notice.trim()&&notice!==before;
 },previous);
 await paint();
 assert.match(await text('#envNotice'),valid?/loaded/i:/reject/i);
}
async function capture(name){
 await el('#labBody').evaluate(body=>body.scrollTop=0);
 await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});
 const overflow=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('#labStudio,#labBody,#environmentLab,.enInfo,.enInfo span,#envMissing,#environmentLab :is(canvas,button,select,input[type=range])');
  return [...nodes].filter(node=>node.getClientRects().length).flatMap(node=>{
   const r=node.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||node.scrollWidth>node.clientWidth+2
    ?[[node.id||node.className,r.x,r.width,node.scrollWidth]]:[];
  });
 });
 assert.deepEqual(overflow,[],name+' overflow');
}

try{
 await page.goto(link.href,{timeout:90000});
 await el('body[data-ready=yes] #labStudio[open] #envOriginal').waitFor({timeout:90000});
 await paint();await inspect(119,'Night',false);await capture('desktop');
 const initial=await report(),before=JSON.parse(initial);
 assert.equal(before.beforeFirstObservation,'not recorded');
 assert.equal(before.eventsRole,'replay appearance');
 assert.deepEqual(before.sourceWeather,[{frame:120,time:4,settings:preset('Day')}]);
 assert.deepEqual(before.events.map(e=>[e.frame,e.time,e.settings.period,e.edited]),[[0,0,'Night',true],[120,4,'Day',false]]);
 assert.deepEqual(before.arrivals,[{frame:119,time:119/30,arrival:4.1},{frame:120,time:4,arrival:4.02}]);
 await seek(0);await inspect(0,'Night',false);
 await click('#env120');await inspect(120,'Day',true);
 const original=await text('#envOriginal');
 await click('#envAdjust');await click('[data-period="Dusk"]');
 await el('#envRain').fill('72');await paint();
 await inspect(120,'Dusk',true);
 assert.equal(await text('#envOriginal'),original,'Replay edit changed original label');
 await capture('edited');
 await click('.enInfo');
 await settings('period','Day','Dusk');
 await settings('rain','0%','72%');
 await detail('comparison');
 await click('.enInfo');
 const edited=await report(),after=JSON.parse(edited);
 for(const key of ['source','provenance','sourceWeather','arrivals'])assert.deepEqual(after[key],before[key],key+' changed after edit');
 assert.equal(after.events.length,2);
 assert.deepEqual(after.events[0],before.events[0]);
 assert.equal(after.events[1].settings.period,'Dusk');
 assert.equal(after.events[1].settings.rain,72);
 assert.equal(after.events[1].edited,true);
 await click('#env119');await inspect(119,'Night',false);
 assert.equal(edited,await report(),'Seek changed the export');

 await click('#envReset');
 await upload(edited,'edited.json');
 await inspect(0,'Night',false);
 await seek(120);await inspect(120,'Dusk',true);
 assert.equal(await el('#envRain').inputValue(),'72');
 assert.equal(edited,await report(),'Reimport changed the export');
 const broken=JSON.parse(edited);
 broken.sourceWeather[0].time=0;
 await upload(JSON.stringify(broken),'invalid-source-time.json',false);
 await inspect(120,'Dusk',true);
 assert.equal(edited,await report(),'Rejected input replaced the active trace');

 const absent={...before,sourceWeather:[],events:before.events.slice(0,1),provenance:'No weather observations. Synthetic replay.'};
 await upload(JSON.stringify(absent),'absent.json');
 for(const frame of [0,119,120,1139]){await seek(frame);await inspect(frame,'Night',false)}
 assert.deepEqual(JSON.parse(await report()),absent,'Inferred source weather from the replay');
 // A source-only transition must update even when the replay event is unchanged.
 await upload(JSON.stringify({...absent,sourceWeather:[
  {frame:0,time:0,settings:{dash:0,shirt:'Slate',lamps:true}},
  {frame:120,time:4,settings:{rain:0}}
 ]}),'partial.json');
 await click('.enInfo');
 await settings('shirt','Slate','Rust');
 await settings('dash','0%','45%');
 await inspect(0,'Night',false);
 await click('#env120');
 await settings('shirt','not recorded','Rust');
 await settings('period','not recorded','Night');
 await settings('rain','0%','0%');
 await settings('cloud','not recorded','8%');
 assert.match(await text('#envOriginal'),/Partial record.*F120/);
 await click('#env119');
 await settings('rain','not recorded','0%');
 await inspect(119,'Night',false);

 // Also exercise the path that starts without a query string, on a touch viewport.
 await page.setViewportSize(phone);
 await page.goto(root.href,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#group-scenarios');await click('#tool-environment');
 await el('#labStudio[open] #environmentLab').waitFor();
 const details=el('details:not([open])').filter({has:el('#envMissing')});
 if(await details.count())await details.locator('summary').first().click();
 await el('#envMissing').tap();await paint();
 await seek(119);await inspect(119,'Night',false);await capture('phone');
 await el('.enInfo').tap();await el('#env120').tap();await paint();await inspect(120,'Day',true);
 await capture('phone-day');
 assert.equal(await report(),initial,'Menu and deep link load different examples');
 await click('.enInfo');
 await detail('phone-comparison');
 await click('#envMissing');
 assert.equal(await el('#envScrub').inputValue(),'0');
 assert.match(await text('#envOriginal'),/Day.*F0/);
 assert.equal(JSON.parse(await report()).schema,'driverscope.environment.v1');
 assert.deepEqual(errors,[]);
 console.log('Environment provenance passed: late F119, F120 Day retained under Dusk/rain edits, reverse seek, canonical JSON, rejection, absent observations and mobile Labs entry.',{link:link.href,dir});
}finally{await browser.close()}
