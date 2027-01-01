import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {makeLiveDrive} from '../wet-dwam-signals.js'
import {areaActivity} from '../wet-dwam-aoi.js'

const modes = ['Manual', 'ACC', 'LKA', 'NOP']
const drives = modes.map(mode => makeLiveDrive(42, 'D01', mode))
const [row] = drives
const total = (stats, k) => stats.reduce((sum, d) => sum + d[k], 0)
const near = (a, b) => assert(Math.abs(a - b) < 1e-8, a + ' != ' + b)
const current = (r, t, gap) => areaActivity(r, t, gap).filter(d => d.active).map(d => d.area)

test('No support 38 s distinguishes five display returns from 16 local AOI visits', () => {
  const stats = areaActivity(row, 38)
  assert.deepEqual(stats.map(d => [d.area,d.visits,d.fixations,d.seconds,d.visitSeconds]), [
    ['Road ahead',11,68,21.37,25.98],['Rearview mirror',2,7,1.97,2.41],
    ['Left mirror',1,3,.79,1.03],['Right mirror',1,2,.87,1.19],['Instruments',1,3,.87,1.01]
  ])
  assert.equal(total(row.series, 'visits'), 5)
  assert.equal(total(stats, 'visits'), 16)
  assert.deepEqual(current(row, 38), [])
})

test('All conditions match the independent fixation durations and sample occupancy', () => {
  for (const r of drives) {
    const final = areaActivity(r, 38)
    for (const d of final) {
      const matching = r.gazeEvents.filter(e => e.area === d.area)
      assert.equal(d.fixations, matching.length)
      near(d.seconds, matching.reduce((s,e) => s + e.end - e.start, 0))
      near(d.visitSeconds, r.areaSamples.filter(a => a === d.area).length / 100)
      assert(d.seconds <= d.visitSeconds)
      assert(!d.partial)
    }
    near(total(final, 'seconds') / 38, r.FR)
    assert.deepEqual(areaActivity(r, 38, 'body'), final)
  }
})

test('Current scripted area is independent of fixation status', () => {
  for (const [t,area] of [[.2,'Road ahead'],[5,'Rearview mirror'],[9.5,'Left mirror'],
      [13.6,'Right mirror'],[17.55,'Instruments'],[26.8,'Rearview mirror']]) {
    for (const r of drives) assert.deepEqual(current(r,t),[area])
  }
  const outside = row.areaSamples.findIndex((area,i) => area &&
    !row.gazeEvents.some(e => e.start <= i / 100 && i / 100 < e.end))
  assert(outside > 0)
  assert.deepEqual(current(row, outside / 100),[row.areaSamples[outside]])
})

test('Blink alone is not an exit. Transition or known departure creates another visit', () => {
  for (const [start,end] of row.blinkRanges) {
    assert.deepEqual(current(row,start),[])
    const before = areaActivity(row,start-.001)
    const after = areaActivity(row,end)
    assert.equal(total(before,'visits'),total(after,'visits'))
    near(total(areaActivity(row,start),'visitSeconds'),total(after,'visitSeconds'))
  }
  assert.deepEqual(current(row,3.2),[])
  assert.equal(areaActivity(row,3.47)[0].visits,2)
  assert.deepEqual(current(row,4.22),[])
  assert.deepEqual(current(row,4.4),['Rearview mirror'])
})

test('Eye gaps omit unobserved events and mark the totals as partial', () => {
  for (const r of drives) {
    assert.deepEqual(current(r,17.55,'eye'),[])
    const stats = areaActivity(r,38,'all')
    assert(stats.every(d => d.partial))
    assert.deepEqual(stats,areaActivity(r,38,'eye'))
    assert.equal(stats[4].fixations,0)
    assert.equal(stats[4].visits,0)
    near(total(stats,'seconds'),r.gazeEvents.reduce((sum,e) =>
      sum + Math.max(0,Math.min(14,e.end)-e.start) + Math.max(0,e.end-Math.max(18,e.start)),0))
  }
  const uniform = {...row,areaSamples:Array(3800).fill('Road ahead'),blinkRanges:[],
    gazeEvents:[{start:17.82,end:18.08,area:'Road ahead'}]}
  const road = areaActivity(uniform, 38, 'eye')[0]
  assert.equal(road.visits,1)
  assert.equal(road.fixations,0) // onset hidden
  near(road.seconds,.08)
  near(road.visitSeconds,34)
})

test('No lookahead when scrubbing, with fractional seconds clipped at the playhead', () => {
  for (const r of drives) for (const t of [0,.003,1,2.29,5.015,9.574,14,17.4,27,31.2,38]) {
    const prefix = {...r,areaSamples:r.areaSamples.map((a,i) => i/100 > t ? null : a),
      gazeEvents:r.gazeEvents.filter(e => e.start <= t),blinkRanges:r.blinkRanges.filter(([a]) => a <= t)}
    const stats=areaActivity(r,t)
    assert.deepEqual(stats,areaActivity(prefix,t))
    near(total(stats,'seconds'),r.gazeEvents.reduce((s,e) => s+Math.max(0,Math.min(t,e.end)-e.start),0))
    assert(total(stats,'visitSeconds') <= t + 1e-9)
  }
  assert.throws(() => areaActivity(row,NaN), RangeError)
  assert.throws(() => areaActivity({...row,areaSamples:undefined},8), RangeError)
})
