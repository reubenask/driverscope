// SYNTHETIC timing stress test. Same transport shape as the requested
// excerpt, with invented headers, readings and missingness. No source records.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blankStudy} from '../wet-example.js'
import {prepareSource,snapshot} from '../wet-time.js'
import {episodeLedger} from '../wet-episodes.js'
import {readTables,validateStudy} from '../wet-io.js'
import {analyze} from '../wet-analysis.js'
import {reconstruct} from '../wet-reconstruction.js'
test('SIMULATED 256 Hz joined grid, coded TOR, mode changes, unavailable input and exact quality denominators',async()=>{
 const study=blankStudy('Fictional 15 seconds','SYN-GRID')
 const hz=256,tor=535.79296875,request=(tor-530)*hz
 const change=request+Math.round(4.10*hz),manual=request+Math.round(4.20*hz)
 for(const [id,n,header,key,unit,value] of [
  ['Vehicle',12,'mode','mode','label',i=>i<change?'assisted':i<manual?'lane keeping':'manual'],
  ['Environment',45,'request','tor','state',i=>i===request?1:0],
  ['EyeTracking',37,'pupil_mm','pupil','mm',i=>i<256?'':i%2?3:4]
 ]){
  const padding=Array.from({length:n-2},(_,i)=>'unused_'+i)
  const text=[['time_s',header,...padding].join(','),...Array.from({length:3840},(_,i)=>[530+i/hz,value(i),...padding.map(()=>0)].join(','))].join('\n')
  const filename='synthetic-'+id+'.csv'
  const {tables}=await readTables(new File([text],filename))
  const [headers,...rows]=tables[0].rows
  assert.equal(rows.length,3840)
  assert.equal(headers.length,n)
  study.sources.push({id,label:id,headers,rows,filename,sheet:'Synthetic',timeUnit:'s',timeIndex:0,rateHz:hz,anchors:[{local:530,study:0}],provenance:'SIMULATED',channels:[{key,column:1,unit}]})
 }
 const ps=validateStudy(study).sources.map(prepareSource)
 const op={id:'a',run:'SYN',incident:'Demo',road:'simulated',mode:'combined',anchor:tor-530,from:-1,to:5,
  rules:[{event:'request',eligible:'yes',key:'tor',value:'1',test:'equals',source:'Environment'},
   {event:'mode',eligible:'yes',key:'mode',test:'change',value:'',source:'Vehicle'},
   {event:'human',eligible:'yes',key:'human_brake',test:'above',value:'0',source:'Vehicle'}]}
 const [cue,first,human]=episodeLedger(op,ps).rows
 assert.equal(cue.relative,0)
 assert.equal(first.relative,1050/256)
 assert.equal(human.status,'missing')
 assert.equal(snapshot(ps[0],manual/hz).values.mode,'manual')
 assert.equal(snapshot(ps[0],(manual-1)/hz).values.mode,'lane keeping')
 assert.equal((manual-request)/hz,1075/256)
 const stats=analyze(study,ps[2],{key:'pupil'})
 assert.equal(stats.summary.mean,3.5)
 assert.equal(stats.summary.valid,3584)
 assert.equal(stats.windows.length,8)
 assert.equal(stats.windows[0].coverage,.5)
 assert.equal(stats.windows.at(-1).count,256)
 for(const p of ps)assert.ok(!reconstruct(p,snapshot(p,7)).ray)
})
