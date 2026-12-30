import assert from 'node:assert/strict'
import {addPair,designRows,eventSnapshot,evidenceEntry,pairStats,planTrials,scoreTrial,startRun,validateProtocol} from '../wet-design.js'
import {makeRoster,validateRoster,startAssessment,present,noteChoice,interrupt,submitAssessment} from '../wet-comprehension.js'
import {blankStudy,example} from '../wet-example.js'
import {prepareSource} from '../wet-time.js'
import {readTables,validateStudy,writeExcel,writeJSON} from '../wet-io.js'

function check(name,run){run();console.log('PASS J08',name)}
const stamp=ms=>new Date(Date.UTC(2025,0,1)+ms).toISOString()
const answer=(run,confidence=20,rtMs=1250)=>({...run.trials[run.answers.length],confidence,rtMs})
const run=startRun(2,30)
check('seeded order, balanced 2×2 assignments, different training conditions',()=>{
  assert.deepEqual(planTrials(2),planTrials(2))
  assert.equal(planTrials(1).feedback,false)
  assert.equal(planTrials(2).feedback,true)
  assert.notDeepEqual(planTrials(1).trials,planTrials(2).trials)
  for(const phase of ['training','transfer']) {
    const trials=run.trials.filter(c=>c.phase===phase)
    assert.equal(new Set(trials.map(t=>t.lateral+'/'+t.longitudinal)).size,4)
  }
  assert.throws(()=>startRun(0,20))
  assert.throws(()=>startRun(1,-1))
})

check('recorded responses separate confidence, correctness and response times',()=>{
  const noFeedback=startRun(1,0)
  assert.equal(scoreTrial(noFeedback,answer(noFeedback)).trainingFeedback,false)
  const first=scoreTrial(run,answer(run),stamp(0))
  assert.equal(first.correct,true)
  assert.equal(first.confidence,20)
  assert.equal(first.rtMs,1250)
  assert.equal(first.trainingFeedback,true)
  const wrong=answer(run,100,742)
  wrong.lateral=wrong.lateral==='machine'?'human':'machine'
  const second=scoreTrial(run,wrong,stamp(1000))
  assert.equal(second.correct,false)
  assert.equal(second.confidence,100)
  assert.equal(second.longitudinalCorrect,true)
  assert.equal(second.lateralCorrect,false)
  assert.throws(()=>scoreTrial(run,answer(run,101)))
  assert.throws(()=>scoreTrial(run,answer(run,50,-1)))
  assert.equal(run.answers.length,2)
})

check('delayed transfer blocked until exact release and no transfer feedback',()=>{
  scoreTrial(run,answer(run),stamp(2000))
  scoreTrial(run,answer(run),stamp(3000))
  assert.equal(run.releaseAt,stamp(33000))
  assert.throws(()=>scoreTrial(run,answer(run),stamp(32999)),/delay/)
  for(let i=0;i<4;i++) {
    const a=scoreTrial(run,answer(run),stamp(33000+i*500))
    assert.equal(a.trainingFeedback,false)
    assert.equal(a.phase,'transfer')
  }
  assert.throws(()=>scoreTrial(run,{lateral:'human'}))
  validateProtocol({runs:[run]})
  const changed=structuredClone(run)
  changed.answers[0].correct=false
  assert.throws(()=>validateProtocol({runs:[changed]}))
  const changedKey=structuredClone(run)
  changedKey.trials[5].prompt='Different question'
  assert.throws(()=>validateProtocol({runs:[changedKey]}))
})

const codes=Array.from({length:8},(_,i)=>'P0'+(i+1))
const roster={...makeRoster(codes,2,30),at:stamp(0),id:'R-01'}
check('roster balances every order, period and first exposure per feedback group',()=>{
  validateRoster(roster)
  for(const seed of [1,2,1234,4294967295]){
    const r=makeRoster(codes,seed,0)
    assert.deepEqual(r,makeRoster([...codes].reverse(),seed,0))
    assert.equal(new Set(r.assignments.map(a=>a.seed)).size,8)
    for(const feedback of [false,true])for(const phase of ['training','transfer']){
      const rows=r.assignments.filter(a=>a.feedback===feedback).map(a=>a[phase])
      assert.equal(rows.length,4)
      for(let i=0;i<4;i++)assert.equal(new Set(rows.map(s=>s[i])).size,4)
      assert.equal(new Set(rows.flatMap(s=>[s.slice(0,2),s.slice(1,3),s.slice(2,4)])).size,12)
    }
    const partial=makeRoster(codes.slice(0,5),seed,0)
    assert.equal(Math.abs(partial.assignments.filter(a=>a.feedback).length-2.5),.5)
  }
  for(const invalid of [['P','p'],['=P1'],[],[' abc']])assert.throws(()=>makeRoster(invalid,2,0))
  const changed=structuredClone(roster)
  changed.assignments[2].seed++
  assert.throws(()=>validateRoster(changed))
})
const person=roster.assignments.find(r=>r.feedback).participant
const assessment=startAssessment(roster,person,'S01')
const protocol={roster,runs:[assessment],observations:[],windows:[],evidence:[]}
check('coded sessions, interrupted exposure, revised answers, uncertainty and separate first/submit clocks',()=>{
  assert.throws(()=>startAssessment(roster,person,'s01',protocol.runs))
  assert.throws(()=>startAssessment(roster,'UNKNOWN','S01'))
  assert.throws(()=>startAssessment(roster,person,'=01'))
  assert(assessment.trials.some(t=>t.lateral==='human'&&t.availability==='yes'))
  assert(assessment.trials.some(t=>t.lateral==='human'&&t.availability==='no'))
  assert(assessment.trials.every(t=>!/controls|human|machine|active|manual/i.test(t.event)))
  present(assessment,stamp(0))
  noteChoice(assessment,'lateral','machine',211)
  interrupt(assessment,'hidden',350,stamp(350))
  validateProtocol(protocol)
  assert.equal(assessment.answers.length,0)
  for(let i=0;i<8;i++){
    const t=i*2000+(i>=4?30000:0)
    if(i===4)assert.throws(()=>present(assessment,stamp(37499)),/delay/)
    const attempt=present(assessment,stamp(t+500))
    noteChoice(assessment,'lateral','machine',81)
    noteChoice(assessment,'lateral','unsure',160)
    noteChoice(assessment,'longitudinal','human',185)
    noteChoice(assessment,'availability','yes',333)
    assert.throws(()=>submitAssessment(assessment,99,190,stamp(t+690)))
    const answer=submitAssessment(assessment,76,1000,stamp(t+1500))
    assert.equal(attempt.lateralFirst,'machine')
    assert.equal(answer.lateralFirstMs,81)
    assert.equal(answer.lateralBelief,'unsure')
    assert.equal(answer.lateralCorrect,null)
    assert.equal(answer.correct,null)
    assert.equal(answer.trainingFeedback,i<4)
    assert.equal(answer.submissionMs,1000)
    assert.equal(answer.session,'S01')
    assert.equal(answer.condition,'FEEDBACK')
    assert.equal(answer.participant,person)
    assert.equal(answer.trialId,assessment.trials[i].trialId)
  }
  validateProtocol(protocol)
  for(const change of [
    r=>r.attempts[2].lateralFirstMs=9999,r=>r.answers[1].lateralCorrect=false,
    r=>r.trials[0].lane='different',r=>r.answers[2].participant='PXX',r=>r.session='DIFFERENT'
  ]){
    const copy=structuredClone(protocol)
    change(copy.runs[0])
    assert.throws(()=>validateProtocol(copy))
  }
})
const v2={...blankStudy(),protocol}
const workbook=await readTables(new File([await writeExcel(v2,designRows(v2))],'sessions.xlsx'))
assert.deepEqual(workbook.study,v2)
assert.deepEqual(JSON.parse(writeJSON(v2)),v2)
for(const field of ['participant','session','condition','trialId','lateralFirstMs','submissionMs','status','availabilityCorrect'])
  assert(designRows(v2).some(row=>row[4]===field))
console.log('PASS J08 coded session JSON and Excel round trip, response and attempt exports')

const pair={time:1,criterion:'Marker center visible',task:'visibility',setup:'A',target:'Wrist',
  weather:'Dusk',lux:null,eyewear:'None',occlusion:'Wheel',provenance:'SIMULATED'}
const observations=[['yes','no'],['yes','yes'],['no','no'],['no','yes'],['unknown','no'],['no','unknown']].map(([prediction,reference],i)=>
  addPair({...pair,time:i,prediction,reference}))
check('paired reference denominator, false-visible errors, unknowns, measured light kept separate',()=>{
  const light=addPair({...pair,lux:0,prediction:'yes',reference:'yes'})
  const pose=addPair({...pair,task:'pose',prediction:'yes',reference:'unknown'})
  const stats=pairStats([...observations,light,pose])
  assert.equal(stats.length,3)
  assert.equal(stats[0].pair.lux,null)
  assert.equal(stats[1].pair.lux,0)
  const {tp,tn,fp,fn,unknown,falsePositiveRate}=stats[0]
  assert.deepEqual([tp,tn,fp,fn,unknown,falsePositiveRate],[1,1,1,1,2,.5])
  assert.equal(stats[1].falsePositiveRate,null)
  assert.equal(stats[2].falsePositiveRate,null)
  assert.throws(()=>addPair({...pair,lux:-1}))
})

const study=example()
const selected=study.sources[0]
selected.channels.push({key:'tlx_physical',unit:'score',column:selected.headers.length})
selected.headers.push('tlx_physical')
for(const row of selected.rows) row.push(row[0]===6?55:null)
const windows=[eventSnapshot(study.sources.map(prepareSource),'Change',6,2)]
check('half-open event windows split exactly at authority change, missing TLX remains unknown',()=>{
  const metrics=windows[0].metrics
  const lateral=metrics.find(m=>m.key==='lateral_authority')
  const tlx=metrics.find(m=>m.key==='tlx_physical')
  assert.deepEqual(lateral.before.labels,[['human',120]])
  assert.deepEqual(lateral.after.labels,[['machine',120]])
  assert.equal(tlx.before.mean,null)
  assert.equal(tlx.after.mean,55)
  assert.equal(tlx.after.valid,1)
  assert.equal(metrics.some(m=>m.key==='tlx_mental'),false)
  const anchors=study.sources[0].anchors
  assert.notEqual(windows[0].clocks[0].anchors,anchors)
  assert.deepEqual(windows[0].clocks[0].anchors,anchors)
  assert.throws(()=>eventSnapshot([],'Change',6,2))
  assert.throws(()=>eventSnapshot(study.sources.map(prepareSource),'Change',6,-1))
})

const record={variant:'Fictional test rig',software:'demo-1',market:'Example',document:'Fixture edition 1',
  clause:'Fixture item 01',source:'Fictional lab note',status:'unknown',artifact:'',observation:''}
const evidence=[evidenceEntry(record)]
check('evidence requires exact source context, observed items require artifact and observation',()=>{
  assert.throws(()=>evidenceEntry({...record,status:'observed'}))
  assert.throws(()=>evidenceEntry({...record,market:''}))
  assert.throws(()=>evidenceEntry({...record,status:'certified'}))
  evidence.push(evidenceEntry({...record,status:'observed',artifact:'test.csv row 1',observation:'Example event marked'}))
})

const session=blankStudy('Fictional protocol study')
session.protocol={runs:[run],observations,windows,evidence}
check('protocol validation, deterministic report and exact JSON round trip',()=>{
  const copy=JSON.parse(writeJSON(session))
  assert.deepEqual(copy,session)
  assert.deepEqual(designRows(copy),designRows(session))
  assert.equal(new Set(designRows(session).slice(1).map(r=>r[0])).size,4)
  assert(designRows(session).every(r=>r.length===6 && r.every(c=>c===null||typeof c!=='object')))
  copy.protocol.windows[0].metrics[0].after.labels=null
  assert.throws(()=>validateStudy(copy))
})
const bytes=await writeExcel(session,designRows(session))
const restored=await readTables(new File([bytes],'protocol.xlsx'))
assert.deepEqual(restored.study,session)
console.log('PASS J08 protocol workbook and restored embedded study')

if (process.argv.includes('--browser')) {
  const {chromium}=await import('playwright')
  const browser=await chromium.launch()
  try {
    for(const viewport of [{width:1376,height:970},{width:375,height:812}]) {
      const page=await browser.newPage({viewport})
      page.setDefaultTimeout(5000)
      const errors=[]
      page.on('pageerror',e=>errors.push(String(e)))
      const locate=s=>page.locator(s)
      const field=k=>locate('.wd-root [name="'+k+'"]')
      const choose=(k,v)=>field(k).selectOption(v)
      const submit=()=>locate('.wd-stage button.primary').click()
      const tab=async index=>{
        await locate('[data-protocol="'+index+'"]').click()
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
      await page.goto(process.env.PREVIEW_URL?new URL('workbench.html',process.env.PREVIEW_URL).href:new URL('../workbench.html',import.meta.url).href)
      await locate('#sample').click()
      await locate('[data-step="protocols"]').click()
      await tab(0)
      await locate('[data-example]').click()
      await field('seed').fill('2')
      await field('delay').fill('0')
      await submit()
      await choose('participant',person)
      await field('session').fill('S01')
      await submit()
      await locate('[data-next]').click()
      await choose('lateral','unsure')
      await locate('[data-leave]').click()
      assert.match(await locate('.wd-stage').innerText(),/Resume/)
      await locate('[data-resume]').click()
      for(let i=0;i<8;i++) {
        await locate('[data-next]').click()
        await locate('.wd-displays').waitFor()
        const popup=locate('dialog.wd-participant')
        assert.doesNotMatch(await popup.innerText(),/is active|Manual|controls return|S01|FEEDBACK/i)
        assert(await popup.evaluate(d=>d.scrollWidth<=d.clientWidth))
        await choose('lateral','machine')
        await choose('lateral','unsure')
        await choose('longitudinal','human')
        await choose('availability','yes')
        await field('confidence').fill('60')
        await submit()
        if(i<4) await locate('[data-continue]').click()
      }
      assert.match(await locate('.wd-stage').innerText(),/Session complete/)
      await locate('[data-leave]').click()
      assert.match(await locate('.wd-stage').innerText(),/Session results/)
      await choose('participant',person)
      await field('session').fill('S01')
      await submit()
      assert.match(await locate('.wd-alert').innerText(),/already exists/)
      await field('session').fill('S02')
      await submit()
      assert.doesNotMatch(await locate('.wd-stage').innerText(),/Session results|S01/)
      await locate('[data-leave]').click()
      await tab(1)
      for(const [key,value] of Object.entries({criterion:pair.criterion,setup:pair.setup,target:pair.target}))await field(key).fill(value)
      await choose('provenance','SIMULATED')
      await choose('prediction','yes')
      await choose('reference','no')
      await submit()
      assert.match(await locate('.wd-stage tbody').innerText(),/1 \/ 1/)
      await tab(2)
      await locate('[data-event]').selectOption('0')
      await submit()
      assert.match(await locate('.wd-stage tbody').innerText(),/machine × 120/)
      if(process.argv.includes('--inspect')) {
        await page.evaluate(()=>window.scrollTo(0,0))
        console.log((await page.screenshot()).toString('base64'))
      }
      await tab(3)
      for(const [key,value] of Object.entries(record))if(key!=='status')await field(key).fill(value)
      await choose('status','observed')
      await submit()
      assert.match(await locate('.wd-alert').innerText(),/required/)
      await field('artifact').fill('test.csv row 1')
      await field('observation').fill('Example event marked')
      await submit()
      assert.match(await locate('.wd-stage tbody').innerText(),/Example event marked/)
      await locate('[data-step="export"]').click()
      const downloaded=page.waitForEvent('download')
      await locate('#json').click()
      const chunks=[]
      for await(const chunk of await (await downloaded).createReadStream())chunks.push(chunk)
      const exported=JSON.parse(Buffer.concat(chunks).toString('utf8'))
      validateStudy(exported)
      assert.equal(exported.protocol.runs.length,2)
      const first=exported.protocol.runs[0]
      assert.equal(first.answers.length,8)
      assert.equal(first.attempts[0].status,'left')
      assert.equal(first.attempts[1].lateralFirst,'machine')
      assert.equal(first.answers[0].lateralCorrect,null)
      assert(first.answers.every(a=>a.lateralFirstMs<=a.submissionMs&&a.availabilityFirstMs<=a.submissionMs))
      for(const key of ['observations','windows','evidence'])assert.equal(exported.protocol[key].length,1)
      assert.deepEqual(errors,[])
      await page.close()
      console.log('PASS J08 all protocol workflows, timing, validation and export at width',viewport.width)
    }
  } finally {await browser.close()}
}
