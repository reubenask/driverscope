import {Group} from 'three';
import {createOrbitSky} from './orbit-sky.js';
import {createOrbitRoad} from './orbit-road.js';
import {cabinPreview} from './environment-light.js';
import {distanceAt} from './environment-clock.js';
import {preset,FPS} from './environment-study.js';
import {sightlines,eyeCSV} from './driver-visibility.js';

const $=id=>document.getElementById(id);
export function createEyeStudy(stage){
 const light=cabinPreview(stage),road=createOrbitRoad(),sky=createOrbitSky(),group=new Group();
 group.add(sky.group,road.group);
 let settings,frame;
 function render(pose,state,test,slot){
  if(settings?.period!==test.light)settings=preset(test.light);
  const distance=distanceAt(state.t*FPS);
  sky.update(settings,state.t,0);
  road.update(settings,state.t,distance,stage.camera,state.speed,0);
  light.draw(settings,()=>stage.render(pose,null,null,{group,settings,distance,
   wheelTest:true,eyeHeight:test.height*.001}));
  if(frame?.state===state)return;
  const rows=sightlines(stage,pose,test);
  frame={state,setup:slot?'B':'A',rows,test:{...test}};
  $('exExport').disabled=!rows;
  for(const eye of ['Left','Right']){
   const rays=rows?.filter(r=>r.eye===eye);
   $('ex'+eye+'Clear').textContent=rays?(rays.filter(r=>!r.blocker).length+' / '+rays.length):'Unknown';
   const marks=$('ex'+eye+'Paths');
   if(!marks.children.length)for(let i=0;i<12;i++)marks.append(document.createElement('i'));
   [...marks.children].forEach((el,i)=>{
    const ray=rays?.[i];
    el.dataset.hit=ray?ray.blocker||'clear':'unknown';
    el.title=ray?eye+' eye · '+ray.guide+' guide · '+(ray.blocker||'Clear'):'Unknown';
   });
  }
  $('exGazeAngle').textContent=rows?(Math.min(...rows.map(r=>r.offset)).toFixed(1)+'°'):'Unknown';
  $('exBlockers').textContent=rows?[
    rows.filter(r=>!r.blocker).length+' clear',
    rows.filter(r=>r.blocker==='Wheel').length+' blocked by wheel',
    rows.filter(r=>r.blocker==='Hand / arm').length+' hand or arm',
    'Eyes '+state.eyeState.toLowerCase()
   ].join(' · '):'Sightlines unavailable';
 }
 return {render,export:()=>frame?.rows&&eyeCSV(frame)};
}
