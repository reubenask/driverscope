import {webkit} from 'playwright'
import {studioBrowser} from './studio.mjs'
import assert from 'node:assert/strict'
import {moments,roadEvent} from '../ar-scenes.js'
import {conditions} from '../environment-weather.js'
import {sample} from '../motion.js'
import {distanceAt} from '../environment-clock.js'
import {FPS} from '../environment-study.js'
const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const event=(id,t)=>roadEvent(id,distanceAt(t*FPS))
for(const [id,t,zone] of [['left',9.4,'Left mirror'],['right',13.37,'Right mirror']]){
 assert.equal(sample(t).zone,zone)
 assert.equal(event(id,moments[id]).conflict,false)
 assert.equal(event(id,t).conflict,true)
 assert.ok(event(id,t).rearDistance>0)
}
assert.equal(sample(moments.mirror).zone,'Rearview mirror')
assert.equal(event('call',6.17).showCall,true)
assert.equal(event('quiet',6.17).showCall,false)
assert.equal(event('quiet',6.17).deferred,true)
assert.equal(event('quiet',9).showCall,true)
assert.equal(event('blind',moments.blind).crossing.marked,false)
assert.equal(event('loss',moments.loss).lost,true)
assert.ok(event('early',moments.early).crossing.aheadOfSight)
for(let step=0;step<38*60;step++){
 const t=step/60
 for(const [a,b] of [['quiet','call'],['early','ambulance'],['forecast','bike']]){
  for(const field of ['x','distance','visible','kind'])assert.equal(event(a,t).crossing[field],event(b,t).crossing[field])
 }
 const intersection=event('junction',t)
 assert.equal(intersection.warning==='Two road users',intersection.crossing.marked&&intersection.second.marked)
}
console.log('PASS synchronized mirrors, paired actor trajectories and warning boundaries')
const browser=process.argv.includes('--webkit')?await webkit.launch({executablePath:process.env.WEBKIT_PATH}):await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true})
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-300))})
 await page.goto(new URL('?view=ar&expand=1&scene=left&weather=day&condition=rain',root).href,{timeout:90000})
 await page.locator('body[data-ready=yes].phone-focus #arWeather').waitFor({timeout:60000})
 assert.equal(await page.locator('#arWeather').inputValue(),'Rain')
 const result=await page.evaluate(async({times,conditions})=>{
  const get=id=>document.getElementById(id)
  const scene=get('arExperience'),climate=get('arWeather'),timeline=get('time')
  const thumb=document.createElement('canvas'),ctx=thumb.getContext('2d',{willReadFrequently:true})
  thumb.width=112;thumb.height=58
  const change=async(select,value)=>{
   select.value=value
   select.dispatchEvent(new Event('change',{bubbles:true}))
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  }
  let count=0
  for(const [id,t] of Object.entries(times)){
   await change(scene,id)
   const start=timeline.value,hashes=new Set()
   if(id!=='city'&&Math.abs(Number(start)-t)>.005)throw Error('wrong event: '+id)
   for(const name of conditions){
    await change(climate,name)
    if(timeline.value!==start||scene.value!==id||climate.value!==name)throw Error('selection changed: '+id+' '+name)
    ctx.drawImage(get('webgl'),0,0,112,58)
    const rgb=ctx.getImageData(0,0,112,58).data
    if(new Set(rgb).size<32)throw Error('blank frame: '+id+' '+name)
    hashes.add(thumb.toDataURL())
    count++
   }
   if(hashes.size!==conditions.length)throw Error('indistinguishable weather: '+id)
  }
  return count
 },{times:moments,conditions})
 assert.deepEqual(errors,[])
 assert.equal(result,144)
 console.log('PASS',result,'rendered scene and weather pairs with stable time in expanded phone preview')
}finally{await browser.close()}
