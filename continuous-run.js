import {allocate,modes} from './interaction-study.js';
import {preset,validateSettings} from './environment-study.js';
import {conditionPatch,conditions} from './environment-weather.js';
import {weatherAt,weatherSequence,latestStart,defaultStart,maxDuration} from './weather-sequence.js';
import {createSpeedProfile} from './continuous-speed.js';
import {createDrivePose} from './continuous-pose.js';

export const driveSchema='driverscope.continuous.v1';
export const driveTargets=['Rain',...conditions.filter(n=>!['Clear','Rain'].includes(n)),'Steady','Surprise'];

// Both views use the same event plan and motion functions. The control removes
// the weather while retaining lighting, clothing, duration and the pose plan.
export function createContinuousRun({duration=600,target='Rain',start=defaultStart(duration),
 seed=1,response='modeled',settings=preset('Day')}={}){
 if(!Number.isInteger(duration)||duration%60||duration<60||duration>maxDuration)throw Error('Choose a duration of 1–30 whole minutes');
 if(!driveTargets.includes(target)||!['fixed','modeled'].includes(response))throw Error('Unknown weather or response');
 if(!Number.isInteger(start)||start<0||start>latestStart(duration))throw Error('Allow 45 seconds for the event');
 if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Invalid seed');
 settings=validateSettings(settings);
 const clear={...settings,...conditionPatch('Clear')};
 if(target!=='Steady')settings={...clear};
 const config={duration,target,start,seed,response,settings};
 const events=weatherSequence(config);
 const fixed=createSpeedProfile(events,false,duration);
 const modeled=createSpeedProfile(events,true,duration,target==='Steady'?settings:undefined);
 const pose=createDrivePose(duration);
 const run={config,settings,events,duration,name:target,fixed,modeled,pose,vehicle:response==='modeled'?modeled:fixed,
  sample(t,dry=false,mode='Manual'){
   if(!Number.isFinite(t)||t<0||t>duration)throw Error('Time outside the drive');
   const state=pose(t,(dry?fixed:run.vehicle)(t));
   return {...allocate(mode,state),settings:dry?clear:weatherAt(settings,events,t)};
  }
 };
 return run;
}

export function driveFromQuery(params){
 const integer=(key,min,max,fallback)=>{
  const n=Number(params.get(key));
  return params.get(key)&&Number.isInteger(n)&&n>=min&&n<=max?n:fallback;
 };
 const duration=integer('minutes',1,30,10)*60;
 const target=driveTargets.find(name=>name.toLowerCase()===params.get('event')?.toLowerCase())||'Rain';
 return {run:createContinuousRun({duration,target,start:integer('after',0,latestStart(duration),defaultStart(duration)),
  seed:integer('seed',0,4294967295,1),response:params.get('response')==='fixed'?'fixed':'modeled'}),
  elapsed:integer('elapsed',0,duration,0)};
}

export function driveJSON(run,elapsed,mode){
 return JSON.stringify({schema:driveSchema,source:'DriverScope simulation',timeUnit:'s',config:run.config,elapsed,mode},null,2);
}
export function parseDrive(doc){
 const keys=['duration','target','start','seed','response','settings'];
 if(doc?.schema!==driveSchema||doc.timeUnit!=='s'||doc.source!=='DriverScope simulation'||
  !modes.includes(doc.mode)||Object.keys(doc).length!==6||Object.keys(doc.config??{}).length!==keys.length||
  !keys.every(key=>Object.hasOwn(doc.config,key)))
  throw Error('Invalid continuous drive setup');
 const run=createContinuousRun(doc.config);
 if(!Number.isFinite(doc.elapsed)||doc.elapsed<0||doc.elapsed>run.duration)throw Error('Invalid drive time');
 return {run,elapsed:doc.elapsed,mode:doc.mode};
}
