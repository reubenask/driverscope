import assert from 'node:assert/strict';
import {exchange,trajectoryXML,roadXML} from '../wet-scenario-package.js';
import {carlaFixture,carlaSource} from '../wet-carla.js';
import {driveOf,fresh} from '../ar-drive.js';
import {makeRecipe,setupFrom,recipeID} from '../ar-recipe.js';
import {caseInfo,trafficIds} from '../ar-traffic.js';
import {catalogue} from '../ar-catalogue.js';
import {conceptKey,defaultConcept} from '../ar-concepts.js';
import {prepareSource,snapshot} from '../wet-time.js';

const stamp='2026-01-01T12:00:00.000Z';
const copy=p=>JSON.parse(JSON.stringify(p));
const log=carlaFixture(),original=copy(log);
const input=exchange(log,stamp),{pack,segments}=input;
assert.deepEqual(log,original);assert.deepEqual(pack.payload,original);
assert.deepEqual(exchange(copy(pack)),input);
assert.deepEqual(pack.mapping.ranges.map(r=>[r.first_frame,r.last_frame,r.count]),[[90,120,31],[122,149,28]]);
assert.deepEqual(segments[0].slice(-2).map(p=>[p.frame,p.t]),[[119,5.95],[120,6]]);
assert.equal(segments[0][0].y,7);
assert.equal(pack.mapping.exported_samples,59);
assert.equal(pack.payload.frames[29].frame,120);assert.equal(pack.payload.frames[30].frame,119);
assert.equal(snapshot(prepareSource(carlaSource(pack.payload)),1.75).values.applied_steer,null);
assert.equal(snapshot(prepareSource(carlaSource(pack.payload)),1.55).rowIndex,null);
const xml=trajectoryXML(pack);
assert.equal(xml,trajectoryXML(copy(pack)));
assert.equal(xml.match(/<Trajectory /g).length,2);
assert.equal(xml.match(/<Vertex /g).length,59);
assert.ok(!xml.includes('time="6.05"'));
assert.throws(()=>roadXML(pack));
const unknown={...log,rate_hz:null,anchors:[]};
assert.equal(exchange(unknown).pack.mapping.xosc,null);
assert.throws(()=>trajectoryXML(unknown));
const gap=copy(log);gap.frames[3].vehicle_x=null;
assert.equal(exchange(gap).pack.mapping.exported_samples,58);
assert.equal(exchange(gap).segments.length,3);
const jump=copy(log);jump.frames[2].elapsed_seconds+=.033;
assert.equal(exchange(jump).segments.length,3);
jump.frames[2].elapsed_seconds=jump.frames[1].elapsed_seconds;
assert.equal(exchange(jump).segments.length,0);
for(const change of [p=>p.kind='recipe',p=>p.source='RECORDED',p=>p.mapping.total_samples++,p=>p.payload.frames[0].frame=94,p=>p.created='not-a-date',p=>p.extra=true,p=>p.schema='other']){
 const wrong=copy(pack);change(wrong);assert.throws(()=>exchange(wrong));
}
const demo=makeRecipe(fresh(),[10]);
assert.deepEqual(exchange(demo).pack.payload,demo);
assert.throws(()=>exchange({...demo,raw:'ignored'}));
let roads=0;
const caseIds=catalogue.filter(c=>c.caseId).map(c=>c.caseId);
assert.equal(caseIds.length,trafficIds.length+28);
for(const caseId of caseIds){
 const setup={...fresh(),scene:{route:caseInfo(caseId).route,caseId,seconds:30,works:null,light:'day',weather:'Clear'}};
 const ids=Object.keys(driveOf(setup).items);
 for(const id of ids)setup.items[id]={road:true,car:true,driver:true};
 setup.opt={target:ids[0]};
 if(conceptKey(caseId))defaultConcept(setup,conceptKey(caseId));
 const recipe=makeRecipe(setup,[10]),pkg=exchange(recipe,stamp).pack;
 assert.equal(pkg.setup_id,recipeID(recipe));assert.deepEqual(exchange(copy(pkg)).pack,pkg);
 assert.deepEqual(makeRecipe(setupFrom(pkg.payload),[10]),recipe);
 assert.equal(pkg.source,'SIMULATED');assert.equal(pkg.script.duration_s,30);
 if(!pkg.mapping.road){assert.throws(()=>roadXML(pkg));assert.throws(()=>trajectoryXML(pkg));continue}
 roads++;
 const road=roadXML(pkg),path=trajectoryXML(pkg);
 assert.equal(road.match(/type="driving"/g).length,6);
 assert.equal(path.match(/<Vertex /g).length,301);
 assert.equal(pkg.mapping.road.length_m,driveOf(setup).distanceAt(30)-driveOf(setup).distanceAt(0));
}
assert.ok(roads>0);
console.log('PASS',caseIds.length,'traffic setup round trips,',roads,'straight road XML mappings, clip timing, source order, native timestamps, unknowns, gap splits, deterministic export and rejection.');
