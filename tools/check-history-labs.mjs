import {studioBrowser} from './studio.mjs';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const b=await studioBrowser();
const p=await b.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce'});
p.setDefaultTimeout(45000);
const errors=[];
p.on('pageerror',err=>errors.push(err.message));
const el=s=>p.locator(s);
const paint=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
const tap=async s=>{await el(s).click();await paint()};
const seek=async t=>{await el('#time').fill(String(t));await paint()};
async function load(params){
 await p.goto(new URL('?mode=Combined%20Support&warning=hands&'+params,root).href,{timeout:90000});
 await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
 await paint();
}
async function inspect(){
 assert.equal(await el('#brake').textContent(),'Hold');
 assert.equal(await el('#velocity').textContent(),'0');
 assert.equal(await el('#right').textContent(),'Off wheel');
 await tap('#runHistory');
 const [file]=await Promise.all([p.waitForEvent('download'),tap('#runCSV')]);
 await tap('#reviewClose');
 return readFileSync(await file.path(),'utf8');
}
try{
 await load('inspect=stop');
 const first=await inspect();
 await tap('#toolsButton');await tap('#group-observe');await tap('#tool-cameras');
 await el('#camStudy[data-complete=yes]').waitFor({timeout:90000});
 await tap('[data-side=A] .editLens');
 await el('#sensorFov').waitFor();
 await tap('#openLabs.applying');
 await el('#camStudy[data-complete=yes]').waitFor({timeout:90000});
 await tap('#labClose');
 assert.equal(await inspect(),first);
 await tap('#foldChapters');await tap('#chapters [data-stage="braking"]');
 assert.equal(await el('#time').inputValue(),'25');
 await tap('#alertRespond');await seek(29);
 assert.equal(await el('#velocity').textContent(),'3.6');
 assert.equal(await el('#supportLabel').textContent(),'Pedal Support');
 await seek(24);await seek(29);
 assert.equal(await el('#velocity').textContent(),'3.6');
 assert.equal(await el('#supportLabel').textContent(),'Pedal Support');
 await load('event=Rain&elapsed=150');
 await seek(189);
 const weather=await inspect();
 const end=Number(await el('#time').getAttribute('max'));
 assert.ok(end>180&&end<181);
 await seek(179);await el('#time').press('End');await paint();
 assert.equal(await inspect(),weather);
 await tap('#toolsButton');await tap('#group-scenarios');await tap('#tool-environment');await el('#environmentLab').waitFor();await tap('#labClose');
 assert.equal(await inspect(),weather);
 assert.deepEqual(errors,[]);
 console.log('History kept across camera edits, exact-boundary takeover, fractional end, and Environment lab return.');
}finally{await b.close()}
