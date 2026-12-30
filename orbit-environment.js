import {Group} from 'three';
import {icon} from './icons.js';
import {cabinPreview} from './environment-light.js';
import {captureFrame,distanceAt,lightingPreset} from './environment-clock.js';
import {conditionButtons,conditionLabel,conditions,conditionPatch,markCondition} from './environment-weather.js';
import {sessionLayout,createWeatherSession} from './weather-session.js';
import {FPS,editAt,eventAt,originalAt,originalWeatherLabel,preset} from './environment-study.js';
import {createOrbitSky} from './orbit-sky.js';
import {createOrbitRoad} from './orbit-road.js';

const periods=['Day','Dawn','Dusk','Night'];
const ranges=[
 ['rain','Rain'],['wind','Wind'],['snow','Snow'],['fog','Fog'],['cloud','Cloud'],
 ['interior','Interior light'],['dash','Dashboard'],['azimuth','Sun bearing',0,360],
 ['altitude','Altitude',-90,90],['glare','Glare']
];
const inputName=k=>'weather'+k[0].toUpperCase()+k.slice(1);
function slider([key,name,min=0,max=100]){
 const id=inputName(key);
 return `<label for="${id}">${name}<input type="range" id="${id}" min="${min}" max="${max}" step="1"><output for="${id}"></output></label>`;
}
function layout(){
 return `<div class="weatherTitle"><h2>Weather &amp; lighting</h2><button id="weatherClose" aria-label="Close weather controls">${icon('close')}</button></div>
 <div class="weatherSwatches">${periods.map(p=>`<button data-weather="${p}"><i></i>${p}</button>`).join('')}</div>
 ${conditionButtons()}
 ${sessionLayout()}
 <div class="weatherModes"><button data-weather="Studio">${icon('reset')} Studio</button><button data-weather="Trace">${icon('time')} <span></span></button></div>
 <p id="weatherInfo"></p>
 <div class="weatherLevels">${ranges.slice(0,7).map(slider).join('')}</div>
 <details class="weatherSun"><summary>Sun &amp; lamps</summary>
 ${ranges.slice(7).map(slider).join('')}
 <label>Exterior lamps<input type="checkbox" id="weatherLamps"></label>
 </details>
 <button id="weatherLab">${icon('split')}<span>Open Environment & weather</span></button>`;
}

// Studio leaves the original rig untouched.
// Fixed previews never write to an imported trace without an explicit click.
export function createOrbitEnvironment(stage,data,{clock,invalidate,compare,close,jump}){
 const get=id=>document.getElementById(id);
 const main=get('weatherButton'),menu=get('weatherMenu');
 menu.innerHTML=layout();
 // The compact AR selector edits the same fixed preview as the Weather
 // menu. A timed study owns its clock and weather until explicitly ended.
 const climate=get('arWeather')
 for(const option of ['Studio',...conditions,'Custom','Follow drive'])climate.append(new Option(option,option))
 for(const key of ['Custom','Follow drive'])climate.querySelector('[value="'+key+'"]').disabled=true
 climate.onchange=()=>{
  if(session.active||mode==='Trace')return
  if(climate.value==='Studio')select('Studio')
  else if(conditions.includes(climate.value))applyCondition(climate.value)
 }
 const controls=ranges.map(([key])=>[key,get(inputName(key))]);
 const buttons=[...menu.querySelectorAll('button[data-weather]')];
 const light=cabinPreview(stage);
 let mode='Studio',fixed,sky,road,shown,shownMode,shownSide,displayedFrame;
 const group=new Group();
 group.name='Outdoor preview';
 const active=()=>eventAt(data.trace,captureFrame(clock())).settings;
 const appearance=()=>mode==='Session'?session.appearance:mode==='Trace'?active():mode==='Fixed'?fixed:null;
 const session=createWeatherSession({
  base:()=>appearance()||preset('Day'),activate:()=>{mode='Session';shownMode=null;invalidate()},
  stop:settings=>{fixed=settings;select('Fixed')},jump,close,clock
 });
 function sync(settings){
  const period=settings?.period??'Studio',frame=captureFrame(clock());
  if(shown!==settings||shownMode!==mode){
   const linked=mode==='Session'||mode==='Trace'
   climate.disabled=linked
   climate.value=linked?'Follow drive':settings?conditionLabel(settings):'Studio'
   climate.parentElement.title=linked?'Following the active drive weather':'Weather · '+climate.value
   climate.previousElementSibling.innerHTML=icon(conditions.includes(climate.value)?'wx'+climate.value:'weather')
  }
  if(mode==='Session'){
   if(shownMode!==mode){
    main.dataset.mode=shownMode=mode;main.dataset.period=period;
    menu.classList.add('inSession');
    document.body.classList.add('outdoor');
    get('weatherLab').querySelector('span').textContent='End run & hold weather';
    for(const b of buttons)b.setAttribute('aria-pressed','false');
    markCondition(menu,null);
   }
   main.dataset.period=period;
   for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.weather===period));
   session.refresh(settings);return;
  }
  const side=data.comparing?(data.active?'B':'A'):'';
  if(shown!==settings||mode!==shownMode||shownSide!==side){
   shownSide=side;
   menu.querySelector('[data-weather=Trace] span').textContent=side?'Follow scenario '+side:'Follow scenario';
   shown=settings;shownMode=mode;displayedFrame=-1;
   menu.classList.remove('inSession');
   markCondition(menu,settings);
   main.dataset.mode=mode;main.dataset.period=period;
   const label=settings&&conditionLabel(settings);
   main.querySelector('i').innerHTML=icon(!settings?'weather':conditions.includes(label)&&label!=='Clear'?'wx'+label:'sky'+period);
   const prefix=mode==='Trace'?(side||'Replay')+' · ':'';
   main.title='Weather and lighting · '+prefix+period+(label?' · '+label:'');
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
   get('weatherLab').querySelector('span').textContent=mode==='Fixed'?(side?'Apply to '+side+' & compare':'Apply to scenario'):'Open Environment & weather';
  }
  if(!menu.hidden&&frame!==displayedFrame){
   const original=mode==='Trace'?originalAt(data.trace,frame):null;
   get('weatherInfo').textContent=mode==='Studio'?'Original studio lighting. Adjust a slider to preview daylight.':
    mode==='Trace'?`${side?'Scenario '+side+' · ':''}${eventAt(data.trace,frame).edited?'Replay override':'Replay'} · ${period} · F${frame}. Original weather · ${originalWeatherLabel(original)}.`:
    `Fixed · ${period} · ${conditionLabel(settings)}. Apply saves this frame in ${side?'scenario '+side:'the scenario'}.`;
   displayedFrame=frame;
  }
 }
 function select(value){
  if(periods.includes(value)){
   if(session.active){session.light(lightingPreset(value));sync(appearance());invalidate();return}
   fixed={...(appearance()||preset(value)),...lightingPreset(value)};mode='Fixed';
  }else if(value==='Trace'||value==='Studio'||value==='Fixed')mode=value;
  else return;
  if(session.active)session.clear();
  sync(appearance());invalidate();
 }
 function adjust(key,value){
  fixed={...(appearance()||preset('Day')),[key]:value};select('Fixed');
 }
 function applyCondition(name){
  fixed={...(appearance()||preset('Day')),...conditionPatch(name)};
  select('Fixed');
 }
 for(const b of buttons)b.onclick=()=>select(b.dataset.weather);
 for(const b of menu.querySelectorAll('[data-condition]'))b.onclick=()=>applyCondition(b.dataset.condition);
 for(const [key,input] of controls)input.oninput=()=>adjust(key,input.valueAsNumber);
 get('weatherLamps').onchange=e=>adjust('lamps',e.target.checked);
 get('weatherClose').onclick=()=>{close();main.focus({preventScroll:true})};
 get('weatherLab').onclick=()=>{
  if(session.active){fixed=appearance();select('Fixed');return}
  const frame=captureFrame(clock());
  if(mode==='Fixed'){
   data.trace=editAt(data.trace,frame,fixed);
   select('Trace');
  }
  close();compare(frame);
 };
 function render(pose,box,coverage,state,details){
  const {t:time,hazardsOn}=state;
  const settings=appearance();
  if(mode==='Trace')data.frame=captureFrame(time);
  sync(settings);
  // Both presentations use the same integrated distance and cloud drift.
  const drift=session.active?session.drift:time*(settings?.wind??0);
  const distance=state.distance??distanceAt(time*FPS);
  if(!details&&!coverage&&stage.ar){
   const draw=()=>stage.render(pose,box,null,{settings,distance,hazardsOn,state});
   return settings?light.draw(settings,draw):draw();
  }
  if(!details&&!coverage&&stage.aerial){
   const eyes=()=>stage.render(pose,box,null,{settings,distance,hazardsOn});
   return settings&&box?.width?light.draw(settings,eyes):eyes();
  }
  if(!settings&&!details){stage.render(pose,box,coverage,{distance,hazardsOn});return}
  // Build the outdoor scene once. A split view asks for this frame only
  // when its driver's-eye camera is visible, using that camera's position.
  function outdoors(camera,skySettings){
   if(!sky){
    sky=createOrbitSky();road=createOrbitRoad();group.add(sky.group,road.group);
   }
   sky.update(skySettings,time,drift);
   road.update(skySettings,time,distance,camera,state.speed,drift,state.lane);
   return group;
  }
  if(details){
   const draw=()=>details({settings,distance,drift,outdoors});
   return settings?light.draw(settings,draw):draw();
  }
  outdoors(stage.camera,settings);
  light.draw(settings,()=>stage.render(pose,box,coverage,{group,settings,distance,hazardsOn}));
 }
 function initialize(params){
  const requested=params.get('weather')?.toLowerCase();
  const start=[...periods,'Trace'].find(s=>s.toLowerCase()===requested);
  select(start||'Studio');
  if(start&&start!=='Trace'){
   const condition=conditions.find(n=>n.toLowerCase()===params.get('condition')?.toLowerCase());
   if(condition)applyCondition(condition);
   for(const [key,,min=0,max=100] of ranges){
    const n=Number(params.get(key));
    if(params.has(key)&&Number.isFinite(n)&&n>=min&&n<=max)adjust(key,n);
   }
  }
  session.initialize(params);
 }
 return {initialize,render,select,session,appearance,refresh(){displayedFrame=-1;sync(appearance())},
  get occluder(){return appearance()?.visor?light:null}};
}
