import {studioBrowser} from './studio.mjs';
import {readFileSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/run-review/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const p=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',isMobile:true,hasTouch:true});
const errors=[];
p.on('pageerror',err=>errors.push(err.message));
p.setDefaultTimeout(45000);
const shot=name=>p.screenshot({path:dir+name+'.png',scale:'css'});
const el=s=>p.locator(s);
const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).click();await paint()};
const seek=async t=>{await el('#time').fill(String(t));await paint()};
const csv=async sel=>{
 const [dl]=await Promise.all([p.waitForEvent('download'),tap(sel)]);
 return readFileSync(await dl.path(),'utf8');
};
const phase=name=>el('#orbitWarning[data-phase="'+name+'"]').waitFor({state:'visible'});
try{
 const target=new URL('?view=orbit&mode=Combined%20Support&warning=hands&weather=Day&inspect=stop',root);
 if(process.env.PREVIEW_VERSION)target.searchParams.set('v',process.env.PREVIEW_VERSION);
 await p.goto(target.href,{timeout:90000});await phase('stopped');
 await shot('stop');
 assert.equal(await el('#time').getAttribute('max'),'30');
 await tap('#toolsButton');
 await tap('#present');
 assert.equal(await el('body').getAttribute('data-view'),'torso');
 await shot('4k');
 const [dl]=await Promise.all([p.waitForEvent('download'),tap('#snapshot')]);
 const png=readFileSync(await dl.path());assert.equal(png.readUInt32BE(16),3840);assert.equal(png.readUInt32BE(20),2160);
 await dl.saveAs(dir+'4k-actual.png');
 await tap('#leaveShow');
 await seek(29);
 await phase('braking');
 assert.equal(await el('#velocity').textContent(),'3.6');
 assert.equal(await el('#right').textContent(),'Off wheel');
 assert.equal(await el('#orbitWarning').getAttribute('data-hazards'),'on');
 await shot('rewind');
 await tap('#toolsButton');await tap('#toolsReview');await shot('history');
 const first=await csv('#runCSV');
 assert.ok(first.includes('Emergency braking')&&first.includes('Standstill · Brake hold'));
 await tap('#runEvents [data-event=request]');await phase('request');
 assert.equal(await el('#time').inputValue(),'5');
 await seek(30);await phase('stopped');
 await tap('#runHistory');
 assert.equal(await csv('#runCSV'),first);
 await tap('#runReplay');
 await p.waitForFunction(()=>+document.getElementById('time').value<4);
 await tap('#play');
 assert.equal(await el('#right').textContent(),'Off wheel');
 await seek(6);await tap('#alertRespond');
 await seek(29);
 assert.ok(await el('#orbitWarning').isHidden());
 assert.equal(await el('#velocity').textContent(),'36');
 await tap('#runHistory');
 const updated=await csv('#runCSV');
 assert.ok(updated.includes('Return confirmed')&&!updated.includes('Standstill'));
 await tap('#runNew');
 assert.ok(await el('#orbitWarning').isHidden());
 assert.equal(await el('#time').getAttribute('max'),'38');
 await seek(3);await tap('#supportButton');await tap('[data-support=Manual]');
 await seek(4);await seek(2);
 assert.equal(await el('#supportLabel').textContent(),'Combined Support');
 await seek(4);
 assert.equal(await el('#supportLabel').textContent(),'Manual');
 for(const [width,height] of [[844,390],[568,320],[390,844],[320,690]]){
  await p.setViewportSize({width,height});await paint();
  if(width<height){
   if(await el('#signals').isHidden())await tap('#showSignals');
   assert.ok(await el('#signals').isVisible());
   for(const t of [2,4]){
    await seek(t);
    assert.ok(await el('#signals').evaluate(s=>s.scrollHeight<=s.clientHeight+1),
     'Signal panel must fit without scrolling at '+width+' and '+t+' s');
   }
  }
  if(width>height){
   if(await el('#foldParts').getAttribute('aria-expanded')==='false')await tap('#foldParts');
   const parts=await el('#partList button').evaluateAll(nodes=>nodes.map(b=>{
    const r=b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
   }));
   assert.ok(parts.every(Boolean),'Inspect '+width+' '+parts);
  }
  await shot('controls-'+width);
  await tap('#runHistory');await shot('history-'+width);
  assert.ok(await el('#runReview').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  await tap('#reviewClose');
 }
 await tap('#toolsButton');await tap('#group-interaction');await tap('#tool-interaction');
 await tap('#authorityPlay');await p.waitForFunction(()=>document.getElementById('authorityScrub').valueAsNumber>.2);
 await tap('[data-mode="Pedal Support"]');await tap('#authorityPlay');
 const ax=await csv('#exportInteraction');
 assert.ok(ax.includes('Manual')&&ax.includes('Pedal Support'));
 assert.deepEqual(errors,[]);
 console.log('Verified replay, 4K driver framing and 3840 × 2160 export, CSV identity and branching, mode history, phone controls, Interaction CSV.',root);
}finally{await browser.close()}
