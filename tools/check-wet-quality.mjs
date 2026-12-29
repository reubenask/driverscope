import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import JSZip from 'jszip'
import {prepareSource,snapshot,windows} from '../wet-time.js'
import {qualityExample} from '../wet-quality-example.js'
import {qualitySummary,qualityStatus,passQuality} from '../wet-quality.js'
import {readTables,validateStudy,writeExcel,writeJSON} from '../wet-io.js'
import {episodeLedger} from '../wet-episodes.js'
import {profile,analyze,analysisRows} from '../wet-analysis.js'
import {csv,report} from '../wet-report.js'
import {reconstruct} from '../wet-reconstruction.js'
import {makePack} from '../wet-pack.js'
import {linePlot} from '../wet-plots.js'
import {checkPreset,preset} from '../wet-dictionary.js'

const raw=.0033975052533665754,screened=.0033906821630043846
const near=(x,y)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<1e-13, x+' vs '+y)
const recipe={version:1,key:'pupil',sourceId:'eyes',unit:'mm',start:0,end:15,windowSeconds:2}
const result=s=>analyze(s,prepareSource(s.sources[0]),recipe)
const ruleName='PupilDiameterQ > 0 unitless'
test('SIMULATED CSV · 3,840 source rows, 43 rejected, 3,797 retained, means before conversion and after screening',async()=>{
 const study=qualityExample(),source=study.sources[0]
 const data=csv([source.headers,...source.rows])
 const {tables}=await readTables(new File([data],'fictional.csv'))
 const [headers,...rows]=tables[0].rows
 source.headers=headers;source.rows=rows
 const original=writeJSON(study)
 const p=prepareSource(source),c=p.series[0],entry=profile(p).channels[0]
 const info=entry.screening
 assert.deepEqual([p.start,p.end,p.quality.gaps,p.quality.duplicates,p.quality.outOfOrder,p.quality.missingTimes],[0,15,0,0,0,0])
 assert.deepEqual([entry.total,entry.valid,entry.invalid,entry.missing,entry.unknown],[3840,3797,43,0,0])
 assert.deepEqual([info.rawCount,info.validCount,info.unit,info.rule],[3840,3797,'m',ruleName])
 near(info.rawMean,raw);near(info.validMean,screened);near(entry.mean,screened*1000)
 assert.equal(c.values[0],null);assert.equal(Number(source.rows[0][1]),.004)
 assert.equal(Number(source.rows[0][2]),0);assert.equal(snapshot(p,0).values.pupil,null)
 assert.equal(snapshot(p,0).values.quality_score,0)
 const stats=result(study)
 assert.deepEqual(stats.summary.screening,info)
 assert.equal(stats.windows.length,8)
 assert.equal(stats.windows.reduce((t,w)=>t+w.count,0),3797)
 assert.equal(stats.windows.reduce((t,w)=>t+w.quality.invalid,0),43)
 assert.ok(stats.windows.every(w=>w.quality.rule===ruleName))
 assert.equal(stats.windows.at(-1).end,15)
 assert.deepEqual(stats.windows.map(w=>w.count+w.quality.invalid),[512,512,512,512,512,512,512,256])
 near(stats.summary.coverage,3797/3840)
 const legacy=structuredClone(source)
 delete legacy.channels[0].qualityRule
 assert.equal(prepareSource(legacy).series[0].validCount,0)
 assert.equal(writeJSON(study),original)
})
test('SIMULATED codes · 14→3 at 535.79296875, mode −1 at +4.09765625 and 0 at +4.19921875, human input unavailable',()=>{
 const s=qualityExample(),ps=validateStudy(s).sources.map(prepareSource)
 const [cue,first,human]=episodeLedger(s.episodes[0],ps).rows
 assert.deepEqual([cue.status,cue.relative,cue.point.local],['observed',0,535.79296875])
 assert.deepEqual([first.status,first.relative,first.point.local],['observed',4.09765625,539.890625])
 const events=ps[1],t=cue.point.time
 assert.equal(snapshot(events,t-1/256).values.tor,'14')
 assert.equal(snapshot(events,t).values.tor,'3')
 assert.equal(snapshot(events,first.point.time).values.mode,'-1')
 assert.equal(snapshot(events,t+1074/256).values.mode,'-1')
 assert.equal(snapshot(events,t+4.19921875).values.mode,'0')
 assert.equal(530+t+4.19921875,539.9921875)
 assert.equal(human.status,'missing')
 for(const p of ps)assert.ok(!reconstruct(p,snapshot(p,t)).ray)
})
test('Missing, invalid, unknown and zero stay separate in replay, filtered windows and raw exports',()=>{
 const s=qualityExample(),src=s.sources[0]
 src.headers.push('phase');src.channels.push({key:'phase',type:'categorical',unit:'label',column:3})
 src.rateHz=4;src.anchors=[{local:0,study:0}]
 src.rows=[[0,0,.2,'A'],[.25,.004,0,'A'],[.5,.004,null,'A'],[.75,.004,'unknown','A'],[1,null,.4,'A'],[1.25,.004,.8,'B'],[1.5,.003,'bad','B'],[1.75,'not recorded',.9,'A']]
 const c=src.channels[0],p=prepareSource(src)
 assert.deepEqual(src.rows.map((_,i)=>qualityStatus(src,c,i)),['valid','invalid','missing','unknown','missing','valid','unknown','unknown'])
 const st=profile(p).channels[0]
 assert.deepEqual([st.valid,st.missing,st.invalid,st.unknown],[2,2,1,3])
 assert.equal(snapshot(p,0).values.pupil,0)
 const a=analyze(s,p,{key:'pupil',groupBy:'phase',filterValue:'A'})
 assert.deepEqual(a.windows[0].quality,{rule:ruleName,missing:2,invalid:1,unknown:2})
 assert.equal(a.summary.valid,1)
 assert.equal(a.summary.screening.rawCount,4)
 assert.equal(a.summary.screening.validMean,0)
 assert.equal(windows(p,0,2)[0].channels.pupil.quality.unknown,3)
 const audit=analysisRows(s,p,{key:'pupil'})
 assert.deepEqual(audit[2].slice(6),[.004,0,'invalid',ruleName])
 assert.deepEqual(audit[3].slice(6),[.004,null,'missing',ruleName])
 assert.equal(audit[4][8],'unknown')
 assert.deepEqual([true,1,'OK','yes','valid',0,'no',.9,'0.5',null].map(x=>passQuality(x)),[true,true,true,true,true,false,false,false,false,false])
})
test('A duplicated time at the left edge retains each excluded row once, including a partial window',()=>{
 const study=qualityExample(),src=study.sources[0]
 src.rateHz=1;src.anchors=[{local:0,study:0}]
 src.rows=[[0,.001,.6],[0,.002,.8],[1,.003,.9],[2,.004,0],[2,.005,''],[3,.006,.9]]
 const p=prepareSource(src)
 for(const [start,invalid,missing] of [[0,2,0],[2,1,1]]){
  const {summary,windows:[win]}=analyze(study,p,{key:'pupil',start,end:start+1.5})
  assert.deepEqual([summary.invalid,summary.missing,summary.valid],[invalid,missing,1])
  assert.deepEqual([win.quality.invalid,win.quality.missing,win.count],[invalid,missing,1])
 }
 assert.equal(snapshot(p,0).rowIndex,null)
 assert.equal(windows(p,0,4).reduce((n,w)=>n+w.channels.pupil.quality.invalid,0),3)
})
test('A repeating exclusion pattern preserves isolated samples and does not connect through gaps',()=>{
 const study=qualityExample(),src=study.sources[0]
 src.rateHz=100;src.anchors=[{local:0,study:0}]
 for(const length of [2000,8000]){
  src.rows=Array.from({length},(_,i)=>[i/100,.004,1-i%2])
  const p=prepareSource(src),r={...recipe,end:length/100}
  const {summary}=analyze(study,p,r)
  const plot=linePlot(analysisRows(study,p,r),summary,r,[],p,0,String)
  assert.equal(summary.valid,length/2)
  assert.equal((plot.match(/<circle /g)||[]).length,Math.ceil(summary.valid/Math.ceil(summary.valid/1800)))
  assert.ok(!/L\d/.test(plot))
 }
})
test('Predicate validation · missing operator, units, invalid thresholds, extra keys and unsafe column references rejected',()=>{
 const s=qualityExample(),a=s.sources[0],c=a.channels[0]
 const q=c.qualityRule
 for(const patch of [{op:'=='},{unit:''},{unit:'unknown'},{threshold:null},{threshold:'0'},{threshold:NaN},{op:'between'},{op:'between',upper:-1},{kind:'boolean'},{upper:1},{op:'toString'}]){
  c.qualityRule={...q,...patch}
  assert.throws(()=>prepareSource(a));assert.throws(()=>validateStudy(s))
  assert.throws(()=>checkPreset(preset(a),a.headers))
 }
 c.qualityRule=q
 for(const col of [null,1,0,50]){
  c.validityIndex=col;assert.throws(()=>validateStudy(s))
 }
})
test('Screened Study Pack · full report, raw CSV and quality.json, unchanged workbook and deterministic replay',async()=>{
 const s=qualityExample(),ps=s.sources.map(prepareSource),r=report(s,ps)
 const saved=await writeExcel(s,r)
 const restored=(await readTables(new File([saved],'fictional.xlsx'))).study
 assert.deepEqual(restored,s)
 const output=result(s)
 const recipeWithSummary={...recipe,summary:output.summary,columns:s.sources[0].channels}
 const repeat=()=>makePack(s,ps,{recipe:recipeWithSummary,plots:[]},readFileSync('workbench/reproduce.py','utf8'))
 const bytes=await repeat()
 assert.deepEqual(bytes,await repeat())
 const zip=await JSZip.loadAsync(bytes),read=name=>zip.file(name).async('string')
 const quality=JSON.parse(await read('quality.json')).channels[0]
 assert.deepEqual(quality.predicate,s.sources[0].channels[0].qualityRule)
 near(quality.rawMean,raw);near(quality.validMean,screened)
 assert.equal(quality.invalid,43)
 const full=await read('analysis-report.csv')
 assert.ok(full.includes(ruleName))
 const data=await read('analysis.csv')
 assert.ok(data.includes('raw_quality'))
 const dir=mkdtempSync(join(tmpdir(),'quality-'))
 try{
  const path=join(dir,'samples.csv'),plan=join(dir,'recipe.json')
  writeFileSync(path,data);writeFileSync(plan,await read('recipe.json'))
  const check=spawnSync('python3',['workbench/reproduce.py',path,plan],{encoding:'utf8'})
  assert.equal(check.status,0,check.stderr)
  const {summary}=JSON.parse(check.stdout)
  assert.equal(summary.valid,3797);near(summary.mean,1000*screened)
  const changed=analysisRows(s,ps[0],recipe)
  changed[2][7]=0
  for(const rows of [changed,changed.map(r=>r.slice(0,6))]){
   writeFileSync(path,csv(rows))
   const refused=spawnSync('python3',['workbench/reproduce.py',path,plan],{encoding:'utf8'})
   assert.notEqual(refused.status,0);assert.match(refused.stderr,/quality/)
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
})

if(process.argv.includes('--browser'))test('Private example · desktop and phone source profile, recipe, raw row and window downloads, review', async()=>{
 const {studioBrowser}=await import('./studio.mjs')
 const browser=await studioBrowser()
 const base=process.env.PREVIEW_URL||'http://127.0.0.1:5199/'
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.setDefaultTimeout(9000)
   const q=s=>page.locator(s)
   const download=async sel=>{
    const [file]=await Promise.all([page.waitForEvent('download'),q(sel).click()])
    return readFileSync(await file.path(),'utf8')
   }
   await page.goto(base+'workbench.html?example=quality&step=analyze')
   const panel=q('.wq-summary')
   await panel.waitFor()
   assert.match(await panel.innerText(),/3797 samples/)
   assert.ok((await panel.innerText()).includes(ruleName))
   await panel.screenshot({path:'tools/.checks/workbench/quality-summary-'+width+'.png'})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   await q('#aData details summary').click()
   assert.ok((await q('#aData').innerText()).includes(ruleName))
   await q('#aData details summary').click()
   await q('#aResults summary').filter({hasText:'Two-second windows'}).click()
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   const win=await download('#windowCsv'),rows=await download('#rowsCsv'),plan=JSON.parse(await download('#recipe'))
   assert.equal(win.trim().split('\n').length,9);assert.ok(win.includes(ruleName))
   assert.equal(rows.trim().split('\n').length,3841);assert.ok(rows.includes('raw_quality'))
   assert.equal(plan.summary.screening.invalid,43);assert.equal(plan.columns[0].qualityRule.threshold,0)
   await q('#reviewAt').click()
   await q('.wr-root').waitFor()
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})
