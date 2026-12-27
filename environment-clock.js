import {pedalsAt} from './motion.js';
import {FPS,FRAMES,preset,syntheticTrace} from './environment-study.js';

export function initialEnvironment(){
 return {trace:syntheticTrace(),frame:0,lenses:['A1','A1'],reference:null};
}
// Change only lighting. Weather, including the cloud layer, is independent.
export function lightingPreset(period){
 const {azimuth,altitude,glare,lamps}=preset(period);
 return {period,azimuth,altitude,glare,lamps};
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
