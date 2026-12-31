import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import {newSequence,readSequence,sequenceDrive} from '../ar-sequence.js'
import {fresh,durationOf} from '../ar-drive.js'
import {newScene,newWorks} from '../ar-scene-config.js'
import {fromCode,makeRecipe,readRecipe,recipeID,setupFrom,toCode} from '../ar-recipe.js'
import {presentation} from '../ar-presentation.js'
import {runRows} from '../ar-study.js'
import {arWorkbench} from '../ar-workbench.js'

const rows=newSequence(),base=sequenceDrive(rows)
assert.deepEqual(rows,[{kind:'works',gap:54,side:'right'},{kind:'pedestrian',gap:28,side:'left'}])
assert.deepEqual(readSequence(rows),rows)
assert.notStrictEqual(readSequence(rows)[0],rows[0])
assert.equal(base.duration,30)
assert.deepEqual(base.events.map(e=>[e.start,e.end,e.preview]),[[54,104,5.8],[132,132,16.4]])
assert.equal(base.distanceAt(18),123)
assert.equal(base.speedAt(18),0)
assert.ok(base.distanceAt(22)>123)
assert.ok(Object.isFrozen(base.events[0]))
const event=(kind,gap,side='right')=>({kind,gap,side})
const invalid=[null,undefined,{},[],Array(1),[null],[rows[0],rows[0]],[...rows,...rows],
 ...[{extra:true},{gap:NaN},{side:3},{kind:'__proto__'},{kind:'toString'},{kind:'urban'},{side:'RIGHT'},
  {gap:0},{gap:-1},{gap:4},{gap:201},{gap:'5'},{gap:5.1}].map(s=>[{...rows[0],...s}])]
for(const bad of invalid)assert.throws(()=>readSequence(bad))
assert.throws(()=>sequenceDrive([event('dog',13)]),/14 m/)
assert.throws(()=>sequenceDrive([event('door',13)]),/14 m/)
assert.throws(()=>sequenceDrive(['works','breakdown','deer'].map(k=>event(k,200))),/60 seconds/)
assert.equal(sequenceDrive([event('works',5)]).events[0].start,5)
assert.equal(sequenceDrive([event('deer',200)]).events[0].start,200)

// Check all orders on both sides. Sample the resulting trajectories rather
// than recomputing the internal speed envelope. Units here are m and m/s.
const extent={works:50,breakdown:17,door:5,stack:42,pedestrian:0,dog:0,deer:0,bicycle:0}
function* orders(a=[]){
 if(a.length)yield a
 if(a.length<3)for(const kind of Object.keys(extent))if(!a.includes(kind))yield*orders([...a,kind])
}
let valid=0,frames=0,stops=0,tooShort=0,tooLong=0
for(const order of orders())for(const gap of [5,14,28,58,120,200])for(const side of ['left','right']){
 const example=order.map(k=>event(k,gap,side))
 let d
 try{d=sequenceDrive(example)}catch(e){
  if(e.message.includes('14 m')){assert((!extent[order[0]]||order[0]==='door')&&gap<14);tooShort++}
  else if(e.message.includes('60 seconds')){assert(gap>=120);tooLong++}
  else throw e
  continue
 }
 valid++
 assert.ok(Number.isInteger(d.duration)&&d.duration>0&&d.duration<=60)
 assert.equal(d.distanceAt(0),0)
 assert(d.distanceAt(d.duration)>=d.events.at(-1).end+48-1e-8)
 assert.equal(!!d.items.lead,order.every(e=>e==='stack'))
 assert.equal(!!d.items.roadworks,order.includes('works'))
 let s=0,prev=-1
 const stoppedAt=new Set(),actors=Object.values(d.items)
 const door=d.events.find(e=>e.kind==='door')
 for(const e of d.events){
  assert(e.preview>prev&&e.preview<=d.duration)
  assert(Math.abs(e.approach-Math.max(0,e.preview-5))<1e-6)
  assert.equal(e.start,s+gap)
  assert.equal(e.end,e.start+extent[e.kind])
  if(e.kind==='door'){
   const car=d.items.door
   const dir=side==='right'?1:-1
   const before=car.at(e.preview-1.5),open=car.at(e.preview),closed=car.at(e.preview+2.5)
   assert.deepEqual([before.progress,open.progress,closed.progress],[0,1,0])
   assert.equal(open.flip,side==='left')
   assert.equal(open.x,dir*2.43)
   assert(Math.abs(open.z+d.distanceAt(e.preview)-e.start-2.5)<1e-8)
   assert(Math.abs(open.markX-dir*.31539648070459)<1e-8)
   assert(Math.abs(open.markZ-open.z-.64426075591837)<1e-8)
   assert(!('markX' in closed)&&!('markZ' in before))
   assert.equal(car.judge(before)[0],1)
   assert.equal(car.judge(open)[0],3)
   assert.equal(d.speedAt(e.preview+2.5),0,'door must be shut before movement resumes')
  }
  prev=e.preview
  s=e.end
 }
 let v0=d.speedAt(0)/3.6,d0=d.distanceAt(0)
 for(let i=1;i<=d.duration*20;i++){
  const t=i/20,x=d.distanceAt(t),v=d.speedAt(t)/3.6
  assert(x>=d0-1e-7&&v>=0&&v<=10)
  assert(Math.abs((x-d0)*20-(v+v0)/2)<.028,'position and speed disagree')
  assert(Math.abs(v-v0)*20<=2.150001,'speed discontinuity')
  if(v===0)stoppedAt.add(x)
  for(const a of actors)if(t>=a.from&&t<=a.to){
   const p=a.at(t)
   assert(Number.isFinite(p.x)&&Number.isFinite(p.z))
   assert(!(Math.abs(p.x)<2.1&&Math.abs(p.z)<3),'actor entered the vehicle footprint')
   if(a===d.items.door){
    assert(p.progress>=0&&p.progress<=1)
    if(p.progress>0)assert(p.z>=11.5-1e-7&&p.markZ>11,'door entered moving vehicle path')
    assert(Math.abs(p.z+x-door.start-2.5)<1e-7,'parked car moved')
   }else if(door&&p.crossing)assert(Math.abs(p.z+x-door.start-2.5)>=7.5-1e-7,'crossing clipped the parked car')
   assert([1,2,3].includes(a.judge(p,v*3.6)[0]))
  }
  frames++;v0=v;d0=x
 }
 for(const e of d.events)if(!extent[e.kind]||e.kind==='door'){
  assert(stoppedAt.has(e.start-9))
  stops++
 }
}
assert.equal(valid+tooShort+tooLong,(8+8*7+8*7*6)*6*2)
assert(valid>2000&&tooLong&&tooShort)
console.log('PASS',valid,'drives,',frames,'frames,',stops,'stops,',invalid.length,'malformed,',tooShort,'short and',tooLong,'long routes rejected')

// The shortest legal approach, then two minimum gaps. Exercise all six
// orders and both hinge directions through recipe validation and projection.
for(const order of orders())if(['works','door','pedestrian'].every(k=>order.includes(k))){
 for(const side of ['left','right']){
  const sequence=order.map((k,i)=>event(k,i===0?14:5,k==='door'?side:'right'))
  const drive=sequenceDrive(sequence),t=drive.events.find(e=>e.kind==='door').preview
  const scene={...newScene(),route:'alpine',sequence}
  const demo={...fresh(),scene,opt:{target:'door'}}
  demo.items.roadworks={road:true,car:true,driver:true}
  demo.items.door={road:true,car:true,driver:true}
  const recipe=makeRecipe(demo,drive.events.map(e=>e.preview))
  const setup=setupFrom(fromCode(toCode(recipe)))
  assert.deepEqual(setup.scene.sequence,sequence)
  const p=presentation(t,setup).list.find(o=>o.id==='door')
  assert.equal(p.shown,'marker')
  assert.equal(p.marker.x<800/9,side==='left')
  assert.deepEqual(presentation(t,setup).main,p,'door cue must be active in its preview')
 }
}
const scene={...newScene(),route:'alpine',sequence:rows}
const initial=fresh()
initial.items.roadworks={road:true,car:true,driver:true}
const recipe=makeRecipe({...initial,scene,opt:{target:'roadworks'}},base.events.map(e=>e.preview))
const setup=setupFrom(fromCode(toCode(recipe)))
assert.deepEqual(makeRecipe(setup,recipe.stops),recipe)
assert.equal(durationOf(setup),30)
const t=base.events[1].preview,view=presentation(t,setup)
assert.equal(view.main.id,'person')
assert.equal(view.main.shown,'marker')
assert.deepEqual(presentation(t,{...setup,scene:{...scene,weather:'Snow',light:'night'}}).list,view.list)
assert.equal(presentation(t,{...setup,style:'none'}).told.length,0)
const missed=setupFrom(recipe)
missed.items.person.car=false
assert.equal(presentation(t,missed).list.find(o=>o.id==='person').road,true)
assert.ok(!presentation(t,missed).told.some(o=>o.id==='person'))
assert.equal(presentation(base.events[0].preview,setup).main?.id,'roadworks')
for(const patch of [{scene:{...scene,route:'city'}},{scene:{...scene,works:newWorks()}},{stops:[30]},
 {focus:'lead'},{opt:{...recipe.opt,target:'cyclist'}},{items:{}}])assert.throws(()=>readRecipe({...recipe,...patch}))
const run={id:'synthetic',participant:'TEST',condition:'demo',recipe,shownTime:base.duration,elapsed:base.duration,stops:[]}
const [row]=runRows(run)
assert.equal(row.planned_duration_s,30)
assert.deepEqual(JSON.parse(row.ordered_events),base.events)
const study=arWorkbench(run)
assert.equal(study.sources[0].rows.length,300)
assert.equal(study.sources[0].rows.at(-1)[0],29.9)
assert.deepEqual(study.ar.recipe,recipe)
console.log('PASS custom duration, unchanged scripted geometry under weather/display changes, missed detection, recipe and export round trip')

if(!process.argv.includes('--unit'))await inspect()
async function inspect(){
 const useWebkit=process.argv.includes('--webkit')
 const dir='tools/.checks/ar-sequence'+(useWebkit?'-webkit':'')+'/'
 mkdirSync(dir,{recursive:true})
 const browser=useWebkit?await webkit.launch():await studioBrowser()
 try{
  const page=await browser.newPage({viewport:{width:1440,height:940},acceptDownloads:true}),errors=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-240))})
  const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
  const q=id=>page.locator('#ar'+id),click=id=>q(id).click(),set=(id,v)=>q(id).selectOption(v)
  const value=id=>q(id).inputValue(),clock=async()=>Number(await value('Time'))
  const key=()=>q('ID').textContent()
  const shot=name=>page.screenshot({path:dir+name+'.png'})
  const tab=name=>page.locator('#arLab [data-page='+name+']').click()
  const choose=index=>q('SeqList').locator('button').nth(index).click()
  const order=()=>q('SeqList').locator('button span').allTextContents()
  async function gap(m){
   await q('SeqGap').fill(String(m))
   await q('SeqGap').press('Enter')
  }
  async function save(){
   const [file]=await Promise.all([page.waitForEvent('download'),click('File')])
   const buffer=readFileSync(await file.path())
   const stored=readRecipe(JSON.parse(buffer))
   assert.equal(recipeID(stored),await key())
   return {buffer,stored}
  }
  async function open(buffer,message){
   await q('Load').setInputFiles({name:'setup.json',mimeType:'application/json',buffer})
   await q('Note').filter({hasText:message}).waitFor({state:'attached'})
  }
  async function checkDuration(d){
   assert.equal(Number(await q('Time').getAttribute('max')),d)
   assert.equal(parseFloat(await q('SeqLength').textContent()),d)
  }
  // Observe actual updates to the visible clock, including the synchronous
  // reset. Do not rely on how quickly the browser returns from a click.
  async function play(id,start){
   await page.evaluate(()=>{
    const clock=document.querySelector('#arClock')
    window.clockSamples=[]
    window.changes=new MutationObserver(()=>window.clockSamples.push(parseFloat(clock.textContent)))
    window.changes.observe(clock,{childList:true,characterData:true,subtree:true})
   })
   await click(id)
   await page.waitForFunction(t=>window.clockSamples.at(-1)>t+.4,start)
   await click('Play')
   const times=await page.evaluate(()=>{window.changes.disconnect();return window.clockSamples})
   assert.equal(times[0],start)
   for(let i=1;i<times.length;i++)assert(times[i]>=times[i-1]&&times[i]-times[i-1]<.101,'unexpected seek during playback')
   assert.equal(await q('Play').getAttribute('aria-label'),'Play')
  }
  await page.goto(new URL('?lab=ar&scene=sequence',root).href,{timeout:90000})
  await page.locator('#arRoad[data-road-view="3d"]').waitFor({timeout:60000})
  await page.evaluate(()=>document.fonts.ready)
  await q('Sequence').waitFor()
  assert.equal(await value('Preset'),'sequence')
  assert.equal(await key(),recipeID(recipe))
  assert.deepEqual(await order(),['Construction','Pedestrian'])
  await checkDuration(30)
  assert.equal(await clock(),5.8)
  await shot('construction')
  await choose(1)
  assert.equal(await clock(),16.4)
  assert.equal(await value('SeqSide'),'left')
  await click('StudyExpand');await shot('pedestrian');await click('StudyExpand')
  await play('SeqPlay',0)
  await play('SeqApproach',base.events[1].approach)
  await click('SeqUp')
  assert.deepEqual(await order(),['Pedestrian','Construction'])
  const before=await key()
  for(const m of [4,5,201]){
   await gap(m)
   assert.ok(await q('SeqError').isVisible())
   assert.equal(await key(),before,'invalid edit changed setup')
   assert.equal(await value('SeqGap'),'28')
  }
  await click('SeqDown')
  assert.equal(await key(),recipeID(recipe))
  await set('SeqAdd','dog')
  assert.deepEqual(await order(),['Construction','Pedestrian','Dog'])
  assert.ok(await q('SeqAdd').isDisabled())
  await click('SeqUp')
  assert.deepEqual(await order(),['Construction','Dog','Pedestrian'])
  await click('SeqRemove')
  assert.equal(await key(),recipeID(recipe))
  await set('SeqAdd','breakdown')
  await set('SeqSide','left');await gap(36)
  await set('ClimateChoice','Rain')
  const custom=[...rows,event('breakdown',36,'left')],drive=sequenceDrive(custom)
  const {buffer,stored}=await save()
  assert.deepEqual(stored.scene.sequence,custom)
  assert.equal(stored.scene.route,'alpine')
  assert.equal(stored.scene.weather,'Rain')
  await checkDuration(drive.duration)
  await set('Preset','normal')
  assert.equal(await q('Time').getAttribute('max'),'60')
  await open(buffer,/Setup loaded/i)
  assert.equal(await key(),recipeID(stored))
  assert.deepEqual((await save()).stored,stored)
  await checkDuration(drive.duration)
  const invalid=structuredClone(stored)
  invalid.scene.sequence[1].kind='works'
  await open(Buffer.from(JSON.stringify(invalid)),/Invalid setup/i)
  assert.equal(await key(),recipeID(stored))
  await choose(2)
  assert.equal(await clock(),drive.events[2].preview)
  await tab('compare')
  assert.equal(await q('RoadB').getAttribute('data-road-view'),'3d')
  assert.equal(await clock(),drive.events[2].preview)
  await shot('compare')
  await tab('build')
  for(const [w,h] of [[390,844],[844,390],[1440,940]]){
   await page.setViewportSize({width:w,height:h})
   await page.locator('#labBody').evaluate(el=>el.scrollTop=0)
   await shot('editor-'+w)
   await q('SeqGap').scrollIntoViewIfNeeded()
   await shot('editing-'+w)
   const clipped=await page.locator('#labBody,#arLab,#arLayout,#arEditor,#arSequence,#arSequence button,#arSequence select,#arSeqList').evaluateAll(elements=>
    elements.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.id||el.textContent))
   assert.deepEqual(clipped,[],w+' px layout')
   await click('StudyExpand')
   await shot('expanded-'+w)
   assert.ok(await q('Road').evaluate(el=>el.getBoundingClientRect().top>=-1))
   assert.ok(await q('StudyExpand').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight+1))
   await page.keyboard.press('Escape')
   assert.equal(await q('StudyExpand').getAttribute('aria-pressed'),'false')
  }
  // A single, continuous drive with the user's example distances.
  await page.goto(new URL('?lab=ar&scene=pedestrian',root).href,{timeout:90000})
  await q('AddSequence').waitFor({timeout:60000})
  await click('AddSequence')
  assert.equal(await value('SeqBend'),'left')
  await set('SeqBend','right')
  await set('SeqAdd','works');await gap(30)
  await set('SeqAdd','door');await gap(30)
  const userExample=await save(),spec=userExample.stored
  assert.equal(spec.scene.approach,'right')
  assert.deepEqual(spec.scene.sequence.map(e=>[e.kind,e.gap]),[['pedestrian',54],['works',30],['door',30]])
  const curveSetup=setupFrom(spec),curved=sequenceDrive(spec.scene.sequence)
  const early=presentation(0,curveSetup)
  assert.ok(early.list.find(o=>o.id==='person').x>0)
  assert.throws(()=>readRecipe({...spec,scene:{...spec.scene,approach:'u-turn'}}))
  assert.throws(()=>readRecipe({...recipe,scene:{...recipe.scene,approach:'right'}}))
  for(let i=0;i<3;i++){
   await choose(i)
   const time=await clock()
   assert.equal(time,curved.events[i].preview)
   assert.equal(await q('Road').getAttribute('data-road-view'),'3d')
   const state=presentation(time,curveSetup)
   assert.equal(state.t,curved.events[i].preview)
   assert.equal(state.main?.id,['person','roadworks','door'][i])
   await click('StudyExpand');await shot('example-'+i);await click('StudyExpand')
  }
  await set('Preset','dog')
  await open(userExample.buffer,/Setup loaded/i)
  assert.equal(await key(),recipeID(spec))
  await play('SeqPlay',0)
  assert.deepEqual(errors,[])
  console.log('PASS sequence link, previews, playback, constraints, reorder, add/remove, real setup save/reopen, comparison and three layouts')
 }finally{await browser.close()}
}
