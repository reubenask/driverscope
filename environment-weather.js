import {icon} from './icons.js';

// Relative visual settings only. The trace stores the actual five values,
// so recreating a run never depends on recognizing the preset name.
const looks={
 Clear: {cloud:0, rain:0, snow:0, fog:0, wind:0},
 Cloudy:{cloud:93,rain:0, snow:0, fog:4, wind:15},
 Windy: {cloud:52,rain:0, snow:0, fog:0, wind:90},
 Rain:  {cloud:88,rain:80,snow:0, fog:12,wind:38},
 Snow:  {cloud:82,rain:0, snow:82,fog:18,wind:30},
 Fog:   {cloud:69,rain:0, snow:0, fog:78,wind:6}
};
export const conditions=Object.keys(looks);
export const conditionPatch=name=>Object.hasOwn(looks,name)?{...looks[name]}:null;
export function conditionName(s){
 return conditions.find(name=>Object.entries(looks[name]).every(([k,v])=>s[k]===v))||'Custom';
}
export function conditionLabel(s){
 const exact=conditionName(s);
 if(exact!=='Custom')return exact;
 if(s.rain&&s.snow)return 'Mixed';
 if(s.rain)return 'Rain';
 if(s.snow)return 'Snow';
 if(s.fog)return 'Fog';
 if(s.wind)return 'Windy';
 return s.cloud>=50?'Cloudy':s.cloud?'Fair':'Clear';
}
export function conditionButtons(){
 return `<div class="weatherChoices" role="group" aria-label="Weather presets">${conditions.map(name=>
  `<button data-condition="${name}" title="${name==='Windy'?'Windy · play to see cloud movement':name+' · keep current lighting'}">${icon('wx'+name)}${name}</button>`).join('')}</div>`;
}
export function markCondition(group,s){
 const selected=s&&conditionName(s);
 for(const button of group.querySelectorAll('[data-condition]')){
  button.setAttribute('aria-pressed',String(button.dataset.condition===selected));
 }
}
