import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {studioBrowser} from './studio.mjs';

const browser=await studioBrowser();
try{
 const page=await browser.newPage({viewport:{width:1396,height:790},reducedMotion:'reduce',hasTouch:true});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(process.env.DRIVER_URL||pathToFileURL(process.cwd()+'/DriverScope.html').href);
 await page.waitForSelector('[data-ready=yes]',{timeout:60000});
 const button=key=>page.locator('.legend [data-track="'+key+'"]');
 const paint=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
 const pixels=async()=>{
  await paint();
  return page.locator('#graphics').evaluate(canvas=>{
   const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let n=0;
   for(let i=3;i<data.length;i+=4)if(data[i]>100)n++;
   return n;
  });
 };
 async function check(key,on){
  const b=button(key);
  assert.ok(await b.isVisible(),key+' control hidden');
  assert.equal(await b.getAttribute('aria-pressed'),String(on));
  assert.equal(await page.isChecked('#toggle-'+key),on);
 }
 const keys=['gaze','head','arms','legs'];
 for(const key of keys){
  const before=await pixels();
  await check(key,true);
  await button(key).locator('em').click();
  await check(key,false);
  const off=await pixels();
  assert.ok(off+100<before,key+' did not remove marks');
  await button(key).click();
  await check(key,true);
  const after=await pixels();
  assert.ok(after>off+100 && Math.abs(after-before)<before*.025,key+' did not restore marks '+[before,off,after]);
  console.log(key,'pixels removed then restored',before-off);
 }
 for(const key of keys)await button(key).click();
 for(const key of keys)await check(key,false);
 await page.keyboard.press('t');
 assert.equal(await page.locator('.legend [data-track]:visible').count(),0);
 assert.ok(await page.isVisible('.legend #layerButton'));
 await page.keyboard.press('t');
 for(const key of keys)await check(key,false);
 await page.click('#layerButton');
 await page.click('#toggle-gaze');
 await page.click('#layerButton');
 await check('gaze',true);
 await button('head').press('Space');
 await button('arms').press('Enter');
 await button('legs').tap();
 for(const key of keys)await check(key,true);
 assert.equal(await page.inputValue('#time'),'0');
 await page.click('[data-part=hands]');
 await button('hands').click();
 await check('hands',false);
 await button('hands').click();
 await page.click('[data-part=pedals]');
 await button('legs').click();
 await check('legs',false);
 await page.click('[data-part=orbit]');
 await check('legs',false);
 await page.click('#play');
 await button('legs').click();
 await check('legs',true);
 const stamp=Number(await page.inputValue('#time'));
 await page.waitForFunction(t=>Number(document.querySelector('#time').value)>t,stamp);
 await page.click('#play');
 const issues=[];
 for(const t of [0,32]){
  await page.locator('#time').fill(String(t));
  for(const [width,height] of [[1396,790],[1258,1165],[1122,710],[1024,768],[980,740],[768,1024],[390,844],[320,690],[844,390],[740,375],[568,320],[3840,2160]]){
   await page.setViewportSize({width,height});
   await paint();
   const problem=await page.locator('.legend').evaluate(el=>{
    const r=el.getBoundingClientRect(),issues=[];
    if(el.scrollWidth>el.clientWidth+1||r.right>innerWidth+1||r.width<10)issues.push('width '+r.width+' / '+el.scrollWidth);
    for(const selector of ['.parts','.orbit-tools','.drag-hint','#stopPanel','#signals','.play-row']){
     const rect=document.querySelector(selector).getBoundingClientRect();
     if(rect.width&&r.left<rect.right&&r.right>rect.left&&r.bottom>rect.top&&r.top<rect.bottom)issues.push(selector);
    }
    return issues;
   });
   if(problem.length)issues.push({t,width,height,problem});
  }
 }
 console.log('layout',issues);
 assert.deepEqual(errors,[]);
 assert.deepEqual(issues,[]);
 console.log('Legend passed');
}finally{await browser.close()}
