import assert from 'node:assert/strict'
import {expectedUnits, fitClock, iterateWindows, parseTime, prepareSource, snapshot, windows} from '../wet-time.js'

// All values here are fictional. No device or account access is needed.
function test(name, fn) {
  fn()
  console.log('PASS', name)
}
function close(actual, expected, tolerance = 1e-9) {
  assert(Number.isFinite(actual) && Math.abs(actual-expected)<=tolerance, String(actual)+' vs '+expected)
}
const pair = (local,study) => ({local,study})
function source(rows, fields=[['speed','km/h']], options={}) {
  return {
    id:'test',label:'Fictional',provenance:'SIMULATED',filename:'synthetic.csv',sheet:'',
    headers:['time',...fields.map(([name])=>name)],rows,timeIndex:0,timeUnit:'s',rateHz:1,
    channels:fields.map(([key,unit,validityIndex=null],i) => ({key,unit,column:i+1,validityIndex})),
    anchors:[pair(0,0)],...options
  }
}

test('J02 timestamp units, explicit zones, invalid or blank times', () => {
  for (const [value,unit] of [[2,'s'],['2000','ms'],[2e6,'us'],['2e9','ns'],['00:00:02.000','clock'],[120,'frame'],[2/86400,'excel']]) {
    close(parseTime(value,unit,60),2)
  }
  close(parseTime('25:59:31.75','clock'),93571.75)
  close(parseTime('1970-01-01T01:00:02.125012+01:00','iso'),2.125012)
  close(parseTime('1970-01-01T00:00:02Z','iso'),2)
  for (const [value,unit] of [[null,'s'],[false,'s'],['','ms'],['   ','us'],['0x10','ns'],[1,'hz'],
    ['12:07:60','clock'],[5,'frame'],['2024-12-24T00:00:00','iso'],['2025-02-29T00:00:00Z','iso']]) {
    assert.equal(parseTime(value,unit),null)
  }
})

test('J03 affine fit, offset, drift, independently computed residual and anchor rejection', () => {
  const fit = fitClock([pair(20,20.203),pair(0,.201),pair(10,10.199)])
  // Expected centered residuals are +1, -2, +1 ms.
  close(fit.slope,1.0001)
  close(fit.offset,.2)
  close(fit.driftPpm,100)
  close(fit.residualMs,Math.sqrt(2))
  const two = fitClock([pair(100,1),pair(200,100.99)])
  close(two.driftPpm,-100)
  assert.equal(two.residualMs,null)
  const one = fitClock([pair(50,2)])
  assert.equal(one.offset,-48)
  assert.equal(one.driftPpm,null)
  assert.equal(one.residualMs,null)
  assert.equal(fitClock([]).known,false)
  for (const bad of [[pair(null,1)],[pair(1,1),pair(1,2)],[pair(1,2),pair(2,1)],[pair(0,0),pair(1,0)]]) {
    assert.throws(()=>fitClock(bad),/anchor/i)
  }
})

test('J02 explicit mappings, unit errors isolated by channel and malformed source rejection', () => {
  assert(expectedUnits('speed').includes('m/s'))
  const raw = source([[0,42,10,1,1,1]], [
    ['human_steer','km/h'],['speed','m/s'],['head_pitch',''],['pupil','lx'],['human_brake','%']
  ])
  const p = prepareSource(raw)
  assert.deepEqual(snapshot(p,0).values,{human_steer:null,speed:36,head_pitch:null,pupil:null,human_brake:1})
  assert.equal(p.quality.errors.length,3)
  assert.equal(windows(p,0,2)[0].channels.human_steer.coverage,null)
  assert.equal(p.series[1].unit,'km/h')
  assert.equal(raw.channels[1].unit,'m/s')
  for (const options of [{timeUnit:'mph'},{rateHz:0},{timeUnit:'frame',rateHz:null},{timeIndex:-1},
    {provenance:'REAL?'},{channels:[raw.channels[0],raw.channels[0]]},
    {channels:[{column:1,key:'speed',validityIndex:12}]},{channels:[{column:1,key:'__proto__'}]}]) {
    assert.throws(()=>prepareSource({...raw,...options}))
  }
})

test('J02 realistic controls, hand states, identifiers and independent validity', () => {
  const raw = source([
    [0,-Math.PI*3,.75,12,'on',null,'001','machine','human',true,'10.0',-.9],
    [1,Math.PI,0,0,'off','on','002','unknown',null,false,'8',.8],
    [2,0,'',null,'on','off','01','unlogged','machine',null,'zero',0]
  ],[
    ['human_steer','rad'],['applied_throttle','normalized'],['applied_brake','%'],['left_hand','state',9],
    ['right_hand','state'],['fixation_id','id'],['lateral_authority','label'],['longitudinal_authority','label'],
    ['hand_flag','flag'],['custom_force','N'],['machine_steer','normalized']
  ])
  const p = prepareSource(raw)
  const a = snapshot(p,.2).values, b = snapshot(p,1).values, c = snapshot(p,2).values
  assert.deepEqual([a.human_steer,a.applied_throttle,a.applied_brake,a.left_hand,a.right_hand,a.fixation_id,
    a.lateral_authority,a.longitudinal_authority,a.custom_force,a.machine_steer],
    [-540,75,12,'on',null,'001','machine','human',10,-.9])
  assert.deepEqual([b.human_steer,b.applied_throttle,b.applied_brake,b.left_hand,b.right_hand,b.lateral_authority],
    [180,0,0,null,'on',null])
  assert.equal(p.source.rows[1][7],'unknown')
  assert.deepEqual([c.human_steer,c.applied_throttle,c.applied_brake,c.left_hand,c.right_hand,c.lateral_authority],
    [0,null,null,null,'off',null])
  const bins = windows(p,0,3)
  assert.deepEqual(bins[0].channels.left_hand,{count:1,coverage:.5,mean:null})
  assert.deepEqual(bins[0].channels.applied_brake,{count:2,coverage:1,mean:6})
})

test('J02/J04 position, quaternion, gaze and wheel components preserve coordinate frames and units', () => {
  const p=prepareSource(source([[0,-50,1250,.125,1,-.25,null,.8,.2,100,Math.PI,0,180]],[
    ['left_wrist_x','cm'],['right_ankle_y','mm'],['vehicle_z','m'],['head_qw','unitless'],['neck_qx','1'],
    ['gaze_origin_x','mm'],['gaze_dir_y','normalized'],['aoi_x_min','normalized'],['aoi_y_max','px'],
    ['wheel_angle','rad'],['head_z','mm'],['right_heel_z','rad']
  ]))
  const result=snapshot(p,0)
  assert.deepEqual(result.values,{left_wrist_x:-.5,right_ankle_y:1.25,vehicle_z:.125,head_qw:1,neck_qx:-.25,
    gaze_origin_x:null,gaze_dir_y:.8,aoi_x_min:.2,aoi_y_max:100,wheel_angle:180,head_z:0,right_heel_z:null})
  assert.deepEqual(p.series.slice(0,7).map(s=>s.unit),['m','m','m','unitless','unitless','m','unitless'])
  assert.equal(p.quality.errors.length,1)
  for (const prefix of ['head','chest','neck','pelvis','vehicle','left_elbow','right_wrist','right_hip','left_knee']) {
    for (const axis of 'xyz') assert.deepEqual(expectedUnits(prefix+'_'+axis),['m','cm','mm'])
    for (const axis of 'xyzw') assert(expectedUnits(prefix+'_q'+axis).includes('unitless'))
  }
})

test('J02/J03 missing times, unsorted input, duplicates and gaps leave raw rows intact', () => {
  const raw = source([[1,10],[0,20],[2,30],[2,50],[null,0],[4,' '],[5,0],[6,'0x04']])
  const original = structuredClone(raw)
  const p = prepareSource(raw)
  assert.deepEqual(p.quality,{missingTimes:1,outOfOrder:1,duplicates:1,gaps:1,errors:[]})
  assert.deepEqual(p.order,[1,0,2,3,5,6,7])
  assert.deepEqual(p.times,[1,0,2,2,null,4,5,6])
  assert.deepEqual(p.series[0].values,[10,20,null,null,null,null,0,null])
  assert.equal(snapshot(p,0).rowIndex,1)
  assert.equal(snapshot(p,1.999).values.speed,10)
  for (const t of [-1,2,2.1,3,3.8,7,NaN]) assert.deepEqual(snapshot(p,t),{rowIndex:null,values:{speed:null}})
  assert.deepEqual(windows(p,0,6).map(b=>b.channels.speed),[
    {count:2,coverage:1,mean:15},{count:0,coverage:0,mean:null},{count:1,coverage:.5,mean:0}
  ])
  assert.deepEqual(raw,original)
})

test('J03 mixed clocks, exact event alignment, missing samples and no interpolation', () => {
  const camera = prepareSource(source([[2250,120],[2350,123]],[['frame','frame']],{
    timeUnit:'ms',rateHz:30,anchors:[pair(2.25,2)]
  }))
  const pedal = prepareSource(source([[2100000,40]],[['human_brake','%']],{timeUnit:'us',rateHz:100}))
  close(camera.localTimes[0]-pedal.localTimes[0],.15)
  close(camera.times[0]-pedal.times[0],-.1)
  assert.equal(camera.quality.gaps,1)
  assert.equal(snapshot(camera,2).values.frame,120)
  assert.equal(snapshot(camera,2+1/30).rowIndex,null)
  assert.equal(snapshot(camera,2.075).rowIndex,null)
  assert.equal(snapshot(camera,2.1).values.frame,123)
  assert.equal(snapshot(pedal,2.1).values.human_brake,40)
  const epoch = 1770000000
  const shifted = prepareSource(source([[epoch,20],[epoch+1,30]],undefined,{
    anchors:[pair(epoch,0),pair(epoch+100,100.01)]
  }))
  close(shifted.times[1],1.0001)
  close(shifted.end,2.0002)
  assert.equal(snapshot(shifted,1).values.speed,20)
  assert.equal(snapshot(shifted,1.0001).values.speed,30)
})

test('J03 unknown alignment and instantaneous streams never invent coverage', () => {
  const p = prepareSource(source([[0,1],[1,2]],undefined,{anchors:[]}))
  assert.equal(p.start,null)
  assert.equal(p.end,null)
  assert.deepEqual(p.times,[null,null])
  assert.deepEqual(p.localTimes,[0,1])
  assert.deepEqual(p.series[0].values,[1,2])
  assert.equal(snapshot(p,0).rowIndex,null)
  for (const bin of windows(p,-6,4)) assert.deepEqual(bin.channels.speed,{count:0,coverage:null,mean:null})
  const q = prepareSource(source([[0,1],[2,2]],undefined,{rateHz:null}))
  assert.equal(snapshot(q,2).values.speed,2)
  assert.equal(snapshot(q,2.0001).rowIndex,null)
  assert.deepEqual(windows(q,q.start,q.end).map(b=>b.channels.speed),[
    {count:1,coverage:null,mean:1},{count:1,coverage:null,mean:2}
  ])
})

test('J03 half-open boundaries, crossing support, clipped last bin and lazy export', () => {
  const p = prepareSource(source([[-.25,5],[.75,10],[2,20],[3,30],[4,100]]))
  const bins = windows(p,0,4)
  assert.deepEqual(bins.map(b=>b.channels.speed),[
    {count:1,coverage:.875,mean:10},{count:2,coverage:1,mean:25}
  ])
  assert.deepEqual(windows(p,2,2),[])
  assert.deepEqual(windows(p,2,4.2).at(-1),{start:4,end:4.2,channels:{speed:{count:1,coverage:1,mean:100}}})
  assert.deepEqual(windows(p,2,3,.25).map(b=>b.channels.speed.count),[1,0,0,0])
  assert.deepEqual(windows(p,2,3,.25).map(b=>b.channels.speed.coverage),[1,1,1,1])
  assert.throws(()=>windows(p,0,4,0))
  assert.throws(()=>windows(p,0,1e9))
  assert.deepEqual(iterateWindows(p,0,1e9).next().value,bins[0])
})

test('J10 synthetic 60 Hz × 20 min, 72,000 rows, 600 full bins and independently missing flags', () => {
  const rows = Array.from({length:72000},(_,i) => [i,(i%120)-60,45,63,12,i%5!==0])
  const p = prepareSource(source(rows,[
    ['human_steer','deg'],['machine_steer','deg'],['human_throttle','%'],['human_brake','%',5],['flag','state']
  ],{timeUnit:'frame',rateHz:60}))
  close(p.end,1200)
  assert.equal(p.quality.gaps,0)
  assert.equal(snapshot(p,1199.999).rowIndex,71999)
  assert.equal(snapshot(p,1200).rowIndex,null)
  const bins = windows(p,p.start,p.end)
  assert.equal(bins.length,600)
  for (const [index,bin] of bins.entries()) {
    assert.equal(bin.start,index*2)
    assert.deepEqual(bin.channels.human_steer,{count:120,coverage:1,mean:-.5})
    assert.equal(bin.channels.human_brake.count,96)
    assert.equal(bin.channels.human_brake.mean,12)
    close(bin.channels.human_brake.coverage,.8)
  }
})
