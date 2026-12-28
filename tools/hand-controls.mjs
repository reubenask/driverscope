import {studioBrowser} from './studio.mjs';
import {pathToFileURL} from 'node:url';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir='tools/.checks/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
 const errors=[];
 page.on('pageerror',e=>{console.log(e);errors.push(e)});
 page.setDefaultTimeout(12000);
 await page.goto(process.env.DRIVER_URL||pathToFileURL(process.cwd()+'/DriverScope.html').href);
 await page.waitForSelector('[data-ready]',{timeout:90000});
 const click=s=>page.click(s);
 await click('#showSignals');
 await click('#foldChapters');
 const shot=async name=>{await page.mouse.move(12,18);await page.waitForTimeout(220);await page.screenshot({path:dir+'hands-'+name+'.png'})};
 const mode=async id=>{
  if(!await page.isVisible('#gripMenu'))await click('#gripButton');
  await click('[data-grip="'+id+'"]');
  assert.equal(await page.getAttribute('[data-grip="'+id+'"]','aria-pressed'),'true');
 };
 const hands=async(left,right)=>{
  await page.waitForFunction(([l,r])=>['left','right'].every((id,i)=>document.getElementById(id).textContent===([l,r][i]?'On wheel':'Off wheel')),[left,right]);
  await page.waitForTimeout(815);
  for(const [side,on] of [['Left',left],['Right',right]]){
   assert.equal(await page.getAttribute('#hand'+side,'aria-pressed'),String(on));
   assert.equal(await page.textContent('#'+side.toLowerCase()),on?'On wheel':'Off wheel');
  }
  console.log('Verified',await page.textContent('#gripLabel'),'at',await page.inputValue('#time'));
 };
 const go=async(t,angle,zone)=>{
  await page.locator('#time').fill(String(t));
  await page.waitForFunction(([a,z])=>document.getElementById('wheelAngle').textContent===a&&document.getElementById('gaze').textContent===z,[angle,zone]);
 };
 await go(1.62,'7° right','Road ahead');
 await go(6.37,'6° left','Road ahead');
 await go(13.6,'0°','Right mirror');
 await go(35.7,'0°','Road ahead');
 await go(0,'0°','Road ahead');
 await click('#chapters button:nth-child(6)');
 await hands(true,false);
 assert.equal(await page.textContent('#wheelAngle'),'5° right');
 assert.ok(await page.isVisible('#gripMenu'));
 await shot('menu');
 await mode('both');await hands(false,false);await shot('both');
 assert.equal(await page.textContent('#wheelAngle'),'0°');
 await click('#closeGrip');await shot('lap');
 await mode('left');await hands(false,true);await shot('left');
 assert.equal(await page.textContent('#wheelAngle'),'5° right');
 await mode('right');await hands(true,false);
 await mode('on');await hands(true,true);
 assert.equal(await page.inputValue('#time'),'21.75');
 await click('#handLeft');await click('#handRight');await hands(false,false);
 await click('#handLeft');await hands(true,false);
 await click('#handRight');await hands(true,true);
 await mode('timeline');await hands(true,false);
 await click('#chapters button:first-child');await hands(true,true);
 await click('[data-part=arms]');await mode('both');await hands(false,false);
 await page.keyboard.press('Escape');await shot('arms');
 await click('[data-part=torso]');await page.waitForTimeout(750);await shot('torso');
 await click('#play');await mode('left');await hands(false,true);
 assert.equal(await page.getAttribute('#play','aria-label'),'Pause');
 assert.ok(+await page.inputValue('#time')>0);
 await click('#play');
 await click('#chapters button:nth-child(3)');await hands(false,true);
 await click('#expandDriver');await page.keyboard.press('h');await mode('both');await hands(false,false);
 await click('#expandDriver');await click('#toolsButton');await click('#present');await mode('both');await hands(false,false);
 await click('#closeGrip');
 const [snap]=await Promise.all([page.waitForEvent('download'),click('#snapshot')]);
 const png=readFileSync(await snap.path());
 assert.equal(png.readUInt32BE(16),3840);assert.equal(png.readUInt32BE(20),2160);
 writeFileSync(dir+'hands-export.png',png);
 await page.locator('#time').fill('31.5');
 await click('[data-part=hands]');await hands(false,false);await shot('brake');
 await click('#leaveShow');await mode('timeline');await hands(true,true);
 await click('#chapters button:first-child');
 for(const [width,height] of [[1280,720],[1024,768],[768,1024],[390,844],[360,780],[320,720],[844,390]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(240);
  // The short layout folds chapters on first entry. The next short
  // viewport inherits the selection made at 320 × 720.
  if(width===320){
   assert.equal(await page.getAttribute('#foldChapters','aria-expanded'),'false');
   await page.tap('#foldChapters');
  }
  assert.ok(await page.isVisible('#chapters'));
  await page.tap('#chapters button:nth-child(6)');
  await page.tap('[data-grip=both]');await hands(false,false);
  await shot('phone-'+width);
  const clip=await page.evaluate(()=>{
   const selectors=['#toolbar','#gripButton','#gripMenu','#handRight','#handLeft'];
   return selectors.filter(s=>{
    const el=document.querySelector(s),r=el.getBoundingClientRect();
    return el.scrollWidth>el.clientWidth+2||r.right>innerWidth+1||r.left<0;
   });
  });
  assert.deepEqual(clip,[]);
  await mode('timeline');
  if(await page.isVisible('#closeGrip'))await page.tap('#closeGrip');
  await page.tap('#handLeft');
  await page.waitForTimeout(100);
 }
 assert.equal(errors.length,0);
 console.log('Wheel contact controls and export passed');
}finally{await browser.close()}
