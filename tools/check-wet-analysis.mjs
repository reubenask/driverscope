import assert from 'node:assert/strict'
import {analysisRows,analyze,profile} from '../wet-analysis.js'
import {prepareSource} from '../wet-time.js'
import {example} from '../wet-example.js'
import {report,csv} from '../wet-report.js'
import {snapshot,windows} from '../wet-time.js'

const check=(name,fn)=>{fn();console.log('PASS J11',name)}
const near=(actual,expected)=>assert(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8,actual+' vs '+expected)
function source(rows,opts={}) {
  return prepareSource({id:'s',label:'Fictional',provenance:'SIMULATED',headers:['time','speed','mode','brake','ok','label'],
    rows,timeIndex:0,timeUnit:'s',rateHz:1,anchors:[{local:0,study:0}],
    channels:[{key:'speed',column:1,unit:'km/h',validityIndex:4},{key:'mode',column:2,unit:'label'},
      {key:'human_brake',column:3,unit:'%'},{key:'custom_label',column:5,unit:'code',type:'categorical'}],...opts})
}
const rows=[[0,1,'manual',0,1,'01'],[1,2,'manual',null,1,'01'],[2,3,'manual',5,1,'1'],
  [3,4,'combined',10,1,'1'],[4,100,'combined',15,1,'02'],[5,99,'unknown',20,0,'02'],
  [6,'','combined',25,1,'03'],[7,'bad','combined',null,1,'03']]
const p=source(rows)
check('2 s unknown placeholders agree across raw, replay, profiles, Analyze and full report CSV',()=>{
  const raw={id:'flags',label:'Fixture',provenance:'SIMULATED',headers:['time','axis','area'],
    timeIndex:0,timeUnit:'s',rateHz:1,anchors:[{local:0,study:0}],
    rows:[[0,'human','Road'],[1,'unknown','not recorded']],
    channels:[{column:1,key:'lateral_authority',unit:'label'},{column:2,key:'aoi',unit:'label'}]}
  const prepared=prepareSource(raw)
  const study={name:'Quality',code:'Q',schema:'driverscope.wet/1',sources:[raw],conditions:[],annotations:[]}
  const exported=csv(report(study,[prepared]))
  const stats=profile(prepared)
  assert.deepEqual(raw.rows[1],[1,'unknown','not recorded'])
  assert.deepEqual(snapshot(prepared,1).values,{lateral_authority:null,aoi:null})
  for(const [i,s] of prepared.series.entries()) {
    const result=analyze(study,prepared,{key:s.key})
    assert.equal(s.validCount,1)
    assert.equal(stats.channels[i].valid,1)
    assert.equal(result.summary.valid,1)
    assert.equal(result.summary.coverage,.5)
    assert.equal(result.windows[0].count,1)
    assert.equal(result.windows[0].coverage,.5)
    assert.deepEqual(windows(prepared,0,2)[0].channels[s.key],{count:1,mean:null,coverage:.5})
    assert(exported.includes('"flags","SIMULATED","0","2","'+s.key+'","label","1","0.5",""'))
    assert.deepEqual(analysisRows(study,prepared,{key:s.key})[2],[1,1,0,null,null,null])
  }
})
check('linear quartiles, sample SD, outlier retention and denominator accounting',()=>{
  const prior=structuredClone(p.source)
  const result=profile(p)
  assert.deepEqual([result.rows,result.columns,result.nominalHz,result.actualHz,result.effectiveHz],[8,6,1,1,1])
  const speed=result.channels[0]
  assert.deepEqual([speed.min,speed.q1,speed.median,speed.q3,speed.max,speed.iqr,speed.mean],[1,2,3,4,100,2,22])
  // Squared deviations 441 + 400 + 361 + 324 + 6084 = 7610.
  near(speed.sd,Math.sqrt(7610/4))
  assert.deepEqual([speed.total,speed.valid,speed.invalid,speed.missing,speed.outliers],[8,5,2,1,1])
  assert.deepEqual(speed.outlierRows,[4])
  assert.equal(result.channels[1].type,'categorical')
  assert.equal(result.channels[1].valid,7)
  assert.equal(result.channels[1].mean,null)
  assert.deepEqual(p.source,prior)
})
check('native spacing, interruptions, duplicates, out-of-order and unknown alignment',()=>{
  const specimen=source([[0],[2],[1],[2],[null],[3],[5],[8]],{anchors:[]})
  const q=profile(specimen)
  assert.deepEqual([q.duplicates,q.missingTimes,q.outOfOrder,q.gaps],[1,1,1,2])
  near(q.actualHz,1)
  near(q.effectiveHz,5/8)
  near(q.gapStats.mean,2.5)
  near(q.gapStats.median,2.5)
  near(q.gapStats.sd,Math.SQRT1_2)
  assert.equal(q.channels[0].mean,null)
  assert.throws(()=>analyze({},specimen,{key:'speed'}),/Align/)
})
check('half-open windows, event boundaries, pairwise validity, declared group filter',()=>{
  const result=analyze({},p,{key:'speed',groupBy:'mode',pairKey:'human_brake',eventTime:2,eventWidth:2})
  assert.deepEqual(result.windows.map(w=>[w.start,w.end,w.count,w.coverage,w.mean]),[
    [0,2,2,1,1.5],[2,4,2,1,3.5],[4,6,1,.5,100],[6,8,0,0,null]])
  assert.deepEqual(result.groups.map(g=>[g.label,g.summary.valid,g.summary.mean,g.summary.coverage]),
    [['manual',3,2,3/8],['combined',2,52,2/8]])
  assert.equal(result.ungrouped,1)
  assert.deepEqual(result.event.before.mean,1.5)
  assert.deepEqual(result.event.after.mean,3.5)
  assert.equal(result.pairCount,4)
  assert.deepEqual(result.scatter.map(v=>[v.time,v.x,v.y]),[[0,1,0],[2,3,5],[3,4,10],[4,100,15]])
  const selected=analyze({},p,{key:'speed',groupBy:'mode',filterValue:'manual',start:1,end:3,eventTime:1})
  assert.deepEqual([selected.summary.valid,selected.summary.mean,selected.summary.coverage],[2,2.5,1])
  assert.equal(selected.event.before.coverage,null)
  assert.equal(selected.event.after.valid,2)
  assert.equal(selected.groups.length,1)
  const filtered=analyze({},p,{key:'speed',groupBy:'mode',filterValue:'combined',start:0,end:6})
  assert.deepEqual(filtered.windows.map(w=>w.mean),[null,4,100])
  near(filtered.summary.coverage,2/6)
})
check('histogram boundaries, constant and singleton, code labels retain leading zeros',()=>{
  const series=source([[0,0,'a',1,1],[1,1,'b',2,1],[2,2,'c',3,1],[3,2,'d',4,1]])
  assert.deepEqual(analyze({},series,{key:'speed'}).histogram,[
    {start:0,end:1,count:1},{start:1,end:2,count:3}])
  const repeated=analyze({},series,{key:'speed',start:2,end:4})
  assert.deepEqual(repeated.histogram,[{start:2,end:2,count:2}])
  assert.equal(repeated.summary.sd,0)
  assert.equal(analyze({},series,{key:'speed',start:0,end:1}).summary.sd,null)
  const labels=analyze({},p,{key:'custom_label'})
  assert.deepEqual(labels.counts,[{label:'01',count:2},{label:'1',count:2},{label:'02',count:2},{label:'03',count:2}])
  assert.deepEqual(labels.histogram,[])
})
check('unknown rate, group masks, missing ranges and recipe rejection',()=>{
  const sample=source(rows,{rateHz:null})
  const res=analyze({},sample,{key:'speed',groupBy:'mode',start:0,end:5})
  assert.equal(res.summary.coverage,null)
  assert.equal(res.groups[0].summary.coverage,null)
  assert.equal(res.windows.at(-1).end,5)
  const empty=analyze({},p,{key:'speed',start:100,end:102})
  assert.equal(empty.summary.total,0)
  assert.equal(empty.summary.mean,null)
  assert.equal(empty.summary.coverage,0)
  for(const bad of [{start:1,end:1},{key:'not_here'},{groupBy:'speed'},{pairKey:'mode'},
    {filterValue:'manual'},{eventTime:8},{eventTime:1,eventWidth:0}])assert.throws(()=>analyze({},p,{key:'speed',...bad}))
})
check('reproducible six-column export preserves validity, raw row and pair independence',()=>{
  const recipe={key:'speed',groupBy:'mode',pairKey:'human_brake',filterValue:'combined',start:3,end:8}
  const data=analysisRows({},p,recipe)
  assert.deepEqual(data,[
    ['time_s','row_index','valid','value','paired','group'],
    [3,3,1,4,10,'combined'],[4,4,1,100,15,'combined'],[6,6,0,null,25,'combined'],[7,7,0,null,null,'combined']
  ])
  const result=analyze({},p,recipe)
  assert.equal(result.summary.valid,data.filter(r=>r[2]===1).length)
  assert.equal(result.summary.total,data.length-1)
  assert.deepEqual(analysisRows({},p,recipe),data)
  const shuffled=source([rows[1],rows[0],rows[3]])
  assert.deepEqual(analysisRows({},shuffled,{key:'speed'}).slice(1).map(r=>r[1]),[1,0,2])
})
check('20-minute synthetic source, scatter bound, deterministic replay and source isolation',()=>{
  const synthetic=source(Array.from({length:72000},(_,i)=>[i,i%10,i<36000?'manual':'combined',10,1,'control']),
    {rateHz:60,timeUnit:'frame'})
  const result=analyze({},synthetic,{key:'speed',pairKey:'human_brake',groupBy:'mode',eventTime:600})
  assert.equal(result.pairCount,72000)
  assert.equal(result.scatter.length,2000)
  assert.equal(result.scatter[0].rowIndex,0)
  assert.equal(result.scatter.at(-1).rowIndex,71999)
  assert.equal(result.windows.length,600)
  assert.equal(result.windows.every(w=>w.count===120 && w.coverage===1),true)
  near(result.summary.mean,4.5)
  near(result.event.before.mean,4.5)
  near(result.event.after.mean,4.5)
  const study=example()
  const eyes=prepareSource(study.sources[1])
  const recipe={key:'pupil',groupBy:'aoi',start:6,end:12}
  const a=analyze(study,eyes,recipe)
  assert.deepEqual(a,analyze(study,eyes,recipe))
  assert.equal(a.summary.valid,161)
  near(a.summary.coverage,161/180)
  assert.throws(()=>analyze(study,eyes,{key:'pupil',pairKey:'speed'}))
})
