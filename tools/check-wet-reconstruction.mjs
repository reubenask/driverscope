import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import {studioBrowser} from './studio.mjs';
import {prepareSource,snapshot} from '../wet-time.js';
import {reconstruct} from '../wet-reconstruction.js';
import {annotate} from '../wet-review.js';

const axes=['x','y','z'];
function make(label,frame,config) {
  const keys=Object.keys(config);
  const rows=Array.from({length:120},(_,i)=>[i/30,...Object.values(config).map(([,value])=>typeof value==='function'?value(i):value)]);
  return {id:label,label,filename:label+'.csv',sheet:'Generated',headers:['time',...keys],provenance:'SIMULATED',rows,
    timeIndex:0,timeUnit:'s',rateHz:30,channels:keys.map((key,i)=>({key,column:i+1,unit:config[key][0]})),
    anchors:[{local:0,study:0}],spatial:{calibrated:true,frame,axes:'xyz',width:960,height:540}};
}
const pose={};
function vector(key,values,unit='cm'){axes.forEach((s,i)=>pose[key+'_'+s]=[unit,values[i]]);}
vector('head',[0,86,0]);vector('neck',[0,72,0]);vector('chest',[0,50,0]);vector('pelvis',[0,8,2]);
for(const [side,s] of [['left',-1],['right',1]]) {
  vector(side+'_shoulder',[s*20,65,0]);vector(side+'_elbow',[s*25,36,-9]);
  vector(side+'_wrist',[s*17,i=>42+s*6*Math.sin(i/15),-35]);vector(side+'_hand',[s*16,i=>46+s*6*Math.sin(i/15),-41]);
  vector(side+'_hip',[s*13,8,0]);vector(side+'_knee',[s*13,11,-42]);vector(side+'_ankle',[s*14,-21,-58]);
  vector(side+'_heel',[s*14,-27,-60]);vector(side+'_toe',[s*14,-20,-78]);
}
for(const [k,v] of Object.entries({x:0,y:0,z:0,w:1}))pose['head_q'+k]=['unitless',v];
vector('gaze_origin',[0,86,-6]);vector('gaze_dir',[.1,0,-1],'unitless');
Object.assign(pose,{speed:['m/s',10],wheel_angle:['deg',i=>i*2],applied_steer:['deg',-30],applied_brake:['%',2],applied_throttle:['%',12]});
const rig=make('Body rig','vehicle',pose);
rig.rows[60][rig.headers.indexOf('left_wrist_x')]=null;
rig.rows[60][rig.headers.indexOf('head_qw')]=2;
rig.rows.splice(90,5);
const image=make('Eye samples','image',{gaze_x:['px',480],gaze_y:['px',270],aoi:['label','Instruments'],
  aoi_x_min:['normalized',.25],aoi_y_min:['normalized',.3],aoi_x_max:['normalized',.8],aoi_y_max:['normalized',.7]});
const world=make('World','world',{vehicle_x:['m',i=>i*.15],vehicle_y:['m',i=>Math.sin(i/23)],vehicle_z:['m',1]});
world.spatial.axes='carla';
const prepared=[rig,image,world].map(prepareSource);
const at=(p,t)=>reconstruct(p,snapshot(p,t));
const first=at(prepared[0],1),missing=at(prepared[0],2),gap=at(prepared[0],3);
assert.equal(first.bodyCount,22);
assert.ok(Math.abs(first.points.head.y-.86)<1e-10);
assert.equal(first.controls.wheel_angle,60);
assert.equal(first.controls.applied_steer,-30);
assert.equal(first.controls.speed,36);
assert.equal(first.ray.dir.length(),1);
assert.deepEqual(first.orientations.head[0].toArray(),[1,0,0]);
assert.equal(missing.bodyCount,21);
assert.ok(!missing.points.left_wrist&&!missing.orientations.head);
assert.equal(missing.bones.length,first.bones.length-2);
assert.equal(gap.bodyCount,0);
assert.equal(gap.controls.wheel_angle,null);
assert.equal(gap.ray,null);
assert.deepEqual(at(prepared[1],1).gaze,[.5,.5]);
assert.deepEqual(at(prepared[1],1).box,[.25,.3,.8,.7]);
assert.deepEqual(at(prepared[2],1).points.vehicle.toArray(),[Math.sin(30/23),1,-4.5]);
assert.equal(at(prepareSource({...rig,anchors:[]}),1).bodyCount,0);
assert.equal(at(prepareSource({...rig,spatial:{...rig.spatial,calibrated:false}}),1).bodyCount,0);
assert.equal(at(prepareSource({...image,spatial:{...image.spatial,width:null}}),1).gaze,null);
const study={annotations:[],audit:[],sources:[rig,image,world]};
annotate(study,{label:'Event',type:'state',start:2,end:3},0,4,false,prepared);
const evidence=study.annotations[0].evidence;
assert.equal(evidence.start[0].rowIndex,60);
assert.equal(evidence.end[0].rowIndex,null);
assert.ok(!evidence.start[0].valid.includes('left_wrist_x'));
assert.equal(evidence.start[1].filename,image.filename);
console.log('PASS xyz, CARLA, calibrated image XY and AOI bounds, independent steer vs wheel, missing joint, quaternion rejection, unknown clocks, raw row / annotation trace');
const dir=mkdtempSync(join(tmpdir(),'driverscope-spatial-'));
const css=['workbench.css','wet-reconstruction-lab.css','wet-review-lab.css'].map(name=>readFileSync(name,'utf8')).join('\n');
const code=await build({stdin:{contents:`
import {prepareSource} from './wet-time.js';
import {mountReview} from './wet-review.js';
const study=window.study;
const ctx={study,prepared:study.sources.map(prepareSource),time:1,start:0,end:4,videos:new Map(),escape:x=>x,save(){}};
window.closeReview=mountReview(document.getElementById('host'),ctx);
`,resolveDir:process.cwd()},bundle:true,format:'iife',write:false});
const browser=await studioBrowser();
try {
  const page=await browser.newPage({viewport:{width:1080,height:940}});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.setContent('<style>'+css+'body{padding:10px}#host{max-width:1000px;margin:auto}</style><div id="host"></div>');
  await page.evaluate(study=>window.study=study,study);
  await page.addScriptTag({content:code.outputFiles[0].text});
  page.setDefaultTimeout(5000);
  const el=sel=>page.locator(sel);
  const at=t=>el('[data-seek]').evaluate((node,t)=>{node.value=t;node.dispatchEvent(new Event('input'))},t);
  const body=el('.wrc-stage canvas');
  const bytes=()=>body.evaluate(node=>node.toDataURL());
  assert.deepEqual(errors,[]);
  const before=await bytes();
  await page.screenshot({path:join(dir,'body.png')});
  const rect=await body.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  await page.mouse.move(rect.x+rect.width*.8,rect.y+rect.height*.3,{steps:5});
  await page.mouse.up();
  assert.notEqual(await bytes(),before);
  await el('.wrc-orbit button').last().click();
  assert.equal(await bytes(),before);
  await at(2);
  assert.match(await el('.wrc-status').textContent(),/21 mapped/);
  assert.equal(await el('.wrc-wheel svg').evaluate(svg=>svg.style.transform),'rotate(120deg)');
  await at(3);
  assert.match(await el('.wrc-status').textContent(),/No sample/);
  assert.equal(await el('.wrc-wheel svg').isVisible(),false);
  await at(1);
  await el('.wrc-tools select').selectOption('1');
  assert.equal(await body.isVisible(),false);
  assert.equal(await el('.wrc-image canvas').isVisible(),true);
  assert.equal(await el('.wrc-aoi').textContent(),'Logged area · Instruments');
  await el('.wrc-tools select').selectOption('2');
  assert.equal(await el('.wrc-path').isVisible(),true);
  await el('.wrc-tools select').selectOption('0');
  await el('.wrc-report summary').click();
  for(const width of [844,390,320]) {
    await page.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+width);
    await page.screenshot({path:join(dir,width+'.png')});
  }
  await page.evaluate(()=>closeReview());
  assert.deepEqual(errors,[]);
  console.log('PASS interactive orbit / fit, no stale pose or wheel in gap, per-source image and world path selection, responsive checks · '+dir);
} finally {await browser.close();}
