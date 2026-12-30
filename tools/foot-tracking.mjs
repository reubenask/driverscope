import {studioBrowser} from './studio.mjs';
import {pathToFileURL} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const folder='tools/.checks/tracking/';
mkdirSync(folder,{recursive:true});
const browser=await studioBrowser();
try{
 const errors=[];
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce',hasTouch:true});
 page.on('pageerror',e=>{console.log(e);errors.push(e)});
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text().slice(0,350));errors.push(m.text())}});
 const url=new URL(process.env.DRIVER_URL||pathToFileURL(process.cwd()+'/DriverScope.html'));
 url.search='?view=legs&time=30';
 await page.goto(url.href);await page.waitForSelector('[data-ready]',{timeout:90000});
 await page.click('#showSignals');
 const wait=ms=>page.waitForTimeout(ms);
 const shot=async name=>{await page.mouse.move(5,24);await wait(220);await page.screenshot({path:folder+name+'.png'})};
 const visiblePart=()=>page.getAttribute('#partList [aria-pressed=true]','data-part');
 const part=async id=>{await page.click('[data-part="'+id+'"]');await wait(220);assert.equal(await visiblePart(),id)};
 const time=async t=>{await page.locator('#time').fill(String(t));await wait(240)};
 async function check(state,contacts){
  assert.equal(await page.textContent('#rightFoot'),state);
  assert.equal(await page.textContent('#leftFoot'),'Footrest');
  assert.equal(await page.textContent('#leftCount'),'0 contacts');
  assert.equal(await page.getAttribute('#rightCount','data-count'),String(contacts));
 }
 const layout=()=>page.evaluate(()=>Object.fromEntries(['#signals','#footSignals','#leftStatus','#rightStatus','#layerMenu'].map(s=>{
   const el=document.querySelector(s);return [s,[el.scrollHeight-el.clientHeight,el.scrollWidth-el.clientWidth]]
 })));
 assert.equal(await visiblePart(),'legs');
 assert.equal(await page.inputValue('#time'),'30');
 await check('Accelerator',5); await shot('legs');
 await time(8.44);await check('In transit',1);
 await time(9.5);await check('Brake',2);assert.equal(await page.textContent('#brake'),'14%');
 await time(10.5);await check('In transit',2);
 await time(12);await check('Accelerator',3);
 await time(21.75);await check('Brake',4);assert.equal(await page.textContent('#brake'),'11%');
 await time(23.9);await check('Accelerator',5);
 await time(31.5);await check('In transit',5);await shot('transfer');
 await part('pedals');await shot('pedals');
 await time(33.1);await check('Brake',6);await shot('brake');
 await time(37.9);await check('Brake',6);assert.equal(await page.textContent('#velocity'),'0');
 await time(0);await check('Accelerator',1);
 await page.click('#footSignals');assert.equal(await visiblePart(),'legs');
 await part('orbit');await shot('orbit');
 const paths=()=>page.evaluate(()=>{
  const canvas=document.querySelector('#graphics'),g=canvas.getContext('2d'),d=g.getImageData(0,0,canvas.width,canvas.height).data;
  let yellow=0;
  for(let i=0;i<d.length;i+=4)if(d[i]>240&&d[i+1]>197&&d[i+1]<219&&d[i+2]<120&&d[i+3]>115)yellow++;
  return yellow;
 });
 const on=await paths();
 await page.click('#layerButton');await page.click('#toggle-legs');
 assert.equal(await page.isChecked('#toggle-legs'),false);
 // Wait for the canvas to paint the changed layer, even under GPU contention.
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
 const off=await paths();
 assert.ok(on>off+70,'Expected leg lines to disappear when disabled, '+on+' vs '+off);
 assert.equal(await page.isChecked('#toggle-arms'),true);
 await page.click('#tracking');
 await wait(150);
 assert.equal(await page.isDisabled('#toggle-arms'),true);
 assert.equal(await page.isDisabled('#toggle-belt'),false);
 assert.equal(await page.locator('.legend [data-track]:visible').count(),0);
 assert.ok(await page.isVisible('.legend #layerButton'),'Layers remains reachable with tracking off');
 await shot('layers');
 await page.keyboard.press('t');await wait(150);
 assert.equal(await page.isChecked('#toggle-legs'),false);
 assert.equal(await page.isChecked('#toggle-arms'),true);
 await page.click('#toggle-legs');await page.click('#layerButton');
 await page.click('#viewButton');await page.click('#viewCamerasToggle');
 for(const id of ['top','side']){
  await page.click('#viewMenu [data-view="'+id+'"]');
  assert.equal(await page.getAttribute('#viewMenu [aria-pressed=true][data-view]','data-view'),id);
  assert.ok(await page.isVisible('#viewMenu [data-view=top]'));
  await shot(id);
 }
 await page.click('#viewClose');
 await part('face');await time(26.84);await page.keyboard.press('t');await shot('relaxed');
 await page.keyboard.press('t');
 await part('eyes');await time(26.84);await shot('eyes-closed');
 assert.equal(await page.textContent('#eyes'),'Closed');
 await time(0);await shot('eyes-open');
 await part('face');await shot('face');
 await part('legs');await time(31.5);
 for(const [width,height] of [[1396,790],[1280,720],[1024,768],[768,1024],[390,844],[320,690],[844,390],[3840,2160]]){
  await page.setViewportSize({width,height});await wait(320);
  const metrics=await layout();
  for(const [sel,[dy,dx]] of Object.entries(metrics)){
    assert.ok(dx<2,sel+' overflows horizontally at '+width);
    if(height>=690)assert.ok(dy<2,sel+' overflows vertically at '+width);
  }
  await shot('size-'+width);
  if(width===768){
   // The eye camera sits below the signals grid. Inspect the composite,
   // since the iris markers still render if a solid panel hides the face.
   const clip=await page.locator('#eyeFrame').boundingBox();
   const png=await page.screenshot({clip});
   const pixels=await page.evaluate(async data=>{
    const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=12;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,32,12);
    const rgba=ctx.getImageData(0,0,32,12).data;
    let dark=0;
    for(let i=0;i<rgba.length;i+=4)if(rgba[i+1]<185)dark++;
    return dark;
   },png.toString('base64'));
   assert.ok(pixels>96,'Tablet eye camera obscured by signals card');
  }
 }
 await page.setViewportSize({width:1440,height:900});await wait(350);
 await page.click('#toolsButton');
 await page.click('#present');await wait(470);
 for(const [t,name] of [[30,'legs'],[31.5,'transfer']]){
  await time(t);
  const [snap]=await Promise.all([page.waitForEvent('download'),page.click('#snapshot')]);
  const png=readFileSync(await snap.path());
  assert.equal(png.readUInt32BE(16),3840);assert.equal(png.readUInt32BE(20),2160);
  writeFileSync(folder+name+'-4k.png',png);
  if(process.argv.includes('--stills'))writeFileSync('DriverScope 4K '+name+'.png',png);
 }
 assert.deepEqual(errors,[]);
 console.log('Verified leg layer, both feet, pedal transitions, blink and 4K');
}finally{await browser.close()}
