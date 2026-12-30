import {studioBrowser} from './studio.mjs'
import assert from 'node:assert/strict'

// Seek the actual Build canvas. A changed pixel is a channel difference of at
// least 16 levels. Bounds detect blank / flashing frames, not optical quality.
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:1366,height:900}})
 const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url).href
 await page.goto(new URL('?lab=ar',root).href,{timeout:90000})
 await page.locator('#arRoad').waitFor({timeout:80000})
 await page.evaluate(()=>document.fonts.ready)
 const {diffs,revisit,distinct}=await page.evaluate(()=>{
  const road=document.querySelector('#arRoad'),time=document.querySelector('#arTime')
  const c=road.getContext('2d')
  const frame=t=>{
   time.value=t
   time.dispatchEvent(new Event('input',{bubbles:true}))
   return c.getImageData(0,0,road.width,road.height).data
  }
  function delta(a,b,threshold=16){
   let changed=0
   for(let i=0;i<a.length;i+=4){
    if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=threshold)changed++
   }
   return changed
  }
  const diffs=[],revisit=[]
  for(const style of ['none','line','quiet','all']){
   document.querySelector('#arStyles [data-style="'+style+'"]').click()
   for(const t of [26,39]){
    const a=frame(t-.1),b=frame(t),d=frame(t+.1)
    diffs.push(delta(a,b),delta(b,d))
    revisit.push(delta(b,frame(t),1))
   }
  }
  const scenes=['none','line','quiet','all'].map(style=>{
   document.querySelector('#arStyles [data-style="'+style+'"]').click()
   return frame(26)
  })
  const distinct=scenes.flatMap((im,i)=>scenes.slice(i+1).map(other=>delta(im,other)))
  return {diffs,revisit,distinct}
 })
 console.log({diffs,revisit,distinct})
 assert.ok(diffs.every(n=>n>0&&n<1600*900*.25),'motion between adjacent steps without full-scene jumps')
 assert.ok(revisit.every(n=>n===0),'backward seek gives identical pixels')
 assert.ok(distinct.every(n=>n>100),'six display pairs visibly different at 26 s')
 await page.locator('#arPlay').click()
 await page.waitForFunction(()=>+document.querySelector('#arTime').value>26.2)
 await page.locator('#arPlay').click()
 const cursor=await page.locator('#arTime').inputValue()
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 assert.equal(await page.locator('#arTime').inputValue(),cursor)
 console.log('PASS 16 adjacent comparisons, 8 exact return seeks, 6 distinct display pairs and preview play/pause')
}finally{await browser.close()}
