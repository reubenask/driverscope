import {studioBrowser} from './studio.mjs';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolveToolLink} from '../tool-groups.js';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/tool-groups/';
mkdirSync(dir,{recursive:true});
const routes={
 observe:{coverageToggle:'#coverage',cameras:'#camStudy',visibility:'#exSightMode[aria-pressed=true]',gaze:'#gzStage'},
 seating:{posture:'[data-page=posture]',fit:'[data-page=fit]',driver:'[data-page=driver]',period:'[data-page=period]'},
 interaction:{interaction:'#authorityLab',warnings:'#warningLab',ar:'#arLab',comprehension:'#comprehensionLab'},
 signals:{sync:'#syncLab',openTwin:'#twinDialog'},
 scenarios:{environment:'#environmentLab',synthetic:'#syLab'}
};
const selector=key=>['coverageToggle','openTwin'].includes(key)?'#'+key:'#tool-'+key;
const browser=await studioBrowser();
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1366,height:840},reducedMotion:'reduce',hasTouch:true});
 page.setDefaultTimeout(15000);
 page.on('pageerror',err=>errors.push(err.message));
 const el=s=>page.locator(s),click=s=>el(s).click(),press=s=>page.keyboard.press(s);
 const shot=name=>page.screenshot({path:dir+name+'.png',scale:'css'});
 async function go(search){
  await page.goto(new URL(search,root).href,{timeout:90000});
  await el('body[data-ready=yes]').waitFor({timeout:90000});
 }
 await go('?time=5.45');
 assert.equal(await el('#openLabs:visible,#experimental:visible').count(),0);
 assert.equal(await el('#toolsResearch .toolGroup').count(),5);
 assert.equal(await el('#toolsResearch [role=group] button').count(),16);
 assert.equal(await el('#toolsMenu #experimental').isVisible(),false);
 for(const [group,tools] of Object.entries(routes)){
  for(const [name,target] of Object.entries(tools)){
   await click('#toolsButton');
   assert.doesNotMatch(await el('#toolsMenu').innerText(),/\b(Labs|Experimental|Twin signals|Placement sketch)\b/i);
   assert.equal(await el('#toolsMenu .toolGroup[aria-expanded=true]').count(),0);
   await click('#group-'+group);
   assert.doesNotMatch(await el('#toolsMenu').innerText(),/\b(Labs|Experimental|Twin signals|Placement sketch)\b/i);
   assert.equal(await el('#toolsMenu .toolGroup[aria-expanded=true]').count(),1);
   await click(selector(name));
   if(name==='ar')await click('#arStudy');
   await el(target).waitFor();
   assert.ok(await el('#toolsMenu').isHidden());
   for(const header of await el('#experiments[open] .exTop:visible,#labStudio[open] .labBar:visible').all()){
    assert.doesNotMatch(await header.innerText(),/\b(Labs|Experimental)\b/i);
   }
   if(name==='gaze')assert.equal(await el('#gzMap').getAttribute('aria-pressed'),'true');
   if(['posture','fit','driver','period','visibility'].includes(name)){
    assert.equal(await el('#experiments .exTabs button:visible').count(),5);
   }
   if(name==='coverageToggle')await click('#closeCoverage');
   else if(name==='openTwin')await click('#twinClose');
   else if(name==='warnings')await click('#wrClose');
   else if(await el('#labStudio').isVisible())await click('#labClose');
   else await click('#exClose');
   await el('dialog[open]').waitFor({state:'hidden'});
   assert.equal(await el('#time').inputValue(),'5.45','main time after '+name);
   console.log('PASS',group,name);
  }
 }
 await el('#toolsButton').press('ArrowDown');await press('ArrowLeft');await press('ArrowRight');
 assert.ok(await el('#coverageToggle:focus').count());
 await press('ArrowRight');
 assert.equal(await el('#time').inputValue(),'5.45');
 await press('ArrowLeft');await press('ArrowDown');await press('Enter');
 assert.ok(await el('#tool-posture').isVisible());
 await press('Escape');assert.ok(await el('#toolsButton:focus').count());
 await press('e');await el('#experiments[data-page=posture]').waitFor();await press('Escape');
 for(const [width,height] of [[1366,840],[390,844],[320,568],[844,390],[568,320]]){
  await page.setViewportSize({width,height});
  await el('#toolsButton').tap();
  for(const [group,tools] of Object.entries(routes)){
   await el('#group-'+group).tap();
   assert.equal(await el('#toolsMenu .toolGroup[aria-expanded=true]').count(),1);
   assert.equal(await el('#toolsResearch [role=group]:visible').count(),1);
   if(width>height){
    assert.ok(await el('#toolsMenu').evaluate(e=>e.scrollHeight<=e.clientHeight+1),
     'All shortcuts must fit in landscape at '+width);
   }
   for(const id of Object.keys(tools)){
    const row=el(selector(id));
    await row.scrollIntoViewIfNeeded();
    assert.ok(await row.evaluate(b=>{
     const r=b.getBoundingClientRect();
     return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))&&b.scrollWidth<=b.clientWidth+1;
    }),width+'px '+id);
   }
   if(group==='observe')await shot('visibility-'+width);
  }
  await el('#group-scenarios').tap();
  assert.equal(await el('#toolsMenu .toolGroup[aria-expanded=true]').count(),0);
  await press('Escape');
 }
 console.log('PASS keyboard, touch accordion and five layouts');
 for(const [legacy,study,clock,expected] of [['cameras','cameras','#camScrub','325'],['signals','sync','#syncScrub','32.5']]){
  await go('?experiment='+legacy+'&time=32.5&point=leftEye');
  await el('#labStudio[open][data-lab='+study+']').waitFor();
  assert.equal(await el(clock).inputValue(),expected);
  await click('#simple-'+study);
  await el('#experiments[open][data-page='+legacy+']').waitFor();
  assert.equal(await el('[data-expage='+legacy+']').innerText(),legacy==='cameras'?'Placement sketch':'Twin signals');
  assert.equal(await el('#exScrub').inputValue(),'32.5');
  await click('#exClose');
  console.log('PASS old route, clock and original diagram',legacy);
 }
 const conflict=new URLSearchParams('lab=environment&experiment=signals&time=2');
 resolveToolLink(conflict);assert.equal(conflict.toString(),'lab=environment&time=2');
 await go('?replay=synthetic');await click('#toolsButton');
 assert.equal(await el('#toolsResearch .toolGroup:visible').count(),1);
 await el('#group-signals').press('ArrowRight');
 assert.ok(await el('#openTwin:focus').count());
 assert.ok(await el('#openTwin').isVisible()&&await el('#tool-sync').isHidden());
 if(process.env.PREVIEW_URL){
  await page.goto(new URL('workbench.html?guide=1',root).href);
  await el('#demos[open]').waitFor();
  assert.equal(await el('#demos .actions').count(),5);
  assert.equal(await el('#demos a').count(),16);
  assert.equal(await el('#demos a[href*="experiment=cameras"],#demos a[href*="experiment=signals"]').count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS replay restrictions, topic links and no page errors');
} catch(err){
 const pages=browser.contexts().flatMap(c=>c.pages());
 if(pages.length)await pages[0].screenshot({path:dir+'failure.png'}).catch(()=>{});
 throw err;
} finally{await browser.close()}
