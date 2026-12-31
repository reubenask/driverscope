import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {studioBrowser} from './studio.mjs'
import {fresh,styles} from '../ar-drive.js'
import {study,studyDrive} from '../ar-schedule.js'
import {makeRecipe} from '../ar-recipe.js'
import {replayFrame} from '../ar-replay-frame.js'

const fixture=(setup,times)=>({recipe:makeRecipe(setup,times),stops:times.map(t=>({t,shownTime:t,said:[]}))})
const ids=f=>f.objects.map(o=>o.id).sort()
for(const style of Object.keys(styles))for(let variant=1;variant<=4;variant++){
 const {items,stops}=studyDrive(variant)
 const run=fixture({...fresh(),style,items,opt:{variant}},stops),copy=structuredClone(run)
 const {missed,phantom,cued,unmarked}=study[variant]
 const rows=stops.map((time,i)=>{
  const raw=replayFrame(run,i,'scene'),car=replayFrame(run,i,'detection'),display=replayFrame(run,i,'display')
  for(const frame of [raw,car,display]){
   assert.equal(frame.t,time)
   assert.deepEqual(frame.list,display.list)
  }
  return [ids(raw),ids(car)]
 })
 const both=[cued,unmarked].sort()
 assert.deepEqual(rows.sort(),[[both,both],[[missed],[]],[[],[phantom]],[[],[]]].sort())
 assert.deepEqual(run,copy)
}
const legacy=fixture(fresh(),[27.6])
legacy.recipe.opt.variant=1
assert.equal(replayFrame(legacy,0,'scene').sceneTime,26)
const stale=fixture({...fresh(),opt:{latency:1000}},[17])
stale.stops[0].shownTime=17.5
for(const layer of ['scene','detection','display']){
 const result=replayFrame(stale,0,layer)
 assert.ok(!ids(result).includes('lead'))
 assert.equal(result.told.find(o=>o.id==='lead').cueTime,16.5)
}
for(const bad of [-1,.5,1,'0'])assert.throws(()=>replayFrame(stale,bad,'scene'),RangeError)
assert.throws(()=>replayFrame(stale,0,'report'),RangeError)
for(const bad of [-.1,60.1,NaN,'39'])assert.throws(()=>replayFrame({...stale,stops:[{t:17,shownTime:bad}]},0,'display'),RangeError)
console.log('PASS 64 study pauses per layer, old drive clock, shown time, stale cues, invalid and unsubmitted frames')

// Isolate the renderer in memory. No file imports, participant run or hosted site required.
const browser=await studioBrowser()
try{
 const page=await browser.newPage()
 const bundle=await build({stdin:{contents:`
  export {drawDrive} from './ar-line.js'
  export {setupFrom} from './ar-recipe.js'
  export {drawReplayFrame} from './ar-replay-frame.js'
 `,resolveDir:process.cwd()},write:false,bundle:true,globalName:'replayTest'})
 await page.addScriptTag({content:bundle.outputFiles[0].text})
 const miss=fresh(),phantom=fresh(),rear=fresh(),isolated=fresh(),falseSign=fresh()
 miss.items.person.car=false
 phantom.items.person.road=false
 rear.items.ambulance.road=false
 isolated.focus='person'
 falseSign.items.limit.road=false
 const examples=[fixture(miss,[39]),fixture(phantom,[39]),fixture(rear,[54]),fixture(isolated,[39]),
  fixture(falseSign,[39]),fixture({...fresh(),opt:{fault:'wrong',authority:'accepted'}},[26]),legacy,stale]
 const results=await page.evaluate(runs=>{
  const canvas=document.createElement('canvas')
  canvas.width=800;canvas.height=450
  const context=canvas.getContext('2d',{willReadFrequently:true})
  const {drawDrive,setupFrom,drawReplayFrame}=replayTest
  const pixels=()=>context.getImageData(0,0,800,450).data
  const identical=(a,b)=>a.every((channel,i)=>channel===b[i])
  return runs.map((run,i)=>{
   const saved=JSON.stringify(run),time=run.stops[0].shownTime
   const setup=setupFrom(run.recipe)
   drawDrive(canvas,time,setup)
   const exact=pixels()
   setup.style='none'
   drawDrive(canvas,time,setup)
   const scene=pixels()
   // Hand-written detector picture for each submitted fixture.
   if(i===0)setup.items.person.road=false
   if(i===1)setup.items.person.road=true
   if(i===2)setup.items.ambulance.road=true
   drawDrive(canvas,time,setup)
   const car=pixels()
   const paint=layer=>{drawReplayFrame(canvas,run,0,layer);return pixels()}
   return [identical(paint('scene'),scene),identical(paint('detection'),car),identical(paint('display'),exact),
    identical(scene,car),JSON.stringify(run)===saved]
  })
 },examples)
 for(const [i,row] of results.entries())assert.deepEqual(row,[true,true,true,i>=3,true],'rendered fixture '+i)
 console.log('PASS 24 pixel matches including missed pedestrian, false crossing, mirror, dashboard, wrong marker, old timing and delayed cue')
 const setup={...fresh(),opt:{target:'person'},scene:{caseId:'18',seconds:30,route:'alpine',weather:'Clear',works:null,light:'day'}}
 setup.items.van={road:true,car:true,driver:true}
 const blocked=fixture(setup,[10.8])
 blocked.stops[0].shownTime=10.75
 assert.deepEqual(ids(replayFrame(blocked,0,'detection')),['van'])
 const check=await page.evaluate(run=>{
  const canvas=document.createElement('canvas')
  canvas.width=1600;canvas.height=900
  const {drawDrive,setupFrom,drawReplayFrame}=replayTest
  const setup=setupFrom(run.recipe)
  setup.items.person={road:false,car:false,driver:false}
  setup.style='none'
  drawDrive(canvas,10.75,setup)
  const vanOnly=canvas.toDataURL()
  drawReplayFrame(canvas,run,0,'scene')
  const full=canvas.toDataURL()
  drawReplayFrame(canvas,run,0,'detection')
  return [canvas.dataset.roadView,vanOnly!==full,canvas.toDataURL()===vanOnly]
 },blocked)
 assert.deepEqual(check,['3d',true,true],'The detector picture must omit the partly obscured person.')
 console.log('PASS 3D detector image matches van alone while the simulated road includes a partially visible pedestrian')
}finally{await browser.close()}
