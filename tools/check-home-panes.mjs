import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {studioBrowser} from './studio.mjs'

const base=process.env.PREVIEW_URL||'http://127.0.0.1:5286/'
const dir='tools/.checks/home-panes/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const p=await browser.newPage({viewport:{width:1366,height:860},hasTouch:true})
 const errors=[]
 p.on('pageerror',error=>errors.push(error.message))
 p.setDefaultTimeout(8000)
 const q=s=>p.locator(s)
 const paint=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))
 const shot=name=>p.screenshot({path:dir+name+'.png'})
 const tap=async s=>{await q(s).tap();await paint()}
 const time=()=>q('#time').evaluate(el=>el.valueAsNumber)
 const views='.hp-chooser [aria-expanded]',reset='.hp-chooser [data-pane-restore]'
 const focus=id=>'#phoneSplit [data-pane-focus='+id+']'
 const hide=id=>'#phoneSplit [data-pane-hide='+id+']'
 const toggle=id=>'#hp-views [data-pane-toggle='+id+']'
 const ids={road:'phoneCockpit',whole:'phoneWhole',upper:'phoneUpper',hands:'phoneHands',feet:'phoneFeet'}
 async function frame(id){
  const data=await q('#'+ids[id]).evaluate(surface=>{
   const gl=document.querySelector('#webgl'),box=gl.getBoundingClientRect(),r=surface.getBoundingClientRect()
   const canvas=document.createElement('canvas')
   canvas.width=80;canvas.height=48
   const ctx=canvas.getContext('2d'),x=gl.width/box.width,y=gl.height/box.height
   ctx.drawImage(gl,(r.x-box.x)*x,(r.y-box.y)*y,r.width*x,r.height*y,0,0,80,48)
   return [...ctx.getImageData(0,0,80,48).data]
  })
  assert.ok(new Set(data).size>35,'Blank camera '+id)
  return data
 }
 const delta=(a,b)=>a.reduce((n,v,i)=>n+Math.abs(v-b[i]),0)/a.length
 async function check(expected,tag){
  const visible=await q('#phoneSplit [data-slot]:visible').evaluateAll(items=>items.sort((a,b)=>a.dataset.slot-b.dataset.slot).map(el=>el.querySelector('#phoneCockpit,[role=region]').id))
  assert.deepEqual(visible,expected.map(id=>ids[id]))
  const {width,height}=p.viewportSize()
  const blocked=await p.evaluate(()=>[...document.querySelectorAll('#phoneSplit button,#focusExit,#supportButton,#play,#upperSpin,#feetSpin,#splitToggle,#focusTracking,#splitDivider')].filter(b=>{
   const r=b.getBoundingClientRect()
   if(!r.width)return false
   return r.left<0||r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }).map(b=>b.id||b.getAttribute('aria-label')||b.innerText))
  if(tag||blocked.length)await shot(tag||'blocked')
  assert.deepEqual(blocked,[],width+'×'+height+' · '+expected)
  if(expected.length===1){
   const b=await q('#'+ids[expected[0]]).boundingBox()
   assert.ok(b.height>=height-1&&b.width>=width-1)
  }else if(expected.length===2){
   const [a,b]=await Promise.all(expected.map(id=>q('#'+ids[id]).boundingBox()))
   if(width/height<=.8)assert.ok(a.width>=width-1&&a.y+a.height<=b.y+1)
   else assert.ok(a.height>=height-1&&a.x+a.width<=b.x+1)
  }
 }
 const standard=['road','upper','feet']
 await p.goto(new URL('?view=orbit&time=12&hold=1',base).href,{timeout:70000})
 await q('body[data-ready=yes]').waitFor({state:'attached',timeout:60000})
 await tap('#viewButton');await tap('#viewCamerasToggle');await tap('#openSplitView')
 const paused=await time()
 await check(standard,'initial')
 await q('#phoneUpper').press('ArrowRight');await paint()
 const rotated=await frame('upper')
 await tap(hide('road'));await check(['upper','feet'],'two')
 await q(focus('upper')).press('Enter');await paint()
 await check(['upper'],'one')
 await tap(focus('upper'));await check(['upper','feet'])
 await tap(reset);await check(standard)
 assert.ok(delta(rotated,await frame('upper'))<.25,'Folding reset the user’s camera')
 await tap(views);await shot('choose')
 await tap(toggle('upper'));await tap(toggle('feet'))
 assert.equal(await q(toggle('road')).getAttribute('aria-disabled'),'true')
 await tap(toggle('whole'));await tap(toggle('hands'));await tap(toggle('road'))
 await p.keyboard.press('Escape');await paint()
 assert.ok(await q(views).evaluate(b=>document.activeElement===b))
 await check(['whole','hands'],'whole-hands')
 const divider=q('#hp-divider')
 for(const key of ['End','Home']){
  await divider.press(key);await paint()
  const a=await q('#phoneWhole').boundingBox(),b=await q('#phoneHands').boundingBox()
  assert.ok(Math.abs(a.width/(a.width+b.width)-(key==='End'?.7:.3))<.01)
  await check(['whole','hands'])
 }
 await divider.press('Enter');await paint()
 assert.equal(await divider.getAttribute('aria-valuenow'),'50')
 await frame('whole');await frame('hands')
 await tap('#focusTracking')
 assert.equal(await q('#phoneSplit .enOverlay:visible').count(),2)
 await tap(focus('hands'));await check(['hands'])
 await tap(focus('hands'));await check(['whole','hands'])
 await tap(hide('whole'));await check(['hands'])
 await tap(focus('hands'));await check(['whole','hands'])
 assert.equal(await time(),paused)
 console.log('PASS entry, paused focus, hide, restore, original orbit, synchronized body presets, tracking and keyboard dismissal')
 for(const [width,height] of [[390,844],[320,690],[568,320],[844,390],[1024,768]]){
  await p.setViewportSize({width,height});await paint()
  await check(['whole','hands'],'pair-'+width)
  assert.equal(await divider.isVisible(),width/height>.8)
  assert.equal(await q('#splitDivider').isVisible(),width/height<=.8)
  if(width/height>.8){
   await divider.press('End');await paint()
   await check(['whole','hands'])
   await divider.press('Enter');await paint()
  }
  await tap(reset);await check(standard,'default-'+width)
  await tap(focus('road'));await check(['road'],'road-'+width)
  await tap('#phonePerspective');await q('#phoneRoad').waitFor()
  await tap('#phonePerspective');await q('#phoneCockpit').waitFor()
  await tap(reset)
  await tap(hide('upper'));await check(['road','feet'],'feet-'+width)
  await tap(focus('feet'));await check(['feet'])
  await tap(views);await tap(toggle('whole'));await tap('[data-pane-done]')
  await check(['whole','feet'])
  await tap(views);await tap(toggle('feet'));await tap(toggle('hands'));await tap('[data-pane-done]')
  assert.equal(await time(),paused)
 }
 console.log('PASS 320–1366 px, landscape, portrait, road-only toggle and one/two/folded camera controls')
 // Exercise the entire chooser without reloading or changing the playhead.
 const keys=Object.keys(ids)
 for(const [width,height] of [[320,690],[1366,860]]){
  await p.setViewportSize({width,height});await paint()
  for(const [i,key] of keys.entries())for(const next of [null,...keys.slice(i+1)]){
   const wanted=next?[key,next]:[key]
   await p.evaluate(wanted=>{
    const press=id=>document.querySelector('#hp-views [data-pane-toggle="'+id+'"]').click()
    document.querySelector('.hp-chooser [aria-expanded]').click()
    // A road-only view provides a neutral starting point for every pair.
    const chosen=()=>[...document.querySelectorAll('#hp-views [aria-pressed=true]')].map(b=>b.dataset.paneToggle)
    if(!chosen().includes('road'))press('road')
    for(const name of chosen())if(name!=='road')press(name)
    for(const name of wanted)if(name!=='road')press(name)
    if(!wanted.includes('road'))press('road')
    document.querySelector('#hp-views [data-pane-done]').click()
   },wanted)
   await paint();await check(wanted)
   for(const name of wanted)await frame(name)
  }
 }
 assert.equal(await time(),paused)
 console.log('PASS all 5 single cameras and 10 distinct pairs at 320 and 1366 px with nonblank 3D buffers')
 await tap(reset);await tap(views);await tap('#hp-pair');await check(['whole','hands'])
 await tap('#play')
 await tap(focus('whole'));await tap(reset)
 await p.waitForFunction(t=>document.getElementById('time').valueAsNumber>t+.15,paused)
 assert.equal(await q('#play').getAttribute('aria-label'),'Pause')
 await tap('#play')
 const end=await time()
 await tap('#focusExit')
 assert.ok(await q('#phoneSplit').isHidden())
 assert.equal(await time(),end)
 assert.deepEqual(errors,[])
 console.log('PASS continuous playback across layout edits and return to the original home player')
}finally{await browser.close()}
