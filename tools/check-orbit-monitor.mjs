import assert from 'node:assert/strict';
import {engagementMonitor,lapseMotion} from '../orbit-monitor.js';
import {orbitSupport} from '../orbit-support.js';
import {gripControl,gripId} from '../grip.js';
import {modes} from '../interaction-study.js';
import {createContinuousRun} from '../continuous-run.js';
import {pulseIntensity} from '../warning-chime.js';

const monitor=engagementMonitor();
const base={systemSteering:true,speed:30,zone:'Road ahead',eyeState:'Open',leftRelease:0,rightRelease:0};
const hands={leftRelease:1,rightRelease:1};
const gaze={zone:'Away from road'};
const read=(t,values={},delay=5)=>monitor.read({...base,t,...values},delay);
for(const delay of [5,10]){
 monitor.reset();
 for(const [t,phase] of [[0,'monitor'],[delay-.001,'monitor'],[delay,'request'],[delay+9.999,'request'],[delay+10,'escalated']]){
  assert.equal(read(t,hands,delay).phase,phase);
 }
 assert.equal(read(25,{rightRelease:1}),null);
 assert.equal(read(26,hands,delay).elapsed,0);
}
monitor.reset();
for(const [t,phase] of [[0,'monitor'],[4.999,'monitor'],[5,'request'],[7.999,'request'],[8,'escalated'],[12.999,'escalated'],[13,'direct']]){
 assert.equal(read(t,gaze).phase,phase);
}
assert.equal(read(14).phase,'direct');
assert.equal(read(15).phase,'direct','Looking back alone cannot transfer steering');
assert.equal(read(16,{systemSteering:false}),null);
assert.equal(read(17),null);
for(const state of [gaze,{eyeState:'Closed'}]){
 monitor.reset();
 read(0,state);
 assert.equal(read(5,state).phase,'request');
 read(6);
 assert.equal(read(6.199).phase,'request');
 assert.equal(read(6.2),null);
}
monitor.reset();
read(0,hands,10);
assert.equal(read(6,hands,10).phase,'monitor');
assert.equal(read(6.1,{...hands,...gaze},10).phase,'request');
assert.equal(read(14.1,{...hands,...gaze},10).trigger,'gaze');
assert.equal(read(14.1,{...hands,...gaze},10).phase,'escalated');
assert.equal(read(15,{...hands,speed:0}),null);
assert.equal(read(16,{...hands,systemSteering:false}),null);
assert.equal(read(17,{leftRelease:.12,rightRelease:1}),null);
assert.equal(read(18,{eyeState:'Blinking'}),null);
assert.equal(pulseIntensity('request',0,true),1);
assert.equal(pulseIntensity('request',.75,true),0);
assert.equal(pulseIntensity('request',.75,false),1);

const viewer=orbitSupport(gripControl());
const drive=createContinuousRun({target:'Rain',start:120,duration:600});
let normal=0,held=0;
for(const mode of modes){
 viewer.select(mode,0,true);
 for(const long of [false,true]){
  monitor.reset();
  for(let i=0;i<=(long?600:38)*10;i++){
   const t=i/10;
   const {signals}=viewer.at(t,t*1000,long?drive.sample(t).state:null);
   assert.equal(monitor.read(signals),null,mode+' false alert at '+t);
   normal++;
  }
  if(!viewer.machine.steeringActive)continue;
  for(const trigger of ['hands','gaze']){
   const motion=lapseMotion(),start=long?150:0;
   monitor.reset();
   motion[trigger].set(true,start);
   let first;
   for(let i=0;i<=(long?40:38)*20;i++){
    const t=start+i/20;
    const source=()=>long?drive.sample(t).state:null;
    const baseline=viewer.at(t,t*1000,source()).signals;
    const {signals,physical}=viewer.at(t,t*1000,source(),motion.apply);
    for(const key of ['t','speed','brake','throttle','steer','footRest','steeringRest','systemSteering','systemPedals']){
     assert.equal(signals[key],baseline[key],key+' changed during '+trigger);
    }
    assert.equal(gripId(physical),gripId(signals));
    assert.equal(physical.zone,signals.zone);
    if(i>20){
     assert.equal(gripId(signals),trigger==='hands'?'both':'on');
     if(trigger==='gaze')assert.equal(signals.zone,gaze.zone);
    }
    const status=monitor.read(signals);
    if(status?.phase==='request')first??=t;
    if(signals.speed===0)assert.equal(status,null);
    held++;
   }
   assert.ok(first>start+5&&first<=start+5.5);
  }
 }
}
console.log('360° engagement checks passed.',normal,'ordinary and',held,'lapse samples, 5/10 s, overlap, recovery, takeover, stop, unchanged steering and vehicle commands.');
