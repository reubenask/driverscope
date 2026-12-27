import {pedalsAt} from './motion.js';
import {FPS,FRAMES,eventAt,preset,syntheticTrace} from './environment-study.js';
import {conditionPatch} from './environment-weather.js';

export function freshScenario(period='Day'){
 // Start without scheduled changes or the demo's simulated late arrivals.
 const trace=syntheticTrace();
 return {...trace,provenance:'DriverScope · steady '+period.toLowerCase()+' example',
  events:[{...trace.events[0],settings:{...preset(period),...conditionPatch('Clear')}}],arrivals:[]};
}
export function initialEnvironment({demo=false}={}){
 const first=demo?syntheticTrace():freshScenario();
 const second=demo?syntheticTrace():freshScenario('Night');
 if(demo){
  second.provenance='DriverScope · night to day lighting example';
  for(const {settings} of second.events)Object.assign(settings,opposite(settings));
 }
 return {
  traces:[first,second],active:0,frame:0,lenses:['A1','A1'],comparing:false,demo,
  baseline:null,preferred:0,link:'independent',
  // The orbit viewer and file operations follow the editor, never the baseline.
  get trace(){return this.traces[this.active]},
  set trace(value){this.traces[this.active]=value}
 };
}
// Change only lighting. Weather, including the cloud layer, is independent.
export function lightingPreset(period){
 const {azimuth,altitude,glare,lamps}=preset(period);
 return {period,azimuth,altitude,glare,lamps};
}
const opposite=s=>lightingPreset(s.period==='Night'?'Day':'Night');
export function pairAt({traces,frame,active,link}){
 const pair=traces.map(trace=>eventAt(trace,frame).settings);
 if(link==='independent')return pair;
 const source=pair[active];
 const patch=link==='match'?{}:link==='auto'?opposite(source):conditionPatch(link)??lightingPreset(link);
 pair[1-active]={...source,...patch};
 return pair;
}

// Signed change is only defined in baseline mode. Bearings take the shorter
// arc, preserving the sign of an exact half turn when reversing the roles.
export function difference(key,pair,baseline){
 if(baseline==null)return '';
 const a=pair[baseline][key],b=pair[1-baseline][key];
 if(a==null||b==null)return 'Unknown';
 if(typeof a!=='number')return a===b?'Same':'Changed';
 let delta=b-a;
 if(key==='azimuth'&&Math.abs(delta)>180)delta-=Math.sign(delta)*360;
 // Round the magnitude so swapping A/B is symmetric even at half steps.
 // Preserve small nonzero readings rather than labeling them as equal.
 const magnitude=Math.abs(delta);
 const n=Math.round(magnitude*100)/100||Number(magnitude.toPrecision(2));
 return (delta>0?'+':delta<0?'−':'')+n+(['altitude','azimuth'].includes(key)?'°':' pp');
}
// Each weather event belongs to a half-open capture interval. The main
// viewer also allows seeking to 38.000 s, which holds the last appearance.
export function captureFrame(t){
 return Math.max(0,Math.min(FRAMES-1,Math.floor(t*FPS+1e-9)));
}
// Midpoint integration shared by the two panoramas and 3D road. Interpolate
// between frames so orbit playback can use the display's own refresh rate.
let travel;
export function distanceAt(frame){
 if(!travel){
  travel=[0];
  for(let i=1;i<=FRAMES;i++)travel[i]=travel[i-1]+pedalsAt((i-.5)/FPS).speed/(3.6*FPS);
 }
 const i=Math.floor(frame);
 return travel[i]+((travel[i+1]??travel[i])-travel[i])*(frame-i);
}
