import assert from 'node:assert/strict';
import {tyreGaps} from '../aerial.js';
import {driveJournal} from '../orbit-run.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
function check(lane){
 // Independent projection of all four contact edges in the road frame.
 const corners=[];
 for(const x of [-.9,.9])for(const z of [-1.45,1.45])
  corners.push(lane.offset+x*Math.cos(lane.heading)+z*Math.sin(lane.heading));
 const [left,right]=tyreGaps(lane);
 near(left.gap,Math.min(...corners)+1.8);
 near(right.gap,1.8-Math.max(...corners));
 near(lane.clearance,Math.min(left.gap,right.gap));
 assert.equal(lane.crossed,left.gap<0||right.gap<0);
}
for(const mode of ['Manual','Pedal Support']){
 const run=driveJournal();
 run.reset({mode});
 const samples=[];
 for(let frame=0;frame<=38*60;frame++){
  const lane=run.read(frame/60).signals.lane;
  check(lane);
  samples.push(lane);
 }
 for(const i of [1510,660,1132,600,0,2280])
  assert.deepEqual(run.read(i/60).signals.lane,samples[i]);
 console.log(mode,samples.length,'aerial frames passed both tyre measurements and rewind');
}
const switched=driveJournal();
switched.reset({mode:'Manual'});
for(const t of [9.44,11.02,13.55,24.3,25.9,27.3]){
 const {mode,lane}=switched.read(t).signals;
 const other=switched.command(t,'mode',mode==='Manual'?'Pedal Support':'Manual').signals.lane;
 near(lane.offset,other.offset);near(lane.heading,other.heading);
 check(other);
}
