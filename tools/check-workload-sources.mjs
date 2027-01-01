import assert from 'node:assert/strict'
import test from 'node:test'
import {drivingSession,preset,signals} from '../transitions-session.js'
import {derive,workloadSource,workloadData,readSource,example} from '../transitions-sources-model.js'
import {resources} from '../wet-dwam-model.js'

const base=signals()
const driver={steering:'Driver',pedals:'Driver',arStyle:'all',arFault:'ok',phase:'driving',arSince:0,modeSince:0}
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-11,a+' vs '+b)
const observed=(n=8)=>{
 const file=example(base,n)
 file.provenance='RECORDED'
 for(const r of file.rows)r.allocation='Manual'
 return file
}
test('Default and zero-assumption scores, windows and fictional avatar are unchanged',()=>{
 const {choose,signalAt}=workloadSource(base)
 assert.equal(signalAt.info().kind,'demo')
 for(const kind of ['demo','hypothetical']){
  choose(kind)
  for(const t of [0,1,2,7,24.1,37,38,39,40]){
   const ref=base(driver,t),actual=signalAt(driver,t)
   assert.equal(actual.row,ref.row)
   assert.equal(actual.local,ref.local)
   assert.deepEqual(actual.score,ref.score)
   assert.deepEqual(signalAt.block(driver,t),base.block(driver,t))
  }
 }
})
test('AR changes perturb only selected inputs before centering, including the expected pupil term',()=>{
 const {choose,signalAt}=workloadSource(base)
 choose('hypothetical',{settings:{pupil:.2,upper:50}})
 assert.equal(signalAt.info().provenance,'SIMULATED')
 const measured=signalAt(driver,8).score,b=base(driver,8).score
 close(measured.V-b.V,.75*.25)
 assert.ok(measured.upper>b.upper)
 close(measured.head,b.head);close(measured.lower,b.lower)
 for(const off of [{arStyle:'none'},{arFault:'off'}]){
  assert.deepEqual(signalAt({...driver,...off},8).score,b)
 }
 assert.equal(signalAt({...driver,arSince:6.1},8).score.V,null)
 assert.equal(signalAt({...driver,phase:'braking'},8).score.head,null)
 assert.equal(signalAt.block({...driver,arSince:6.1},6),null)
 assert.throws(()=>choose('hypothetical',{settings:{head:NaN}}))
 const ref=base.block(driver,36)
 close(signalAt.block(driver,36).V-ref.V,.75*.25)
})
test('A hypothesized display switch excludes the entire crossed 2 s block without changing authority',t=>{
 const {choose,signalAt}=workloadSource(base)
 choose('hypothetical',{settings:{pupil:.1}})
 const d=drivingSession(preset('commute'),signalAt)
 t.after(()=>d.dispose())
 const original=d.report(10)
 d.inputs.push({type:'display',arStyle:'none',t:4.5})
 const edited=d.report(10)
 assert.ok(original.blocks.some(b=>b.start===4))
 assert.deepEqual(edited.blocks.map(b=>b.start),[0,2,6,8])
 assert.equal(edited.samples[5].V,null)
 assert.deepEqual(edited.samples.map(s=>s.steering),original.samples.map(s=>s.steering))
})
test('Recorded data uses absolute source seconds, independent region validity and known pooled scale',()=>{
 const file=observed(44)
 file.scales.V[2]*=2
 for(const {conditions} of file.rows){
  for(const [mode,s] of Object.entries(conditions))Object.assign(s,{pupil:mode==='Manual'?.4:0,pupilBins:5,fixation:.5,visits:1,blinkEnds:0,coverage:.8})
 }
 file.rows[1].conditions.NOP.motion.head=null
 file.rows[3].conditions.Manual.motion.upper[3]=null
 file.rows[5].conditions.Manual.coverage=null
 const {choose,signalAt}=workloadSource(base)
 choose('recorded',{data:readSource(JSON.parse(JSON.stringify(file)))})
 assert.equal(signalAt.info().provenance,'RECORDED')
 assert.equal(signalAt.info().exportable,false)
 const value=t=>signalAt(driver,t).score
 close(value(2).V,.1875)
 assert.equal(value(2).head,null)
 assert.ok(Number.isFinite(value(2).upper))
 assert.equal(value(4).upper,null)
 assert.equal(value(6).V,null)
 assert.ok(Number.isFinite(value(6).lower))
 close(value(38).V,.1875)
 assert.equal(value(45).head,null)
 const row=signalAt.block(driver,2)
 assert.equal(row.upper,null)
 assert.ok(Number.isFinite(row.lower))
})
test('Gaps, missing references and conflicting allocation stay unknown and never fill from the avatar',()=>{
 const file=observed(10)
 file.rows[1].allocation=null
 file.rows[5].allocation='NOP'
 file.rows[9].conditions.LKA=null
 file.rows.splice(3,1)
 const {choose,signalAt}=workloadSource(base)
 choose('recorded',{data:readSource(file)})
 assert.equal(signalAt.info().gaps,1)
 for(const t of [2,4,5,6,7,10])for(const k of resources)assert.equal(signalAt(driver,t).score[k],null)
 assert.ok(Number.isFinite(signalAt(driver,8).score.head))
 assert.equal(signalAt({...driver,steering:'System',pedals:'System'},8).score.head,null)
})
test('Malformed scales, units, times, provenance and indicators are rejected before scoring',()=>{
 const source=observed()
 for(const change of [
  f=>f.units.pupil='mm',f=>f.scope='mixed',f=>f.clock='ms',f=>f.scales.V[0]=0,
  f=>f.rows[3].t=2,f=>f.rows.reverse(),f=>f.rows[3].t=3.1,f=>f.rows[4].conditions.Manual.visits='0',
  f=>f.rows[3].conditions.ACC.motion.head=[1,2],f=>f.rows[2].conditions.Manual.motion.head[1]=-2,
  f=>f.rows[3].conditions.ACC.coverage=1.1,f=>f.rows[2].allocation='demo',
  f=>delete f.rows[1].conditions.LKA,f=>f.rows[0].conditions.ACC.pupilBins=6
 ]){
  const f=structuredClone(source)
  change(f)
  assert.throws(()=>readSource(f))
 }
})
test('Live ingestion waits for completed seconds, rejects duplicate, future and stale data, and exports only derived scores',()=>{
 const file=observed()
 const data=workloadData(file)
 const {choose,signalAt,invalidate}=workloadSource(base)
 choose('live',{data})
 assert.throws(()=>data.append(file.rows[0],.99))
 data.append(file.rows[0],1.01)
 assert.throws(()=>data.append(file.rows[0],1.5))
 assert.throws(()=>data.append(file.rows[1],4))
 assert.equal(signalAt(driver,2).score.head,null)
 data.append(file.rows[1],2)
 file.rows[1].conditions.Manual.motion.head[0]=null
 invalidate()
 const scores=signalAt(driver,2).score
 assert.ok(Number.isFinite(scores.head))
 assert.equal(signalAt.info().provenance,'LIVE')
 const report=derive(signalAt.info(),[{...scores,t:2,private:'do not export',person:'example'}])
 assert.deepEqual(Object.keys(report.samples[0]),['t','V','head','upper','lower','motionEnd'])
 assert.doesNotMatch(JSON.stringify(report),/private|person|do not export/)
 choose('live',{data:workloadData(example(base,3))})
 assert.equal(signalAt.info().provenance,'SIMULATED')
})
