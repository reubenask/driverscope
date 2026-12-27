import {conditionPatch} from './environment-weather.js';

// A single elapsed clock drives the weather and the continuous drive.
export const sessionDuration=600;
export const maxDuration=1800;
export const latestStart=duration=>duration-45;
const kinds=['Rain','Snow','Windy','Cloudy','Fog'];
const winds=Object.fromEntries(kinds.map(name=>[name,conditionPatch(name).wind]));
const fade=4;

export const defaultStart=duration=>Math.min(300,Math.floor(duration/2),latestStart(duration));
export function weatherSequence({target='Surprise',duration=sessionDuration,start=defaultStart(duration),seed=1}={}){
 if(!Number.isInteger(duration)||duration<60||duration>maxDuration)throw new RangeError('Duration must be 60–1800 seconds');
 if(target==='Steady')return [];
 if(target!=='Surprise'){
  if(!kinds.includes(target))throw new RangeError('Unknown weather spell');
  if(!Number.isInteger(start)||start<0||start>latestStart(duration))throw new RangeError('Allow 45 seconds for the event');
  return [{name:target,start,end:start+45}];
 }
 if(!Number.isSafeInteger(seed))throw new RangeError('Seed must be an integer');
 // Mulberry32. The same seed reproduces the onset, duration and ordering.
 function pick(count){
  seed=(seed+0x6d2b79f5)>>>0;
  let n=Math.imul(seed^(seed>>>15),seed|1);
  n^=n+Math.imul(n^(n>>>7),n|61);
  return Math.floor(((n^(n>>>14))>>>0)*count/4294967296);
 }
 const events=[];
 let at=7+pick(8),remaining=[];
 while(at<=duration-18){
  if(!remaining.length)remaining=[...kinds];
  // Open with precipitation or wind. Draw without replacement, including
  // a guard against repeating a spell when the next group starts.
  const options=events.length?remaining.filter(name=>name!==events.at(-1).name):kinds.slice(0,3);
  const name=options[pick(options.length)];
  remaining.splice(remaining.indexOf(name),1);
  const length=events.length?22+pick(28):16+pick(7);
  const end=Math.min(at+length,duration-2);
  events.push({name,start:at,end});
  at=end+14+pick(25);
 }
 return events;
}

export function weatherAt(settings,events,elapsed){
 const event=events.find(e=>e.start<=elapsed&&elapsed<e.end);
 if(!event||elapsed===event.start)return settings;
 // Four-second smoothstep at both edges, with an exact plateau. Sample
 // directly from the base so a reverse seek never retains a previous spell.
 const x=Math.min(1,(elapsed-event.start)/fade,(event.end-elapsed)/fade);
 const blend=x*x*(3-2*x);
 const patch=conditionPatch(event.name);
 if(x<1)for(const key of Object.keys(patch)){
  patch[key]=settings[key]+(patch[key]-settings[key])*blend;
 }
 return {...settings,...patch};
}

// Integral of smoothstep from the start of one fade to t seconds into it.
function fadeArea(t){
 const x=t/fade;
 return fade*x*x*x*(1-.5*x);
}

// Accumulated wind in percent-seconds. Multiplying instantaneous wind by
// session time would cause clouds to jump or run backwards during a fade.
export function windTravel(settings,events,elapsed){
 let travel=settings.wind*elapsed;
 for(const {start,end,name} of events){
  if(elapsed<=start)break;
  const length=end-start,t=Math.min(elapsed-start,length);
  const area=t<fade?fadeArea(t):
   t<=length-fade?t-fade/2:length-fade-fadeArea(length-t);
  travel+=(winds[name]-settings.wind)*area;
 }
 return travel;
}
