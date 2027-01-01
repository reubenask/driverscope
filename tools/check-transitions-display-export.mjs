import {test} from 'node:test'
import assert from 'node:assert/strict'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {contextTracks,csv,workbench} from '../transitions-review.js'
import {readTables,writeJSON} from '../wet-io.js'
import {prepareSource,snapshot} from '../wet-time.js'

const signalAt=signals()
const display=(t,arStyle)=>({t,type:'display',arStyle,playback:'playing'})
async function readCsv(run){
 const {tables:[table]}=await readTables(new File([csv(run)],'drive.csv'))
 const [keys,...rows]=table.rows
 assert.deepEqual(keys.slice(-2),['road','ar_style'])
 return rows.map(row=>Object.fromEntries(keys.map((k,i)=>[k,row[i]])))
}

test('Road and AR tracks retain fractional and simultaneous switches without splitting control conditions',async()=>{
 const drive=drivingSession(preset('commute'),signalAt)
 try{
  const at=drive.road.highwayAt,end=drive.limit()
  const original=workbench(drive.report(end))
  drive.inputs.push(display(.125,'none'),display(at,'line'),display(at,'quiet'),display(end,'all'))
  const run=drive.report(end)
  const [road,ar]=contextTracks(run)
  const spans=track=>track.spans.map(({start,end,value})=>[start,end,value])
  assert.deepEqual(spans(road),[[0,at,'suburb'],[at,end,'highway']])
  assert.deepEqual(spans(ar),[[0,.125,'all'],[.125,at,'none'],[at,end,'quiet']])
  const {study}=await readTables(new File([writeJSON(workbench(run))],'drive.json'))
  assert.deepEqual(study.conditions,original.conditions)
  assert.deepEqual(study.transitions.summary,original.transitions.summary)
  assert.match(study.transitions.windscreen,/driver gaze/)
  const exact=study.annotations.filter(a=>a.type==='state'&&a.label.startsWith('AR setting'))
  assert.deepEqual(exact.map(a=>[a.start,a.end]),[[0,.125],[.125,at],[at,end]])
  const sample=prepareSource(study.sources.find(s=>s.id==='control_samples'))
  const before=snapshot(sample,1).values,after=snapshot(sample,Math.ceil(at)).values
  assert.deepEqual([before.road,before.ar_style],['suburb','none'])
  assert.deepEqual([after.road,after.ar_style],['highway','quiet'])
  const switches=study.sources.filter(s=>s.id.startsWith('control_events_')).flatMap(s=>
   s.rows.filter(row=>row[s.headers.indexOf('event_type')]==='display').map(row=>[row[0],...row.slice(-2)]))
  const expected=[[.125,'suburb','none'],[at,'highway','line'],[at,'highway','quiet'],[end,'highway','all']]
  assert.deepEqual(switches.sort((a,b)=>a[0]-b[0]),expected)
  const rows=await readCsv(run)
  assert.deepEqual(rows.filter(r=>r.event==='display').map(r=>[+r.time_s,r.road,r.ar_style]),expected)
 }finally{drive.dispose()}
})

test('Legacy records without road or AR data stay unknown even when the setup has defaults',async()=>{
 const drive=drivingSession(preset(),signalAt)
 try{
  const run=drive.report(12)
  for(const row of [...run.samples,...run.events]){delete row.road;delete row.arStyle}
  for(const track of contextTracks(run))assert.deepEqual(track.spans.map(s=>s.text),['Unknown'])
  const source=workbench(run).sources.find(s=>s.id==='control_samples')
  assert.ok(source.rows.every(row=>row.at(-1)===null&&row.at(-2)===null))
  assert.ok((await readCsv(run)).every(r=>r.road===''&&r.ar_style===''))
 }finally{drive.dispose()}
})
