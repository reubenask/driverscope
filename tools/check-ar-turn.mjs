import {mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {studioBrowser} from './studio.mjs'
import {rightTurn,corner,fromSeat,exitLane,turnFrame} from '../ar-turn.js'
import {lane} from '../ar-encounters.js'
import {sample} from '../motion.js'
import {directions} from '../ar-directions.js'
import {laneResponse,laneWidth} from '../lane-response.js'
import {installations} from '../ar-roadside.js'
import {roadEvent,moments} from '../ar-scenes.js'
import {junction} from '../ar-junction.js'
import {trafficDrive} from '../ar-traffic.js'
import {items} from '../ar-drive.js'
import * as T from 'three'

const scene=new T.Scene(),update=installations(scene)
const bridge=scene.getObjectByName('Flyover')
const ray=new T.Raycaster(),up=new T.Vector3(0,1,0)
const glass=new T.Group()
const drawDirections=directions(glass,()=>({plane:new T.Mesh(),paint(){}}))
const ribbon=glass.getObjectByName('Right turn ribbon')
const vertices=ribbon.geometry.attributes.position
const pt=new T.Vector3(),edge=new T.Vector3()
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' differs from '+b)
function clearance({x,s,h},z,streetWidth){
 for(const forward of [-2.4,0,2.4])for(const side of [-1,0,1]){
  const X=x+forward*Math.sin(h)+side*Math.cos(h),S=s+forward*Math.cos(h)-side*Math.sin(h)
  assert.ok(Math.abs(X)<11.7||Math.abs(S-z)<streetWidth,'Vehicle leaves pavement at '+[X,S])
 }
}
let previous=-1,previousHeading=0
for(let i=0;i<=4000;i++){
 const d=i*.05,route=rightTurn(d),{pose,along,rate}=route
 assert.ok(along>previous&&pose.h>=previousHeading)
 assert.ok(pose.h-previousHeading<.005)
 previous=along;previousHeading=pose.h
 near((rightTurn(d+.001).along-rightTurn(d-.001).along)/.002,rate)
 near(rightTurn(d,true).along,d)
 near(rightTurn(d,true).rate,1)
 const p=fromSeat(pose,pose.x,pose.s)
 near(p.x,lane);near(p.z,0)
 clearance(pose,92,9)
 if(i%5===0){
  const event=roadEvent('turn',d),turn=route.phase!=='exit'
  update(event);bridge.updateMatrixWorld()
  drawDirections({event,turn,metres:event.turn,distance:d,mode:'route'})
  assert.equal(ribbon.visible,turn)
  ribbon.updateMatrixWorld()
  if(turn)for(const delta of [0,5,20,40]){
   const i=Math.round((along+delta)*4)
   const p=corner.pose(i/4),reference=fromSeat(pose,p.x,p.s)
   pt.fromBufferAttribute(vertices,i*2).applyMatrix4(ribbon.matrixWorld)
   edge.fromBufferAttribute(vertices,i*2+1).applyMatrix4(ribbon.matrixWorld)
   pt.lerp(edge,.5)
   near(pt.x,reference.x)
   near(pt.z,reference.z)
  }
  for(const ahead of [0,2.4,6,12,24]){
   const point=corner.pose(along+ahead)
   for(const w of [-1.1,0,1.1]){
    const q=fromSeat(pose,point.x+w*Math.cos(point.h),point.s-w*Math.sin(point.h))
    ray.set(new T.Vector3(q.x,.1,q.z),up)
    const hit=ray.intersectObject(bridge,false)[0]
    assert.ok(!hit||hit.distance>3.5,'Flyover in driving lane at '+d)
   }
  }
 }
}
near(rightTurn(200).pose.s,exitLane);near(rightTurn(200).pose.h,Math.PI/2)
assert.equal(rightTurn(110).phase,'turning')
assert.deepEqual(rightTurn(100),roadEvent('turn',100).route)
const state=sample(10.5),original=state.target.clone()
const show=turnFrame(rightTurn(110),state)
assert.ok(show.steer>.4&&show.speed<15&&show.yaw<0)
assert.ok(state.target.equals(original)&&state.speed>30)
assert.equal(turnFrame(rightTurn(110),{...state,zone:'Away from road'}).yaw,undefined)
const works=scene.getObjectByName('Lane closure')
works.geometry.computeBoundingBox()
for(const mode of ['Manual','Steering Support','Pedal Support','Combined Support']){
 const path=laneResponse(mode)
 for(let d=83;d<125;d+=.1){
  const outer=lane+laneWidth/2-path.sample(d).clearance
  assert.ok(outer<works.geometry.boundingBox.min.x,mode+' tyre clips roadworks')
 }
}
for(const name of Object.keys(moments)){
 update(roadEvent(name,62))
 assert.equal(bridge.visible,name==='turn')
}
for(const id of ['02','03','04','05','06']){
 for(let i=0;i<=6000;i++)clearance(junction(id,i/100).ego,312,9)
}
const cyclist=trafficDrive('06',items).items.cyclist
assert.ok(cyclist.from<28&&cyclist.to>30)
assert.equal(cyclist.at(28).elevation,0)
assert.equal(cyclist.at(cyclist.from).elevation,.15)
for(let t=cyclist.from;t<=cyclist.to;t+=.01)assert.ok(Math.abs(cyclist.at(t).streetX)<=15.5)
for(const name of ['bike','forecast','junction','walk']){
 for(let d=0;d<100;d+=.05){
  const event=roadEvent(name,d)
  for(const a of [event.crossing,event.second])if(a?.visible)assert.ok(Math.abs(a.x)<=15.5)
 }
}
console.log('PASS home right turn, continuous heading, speed derivative, recorded distances, footprint and flyover, 5 study junctions')
if(process.argv.includes('--model'))process.exit(0)

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
const dir='tools/.checks/ar-turn/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:1440,height:840},hasTouch:true})
 page.setDefaultTimeout(16000)
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(-300))})
 const q=s=>page.locator(s),click=s=>q(s).click(),shot=name=>page.screenshot({path:dir+name+'.png'})
 const draw=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 const seek=async t=>{await q('#time').evaluate((e,t)=>{e.value=t;e.dispatchEvent(new Event('input',{bubbles:true}))},t);await draw()}
 const hash=async()=>createHash('sha256').update(await q('#webgl').evaluate(c=>c.toDataURL())).digest('hex')
 await page.goto(new URL('?view=ar&scene=turn&weather=day&condition=clear&expand=1',root).href,{timeout:90000})
 await q('body[data-ready=yes].phone-focus #arOpenGallery').waitFor({timeout:80000})
 assert.equal(await q('#arExperience').inputValue(),'turn')
 await shot('start')
 const frames=new Map()
 for(const t of [7,8,9,9.5,10,10.5,11,11.5,12,13,15,17,19,21,24,32,38]){
  await seek(t);await shot('t'+t)
  if([7,10.5,15].includes(t))frames.set(t,await hash())
 }
 assert.equal(new Set(frames.values()).size,3)
 await seek(10.5)
 assert.equal(await hash(),frames.get(10.5),'Reverse seek should restore the bend')
 await click('[data-glass=off]');await draw();await shot('no-ar')
 assert.notEqual(await hash(),frames.get(10.5))
 await click('[data-glass=route]');await draw()
 assert.equal(await hash(),frames.get(10.5))
 await seek(7)
 assert.equal(await hash(),frames.get(7))
 const bendSpeed=await q('#velocity').textContent()
 await q('#arExperience').selectOption('city');await draw()
 assert.notEqual(await q('#velocity').textContent(),bendSpeed)
 await q('#arExperience').selectOption('turn')
 await seek(7)
 assert.equal(await hash(),frames.get(7),'Returning from straight drive should restore the turn')
 console.log('PASS deterministic turn seeks and display changes')
 await click('#play')
 await page.waitForFunction(()=>+document.getElementById('time').value>12.6,null,{timeout:35000})
 await click('#play');await shot('played')
 await click('#focusExit')
 for(const [w,h] of [[1440,840],[844,390],[390,844]]){
  await page.setViewportSize({width:w,height:h})
  await seek(moments.turn)
  for(const expanded of [false,true]){
   if(expanded)await click('#arExpand')
   const time=await q('#time').inputValue()
   await draw();await shot('entry-'+w+'-'+expanded)
   await q('#arOpenGallery').tap()
   await q('#arGalleryBuild').waitFor()
   assert.equal(await q('#arGalleryGrid [data-scene-id]').count(),50)
   await q('#labClose').tap()
   await q('#arOpenGallery').waitFor()
   assert.equal(await q('#time').inputValue(),time)
   assert.equal(await q('#arExperience').inputValue(),'turn')
   assert.equal(await q('body').evaluate(b=>b.classList.contains('phone-focus')),expanded)
   if(expanded){await click('#focusExit');await page.waitForFunction(()=>!document.fullscreenElement)}
  }
  console.log('PASS gallery entry, return & clock',w)
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
