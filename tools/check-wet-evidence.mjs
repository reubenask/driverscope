import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import JSZip from 'jszip'
import {studioBrowser} from './studio.mjs'
import {exampleScenarios,scenarioReport,validateScenarios} from '../wet-scenario.js'
import {evidenceStudy,ruleReport,validateAssertions} from '../wet-rules.js'
import {prepareSource} from '../wet-time.js'
import {writeExcel,writeJSON,readTables} from '../wet-io.js'
import {freeze,digest,evidenceChanges} from '../wet-freeze.js'
import {makePack} from '../wet-pack.js'
import {report} from '../wet-report.js'
import {timingExample,timingComparison} from '../wet-timing.js'
const rates=d=>scenarioReport(d).rows.map(r=>r.status)
const inspect=(s,n=0)=>ruleReport(s,s.sources.map(prepareSource)).results[0].rows[n]
test('J15 contextual matches, mismatches and unknowns retained, cohort requires a within-person pair',()=>{
 const d=exampleScenarios(),before=JSON.stringify(d)
 assert.deepEqual(rates(d),['Comparable','Comparable','Comparable','Mismatch','Unknown','Unknown'])
 const {people,matched,A,B,rows}=scenarioReport(d)
 assert.deepEqual([people,matched,A,B],[1,2,1,1])
 assert.equal(rows[2].exclusion,'No comparable partner')
 assert.deepEqual(rows[3].differences,['Traffic'])
 assert.ok(rows[4].unknown[0].includes('Room light'))
 assert.equal(JSON.stringify(d),before)
})
test('J15 tolerance boundaries, zero lux, missing reference, provenance and source version',()=>{
 const d=exampleScenarios(),r=d.runs[0]
 const check=(patch,status)=>{Object.assign(r,patch);assert.equal(rates(d)[0],status)}
 check({cue:1.09,lux:320},'Comparable')
 check({timeError:11},'Unknown')
 check({cue:1.112},'Mismatch')
 check({timeError:null},'Unknown')
 check({cue:1,timeError:0,note:null},'Unknown')
 check({note:'row 1',lux:0},'Mismatch')
 d.plan.lux=0;check({},'Comparable')
 check({provenance:'RECORDED'},'Mismatch')
 check({provenance:'UNKNOWN'},'Unknown')
 check({version:'1.1'},'Mismatch')
 r.timeError=-1
 assert.throws(()=>validateScenarios(d))
})
test('J15 repeated attempts, explicit exclusions, parallel crossover and identity conflicts',()=>{
 const d=exampleScenarios()
 d.runs.push({...d.runs[0],run:'R07'})
 assert.equal(scenarioReport(d).matched,0)
 d.runs[6].exclude='Repeated attempt'
 assert.equal(scenarioReport(d).matched,2)
 d.plan.design='parallel'
 const result=scenarioReport(d)
 assert.equal(result.matched,0)
 assert.equal(result.rows[2].exclusion,'Both arms in parallel design')
 assert.equal(result.rows[1].exclusion,'Both arms in parallel design')
 d.runs[1].person='S04'
 assert.equal(scenarioReport(d).matched,2)
 d.runs[3].exclude='Traffic'
 assert.equal(scenarioReport(d).matched,2)
 d.runs[6].run='R01'
 assert.throws(()=>validateScenarios(d))
})
test('J16 first qualifying observations, bounded uncertainty, censoring, absence and ineligibility',()=>{
 const s=evidenceStudy()
 const r=ruleReport(s,s.sources.map(prepareSource)).results[0]
 assert.deepEqual(r.rows.map(x=>x.status),['Met','Not met','Unknown','Unknown','Ineligible'])
 assert.deepEqual([r.met,r.unmet,r.unknown,r.ineligible,r.evaluable],[1,1,2,1,2])
 assert.equal(r.rows[0].response.index,80)
 assert.equal(r.rows[0].response.raw,10)
 assert.equal(r.rows[0].response.filename,'fictional-stream.csv')
 assert.match(r.rows[2].reason,/incomplete/)
 assert.match(r.rows[3].reason,/boundary/)
 for(const row of s.sources[0].rows)row[2]=0
 assert.equal(inspect(s).status,'Not met')
 s.episodes[0].to=3
 assert.equal(inspect(s).status,'Unknown')
 s.episodes[0].rules[1].eligible='no'
 assert.equal(inspect(s).status,'Ineligible')
})
test('J16 half-open window includes lower, excludes upper. Unknown bounds cannot establish order',()=>{
 const s=evidenceStudy(),r=s.assertions[0]
 r.cue.error=r.response.error=0
 r.startMs=600
 assert.equal(inspect(s).status,'Met')
 r.startMs=0;r.endMs=600
 assert.equal(inspect(s).status,'Not met')
 r.cue.error=1
 assert.equal(inspect(s).status,'Unknown')
 r.cue.error=null
 assert.equal(inspect(s).status,'Unknown')
 r.cue.error=610
 assert.match(inspect(s).reason,/ambiguous/)
 r.cue.error=-1
 assert.throws(()=>validateAssertions([r]))
 r.cue.error=1;r.endMs=0
 assert.throws(()=>validateAssertions([r]))
})
test('J16 source, eligibility, units, contradictions, unsupported evidence and unaligned clocks',()=>{
 const s=evidenceStudy(),r=s.assertions[0]
 r.provenance='RECORDED';assert.equal(inspect(s).status,'Unknown')
 r.provenance='SIMULATED';r.response.unit='deg';assert.equal(inspect(s).status,'Unknown')
 r.response.unit='%';r.response.source='other';assert.equal(inspect(s).status,'Unknown')
 r.response.source=null
 const other=structuredClone(s.sources[0]);other.id='other';other.rows[79][2]=10
 s.sources.push(other)
 s.episodes[0].rules[1].witness='other'
 assert.equal(inspect(s).status,'Unknown')
 assert.equal(inspect(s).evidence[1].alternate.index,79)
 other.provenance='UNKNOWN'
 assert.match(inspect(s).reason,/provenance/)
 s.sources[0].anchors=[]
 assert.match(inspect(s).reason,/clock/)
 r.response.key='applied_brake'
 assert.throws(()=>validateAssertions([r]))
})
test('J16 repeated triggers and the same raw observation used twice cannot inflate the evidence',()=>{
 const s=evidenceStudy()
 s.episodes.push({...structuredClone(s.episodes[0]),id:'copy',run:'Repeat'})
 const result=ruleReport(s,s.sources.map(prepareSource)).results[0]
 assert.equal(result.met,0)
 assert.equal(result.evaluable,1)
 assert.match(result.rows[0].reason,/reused/)
 assert.match(result.rows.at(-1).reason,/reused/)
 s.episodes.pop()
 const r=s.assertions[0]
 r.response.error=r.cue.error=0
 s.sources[0].rows[50][2]=10
 assert.equal(inspect(s).status,'Met') // simultaneous, two different columns
 s.sources[0].channels[0].key='event'
 r.cue.key='event'
 r.response={...r.cue,event:'alert'}
 for(const ep of s.episodes){
  ep.rules[0].key='event'
  ep.rules[1]={...ep.rules[0],event:'alert'}
 }
 assert.equal(inspect(s).status,'Unknown')
 assert.match(inspect(s).reason,/same observation/)
})
test('J03/J16 source clock, origin and time mapping deviations are visible after freeze',async()=>{
 const s=evidenceStudy(),copy=structuredClone(s.sources[0])
 copy.id='braking';s.sources.push(copy)
 s.episodes[0].rules[1].source=copy.id
 s.freeze=await freeze(s,'Two devices','exploratory')
 assert.deepEqual(evidenceChanges(s).changes,[])
 assert.equal(inspect(s).status,'Met')
 for(const [key,value] of [['timeIndex',1],['provenance','UNKNOWN'],['anchors',[{local:0,study:-.8}]]]){
  const previous=copy[key];copy[key]=value
  assert.deepEqual(evidenceChanges(s).changes,['Sources, clocks or mappings'])
  if(key==='anchors')assert.equal(inspect(s).status,'Not met')
  copy[key]=previous
 }
 assert.deepEqual(evidenceChanges(s).changes,[])
})
test('J15–16 deterministic study, frozen definitions, Excel reopen, recalculated ZIP and timing exports',async()=>{
 const s=evidenceStudy(),ps=s.sources.map(prepareSource)
 s.timing={version:1,comparisons:[timingComparison(timingExample())]}
 s.freeze=await freeze(s,'Inspect predeclared deadlines','exploratory',null,'2026-01-01T00:00:00Z')
 const snap=JSON.parse(s.freeze.text)
 assert.equal(snap.assertions[0].endMs,2000)
 assert.equal(snap.scenarioPlan.timeTolerance,100)
 assert.equal(snap.episodeDefinitions.length,5)
 const initial=writeJSON(s)
 const excel=await writeExcel(s,report(s,ps))
 assert.deepEqual((await readTables(new File([excel],'test.xlsx'))).study,s)
 const out=()=>makePack(s,ps,null,'# test')
 const bytes=await out()
 assert.deepEqual(bytes,await out())
 const z=await JSZip.loadAsync(bytes)
 const json=async name=>JSON.parse(await z.file(name).async('string'))
 assert.equal((await json('evidence-rules.json')).results[0].evaluable,2)
 assert.equal((await json('scenarios.json')).review.matched,2)
 assert.deepEqual((await json('evidence-changes.json')).changes,[])
 assert.equal((await json('timing.json')).comparisons.length,1)
 assert.match(await z.file('timing.csv').async('string'),/Nominal order/)
 assert.equal(writeJSON(s),initial)
 s.assertions[0].endMs=400
 assert.equal(JSON.parse(s.freeze.text).assertions[0].endMs,2000)
 assert.equal(await digest(s.freeze.text),s.freeze.digest)
 assert.equal(inspect(s).status,'Not met')
})
if(process.argv.includes('--browser'))test('J15–16 integrated entry, edits, raw time, guardrails, exports and responsive views',async()=>{
 const browser=await studioBrowser()
 const base=process.env.PREVIEW_URL||'http://127.0.0.1:5199/'
 const dir='tools/.checks/workbench/'
 mkdirSync(dir,{recursive:true})
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<600,isMobile:width<600})
   page.setDefaultTimeout(5500)
   const errors=[]
   page.on('pageerror',err=>errors.push(err.message))
   page.on('dialog',d=>d.accept())
   const loc=x=>page.locator(x),click=x=>loc(x).click(),step=s=>click('[data-step='+s+']')
   async function shot(key){
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:dir+key+'-'+width+'.png'})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width+' '+key)
   }
   const download=async sel=>{
    const [file]=await Promise.all([page.waitForEvent('download'),click(sel)])
    return readFileSync(await file.path())
   }
   await page.goto(base+'workbench.html?example=evidence')
   await click('#openEpisodes');await click('#openEvidence')
   assert.equal(await loc('.ev-rule tr').count(),6)
   await shot('rules')
   const out=JSON.parse(await download('#evDownload'))
   assert.equal(out.results[0].unknown,2)
   await click('[data-jump="1.6"]')
   assert.equal(+await loc('[data-time]').first().inputValue(),1.6)
   await step('protocols')
   await click('#protocolFreeze details:first-child summary')
   await loc('#freeze textarea').fill('Review the first qualifying sample in each episode')
   await download('#freeze button')
   await click('#openEvidence')
   assert.match(await loc('#evFreeze').innerText(),/source settings match/)
   await click('[data-edit-rule]')
   await loc('[name=endMs]').fill('0');await click('#evRule .primary')
   assert.match(await loc('#evRule [role=alert]').innerText(),/window/)
   await loc('[name=endMs]').fill('400');await click('#evRule .primary')
   assert.match(await loc('#evFreeze').innerText(),/Event rules/)
   assert.equal((JSON.parse(await download('#evDownload'))).results[0].met,0)
   await step('compare');await click('#openEvidence')
   await shot('matching')
   assert.match(await loc('.ev-body').innerText(),/2 included/)
   await click('.ev-body summary:first-of-type:text("Matching criteria")')
   await click('#evEditPlan')
   for(const k of ['A','B'])assert.equal(await loc('[name='+k+']').isEditable(),false)
   await click('#evPlan [data-cancel]')
   await click('[data-run="3"]');await loc('[name=traffic]').fill('Light');await click('#evRun .primary')
   assert.match(await loc('.ev-body').innerText(),/4 included/)
   assert.match((await download('#evCsv')).toString(),/cue_delta_s/)
   const saved=JSON.parse(await download('#saveStudy'))
   assert.equal(saved.scenarios.runs[3].traffic,'Light')
   assert.equal(saved.assertions[0].endMs,400)
   saved.sources[0].anchors[0].study=.5
   await loc('#files').setInputFiles({name:'retimed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))})
   await loc('.wr-root').waitFor()
   await step('protocols');await click('#openEvidence')
   assert.match(await loc('#evFreeze').innerText(),/Sources, clocks or mappings/)
   await page.goto(base+'workbench.html?step=scenarios')
   await click('#evStart')
   for(const [k,v] of Object.entries(exampleScenarios().plan)){
    if(['design','provenance'].includes(k))await loc('[name='+k+']').selectOption(v)
    else await loc('[name='+k+']').fill(String(v))
   }
   await click('#evPlan .primary');await click('#evAdd')
   await loc('[name=run]').fill('R01');await loc('[name=person]').fill('S01')
   await loc('[name=arm]').selectOption('A')
   await click('#evRun .primary')
   assert.equal(await loc('#evRun [role=alert]').count(),0,await page.locator('#evRun [role=alert]').allTextContents({timeout:300}).then(a=>a.join(' ')))
   assert.equal(JSON.parse(await download('#evJson')).review.unknown,1)
   await click('#evRules');await click('#evAddRule')
   await loc('[name=incident]').fill('Cue');await loc('[name=name]').fill('First')
   await loc('[name=provenance]').selectOption('SIMULATED')
   await click('#evRule .primary')
   assert.match(await loc('.ev-rule').innerText(),/No coded episode/)
   assert.deepEqual(errors,[])
   await page.close()
  }
 }finally{await browser.close()}
})
