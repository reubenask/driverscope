import {header} from './sync-data.js';
import {before,sampleState} from './sync-study.js';

// Independent calibration sequence, with two seconds of baseline and six
// seconds after full transfer. The camera clock leads by 250 ms. Its
// missing frame is 500 ms after transfer, outside the onset comparison.
export function eventCSV(at=2){
  if(!Number.isFinite(at)||at<2||at+6-1/30+.25>86400){
    throw new RangeError('Keep the entire event fixture within the local day');
  }
  const rows=[header],start=at-2;
  for(let frame=0;frame<8*30;frame++){
    const relative=frame-60;
    const transfer=Math.max(0,Math.min(18,relative+18))/18;
    const missing=relative===15;
    rows.push(['foot',start+frame/30+.25,'device',250,30,'fraction',
      missing?'':transfer,missing?'missing':'ok','synthetic'].join(','));
  }
  for(let tick=0;tick<8*100;tick++){
    const relative=tick-200;
    // Travel starts on tick 10 after transfer. The camera has advanced
    // three frame intervals at this instant, regardless of the plot grid.
    const travel=Math.max(0,Math.min(64,(relative-9)*2));
    rows.push(['brake',start+tick/100,'scenario',0,100,'%',travel,'ok','synthetic'].join(','));
  }
  return rows.join('\n')+'\n';
}

function onset(study,id,aligned){
  const row=study.rows.find(c=>c.id===id);
  if(!row||(aligned&&row.offsetMs===null))return null;
  const {samples,hz}=row;
  const {selected,delayMs}=study.config;
  const shift=aligned?row.offsetMs/1000:id===selected?-delayMs/1000:0;
  // Restrict the trace on its own time axis before comparing timestamps.
  // A delay can push a raw event outside the window while aligned stays in.
  const start=study.start+shift,end=study.end+shift;
  let baseline=false;
  for(let i=0;i<samples.length;i++){
    const s=samples[i];
    if(before(s.t,start))continue;
    if(!before(s.t,end))break;
    const state=sampleState(study,row,i);
    if(s.status!=='ok'||state==='dropped'){
      baseline=false;
      continue;
    }
    if(i&&!before(s.t,samples[i-1].t+2/hz))baseline=false;
    if(state==='skipped')continue;
    // A threshold already met on the first observation, or immediately
    // after loss, cannot establish when the transition happened.
    const reached=id==='foot'?s.value>=100:s.value>0;
    if(reached)return baseline?s.t-shift:null;
    baseline=true;
  }
  return null;
}

// Native observation times, never interpolated or snapped to display bins.
export function events(study){
  function pair(aligned){
    const foot=onset(study,'foot',aligned),brake=onset(study,'brake',aligned);
    // Remove floating-point residue in the reported difference only.
    const deltaMs=foot===null||brake===null?null:Math.round((foot-brake)*1e9)/1e6;
    return {foot,brake,deltaMs};
  }
  return {raw:pair(false),aligned:pair(true)};
}
