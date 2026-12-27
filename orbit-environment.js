import {Group} from 'three';
import {icon} from './icons.js';
import {cabinPreview} from './environment-light.js';
import {captureFrame,distanceAt,outdoorPreset} from './environment-clock.js';
import {FPS,editAt,eventAt,preset} from './environment-study.js';
import {createOrbitSky} from './orbit-sky.js';
import {createOrbitRoad} from './orbit-road.js';

const periods=['Day','Dawn','Dusk','Night'];
const ranges=[
 ['rain','Rain'],['fog','Fog'],['snow','Snow'],['cloud','Cloud'],
 ['interior','Interior light'],['dash','Dashboard'],['azimuth','Sun bearing',0,360],
 ['altitude','Altitude',-90,90],['glare','Glare'],['wind','Wind']
];
const inputName=k=>'weather'+k[0].toUpperCase()+k.slice(1);
function slider([key,name,min=0,max=100]){
 const id=inputName(key);
 return `<label for="${id}">${name}<input type="range" id="${id}" min="${min}" max="${max}" step="1"><output for="${id}"></output></label>`;
}
function layout(){
 return `<div class="weatherTitle"><h2>Weather &amp; lighting</h2><button id="weatherClose" aria-label="Close weather controls">${icon('close')}</button></div>
 <div class="weatherSwatches">${periods.map(p=>`<button data-weather="${p}"><i></i>${p}</button>`).join('')}</div>
 <div class="weatherModes"><button data-weather="Studio">${icon('reset')} Studio</button><button data-weather="Trace">${icon('time')} Follow trace</button></div>
 <p id="weatherInfo"></p>
 <div class="weatherLevels">${ranges.slice(0,6).map(slider).join('')}</div>
 <details><summary>Sun, wind &amp; lamps</summary>
 ${ranges.slice(6).map(slider).join('')}
 <label>Exterior lamps<input type="checkbox" id="weatherLamps"></label>
 </details>
 <button id="weatherLab">${icon('split')}<span>Open Environment lab</span></button>`;
}

// Main viewer has three choices. Studio leaves the original rig untouched.
// Fixed previews never write to an imported trace without an explicit click.
export function createOrbitEnvironment(stage,data,{clock,invalidate,compare,close}){
 const get=id=>document.getElementById(id);
 const main=get('weatherButton'),menu=get('weatherMenu');
 menu.innerHTML=layout();
 const controls=ranges.map(([key])=>[key,get(inputName(key))]);
 const buttons=[...menu.querySelectorAll('button[data-weather]')];
 const light=cabinPreview(stage);
 let mode='Studio',fixed,sky,road,shown,shownMode,displayedFrame;
 const group=new Group();
 group.name='Outdoor preview';
 const active=()=>eventAt(data.trace,captureFrame(clock())).settings;
 const appearance=()=>mode==='Trace'?active():mode==='Fixed'?fixed:null;
 function sync(settings){
  const period=settings?.period??'Studio',frame=captureFrame(clock());
  if(shown!==settings||mode!==shownMode){
   shown=settings;shownMode=mode;displayedFrame=-1;
   main.dataset.mode=mode;main.dataset.period=period;
   main.querySelector('i').innerHTML=icon(settings?'sky'+period:'weather');
   main.querySelector('span').textContent=mode==='Studio'?'Weather':mode==='Trace'?'Trace · '+period:period;
   main.title='Weather and lighting · '+(mode==='Trace'?'Following trace · ':'')+period;
   main.setAttribute('aria-label',main.title);
   document.body.classList.toggle('outdoor',!!settings);
   const s=settings||preset('Day');
   for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.weather===(mode==='Fixed'?period:mode)));
   for(const [key,input] of controls){
    input.value=s[key];
    input.style.setProperty('--fill',(s[key]-input.min)*100/(input.max-input.min)+'%');
    input.nextElementSibling.textContent=Math.round(s[key])+(['azimuth','altitude'].includes(key)?'°':'%');
   }
   get('weatherLamps').checked=s.lamps;
   get('weatherLab').querySelector('span').textContent=mode==='Fixed'?'Apply to trace & compare':'Open Environment lab';
  }
  if(!menu.hidden&&frame!==displayedFrame){
   get('weatherInfo').textContent=mode==='Studio'?'Original studio lighting. Adjust a slider to preview daylight.':
    mode==='Trace'?`Following trace · ${period} · F${frame}. Adjust a slider to hold these conditions.`:
    `Fixed · ${period}. Apply to trace saves these settings at the current frame.`;
   displayedFrame=frame;
  }
 }
 function select(value){
  if(periods.includes(value)){
   fixed={...(appearance()||preset(value)),...outdoorPreset(value)};mode='Fixed';
  }else if(value==='Trace'||value==='Studio')mode=value;
  else return;
  sync(appearance());invalidate();
 }
 function adjust(key,value){
  fixed={...(appearance()||preset('Day')),[key]:value};mode='Fixed';
  sync(fixed);invalidate();
 }
 for(const b of buttons)b.onclick=()=>select(b.dataset.weather);
 for(const [key,input] of controls)input.oninput=()=>adjust(key,input.valueAsNumber);
 get('weatherLamps').onchange=e=>adjust('lamps',e.target.checked);
 get('weatherClose').onclick=()=>{close();main.focus({preventScroll:true})};
 get('weatherLab').onclick=()=>{
  const frame=captureFrame(clock());
  if(mode==='Fixed'){
   data.trace=editAt(data.trace,frame,fixed);
   select('Trace');
  }
  close();compare(frame);
 };
 function render(pose,box,coverage,time){
  const settings=appearance();
  if(mode==='Trace')data.frame=captureFrame(time);
  sync(settings);
  if(!settings){stage.render(pose,box,coverage);return}
  if(!sky){
   sky=createOrbitSky();road=createOrbitRoad();group.add(sky.group,road.group);
  }
  const distance=distanceAt(time*FPS);
  sky.update(settings,time,distance,stage.camera);
  road.update(settings,time,distance,stage.camera);
  light.draw(settings,()=>stage.render(pose,box,coverage,{group,settings,distance}));
 }
 function initialize(params){
  const requested=params.get('weather')?.toLowerCase();
  const start=[...periods,'Trace'].find(s=>s.toLowerCase()===requested);
  select(start||'Studio');
  if(start&&start!=='Trace'){
   for(const [key,,min=0,max=100] of ranges){
    const n=Number(params.get(key));
    if(params.has(key)&&Number.isFinite(n)&&n>=min&&n<=max)adjust(key,n);
   }
  }
 }
 return {initialize,render,select,refresh(){displayedFrame=-1;sync(appearance())},
  get occluder(){return shown?.visor?light:null}};
}
