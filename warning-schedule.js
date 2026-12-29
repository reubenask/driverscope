import {inDriveThresholds} from './orbit-monitor.js';
import {defaultTiming} from './warning-profiles.js';

const $=id=>document.getElementById(id);
const channels=['hands','gaze'];
const defaults=defaultTiming();

// Keep native selects for touch and keyboard use. Update their option lists
// only when the range changes, so playback cannot interrupt an open picker.
function showSeconds(field,value,low,high,locked){
 const available=Number.isFinite(value);
 const fixed=low==null;
 const key=fixed?'fixed:'+value:low+'-'+high;
 if(field.dataset.range!==key){
  if(fixed)field.replaceChildren(new Option(available?String(value):'—',available?String(value):''));
  else field.replaceChildren(...Array.from({length:high-low+1},(_,n)=>new Option(String(low+n),String(low+n))));
  field.dataset.range=key;
 }
 field.disabled=locked||fixed;
 if(available)field.value=String(value);
 field.title=available?field.getAttribute('aria-label')+' · '+value:'No separate takeover request in this example';
}

export function warningSchedule(change){
 const picker=$('alertProfile'),rows={hands:$('alertHandsRow'),gaze:$('alertGazeRow')};
 let saved=defaults;
 picker.onchange=()=>change({...saved,profile:picker.value});
 for(const channel of channels){
  const fields=Array.from(rows[channel].querySelectorAll('select'));
  fields.forEach((field,index)=>{
   field.onchange=()=>{
    const values=[...saved[channel]];
    values[index]=Number(field.value);
    // Choosing the default gap again reattaches braking to Take over.
    if(index===3&&values[3]===values[2]+5)values.pop();
    change({...saved,[channel]:values});
   };
  });
 }
 return function display(timing,{locked,enabled,trigger,delay,scripted,brakeAt}){
  const legacy=!timing&&locked;
  saved=Array.isArray(timing)?{profile:'custom',hands:timing,gaze:timing}:timing??defaults;
  picker.value=legacy?'legacy':saved.profile;
  picker.disabled=locked;
  const custom=picker.value==='custom';
  let latest=0;
  for(const channel of channels){
   const row=rows[channel],values=saved[channel];
   const {first,escalation,direct,intervention}=inDriveThresholds(channel,delay,legacy?null:saved);
   latest=Math.max(latest,intervention);
   const seconds=[first,escalation,direct,intervention];
   row.classList.toggle('timingActive',channel===trigger);
   const fields=row.querySelectorAll('select');
   seconds.forEach((value,i)=>{
    const low=i===0?1:seconds[i-1]+1;
    const high=i===3?60:i===2?Math.min(30,(values[3]??31)-1):seconds[i+1]-1;
    showSeconds(fields[i],value,custom?low:null,high,locked);
   });
  }
  $('alertTiming').textContent=legacy?'Replay uses its original timing.':
   !enabled?'These times apply in Steering Support and Combined Support.':
   scripted&&(brakeAt??latest)>=32?'This drive brakes at 32 s. For more time, choose Weather → Continuous drive.':
   custom?'Seconds from each lapse. Brake starts slowing the car.':
   'Simulated times from each lapse if unanswered.';
 };
}
