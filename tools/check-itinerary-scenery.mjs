// Isolated geometry check using the same renderer, camera and physical
// junctions as the study view. No simulator host or network required.
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {mkdir} from 'node:fs/promises'
import {studioBrowser} from './studio.mjs'
const out='tools/.checks/itinerary'
await mkdir(out,{recursive:true})
const view=await build({stdin:{contents:`
import * as T from 'three'
import {landscape} from './ar-street.js'
import {studyCamera} from './ar-study-world.js'
import {roadShape} from './ar-road-shape.js'
import {sharedJunctions} from './ar-sliproad.js'
const scene=new T.Scene(),camera=studyCamera(true),renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(900,506)
document.body.appendChild(renderer.domElement)
const {showRoad,lighting}=landscape(scene)
const itinerary=['suburb','highway','tunnel','city','country','city'].map((road,i)=>({road,start:i*240,end:(i+1)*240}))
const events=[{id:'urban',kind:'crossing',station:42},{id:'merge',kind:'merge',station:593},{id:'concept-left',kind:'crossing',station:659},{id:'carla-15',station:1234,turn:'right'}]
const {group,openings}=sharedJunctions(events)
const layout={environment:'itinerary',itinerary,end:1440,openings}
let prev
window.sample=(s,bent=false,long=false)=>{
 if(long){
  layout.end=10914
  layout.itinerary=Array.from({length:10},(_,i)=>({road:long,start:i*1100,end:i*1100+1100}))
 }
 layout.shape=bent?roadShape(events):null
 const base=showRoad(false,s,layout)
 lighting({altitude:42},base)
 if(!bent){scene.add(group);group.position.z=s}
 else group.removeFromParent()
 renderer.render(scene,camera)
 const same=prev===base
 prev=base
 let bytes=0,verts=0,roof=false
 scene.traverseVisible(o=>{
  if(!o.isMesh)return
  const {position,shelter}=o.geometry.attributes
  verts+=position.count
  for(const attr of Object.values(o.geometry.attributes))bytes+=attr.array.byteLength
  bytes+=o.geometry.index?.array.byteLength??0
  if(shelter)roof=shelter.array.includes(1)&&shelter.array.includes(0)
 })
 return {same,verts,roof,draws:renderer.info.render.calls,MB:Math.round(bytes/1e6)}
}
`,resolveDir:process.cwd()},bundle:true,write:false,format:'iife'})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:900,height:506}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.setContent('<style>body{margin:0}</style>')
 await page.addScriptTag({content:view.outputFiles[0].text})
 let n=0,previous
 for(const s of [0,205,330,411,532,627,701,836,1007,1181,1224,1321,532]){
  const summary=await page.evaluate(d=>window.sample(d,d>=1181),s)
  if(!n)console.log(summary)
  assert.ok(summary.roof&&summary.verts>50000&&summary.draws>4)
  if(n++)assert.equal(summary.same,(s>=1181)===(previous>=1181))
  previous=s
  await page.screenshot({path:out+'/'+s+'.png'})
 }
 if(process.env.JOURNEY_STRESS)for(const road of ['city','suburb','tunnel']){
  const summary=await page.evaluate(road=>window.sample(9800,true,road),road)
  assert.ok(summary.draws>4&&summary.MB<110)
  console.log('10.9 km stress route',road,summary)
  await page.screenshot({path:out+'/'+road+'-long.png'})
  const arc=await page.evaluate(road=>window.sample(1200,true,road),road)
  assert.ok(arc.same)
  await page.screenshot({path:out+'/'+road+'-bend.png'})
 }
 assert.deepEqual(errors,[])
 console.log('Journey scenery PASS ·',n,'camera positions, shader checks and cached geometry')
}finally{await browser.close()}
