import assert from 'node:assert/strict';
import {blankStudy} from '../wet-example.js';
import {prepareSource,snapshot} from '../wet-time.js';
import {reconstruct} from '../wet-reconstruction.js';
import {annotate} from '../wet-review.js';
import {episodeLedger,episodeCSV} from '../wet-episodes.js';
import {qualityLabel} from '../wet-quality.js';

const study=blankStudy('Fictional quality checks','SIM-Q');
const qualityRule={kind:'numeric',unit:'points',op:'>=',threshold:80};
const source={id:'q',label:'Synthetic controls',filename:'fictional.csv',sheet:'Signals',provenance:'SIMULATED',
  timeIndex:0,timeUnit:'s',rateHz:1,anchors:[{local:0,study:0}],
  headers:['time','wheel','brake','quality','speed','flag'],
  channels:[
    {key:'wheel_angle',column:1,unit:'deg',validityIndex:3,qualityRule},
    {key:'human_brake',column:2,unit:'%',validityIndex:3,qualityRule},
    {key:'speed',column:4,unit:'m/s',validityIndex:5}],
  rows:[[0,40,22,'79.90',10,1],[1,30,23,null,10,0],[2,11,24,'<bad>',10,true],
    [3,-20,25,80,10,'OK'],[4,10,26,81,10,'yes']]};
const episode={id:'a',run:'R1',incident:'Pulse',road:'Fictional',mode:'unknown',anchor:0,from:0,to:5,
  rules:[{event:'human',key:'human_brake',test:'above',value:'5',source:'q',eligible:'yes'}]};
study.sources=[source];
study.episodes=[episode];
const raw=JSON.stringify(study),p=prepareSource(source);
const scene=t=>reconstruct(p,snapshot(p,t)).controls;
assert.deepEqual([0,1,2,3,4].map(t=>scene(t).wheel_angle),[null,null,null,-20,10]);
assert.deepEqual([0,1,2,3].map(t=>scene(t).speed),[36,null,36,36]);
const notes=blankStudy();
annotate(notes,{type:'point',start:0,label:'Check'},0,5,false,[p]);
assert.deepEqual(notes.annotations[0].evidence.start[0].valid,['speed']);
const ledger=episodeLedger(episode,[p]),row=ledger.rows[0];
assert.equal(row.status,'censored');
assert.equal(row.point.index,3);
assert.equal(row.point.flag,80);
assert.deepEqual(ledger.sequence,[]);
assert.deepEqual(Object.entries(row.screening.excluded).map(([k,v])=>[k,v.count,v.first.raw,v.first.flag]),
  [['invalid',1,22,'79.90'],['missing',1,23,null],['unknown',1,24,'<bad>']]);
const label=qualityLabel(source,source.channels[1]);
assert.ok(episodeCSV([ledger]).includes(label));
const rejected=episodeLedger({...episode,to:3},[p]).rows[0];
assert.equal(rejected.status,'missing');
assert.equal(rejected.point,undefined);
const clean={...episode,from:3};
const observed=episodeLedger(clean,[p]).rows[0];
assert.equal(observed.status,'observed');
const verified={...clean,verified:[{event:'human',signature:observed.signature,at:'2026-01-01'}]};
assert.ok(episodeLedger(verified,[p]).rows[0].verifiedAt);
const changed=structuredClone(source);
changed.channels[1].qualityRule.threshold=79;
assert.equal(episodeLedger(verified,[prepareSource(changed)]).rows[0].verifiedAt,null);
assert.equal(JSON.stringify(study),raw);
console.log('PASS screened wheel, independent Boolean speed, annotation validity, exclusions, signatures, CSV and unchanged raw values');

if(process.argv.includes('--browser')){
  const {studioBrowser}=await import('./studio.mjs');
  const browser=await studioBrowser();
  try{
    for(const width of [1440,390,320]){
      const page=await browser.newPage({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600});
      page.setDefaultTimeout(7500);
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      const el=s=>page.locator(s);
      const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
      await page.goto(new URL('workbench.html',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href);
      await el('#files').setInputFiles({name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(raw)});
      const wheel=el('.wr-sample').first();
      await wheel.waitFor();
      for(const [t,status] of ['invalid','missing','unknown','valid'].entries()){
        if(t)await el('[data-next]').click();
        const check=wheel.locator('.wr-check');
        assert.equal(await check.getAttribute('data-quality'),status);
        assert.ok((await check.textContent()).includes(label));
        assert.ok((await check.textContent()).includes(String(source.rows[t][3]??'(blank)')));
        assert.equal(await wheel.locator('.wr-raw').textContent(),source.rows[t][1]+' deg');
        assert.equal(await wheel.locator('.wr-value').textContent(),t===3?'-20 deg':'—');
        assert.equal(await el('.wrc-wheel svg').isVisible(),t===3);
        assert.ok(await fits());
      }
      await el('#openEpisodes').click();
      assert.equal(await el('.we-result').textContent(),'Censored');
      assert.equal(await el('[data-verify]').count(),0);
      const excluded=el('.we-excluded');
      await excluded.locator('summary').first().click();
      const proof=excluded.locator('[data-quality=invalid]');
      await proof.locator('summary').click();
      assert.ok((await proof.innerText()).includes(label));
      assert.match(await proof.innerText(),/Raw 22 % · Quality 79\.90/);
      assert.equal(await el('bad').count(),0);
      assert.ok(await fits());
      await proof.locator('button').click();
      assert.equal(await wheel.locator('.wr-check').getAttribute('data-quality'),'invalid');
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('PASS local JSON import, replay, excluded evidence and return to source at 1440, 390 and 320 px');
  }finally{await browser.close()}
}
