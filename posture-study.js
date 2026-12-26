// All geometry and contact cues are illustrative. Neither a force sensor
// nor any health model is involved. Time always comes from the stop clip.
import {pedalsAt} from './motion.js';
import {postureFit} from './posture-illustration.js';

export const configurations=()=>[
 {back:14,slide:0,height:175,forward:0,hold:false,supportType:'lumbar',headHeight:0,headForward:10,headRest:false},
 {back:14,slide:0,height:175,forward:10,hold:false,supportType:'none',headHeight:0,headForward:10,headRest:false}
];
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
export function postureAt(c,t){
 // The posture is the experimental input, independent of the pedal
 // program. Identical stops can therefore be compared at the same instant.
 const lean=c.forward*(c.hold?1:smooth((t-31)/.68)*(1-smooth((t-32.6)/1.5)));
 const away=lean>=5;
 return {...c,lean,angle:c.back-lean,support:c.supportType!=='none',
   contact:away?'Less load':c.supportType==='none'?'No pad':'Supported',
   pull:away?'Possible':'Baseline'};
}
export const phases=[[30,'Approach'],[31,'Lift off'],[31.98,'Contact'],[32.72,'Braking'],[35.6,'Stopped']];
// The Braking shortcut jumps to the full press. The label follows the
// beginning of pedal travel, immediately after first contact.
export function phaseAt(t){return t>=32&&t<35.6?3:phases.findLastIndex(([start])=>t>=start)}

// Each interval contains one scripted 8 s stop. The balance is a hold at
// the starting posture. Full intervals only, sampled at 100 Hz.
export function periodSummary(c,minutes,interval){
 const seconds=minutes*60,stops=Math.floor(seconds/interval);
 let away=0,angle=0,gap=0;
 for(let i=0;i<800;i++){
  const sample=postureAt(c,30+(i+.5)/100);
  if(sample.lean>=5)away++;
  angle+=sample.angle;
  gap+=postureFit(sample).gap;
 }
 const idle=postureAt(c,30),remainder=seconds-stops*8;
 const leanSeconds=away/100*stops+(idle.lean>=5?remainder:0);
 const meanAngle=(angle/100*stops+idle.angle*remainder)/seconds;
 const meanGap=(gap/100*stops+postureFit(idle).gap*remainder)/seconds;
 return {seconds,stops,leanSeconds,meanAngle,meanGap};
}
export function studyCSV(configs,minutes,interval){
 const rows=[['source','setup','height_cm','seat_offset_mm','backrest_deg','pad','head_height_offset_mm','head_forward_mm','tilt_head_back','lean_mode','max_lean_deg','study_minutes','stop_interval_s','stops','study_seconds_lean_ge_5deg','study_mean_torso_deg','clip_time_s','scripted_right_foot','brake_travel_pct','speed_kmh','lean_deg','torso_deg','head_gap_mm','pad_offset_mm','knee_deg','brake_reach_shortfall_mm','study_mean_gap_mm']];
 configs.forEach((c,k)=>{
  const s=periodSummary(c,minutes,interval);
  const setup=['simulation',k?'B':'A',c.height,c.slide,c.back,c.supportType,c.headHeight,c.headForward,c.headRest,c.hold?'held':'reach',c.forward,minutes,interval,s.stops,s.leanSeconds.toFixed(2),s.meanAngle.toFixed(2)];
  for(let i=0;i<=800;i++){
   const t=(3000+i)/100,p=postureAt(c,t),m=pedalsAt(t);
   const fit=postureFit(p,m);
   rows.push([...setup,t.toFixed(2),m.feet.right.state,(100*m.brake).toFixed(2),m.speed.toFixed(2),p.lean.toFixed(3),p.angle.toFixed(3),
    fit.gap,fit.alignment,fit.knee,Math.max(0,-fit.reach),s.meanGap.toFixed(1)]);
  }
 });
 return rows.map(r=>r.join(',')).join('\r\n')+'\r\n';
}
