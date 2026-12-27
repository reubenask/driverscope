import {icon} from './icons.js';
import {scenarioCSV} from './environment-analysis.js';
import {freshScenario} from './environment-clock.js';
import {maxAnalysisBytes,summarizeCSV} from './environment-summary.js';

// Differences always use the same 1,140 simulated samples on both sides.
const metrics=[
 ['roadSeconds','Looking at the road','s'],
 ['closedSeconds','Eyes closed','s'],
 ['meanSpeed','Mean speed','km/h'],
 ['steeringTravel','Steering travel','°'],
 ['brakeSeconds','Brake applied','s'],
 ['peakBrake','Peak brake input','%'],
 ['rainSeconds','Time in rain','s']
];
const suffix=unit=>unit==='%'||unit==='°'?unit:' '+unit;
const delta=(a,b)=>Math.sign(b-a)*Math.round(Math.abs(b-a)*100)/100;
function chooser(key,title,first,label){
 return `<section class="enChoice labCard">
 <label for="env${key}Run">${title}</label>
 <select id="env${key}Run">
 <option value="${first}">${label}</option>
 ${key==='Base'?'<option value="pinned" hidden>Saved in this tab</option>':''}
 <option value="file" hidden>Imported CSV</option>
 <option value="browse">Open CSV file…</option>
 </select>
 <input hidden type="file" id="env${key}File" accept=".csv,text/csv">
 <div id="env${key}Info"></div>
 </section>`;
}
function layout(){
 return `<div class="labIntro">
 <div><h1>Baseline comparison</h1><p>38-second simulation · 1,140 frames per run</p></div>
 <div class="enResultActions"><button id="envPin">Use test as baseline</button>
 <button id="envBack" class="primary">${icon('fold')} Back to scenario</button></div>
 </div>
 <div class="enChoosers">${chooser('Base','Baseline','example','Clear day example')}${chooser('Test','Test','current','Current scenario')}</div>
 <p class="enHint">Choose a DriverScope Analysis CSV from either list. A baseline saved here lasts until you reload this tab.</p>
 <div id="envDataError" hidden role="alert"></div>
 <section class="enReport labCard">
 <div class="enReportHead"><h2>Driving behaviour</h2><button id="envSummaryCSV">${icon('save')} Table CSV</button></div>
 <table aria-label="Test minus baseline">
 <thead><tr><th>Measure</th><th>Baseline</th><th>Test</th><th>Change</th></tr></thead>
 <tbody>${metrics.map(([key,label])=>`${key==='rainSeconds'?'<tr class="enContext"><th colspan="4" scope="rowgroup">Weather exposure</th></tr>':''}<tr data-metric="${key}"><th scope="row">${label}</th><td></td><td></td><td></td></tr>`).join('')}</tbody>
 </table>
 <div id="envFinding" role="status"></div>
 </section>
 <details class="enMethod labCard"><summary>How the values are calculated</summary>
 <p>Change equals test minus baseline. Values use the entire 38-second drive at 30 Hz. Each frame counts for 1/30 second. Steering travel adds absolute changes in wheel angle. Time looking ahead uses the scripted road gaze label. Eyes closed excludes blinks. Brake applied and time in rain count frames with a positive input. Peak brake change is in percentage points.</p>
 <p>The example uses manual control, daylight and clear weather. Changing the appearance alone keeps driving behaviour fixed. The summary reflects the supplied simulation fields. It cannot measure how a person would respond to weather.</p>
 </details>`;
}

export function mountResults(host,{memory,download,back}){
 const panel=document.createElement('section');
 panel.id='envResults';panel.hidden=true;
 panel.innerHTML=layout();
 host.append(panel);
 const get=name=>panel.querySelector('#env'+name);
 const saved=memory.baselineStudy??={base:'example'};
 const slots=['Base','Test'];
 const options=slots.map(name=>get(name+'Run'));
 const error=get('DataError');
 const rows=[...panel.querySelectorAll('[data-metric]')];
 let current,example,compared;
 const requests=[0,0];
 function showError(message){
  error.hidden=!message;error.textContent=message;
 }
 function hide(pinned=false){
  requests[0]++;requests[1]++;
  panel.hidden=true;
  back(pinned);
 }
 function render(){
  const choices=[{example,pinned:saved.pinned,file:saved.Base},{current,file:saved.Test}];
  compared=options.map((input,i)=>{
   const entry=choices[i][input.value];
   const {summary:s,name}=entry;
   get(slots[i]+'Info').textContent=[name,s.period,s.condition,s.mode].filter(Boolean).join(' · ');
   return s;
  });
  const [base,test]=compared;
  let changed=0;
  metrics.forEach(([key,,unit],i)=>{
   const cells=rows[i].cells,a=base[key],b=test[key],d=delta(a,b);
   cells[1].textContent=a.toFixed(2)+suffix(unit);
   cells[2].textContent=b.toFixed(2)+suffix(unit);
   cells[3].textContent=(d>0?'+':d<0?'−':'')+Math.abs(d).toFixed(2)+suffix(unit==='%'?'pp':unit);
   rows[i].classList.toggle('different',d!==0);
   if(d&&key!=='rainSeconds')changed++;
  });
  const result=changed===0?'All six driving measures match at the precision shown.':
   changed===1?'One driving measure differs.':changed+' driving measures differ.';
  get('Finding').textContent=result+' Weather alone does not change the scripted driver.';
  get('Pin').textContent=options[1].value==='current'?'Use current as baseline':'Use test as baseline';
 }
 options.forEach((select,i)=>{
  const name=slots[i],file=get(name+'File');
  let prior=i?'current':saved.base;
  select.onchange=()=>{
   requests[i]++;
   if(select.value==='browse'){
    select.value=prior|| (i?'current':saved.base);
    file.click();
    return;
   }
   prior=select.value;
   if(!i)saved.base=prior;
   showError('');render();
  };
  file.onchange=async()=>{
   const source=file.files[0];file.value='';
   if(!source)return;
   const request=++requests[i];
   try{
    if(source.size>maxAnalysisBytes)throw Error('Maximum file size is 2 MiB.');
    const text=await source.text();
    if(request!==requests[i])return;
    const summary=summarizeCSV(text);
    saved[name]={summary,name:source.name};
    select.querySelector('[value=file]').hidden=false;
    prior=select.value='file';
    if(!i)saved.base='file';
    showError('');render();
   }catch(e){
    if(request===requests[i])showError('Could not load '+source.name+'. '+e.message+' The comparison is unchanged.');
   }
  };
  select.onfocus=()=>{prior=select.value};
 });
 get('Back').onclick=()=>hide();
 get('Pin').onclick=()=>{
  saved.pinned={summary:compared[1],name:options[1].value==='file'?saved.Test.name:''};
  saved.base='pinned';hide(true);
 };
 get('SummaryCSV').onclick=()=>{
  const [a,b]=compared;
  const rows=['measure,unit,baseline,test,change_test_minus_baseline,change_unit'];
  for(const [key,label,unit] of metrics){
   rows.push([label,unit,a[key],b[key],b[key]-a[key],unit==='%'?'pp':unit].join(','));
  }
  download('DriverScope-comparison.csv',rows.join('\r\n')+'\r\n');
 };
 return {
  open(trace,mode,rig){
   current={summary:summarizeCSV(scenarioCSV(trace,mode,rig))};
   example??={summary:summarizeCSV(scenarioCSV(freshScenario(),'Manual',rig))};
   options[0].querySelector('[value=pinned]').hidden=!saved.pinned;
   options.forEach((select,i)=>{
    select.querySelector('[value=file]').hidden=!saved[slots[i]];
    select.value=i?'current':saved.base;
   });
   showError('');render();panel.hidden=false;host.scrollTop=0;
   get('Back').focus({preventScroll:true});
  },
  close(){requests[0]++;requests[1]++}
 };
}
