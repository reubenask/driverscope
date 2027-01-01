// Run with node tools/check-dwam-model.mjs. Only the built-in D01 demonstration.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeLiveDrive} from '../wet-dwam-signals.js'
import {association, body, completeDrive, defaults, demoScales, estimate, fit, missingAt,
  modes, normalWeights, regionalAssociation, resources, unitLabels} from '../wet-dwam-model.js'

const close = (actual, expected, tolerance = 1e-11) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, actual + ' vs ' + expected)
const sum = a => a.reduce((s,v) => s + v,0)
const allScores = result => resources.map(key => result[key])
const drives = Object.keys(modes).map(mode => makeLiveDrive(42,'D01',mode))
const model = fit(defaults(),drives)
const [manual] = drives
const custom = weights => ({...defaults(),profile:'custom',weights:{...defaults().weights,...weights}})

// Frozen synthetic widths. Never estimate them from a single participant's
// four conditions. The independent oracle starts at physical units per second.
const demo={V:[.12,.18,.20,12],head:[.09,3,1.7],
  upper:[.004,.005,.43,.43,.42,.42],lower:[.007,.012,.65]}
const entered={V:[.08,.12,.15,7],head:[.04,2,1.5],
  upper:[.005,.002,.41,.51,.52,.36],lower:[.009,.008,.71]}
function observed(row,key,end,horizon) {
  if(key==='V'){
    const secs=row.series.slice(Math.max(0,end-horizon),end)
    const avg=name=>sum(secs.map(s=>s[name]))/secs.length
    const pupil=sum(secs.map(s=>s.pupilBins*s.pupil))/sum(secs.map(s=>s.pupilBins))
    return [avg('fixation'),avg('visits'),pupil,60*avg('blinkEnds')]
  }
  const boundary=end-end%2
  const secs=row.series.slice(Math.max(0,boundary-horizon),boundary)
  return secs[0].motion[key].map((_,j)=>{
    let total=0
    for(let i=0;i<secs.length;i+=2){
      total+=Math.log(1+.5*(secs[i].motion[key][j]+secs[i+1].motion[key][j]))
    }
    return total/(secs.length/2)
  })
}
function expected(row,key,recipe,sd=demo,end=38,horizon=38,rows=drives) {
  const values=observed(row,key,end,horizon)
  const cells=rows.map(d=>observed(d,key,end,horizon))
  const weights=recipe.weights[key]
  const items=values.map((value,i)=>{
    const center=sum(cells.map(cell=>cell[i]))/4
    const direction=key==='V'?[1,-1,1,-1][i]:1
    const weight=direction*weights[i]/sum(weights)
    const z=(value-center)/sd[key][i]
    return {value,center,sd:sd[key][i],weight,z,contribution:z*weight}
  })
  return {items,score:sum(items.map(c=>c.contribution))}
}

test('Only D01 in four separate 38-second illustrations, with no questionnaire or group evaluation', () => {
  assert.deepEqual(Object.keys(modes),['Manual','ACC','LKA','NOP'])
  assert.deepEqual(resources,['V','head','upper','lower'])
  assert.deepEqual(unitLabels,{V:['ratio','/s','mm','/min'],head:['rad/s','°/s','°/s'],
    upper:['m/s','m/s','°/s','°/s','°/s','°/s'],lower:['m/s','m/s','°/s']})
  assert.equal(model.scaleSource,'simulated')
  assert.deepEqual(demoScales,demo)
  assert.throws(() => makeLiveDrive(42,'D02','Manual',38))
  assert.throws(() => makeLiveDrive(42,'D01','Manual',39))
  assert.throws(() => makeLiveDrive(42,'D01','Unknown',38))
  assert.ok(!('evaluation' in model) && !('rows' in model))
  for (const row of drives) {
    assert.equal(row.id,'D01')
    assert.equal(row.seconds,38)
    assert.equal(row.series.length,38)
    assert.ok(!('S' in row) && !('S' in completeDrive(row,38,model)))
  }
})

test('Invalid clock input cannot advance replay or unlock the completed summary', () => {
  for (const t of [NaN,Infinity,-Infinity,null,undefined,'38']) {
    assert.equal(completeDrive(manual,t,model),null)
    assert.throws(()=>estimate(manual,t,model),/Elapsed time/)
  }
})

test('The 38 s summary reproduces raw eye totals and all 12 independently processed motion indicators', () => {
  for (const row of drives) {
    assert.equal(completeDrive(row,37.999,model),null)
    assert.equal(completeDrive({series:row.series.slice(0,37)},38,model),null)
    const result = completeDrive(row,38,model)
    assert.equal(result.eyeSeconds,38)
    assert.equal(result.windows,19)
    assert.equal(result.blinks,row.blinkRanges.length)
    assert.equal(result.visits,sum(row.series.map(s=>s.visits)))
    for (const key of ['FR','VR','PS','BR','coverage']) close(result[key],row[key])
    for (const key of body) row[key].forEach((v,i)=>close(result.rawMotion[key][i],v))
    assert.equal(result.provisional,false)
    assert.equal(result.motionEnd,38)
    for (const key of resources) close(result[key],expected(row,key,defaults()).score)
  }
})

test('Each isolated eye indicator has its prescribed sign. Unequal regional weights use within-region sums', () => {
  for (let i=0;i<4;i++) {
    const recipe = custom({V:[0,1,2,3].map(j=>j===i?100:0)})
    // The native demo has the same total blink count in every mode.
    // Introduce a controlled change so that the BR sign is also testable.
    const rows=structuredClone(drives)
    rows[0].series[0].blinkEnds+=1
    const r = completeDrive(rows[0],38,fit(recipe,rows))
    close(r.V,expected(rows[0],'V',recipe,demo,38,38,rows).score)
    close(r.components.V[i].weight,[1,-1,1,-1][i])
    if(i===3)assert.ok(r.V<0)
  }
  const recipe = custom({V:[2,3,7,9],head:[0,1,9],upper:[1,2,3,4,5,6],lower:[5,0,3]})
  const snapshot = structuredClone(recipe)
  const weighted = fit(recipe,drives)
  assert.deepEqual(recipe,snapshot)
  for (const key of resources) close(sum(weighted.weights[key]),1)
  for (const row of drives) {
    const result = completeDrive(row,38,weighted)
    for (const key of resources) close(result[key],expected(row,key,snapshot).score)
  }
  recipe.weights.V[0] = 0
  assert.deepEqual(weighted.recipe,snapshot)
  assert.deepEqual(fit(defaults(),drives),model)
})

test('Both scale sources reproduce all components, four-condition centers and signed deltas vs manual', () => {
  for(const scales of [null,entered]){
    const sd=scales??demo
    for(const recipe of [defaults(),custom({V:[3,2,1,4],head:[1,0,5],upper:[1,0,0,2,1,3],lower:[1,2,0]})]){
      const calibrated=fit(recipe,[...drives].reverse(),scales)
      assert.equal(calibrated.scaleSource,scales?'entered':'simulated')
      const results=drives.map(row=>completeDrive(row,38,calibrated))
      for(const key of resources){
        close(sum(results.map(r=>r[key])),0)
        const baseline=expected(manual,key,recipe,sd)
        results.forEach((r,j)=>{
          const oracle=expected(drives[j],key,recipe,sd)
          close(r[key],oracle.score)
          close(r.delta[key],oracle.score-baseline.score)
          assert.equal(r.components[key].length,oracle.items.length)
          oracle.items.forEach((item,i)=>{
            const c=r.components[key][i]
            for(const [name,v] of Object.entries(item))close(c[name],v)
            close(c.delta,item.contribution-baseline.items[i].contribution)
          })
        })
      }
    }
  }
})

test('Pooled standard deviations must be complete, finite and positive. The fitted widths are copied', () => {
  for(const key of resources){
    for(const bad of [null,undefined,[],[1],...[null,NaN,Infinity,-1,0,'1'].map(v=>[v,...entered[key].slice(1)])]){
      assert.throws(()=>fit(defaults(),drives,{...entered,[key]:bad}),/positive pooled/)
    }
  }
  const input=structuredClone(entered)
  const calibrated=fit(defaults(),drives,input)
  input.V[0]=42
  close(completeDrive(manual,38,calibrated).V,expected(manual,'V',defaults(),entered).score)
})

test('No scores or deltas without four matched modes from the same driver', () => {
  for(const rows of [[],drives.slice(0,3),[...drives,manual],[...drives.slice(0,3),manual],
    [...drives.slice(0,3),{...drives[3],id:'D02'}],[...drives.slice(0,3),{...drives[3],mode:'other'}],
    [...drives.slice(0,3),{...drives[3],series:drives[3].series.slice(0,4)}]]){
    const calibrated=fit(defaults(),rows)
    for(const r of [estimate(manual,10,calibrated),completeDrive(manual,38,calibrated)]){
      assert.ok(allScores(r).every(x=>x===null))
      assert.ok(resources.every(k=>r.delta[k]===null&&r.reasons[k]&&!r.components[k]))
      assert.ok(Number.isFinite(r.FR)&&Number.isFinite(r.rawMotion.lower[1]))
    }
  }
})

test('Custom weights reject an empty region, wrong length, non-numeric, negative and oversized values', () => {
  for (const key of resources) {
    const zero = defaults().weights[key].fill(0)
    assert.throws(()=>normalWeights(custom({[key]:zero})))
    for (const bad of [[],[1],...[null,'1',NaN,Infinity,-1,101].map(v=>[v,...zero.slice(1)])]) {
      assert.throws(()=>fit(custom({[key]:bad})))
    }
  }
})

test('No future signal, completed-drive total or future calibration enters any closed-second estimate', () => {
  const before = structuredClone(demoScales)
  for (const horizon of [2,6,10,38]) {
    for (let t=0;t<=38;t++) {
      const prefix=drives.map(({id,mode,series})=>({id,mode,series:series.slice(0,t)}))
      const asOf=fit(defaults(),prefix)
      for(const [j,row] of drives.entries()){
        const actual = estimate(row,t+.999,model,horizon)
        assert.deepEqual(actual,estimate(prefix[j],t,asOf,horizon))
        assert.equal(actual.provisional,true)
        assert.equal(actual.t,t)
        assert.equal(actual.eyeSeconds,Math.min(t,horizon))
        assert.equal(actual.windows,Math.floor(Math.min(t,horizon)/2))
        assert.equal(actual.motionEnd,t<2?null:t-t%2)
        if(t>=2)for(const k of resources){
          const target=expected(row,k,defaults(),demo,t,horizon).score
          close(actual[k],target)
          close(actual.delta[k],target-expected(manual,k,defaults(),demo,t,horizon).score)
        }
      }
    }
  }
  assert.deepEqual(demoScales,before)
  assert.throws(()=>estimate(manual,10,model,3))
})

test('Two closed seconds are required. Even at odd timestamps only completed pairs feed motion', () => {
  for (const t of [0,.999,1,1.999]) assert.ok(allScores(estimate(manual,t,model)).every(v=>v===null))
  assert.ok(allScores(estimate(manual,2,model)).every(Number.isFinite))
  const r=estimate(manual,5,model,6)
  assert.equal(r.eyeSeconds,5)
  assert.equal(r.windows,2)
  for (const k of body) r.rawMotion[k].forEach((value,i)=>{
    const sample=t=>manual.series[t].motion[k][i]
    const pair=t=>Math.log(1+(sample(t)+sample(t+1))/2)
    close(value,(pair(0)+pair(2))/2)
    assert.equal(value,estimate(manual,4,model,6).rawMotion[k][i])
  })
})

test('The dropout is [14,18). Streams recover independently after two complete seconds with no bridging', () => {
  for (const gap of ['eye','body','all']) {
    const keys = gap==='all'? resources : gap==='eye'? ['V'] : body
    const unaffected = resources.filter(key=>!keys.includes(key))
    for (let t=0;t<=38;t++) {
      for (const stream of ['eye','body']) {
        assert.equal(missingAt(t,gap,stream),(gap==='all'||gap===stream) && t>=14 && t<18)
      }
      const r=estimate(manual,t,model,6,gap), clean=estimate(manual,t,model)
      for (const k of unaffected) assert.equal(r[k],clean[k])
      for (const k of keys) {
        if (t<=14 || t>=24) assert.equal(r[k],clean[k])
        else if (t<20) assert.equal(r[k],null)
        else assert.ok(Number.isFinite(r[k]))
      }
    }
    const summary=completeDrive(manual,38,model,gap)
    for (const k of keys) assert.equal(summary[k],null)
    for (const k of unaffected) close(summary[k],expected(manual,k,defaults()).score)
  }
})

test('Missing pupil bins, invalid samples and a broken clock stay missing. True zeros remain observable', () => {
  const testSeries=changes=>({...manual,series:manual.series.slice(0,2).map(s=>({...s,...changes}))})
  const zero=estimate(testSeries({visits:0,blinkEnds:0,fixation:0,pupil:0,pupilBins:5}),2,model)
  assert.deepEqual([zero.FR,zero.VR,zero.PS,zero.BR],[0,0,0,0])
  assert.ok(Number.isFinite(zero.V))
  for (const changes of [{pupil:null,pupilBins:0},{pupil:null,pupilBins:1},{coverage:0},
    {visits:null},{fixation:NaN},{blinkEnds:null}]) {
    const r=estimate(testSeries(changes),2,model)
    assert.equal(r.V,null)
    assert.ok(body.every(k=>Number.isFinite(r[k])))
  }
  const partial=testSeries({})
  Object.assign(partial.series[0],{pupil:null,pupilBins:0})
  close(estimate(partial,2,model).PS,partial.series[1].pupil)
  const noMotion=estimate(testSeries({motion:null}),2,model)
  assert.ok(Number.isFinite(noMotion.V))
  assert.ok(body.every(k=>noMotion[k]===null))
  assert.ok(allScores(estimate(testSeries({t:0}),2,model)).every(v=>v===null))
})

test('Incomplete peer data suppresses only its stream, with invalid endpoints excluded from the final summary', () => {
  for(const eye of [true,false]){
    const peers=structuredClone(drives)
    if(eye)peers[3].series[32].pupilBins=-1
    else peers[3].series[32].motion=null
    const calibrated=fit(defaults(),peers)
    for(const r of [estimate(manual,34,calibrated),completeDrive(manual,38,calibrated)]){
      for(const k of resources){
        if((k==='V')===eye){
          assert.equal(r[k],null)
          assert.equal(r.delta[k],null)
          assert.match(r.reasons[k],/Incomplete matched/)
        }else assert.ok(Number.isFinite(r[k]))
      }
    }
    if(!eye){
      const short=structuredClone(peers[3])
      for(let t=0;t<34;t++)short.series[t].motion=null
      const interrupted=completeDrive(short,38,calibrated)
      assert.equal(interrupted.windows,2)
      assert.ok(body.every(k=>interrupted[k]===null&&interrupted.reasons[k].includes('ten')))
    }
  }
})

test('Regional correlations count only distinct completed physical windows and never duplicate odd held points', () => {
  for(const gap of ['none','eye','body','all']){
    const rows=manual.series.map((_,i)=>estimate(manual,i+1,model,6,gap))
    for(const key of body){
      const even=rows.filter((_,i)=>i%2===1)
      const expected=association(even,'V',key)
      assert.equal(expected.n,gap==='none'?19:17)
      assert.deepEqual(regionalAssociation(rows,key),expected)
      const polluted=rows.map(r=>r.t%2?{...r,V:10000,[key]:-10000}:r)
      assert.deepEqual(regionalAssociation(polluted,key),expected)
    }
  }
})

test('Pearson uses only finite pairs, requires three timestamps and returns null for constant signals', () => {
  const pairs = (...xs)=>xs.map(([V,upper])=>({V,upper}))
  const corr = trace=>association(trace,'V','upper')
  const good=pairs([0,1],[1,4],[2,2])
  const missing=pairs([null,3],[1,NaN],[Infinity,2],[2,'3'],[4,undefined])
  assert.deepEqual(corr(missing),{n:0,r:null})
  assert.deepEqual(corr([...good.slice(0,2),...missing]),{n:2,r:null})
  assert.deepEqual(corr(pairs([1,2],[2,2],[3,2])),{n:3,r:null})
  const valid=corr([...missing,...good])
  assert.equal(valid.n,3)
  close(valid.r,1/Math.sqrt(2*14/3))
  close(corr(pairs([0,1],[1,0],[2,-1])).r,-1)
  const trace=Array.from({length:38},(_,i)=>estimate(manual,i+1,model,6,'eye'))
  // One second to start, four missing seconds and another second to recover.
  assert.equal(corr(trace).n,32)
})

test('Changing units preserves Pearson r for small and large signals while constant decimals stay unavailable', () => {
  const corr=(a,b)=>association(a.map((PS,i)=>({PS,FR:b[i]})),'PS','FR').r
  for (const unit of [1e-5,1e-155,1e-285,1e200]) {
    const x=[1,2,3,4].map(v=>v*unit)
    close(corr(x,x),1)
    close(corr(x,[3,2,1,0]),-1)
    close(corr(x.slice(0,3),[unit,4*unit,2*unit]),1/Math.sqrt(2*14/3))
    assert.equal(corr(x,[unit,unit,unit,unit]),null)
  }
  close(corr([-1e308,0,1e308],[1,0,-1]),-1)
  assert.equal(corr([.1,.1,.1],[1,2,3]),null)
})

test('Pupil change against fixation, visits and blink rate uses the available pairs in every mode and gap', () => {
  // Pairwise differences give a separate calculation of Pearson r, without
  // centring, scaling or relying on rounded values from the interface.
  for (const row of drives) for (const horizon of [2,6,10]) {
    for (const gap of ['none','eye','body','all']) {
      const trace=Array.from({length:38},(_,i)=>estimate(row,i+1,model,horizon,gap))
      for (const key of ['FR','VR','BR']) {
        const pairs=trace.filter(q=>Number.isFinite(q.PS)&&Number.isFinite(q[key]))
        const result=association(trace,'PS',key)
        assert.equal(result.n,pairs.length)
        assert.equal(result.n,gap==='eye'||gap==='all'?34:38)
        let ab=0,aa=0,bb=0
        for (let i=0;i<pairs.length;i++) for (let j=0;j<i;j++) {
          const a=pairs[i].PS-pairs[j].PS, b=pairs[i][key]-pairs[j][key]
          ab+=a*b;aa+=a*a;bb+=b*b
        }
        close(result.r,ab/Math.sqrt(aa*bb))
        close(association(trace,key,'PS').r,result.r)
      }
    }
  }
})
test('A broken elbow indicator cannot invalidate head or foot, and the clip counts all aligned windows',()=>{
  const broken=structuredClone(manual)
  broken.series[30].motion.upper[2]=null
  const final=completeDrive(broken,38,model)
  assert.deepEqual(final.windowsByRegion,{head:19,upper:18,lower:19})
  assert.equal(final.windows,18)
  assert.equal(final.upper,null)
  assert.equal(final.reasons.upper,'Incomplete motion data')
  for(const k of ['head','lower','V'])assert.ok(Number.isFinite(final[k]))
  assert.equal(estimate(broken,32,model).upper,null)
  for(let i=0;i<20;i++)broken.series[i].motion.upper[2]=null
  assert.match(completeDrive(broken,38,model).reasons.upper,/Fewer than ten/)
})
