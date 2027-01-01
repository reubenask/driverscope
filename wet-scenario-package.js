// A portable JSON envelope keeps the validated input and clock separate from
// any optional, intentionally lossy XML projection. No observer-to-AR alignment.
import {carlaSource} from './wet-carla-contract.js';
import {readRecipe,recipeID,setupFrom} from './ar-recipe.js';
import {driveOf,durationOf,switches} from './ar-drive.js';
import {lane} from './ar-encounters.js';

const schema='driverscope.scenario/1';
function ensure(ok,msg){if(!ok)throw Error(msg)}
function same(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
const losses=[
 'Only a timed ego position catalog. No vehicle, controls, other actors, weather, detection, authority or display cues.',
 'Consumers may interpolate within each segment or apply their own orientation. Keep the JSON for the source evidence.'
];
function observer(log){
 carlaSource(log,'observer.json','observer');
 const frames=log.frames.slice().sort((a,b)=>a.frame-b.frame);
 const invalidClock=frames.some((f,i)=>i>0&&f.elapsed_seconds<=frames[i-1].elapsed_seconds);
 const basis='Metres in a local right-handed frame. X = CARLA X, Y = −CARLA Y, Z = CARLA Z.';
 const warnings=[...losses,'Frame IDs, original delivery order, arrival times and clock anchors remain in JSON. No map inferred from traffic.'];
 const segments=[];
 let part=[];
 const finish=()=>{if(part.length>1)segments.push(part);part=[]};
 if(invalidClock)warnings.push('Capture time repeats or goes backwards in frame order. Trajectory unavailable.');
 else if(log.rate_hz===null)warnings.push('Unknown nominal rate. Cannot check gaps for XML.');
 else{
  for(const f of frames){
   const previous=part.at(-1);
   if(previous&&(f.frame!==previous.frame+1||f.elapsed_seconds-previous.t>1.5/log.rate_hz))finish();
   if(![f.vehicle_x,f.vehicle_y,f.vehicle_z].every(Number.isFinite)){finish();continue}
   part.push({frame:f.frame,t:f.elapsed_seconds,x:f.vehicle_x,y:-f.vehicle_y,z:f.vehicle_z});
  }
  finish();
  warnings.push('Split at frame gaps, intervals above 1.5 sample periods and missing XYZ. Omit isolated points.');
 }
 return {kind:'observer',source:log.provenance,clock:'elapsed_seconds',id:null,segments,road:null,basis,warnings,total:frames.length};
}
function illustration(recipe){
 const r=readRecipe(recipe);
 ensure(same(recipe,r),'Use an unmodified AR Save setup file. Extra, missing or normalized fields cannot be exchanged.');
 const setup=setupFrom(r),script=driveOf(setup),duration=durationOf(setup);
 const scene=r.scene,id=scene?.caseId;
 // Restrict to known straight layouts. Never flatten an unsupported bend or
 // replace a grade-separated junction with a straight road.
 const supported=!script.journey&&scene?.route==='alpine'&&(!scene.sequence&&!scene.event)&&
   (scene.works||['01','13','16','17','18','doors','backlog','mist','hiddenqueue','leftwalk','unlit'].includes(id));
 const segments=[],warnings=[...losses];
 let road=null;
 const basis='Local metres. X follows the road from the starting station, Y is negative right offset, Z = 0.';
 if(supported){
  const points=[],origin=script.distanceAt(0);
  for(let i=0;i<=duration*10;i++){
   const t=i/10,pos=script.pose?.(t);
   const x=script.distanceAt(t)-origin,y=-(pos?.x??lane);
   ensure(Number.isFinite(x)&&Number.isFinite(y),'Unsupported trajectory.');
   points.push({x,y,z:0,t});
  }
  if(points.every(p=>p.x>=0&&p.x<=points.at(-1).x)&&points.at(-1).x>0){
   segments.push(points);road={origin_m:origin,length_m:points.at(-1).x,lanes_per_side:3,lane_width_m:3.6,median_half_width_m:.35};
   warnings.push('Straight six-lane approximation only. No shoulders, surface, signs, roadworks or georeference. Scripted 10 Hz sampling.');
  }
 }
 if(!road)warnings.push('Layout outside the supported straight-road subset. Keep this setup in JSON.');
 const events=script.journey?script.intervals.map(({id,leg,scenario,from_s,to_s,road,car,driver})=>
  ({key:id,leg,scenario,from_s,through_s:to_s,switches:{road,car,driver}})):
  Object.entries(script.items).filter(([,o])=>o.from<=o.to&&o.to>=0&&o.from<=duration)
  .map(([key,o])=>({key,from_s:Math.max(0,o.from),through_s:Math.min(duration,o.to),switches:switches(key,setup)}));
 return {kind:'recipe',source:'SIMULATED',clock:'clip_seconds',id:recipeID(r),segments,road,basis,warnings,total:road?duration*10+1:0,
  script:{duration_s:duration,clip_offset_s:script.offset??0,events,...(script.journey?{
   ...(script.sameRoad?{spacing:'events',event_gaps_m:scene.journey.gaps}:{}),
   ...(script.weatherByEvent?{weather_by_event:true}:{}),
   legs:script.legs.map(({index,id,start,end,metres,length,trigger,station})=>({leg:index+1,scenario:id,start_s:start,end_s:end,start_m:metres,length_m:length,
    ...(script.weatherByEvent?{event_weather:script.legs[index].recipe.scene.weather}:{}),
    ...(script.sameRoad?{event_trigger_s:trigger,event_station_m:station,event_reference_m:script.roadEvents[index].station}:{})})),
   gaps:script.gaps.map(({index,start,end,metres,length})=>({after_leg:index+1,start_s:start,end_s:end,start_m:metres,length_m:length}))
  }:{})}};
}

// Regenerate the mapping when opening a package. Unknown extensions and
// inconsistent derived metadata cannot silently change its interpretation.
export function exchange(input,created=new Date().toISOString()){
 const saved=input?.schema===schema;
 const raw=structuredClone(saved?input.payload:input);
 if(saved)created=input.created;
 ensure(typeof created==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(created)&&
  Number.isFinite(Date.parse(created))&&new Date(created).toISOString()===created,'Invalid exchange timestamp.');
 ensure(raw&&typeof raw==='object'&&!Array.isArray(raw),'Choose an AR setup, observer log or exchange package.');
 ensure(!raw.schema||raw.schema==='driverscope.carla/1','Unsupported schema. Use a setup or a single CARLA observer log.');
 const {kind,source,clock,id,segments,road,basis,warnings,total,script}=raw.schema?observer(raw):illustration(raw);
 const ranges=segments.map(points=>({
  from_s:points[0].t,through_s:points.at(-1).t,count:points.length,
  ...(kind==='observer'?{first_frame:points[0].frame,last_frame:points.at(-1).frame}:{})
 }));
 const mapping={basis,total_samples:total,exported_samples:segments.reduce((n,p)=>n+p.length,0),
  xosc:segments.length?'1.3 trajectory catalog':null,xodr:road?'1.8 straight road':null,road,ranges,warnings};
 const pack={schema,created,kind,source,clock,setup_id:id,...(script?{script}:{}),mapping,payload:raw};
 if(saved)ensure(same(input,pack),'Package fields disagree with the validated source. Rebuild from the original JSON.');
 return {pack,segments};
}
const xml='<?xml version="1.0" encoding="UTF-8"?>\n';
export function trajectoryXML(input){
 const {pack,segments}=exchange(input);
 ensure(segments.length,'No supported trajectory in this source.');
 const catalog=segments.map((points,i)=>{
  const vertices=points.map(p=>`     <Vertex time="${p.t}"><Position><WorldPosition x="${p.x}" y="${p.y}" z="${p.z}"/></Position></Vertex>`).join('\n');
  return `  <Trajectory name="Ego_${i+1}" closed="false"><Shape><Polyline>\n${vertices}\n  </Polyline></Shape></Trajectory>`;
 });
 return xml+`<OpenSCENARIO>
 <FileHeader revMajor="1" revMinor="3" date="${pack.created}" description="DriverScope ${pack.source} ego samples only" author="DriverScope"/>
 <Catalog name="DriverScopeTrajectories">
${catalog.join('\n')}
 </Catalog>
</OpenSCENARIO>\n`;
}
export function roadXML(input){
 const {pack}=exchange(input);
 const road=pack.mapping.road;
 ensure(road,'No supported road layout in this source.');
 function group(sign){
  return [1,2,3,4].map(id=>`    <lane id="${sign*id}" type="${id===1?'border':'driving'}" level="false"><width sOffset="0" a="${id===1?road.median_half_width_m:road.lane_width_m}" b="0" c="0" d="0"/></lane>`).join('\n');
 }
 return xml+`<OpenDRIVE>
 <header revMajor="1" revMinor="8" name="DriverScope straight road approximation" version="1.00" date="${pack.created}"/>
 <road name="Illustration" length="${road.length_m}" id="1" junction="-1" rule="RHT">
  <planView><geometry s="0" x="0" y="0" hdg="0" length="${road.length_m}"><line/></geometry></planView>
  <lanes><laneSection s="0">
   <left>
${group(1)}
   </left>
   <center><lane id="0" type="none" level="false"/></center>
   <right>
${group(-1)}
   </right>
  </laneSection></lanes>
 </road>
</OpenDRIVE>\n`;
}
