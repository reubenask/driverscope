import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {studioBrowser} from './studio.mjs';

const url=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href;
const dir=fileURLToPath(new URL('./.checks/baseline-data/',import.meta.url));
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
page.setDefaultTimeout(30000);
const errors=[],photos=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
page.on('console',m=>{if(m.type()==='error'&&/THREE\.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
const el=s=>page.locator(s),value=s=>el(s).inputValue();
const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
async function click(s){await el(s).click();await paint()}
async function single(frame,weather){
 await el('#envResults').waitFor({state:'hidden'});
 assert.equal(await el('.enFeed:visible').count(),1);
 assert.equal(await value('#envScrub'),String(frame));
 assert.equal(await value('#envLightA'),'Day');
 assert.equal(await value('#envWeatherA'),weather);
}
async function compare(){
 await click('#envCompare');await el('#envResults').waitFor();
 assert.equal(await el('.enFeed:visible,.enCab canvas:visible,.enRoad:visible').count(),0);
 assert.equal(await value('#envTestRun'),'current');
}
async function metric(key){
 const row=el('#envResults tr[data-metric="'+key+'"]:visible');
 assert.ok((await row.locator('th').innerText()).trim(),key+' label');
 const cells=await row.locator('td:visible').allTextContents();
 assert.equal(cells.length,3,key+' baseline / test / difference');
 return cells.map(s=>s.trim().replace(/\s+/g,' '));
}
const positive=['0.00 s','38.00 s','+38.00 s'];
const negative=['38.00 s','0.00 s','−38.00 s'];
const zero=/^[+±]?0(?:\.0+)?(?:\s|$)/;
async function results(rain,mean){
 assert.deepEqual(await metric('rainSeconds'),rain);
 const [base,test,delta]=await metric('meanSpeed');
 assert.equal(base,test,'Rain changed the scripted speed');
 assert.ok(parseFloat(base)>0,'Missing scripted speed');
 assert.match(delta,zero,'Expected zero speed difference');
 if(mean!==undefined)assert.ok(Math.abs(parseFloat(base)-mean)<.051,'Mean speed differs from the exported script');
}
async function exportRun(name){
 await click('#envFiles');
 const [file]=await Promise.all([page.waitForEvent('download'),click('#envCsv')]);
 assert.ok(file.suggestedFilename().endsWith('.csv'));
 const buffer=readFileSync(await file.path());
 const [header,...lines]=buffer.toString('utf8').trimEnd().split('\r\n');
 assert.equal(lines.length,1140);
 const index=header.split(',').indexOf('speed_kmh');
 assert.ok(index>=0);
 const mean=lines.reduce((sum,row)=>sum+Number(row.split(',')[index]),0)/lines.length;
 return {mean,file:{name,mimeType:'text/csv',buffer}};
}
async function load(side,file){
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),el('#env'+side+'Run').selectOption('browse')]);
 await chooser.setFiles(file);
 await page.waitForFunction(id=>document.getElementById(id).value==='file','env'+side+'Run');
 await paint();
}
async function capture(name,width,height){
 await page.setViewportSize({width,height});
 await el('#labBody').evaluate(body=>body.scrollTop=0);await paint();
 await page.screenshot({path:dir+name+'.png',scale:'css'});photos.push(name+'.png');
 const issues=await page.evaluate(()=>{
  const nodes=document.querySelectorAll('html,#labStudio,#labBody,#envResults,#envResults :is(table,th,td,button,select)');
  return [...nodes].filter(n=>n.getClientRects().length).flatMap(n=>{
   const r=n.getBoundingClientRect();
   return r.left< -2||r.right>innerWidth+2||n.scrollWidth>n.clientWidth+2
    ?[[n.id||n.tagName,n.textContent.trim().slice(0,30),r.x,r.width,n.scrollWidth]]:[];
  });
 });
 assert.deepEqual(issues,[],name+' overflow');
 assert.deepEqual(errors,[]);
}

try{
 await page.goto(url,{timeout:90000});
 await el('body[data-ready=yes] #toolsButton').waitFor({timeout:90000});
 await click('#toolsButton');await click('#openLabs');await click('.labTabs [data-lab=environment]');
 await el('#labStudio[open] #environmentLab').waitFor();
 await single(0,'Clear');
 await el('#envWeatherA').selectOption('Rain');await paint();
 await el('#envScrub').fill('180');await paint();await single(180,'Rain');
 await compare();
 assert.equal(await value('#envBaseRun'),'example');
 await results(positive);await capture('desktop',1440,900);
 await click('#envBack');await single(180,'Rain');
 const wet=await exportRun('rain.csv');

 // The frozen baseline must survive a reset of the editable scenario.
 await compare();await results(positive,wet.mean);
 await click('#envPin');await single(180,'Rain');
 await click('#envFiles');await click('#envReset');await single(0,'Clear');
 const dry=await exportRun('clear.csv');
 assert.equal(dry.mean,wet.mean);
 await compare();await results(negative,dry.mean);
 await capture('desktop-pinned',1440,900);

 // Reverse the two inputs using the actual CSV downloads, one side at a time.
 await load('Base',dry.file);
 const equal=await metric('rainSeconds');
 assert.deepEqual(equal.slice(0,2),['0.00 s','0.00 s']);
 assert.match(equal[2],zero);
 await load('Test',wet.file);
 assert.equal(await value('#envBaseRun'),'file');
 assert.equal(await value('#envTestRun'),'file');
 for(const [name,width,height] of [['tablet',820,1180],['phone',390,844],['small',320,690],['landscape',844,390]]){
  await capture(name,width,height);await results(positive,wet.mean);
 }

 // Reject malformed input without replacing any metric or either selection.
 const snapshot=()=>el('#envResults tr[data-metric]').allTextContents();
 const before=await snapshot();
 const rejection=el('#envDataError:visible').filter({hasText:/\S/});
 assert.equal(await rejection.count(),0);
 await el('#envTestFile').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('frame,speed_kmh\r\n0,invalid\r\n')});
 await rejection.waitFor();
 assert.deepEqual(await snapshot(),before);
 assert.equal(await value('#envBaseRun'),'file');
 assert.equal(await value('#envTestRun'),'file');
 await capture('phone-rejected',390,844);await results(positive,wet.mean);
 await click('#envBack');await single(0,'Clear');
 // Open the comparison directly and ensure the displayed data actually
 // comes from the two files, even if a scripted field differs.
 await page.goto(new URL('?lab=environment&compare=data',url).href,{timeout:90000});
 await el('body[data-ready=yes] #envResults').waitFor({timeout:90000});
 assert.equal(await value('#envBaseRun'),'example');
 const [header,...lines]=wet.file.buffer.toString().trimEnd().split('\r\n');
 const speed=header.split(',').indexOf('speed_kmh');
 const simulated=lines.map(line=>{
  const cells=line.split(',');cells[speed]='25';return cells.join(',');
 });
 await load('Test',{name:'synthetic-speed.csv',mimeType:'text/csv',buffer:Buffer.from([header,...simulated].join('\r\n'))});
 const [baseSpeed,testSpeed,change]=await metric('meanSpeed');
 assert.equal(baseSpeed,wet.mean.toFixed(2)+' km/h');
 assert.equal(testSpeed,'25.00 km/h');
 assert.equal(change,'−'+(wet.mean-25).toFixed(2)+' km/h');
 const [table]=await Promise.all([page.waitForEvent('download'),click('#envSummaryCSV')]);
 const csv=readFileSync(await table.path(),'utf8');
 const meanRow=csv.split('\r\n').find(line=>line.startsWith('Mean speed,')).split(',');
 assert.deepEqual(meanRow.slice(1,4),['km/h',String(wet.mean),'25']);
 assert.equal(+meanRow[4],25-wet.mean);
 assert.deepEqual(errors,[]);
 console.log('Baseline data passed via '+url+'. Rain ±38.00 s, unchanged scripted speed, pinned baseline, two CSV imports and rejected input.',{dir,photos});
}finally{await browser.close()}
