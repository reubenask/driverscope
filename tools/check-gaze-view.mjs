import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {studioBrowser} from './studio.mjs';

const root=process.env.PREVIEW_URL||new URL('../DriverScope.html',import.meta.url);
const dir='tools/.checks/gaze-view/';
mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
const panes=['gzDriver','gzObserver'];
const delta=(a,b)=>a.reduce((s,n,i)=>s+Math.abs(n-b[i]),0)/a.length;

async function check(phone){
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:840},
  hasTouch:phone,isMobile:phone,deviceScaleFactor:1,reducedMotion:'reduce'});
 const touch=phone?await page.context().newCDPSession(page):null;
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error/i.test(m.text()))errors.push(m.text())});
 page.setDefaultTimeout(15000);
 const el=s=>page.locator(s);
 const paint=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 const activate=async s=>{if(phone)await el(s).tap();else await el(s).click();await paint()};
 const shot=name=>page.screenshot({path:dir+page.viewportSize().width+'-'+name+'.png',scale:'css'});
 const clock=()=>el('#gzStage').evaluate(e=>Number(e.dataset.time));
 const totals=()=>el('#gzTotals tbody tr').evaluateAll(rows=>rows.map(row=>[
  row.cells[0].textContent,+row.cells[1].textContent,+row.cells[2].textContent,row.cells[3].innerText.trim()
 ]));
 const zero=[['Road ahead',1,1,'0.00 s'],['Rearview mirror',0,0,'0.00 s'],['Left mirror',0,0,'0.00 s'],
  ['Right mirror',0,0,'0.00 s'],['Dashboard',0,0,'0.00 s']];
 const history=()=>el('#gzHistory tbody tr:not([hidden])').evaluateAll(rows=>rows.map(row=>[
  +row.dataset.visit,row.cells[1].textContent,row.cells[2].textContent,+row.cells[3].textContent,
  row.cells[4].textContent,row.hasAttribute('aria-current')
 ]));
 const filter=async area=>{await el('#gzAreaFilter').selectOption(area);await paint()};
 const openVisit=id=>activate('#gzHistory [data-visit="'+id+'"] button');
 const selectFix=id=>activate('#gzFixations [data-fixation="'+id+'"] button');
 const details=()=>el('#gzFixations tbody tr').evaluateAll(rows=>rows.map(row=>[
  +row.dataset.fixation,...Array.from(row.cells).slice(1).map(cell=>cell.textContent)
 ]));
 async function selected(id,time){
  assert.equal(await clock(),time);
  assert.equal(await el('#gzFixations [aria-current=true]').getAttribute('data-fixation'),String(id));
  assert.deepEqual(await el('.gzFixTag:visible').allTextContents(),['#'+id,'#'+id]);
  assert.equal(await el('#gzPlay').getAttribute('aria-label'),'Play gaze replay');
 }
 const advancing=t=>page.waitForFunction(t=>Number(document.getElementById('gzStage').dataset.time)>t+.05,t);
 async function seek(t){
  await el('#gzScrub').fill(String(t));await paint();
  assert.equal(await clock(),t,'3D scene did not seek to '+t);
 }
 async function layout(){
  const {width,height}=page.viewportSize();
  const [a,b]=await Promise.all(panes.map(id=>el('#'+id).boundingBox()));
  assert.ok(a&&b&&[a,b].every(r=>r.width>110&&r.height>90),'Both panes must have usable dimensions');
  const pair=a.x+a.width<=b.x+1&&Math.abs(a.y-b.y)<2;
  const stack=a.y+a.height<=b.y+1;
  assert.ok(pair||(width<height&&stack),'Expected adjacent views at '+width+'×'+height);
  const blocked=await page.evaluate(ids=>ids.filter(id=>{
   const e=document.getElementById(id),r=e.getBoundingClientRect();
   return r.width<12||r.height<10||r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1||
    !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),[...panes,'gzScrub','gzPlay','exClose']);
  assert.deepEqual(blocked,[],'Clipped or covered controls at '+width+'×'+height+': '+blocked.join(', '));
  const overlaps=await page.evaluate(()=>{
   const boxes=['gzStage','gzBreakdown','gzMetrics','gzTransport'].map(id=>document.getElementById(id).getBoundingClientRect());
   return boxes.some((r,i)=>r.width<=0||r.height<=0||r.right>innerWidth+1||r.bottom>innerHeight+1||
    boxes.slice(i+1).some(b=>Math.min(r.right,b.right)>Math.max(r.left,b.left)+1&&Math.min(r.bottom,b.bottom)>Math.max(r.top,b.top)+1));
  });
  assert.ok(!overlaps,'Overlapping or clipped gaze data at '+width+'×'+height);
  const clipped=await el('#gzBreakdown').evaluate(panel=>{
   const table=!panel.querySelector('#gzInspect').hidden?'#gzInspect':panel.querySelector('#gzTotals').hidden?'#gzLog':'#gzTotals';
   const body=panel.querySelector(table);
   return body.scrollWidth>body.clientWidth+1||body.getBoundingClientRect().bottom>panel.getBoundingClientRect().bottom+1||
    [...body.querySelectorAll('th,td')].some(cell=>cell.scrollWidth>cell.clientWidth+1);
  });
  assert.ok(!clipped,'Table does not fit at '+width+'×'+height);
  assert.ok(await el('#experiments').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'Modal has horizontal overflow');
 }
 // Sample the two WebGL viewports directly. Moving an HTML gaze marker
 // or changing a readout alone cannot pass the independent camera tests.
 async function frames(){
  const images=await page.evaluate(ids=>{
   const source=document.querySelector('#gzStage #webgl'),base=source.getBoundingClientRect();
   const sx=source.width/base.width,sy=source.height/base.height;
   const c=document.createElement('canvas');c.width=96;c.height=64;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   return ids.map(id=>{
    const r=document.getElementById(id).getBoundingClientRect();
    ctx.clearRect(0,0,c.width,c.height);
    ctx.drawImage(source,(r.x-base.x)*sx,(r.y-base.y)*sy,r.width*sx,r.height*sy,0,0,c.width,c.height);
    return btoa(String.fromCharCode(...ctx.getImageData(0,0,c.width,c.height).data));
   });
  },panes);
  return images.map((v,i)=>{
   const bytes=Buffer.from(v,'base64');
   assert.ok(new Set(bytes).size>40,'Blank viewport '+panes[i]);
   return bytes;
  });
 }
 async function drag(index){
  const r=await el('#'+panes[index]).boundingBox(),x=r.x+r.width*.43,y=r.y+r.height*.54;
  const dx=Math.min(r.width*.19,r.height*.14);
  if(touch){
   for(let i=0;i<=5;i++)await touch.send('Input.dispatchTouchEvent',{
    type:i?'touchMove':'touchStart',touchPoints:[{x:x+dx*i/5,y,id:1}]
   });
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else{
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x+dx,y,{steps:5});await page.mouse.up();
  }
  await paint();
 }
 try{
  const link=phone?'?experiment=visibility&study=gaze&time=5.45':'?view=torso&time=12.34';
  await page.goto(new URL(link,root).href,{timeout:90000});
  await el('body[data-ready=yes]').waitFor({state:'attached',timeout:90000});
  if(!phone){
   await activate('#toolsButton');await activate('#experimental');await activate('[data-expage=visibility]');
   assert.ok(await el('#exScrub').isVisible());
   await el('#exScrub').fill('32.52');await paint();
   await activate('#exGazeMode');
  }
  await el('#gzStage[data-time] #webgl').waitFor();await paint();
  assert.equal(await el('#experiments').getAttribute('data-page'),'visibility');
  assert.ok(await el('#exScrub').isHidden());
  assert.deepEqual(await el('#gzScrub').evaluate(e=>[+e.min,+e.max,+e.step]),[0,38,.01]);
  if(phone)assert.equal(await clock(),5.45,'Deep link did not preserve the glance time');
  const areasOn=async()=>{
   assert.ok(await el('#gzTotals').isVisible());
   assert.equal(await el('#gzMap').getAttribute('aria-pressed'),'true');
   assert.equal(await el('#gzMap span').textContent(),'Areas on');
   for(const id of ['#gzVisit','#gzFix'])assert.match(await el(id).innerText(),/^\d+\.\d{2} s$/);
  };
  await areasOn();
  assert.equal(await el('#gzGaze').innerText(),phone?'Rearview mirror':'Road ahead');
  if(!phone)assert.deepEqual(await totals(),zero);
  await layout();await shot('entry');
  await seek(3.9);
  const road=await frames();await shot('road');
  await seek(3.91);const adjacent=await frames();
  await seek(3.9);const replay=await frames();
  for(const i of [0,1]){
   assert.ok(delta(road[i],adjacent[i])<6,panes[i]+' jumped between adjacent road frames');
   assert.ok(delta(road[i],replay[i])<.3,panes[i]+' failed to restore the previous frame');
  }
  const marks=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#gzStage .enOverlay'),c=>{
   const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   return bytes.some((v,i)=>i%4===3&&v>0);
  }));
  assert.deepEqual(await marks(),[true,true]);
  await activate('#gzOptions');
  await el('#gzStrength').fill('0');await paint();
  assert.deepEqual(await marks(),[false,false]);
  await el('#gzStrength').fill('50');await paint();
  await activate('#gzOptions');
  assert.equal(await clock(),3.9);
  assert.deepEqual(await marks(),[true,true]);
  await seek(17.55);
  assert.equal(await el('#gzGaze').innerText(),'Dashboard');
  const fixation=await el('#gzFix').innerText();
  await activate('#gzMap');
  assert.equal(await el('#gzVisit').innerText(),'Free gaze');
  assert.ok(await el('#gzTotals').isHidden());
  assert.equal(await el('#gzFix').innerText(),fixation);
  assert.match(await el('#gzGaze').innerText(),/down/);
  await activate('#gzMap');
  assert.equal(await clock(),17.55);
  assert.deepEqual((await totals())[4],['Dashboard',1,1,'0.66 s']);
  await seek(4.21);
  assert.equal(await el('#gzFix').innerText(),'—');
  assert.equal(await el('#gzTotals [aria-current]').count(),0);
  await shot('transition');
  await seek(5.45);
  const mirror=await frames();
  assert.ok(delta(road[0],mirror[0])>.5,'Driver’s view failed to follow the scripted mirror check');
  // The observer stays fixed, and most of its pixels are stationary cabin.
  // Compare just the head in the two known starting camera projections.
  const head=bytes=>bytes.filter((_,i)=>{
   const x=(i>>2)%96,y=Math.floor(i/(96*4));
   return x>=23&&x<=40&&(phone?y>=25&&y<=31:y>=10&&y<=27);
  });
  const change=delta(head(road[1]),head(mirror[1]));
  console.log('Observer head change',change.toFixed(2));
  assert.ok(change>3,'Observer head failed to follow the scripted mirror check');
  const mirrorTotals=await totals();
  assert.deepEqual(mirrorTotals[1],['Rearview mirror',1,1,'0.97 s']);
  assert.deepEqual(mirrorTotals[0],['Road ahead',2,4,'3.55 s']);
  assert.deepEqual(mirrorTotals.slice(2),zero.slice(2));
  assert.equal(await el('#gzTotals [aria-current=true] th').innerText(),'Rearview mirror');
  await areasOn();
  await shot('rearview');
  await activate('#gzByVisit');await layout();
  const first=[1,'0.00 s','2.15 s',3,'1.87 s',false];
  const initialVisits=[[3,'4.48 s','0.97 s',1,'0.97 s',true],[2,'2.31 s','1.68 s',1,'1.68 s',false],first];
  assert.deepEqual(await history(),initialVisits);
  await shot('visits');
  await openVisit(1);await selected(1,.53);await layout();
  assert.deepEqual(await details(),[
   [1,'0.00 s','1.07 s','0.30° left','0.06° up'],
   [2,'1.21 s','0.67 s','5.57° left','1.25° down'],
   [3,'2.02 s','0.13 s','0.34° right','0.04° down']
  ]);
  const firstPoint=await el('.gzFixTag').first().boundingBox();
  await selectFix(2);await selected(2,1.54);
  assert.ok((await el('.gzFixTag').first().boundingBox()).x<firstPoint.x);
  assert.equal(await el('#gzFix').innerText(),'0.67 s');
  assert.equal(await el('#gzFixNote').innerText(),'2 of 3 in visit');
  assert.equal(await el('#gzVisit').innerText(),'2.15 s');
  await shot('fixation');
  await activate('#gzOptions');await el('#gzStrength').fill('0');await activate('#gzOptions');
  assert.equal(await el('.gzFixTag:visible').count(),0);
  await activate('#gzShowMarkers');await selected(2,1.54);
  await selectFix(3);await selected(3,2.08);
  await activate('#gzBack');assert.equal(await clock(),5.45);
  assert.deepEqual(await history(),initialVisits);
  await activate('#gzHistory [data-visit="3"] td:last-child');
  await selected(5,4.96);
  assert.equal((await details())[0][2],'0.97 s');
  assert.match(await el('#gzLength').innerText(),/so far/);
  await page.keyboard.press('Escape');await paint();
  assert.deepEqual(await history(),initialVisits);
  await filter('Instruments');
  assert.ok(await el('#gzEmpty').isVisible());
  assert.equal(await el('#gzCount').textContent(),'0 / 3');
  await seek(17.55);assert.deepEqual(await history(),[[12,'16.89 s','0.66 s',1,'0.66 s',true]]);
  await openVisit(12);await selected(14,17.22);
  await activate('#gzBack');assert.equal(await el('#gzAreaFilter').inputValue(),'Instruments');
  await filter('Road ahead');assert.equal((await history()).length,8);
  await seek(1.21);assert.deepEqual(await history(),[[1,'0.00 s','1.21 s',2,'1.07 s',true]]);
  assert.equal(await el('#gzVisitNote').textContent(),'2 fixations');
  await openVisit(1);assert.equal((await details()).length,2);
  await selectFix(2);await selected(2,1.21);
  assert.equal(await el('#gzFix').innerText(),'0.00 s');
  await activate('#gzBack');
  await seek(2.15);assert.deepEqual(await history(),[first]);
  await filter('');await seek(5.45);assert.deepEqual(await history(),initialVisits);
  await activate('#gzByArea');assert.deepEqual(await totals(),mirrorTotals);
  if(!phone){
   const request=page.waitForEvent('download');await activate('#exExport');
   const [header,...rows]=readFileSync(await (await request).path(),'utf8').trim().split(/\r?\n/);
   const field=(i,key)=>rows[i].split(',')[header.split(',').indexOf(key)];
   assert.equal(rows.length,3800);
   assert.equal(field(545,'source'),'simulation');
   assert.match(field(545,'area'),/rearview/i);
   assert.ok(field(545,'fixation_id')&&field(545,'visit_id'));
   assert.ok(field(222,'blink_id'));
   assert.ok(field(2684,'closure_id')&&!field(2684,'visit_id')&&!field(2684,'fixation_id'));
  }
  await seek(2.22);await shot('blink');
  assert.deepEqual(await marks(),[false,false]);
  await seek(17.55);await shot('instruments');
  await seek(26.84);await shot('closed');
  assert.deepEqual(await marks(),[false,false]);
  assert.match(await el('#experiments').innerText(),/closed|closure|unavailable/i);
  await seek(38);
  assert.deepEqual(await totals(),[['Road ahead',16,18,'26.94 s'],['Rearview mirror',1,1,'1.22 s'],
   ['Left mirror',1,1,'0.90 s'],['Right mirror',1,1,'1.01 s'],['Dashboard',1,1,'0.91 s']]);
  await shot('totals');
  await activate('#gzByVisit');
  assert.equal((await history()).length,20);
  assert.deepEqual((await history())[0],[20,'36.90 s','1.10 s',1,'1.10 s',false]);
  await activate('#gzEarlier');
  assert.ok(await el('#gzLog').evaluate(e=>e.scrollTop>0));
  await el('#gzHistory [data-visit="1"]').scrollIntoViewIfNeeded();
  await el('#gzEarlier.gzLatest').waitFor();
  const savedScroll=await el('#gzLog').evaluate(e=>e.scrollTop);
  await openVisit(1);await selected(1,.53);await activate('#gzBack');
  assert.equal(await el('#gzLog').evaluate(e=>e.scrollTop),savedScroll);
  await activate('#gzEarlier');assert.equal(await el('#gzLog').evaluate(e=>e.scrollTop),0);
  await seek(5.45);assert.deepEqual(await history(),initialVisits);
  await activate('#gzByArea');
  await seek(5.45);assert.deepEqual(await totals(),mirrorTotals);
  await seek(0);assert.deepEqual(await totals(),zero);
  if(phone){
   await activate('#gzPlay');await advancing(0);
   await page.setViewportSize({width:844,height:390});await paint();await layout();
   await advancing(await clock());await activate('#gzPlay');
   await seek(0);await shot('landscape');
  }
  for(const i of [0,1]){
   const before=await frames();await drag(i);const after=await frames();
   assert.ok(delta(before[i],after[i])>1,'Drag failed on '+panes[i]);
   assert.ok(delta(before[1-i],after[1-i])<.3,'Drag also moved '+panes[1-i]);
   assert.equal(await clock(),0,'Drag changed paused time');
  }
  await activate('#gzPlay');await advancing(0);
  assert.notDeepEqual(await totals(),zero);
  await activate('#gzByVisit');await advancing(await clock());
  assert.ok(await el('#gzLog').isVisible());
  await openVisit(1);
  const paused=await clock();await paint();assert.equal(await clock(),paused);
  await activate('#gzBack');await advancing(await clock());
  const playingTime=await clock();await filter('Road ahead');await advancing(playingTime);
  assert.match(await el('#gzCount').textContent(),/^\d+ \/ \d+$/);
  await filter('');
  await activate('#gzByArea');await advancing(await clock());
  await activate('#gzExpand');
  const enlarged=await clock();await advancing(enlarged);
  await activate('#gzExpand');
  for(const i of [0,1]){
   await drag(i);await advancing(await clock());
  }
  await shot('playing');await activate('#gzPlay');
  const stopped=await clock();await paint();assert.equal(await clock(),stopped);
  await activate('#gzMap');
  await activate('#exReset');
  assert.equal(await clock(),0);
  assert.deepEqual(await totals(),zero);
  await areasOn();
  assert.equal(await el('#gzRate').textContent(),'1×');
  if(phone){
   await seek(18.9);
   const saved=await totals();
   for(const [width,height] of [[320,568],[375,667],[568,320],[720,560],[1024,600],[844,390]]){
    await page.setViewportSize({width,height});await paint();await layout();
    assert.deepEqual(await totals(),saved,'Layout changed area totals');
    await activate('#gzByVisit');await layout();assert.equal((await history()).length,13);
    await openVisit(12);await selected(14,17.34);await layout();
    await activate('#gzBack');assert.equal(await clock(),18.9);
    await activate('#gzByArea');
   }
  }
  await activate('#gzMap');
  await activate('#exSightMode');
  await el('#exStage #webgl').waitFor();
  assert.match(await el('#exBlockers').textContent(),/clear/);
  if(!phone)assert.equal(await el('#exScrub').inputValue(),'32.52','Gaze altered the sightline clock');
  await activate('#exGazeMode');await areasOn();await activate('#exClose');
  await el('main #webgl').waitFor();assert.ok(await el('#experiments').isHidden());
  if(!phone){
   assert.equal(await el('#time').inputValue(),'12.34');
   assert.equal(await el('body').getAttribute('data-view'),'torso');
  }
  assert.deepEqual(errors,[]);
  console.log(phone?'Phone':'Desktop','Gaze views, fixation inspection, seeking, independent camera drags, playback and return passed');
 }catch(error){
  console.error(errors);await shot('failure').catch(()=>{});throw error;
 }finally{await page.close()}
}
async function directLink(){
 const page=await browser.newPage({viewport:{width:980,height:850}});
 try{
  const link='?experiment=visibility&study=gaze&time=5.45&visit=1&fixation=2';
  await page.goto(new URL(link,root).href,{timeout:90000});
  await page.locator('#gzStage[data-time="1.54"] .gzFixTag:visible').first().waitFor({timeout:60000});
  assert.equal(await page.locator('#gzFix').innerText(),'0.67 s');
  await page.locator('#gzBack').click();
  await page.locator('#gzStage[data-time="5.45"]').waitFor();
  assert.equal(await page.locator('#gzHistory tbody tr:visible').count(),3);
  console.log('Direct fixation link and return to history passed');
 }finally{await page.close()}
}
try{await check(false);await check(true);await directLink()}finally{await browser.close()}
