import {icon} from './icons.js';
import {scenarioCSV} from './environment-analysis.js';
import {freshScenario} from './environment-clock.js';
import {maxAnalysisBytes,summarizeCSV} from './environment-summary.js';
import {analyzeDrive,summarizeDriveCSV,speedComparisonCSV} from './continuous-analysis.js';
import {renderDriveChart} from './continuous-chart.js';

// Compare equal durations at the scenario's own sample rate.
const meanSpeed=['meanSpeed','Mean speed','km/h'];
const scriptMetrics=[
 ['roadSeconds','Looking at the road','s'],
 ['closedSeconds','Eyes closed','s'],
 meanSpeed,
 ['steeringTravel','Steering travel','°'],
 ['brakeSeconds','Brake applied','s'],
 ['peakBrake','Peak brake input','%'],
 ['rainSeconds','Time in rain','s']
];
const driveMetrics=[
 meanSpeed,['meanThrottle','Mean throttle','%'],
 ...scriptMetrics.filter(([key])=>key!=='meanSpeed')
];
const suffix=unit=>unit==='%'||unit==='°'?unit:' '+unit;
const delta=(a,b)=>Math.sign(b-a)*Math.round(Math.abs(b-a)*100)/100;
const pad=n=>String(n).padStart(2,'0');
function describe({name,summary:s}){
 if(s.kind!=='continuous')return [name,s.period,s.condition,s.mode].filter(Boolean).join(' · ');
 const weather=s.dry?'Clear':s.target==='Steady'?s.condition:s.target==='Surprise'?'Mixed weather':
  s.target+' at '+pad(Math.floor(s.start/60))+':'+pad(s.start%60);
 const response=s.dry?'':s.response==='fixed'?'Weather only':'Modeled';
 return [name,s.period,weather,response,s.mode].filter(Boolean).join(' · ');
}
function metricRows(metrics){
 return metrics.map(([key,label])=>`${key==='rainSeconds'?'<tr class="enContext"><th colspan="4" scope="rowgroup">Weather exposure</th></tr>':''}<tr data-metric="${key}"><th scope="row">${label}</th><td></td><td></td><td></td></tr>`).join('');
}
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
 <div><h1>Baseline comparison</h1><p id="envResultsScope"></p></div>
 <div class="enResultActions"><button id="envPin">Use test as baseline</button>
 <button id="envBack" class="primary">${icon('fold')} Back to scenario</button></div>
 </div>
 <div class="enChoosers">${chooser('Base','Baseline','example','Clear day example')}${chooser('Test','Test','current','Current scenario')}</div>
 <p class="enHint"></p>
 <div id="envDataError" hidden role="alert"></div>
 <div id="envDriveChart" hidden></div>
 <section class="enReport labCard">
 <div class="enReportHead"><h2>Driving behaviour</h2><div class="enExports">
 <button id="envSpeedCSV" hidden title="Download both speed curves, differences and rain at 5 Hz">${icon('save')} Speed CSV</button>
 <button id="envSummaryCSV">${icon('save')} Table CSV</button></div></div>
 <table aria-label="Test minus baseline">
 <thead><tr><th>Measure</th><th>Baseline</th><th>Test</th><th>Change</th></tr></thead>
 <tbody></tbody>
 </table>
 <div id="envFinding" role="status"></div>
 </section>
 <details class="enMethod labCard"><summary>How the values are calculated</summary>
 <p id="envBasis"></p>
 <p>Change equals test minus baseline before rounding. Changes in pedal percentages use percentage points. Steering travel adds absolute changes in wheel angle. Time looking ahead uses the scripted road gaze label. Eyes closed excludes blinks. Brake applied and time in rain count samples with a positive input.</p>
 <p id="envAssumptions"></p>
 </details>`;
}

export function mountResults(host,{memory,download,back}){
 const panel=document.createElement('section');
 panel.id='envResults';panel.hidden=true;
 panel.innerHTML=layout();
 host.append(panel);
 const get=name=>panel.querySelector('#env'+name);
 const slots=['Base','Test'];
 const options=slots.map(name=>get(name+'Run'));
 const error=get('DataError');
 const chart=get('DriveChart');
 const prior=[];
 let saved,current,example,scriptExample,compared,metrics,rows,continuous;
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
   prior[i]=input.value;
   const entry=choices[i][prior[i]];
   get(slots[i]+'Info').textContent=describe(entry);
   return entry.summary;
  });
  const [base,test]=compared;
  if(continuous){
   renderDriveChart(chart,base,test);
   options[0].querySelector('[value=example]').textContent=options[1].value==='file'?'Editor dry drive':'Matched dry drive';
   panel.querySelector('.enHint').textContent=options[0].value==='example'&&options[1].value==='file'?
    'The dry baseline follows the current setup. Its conditions may differ from the imported test.':
    'Open a CSV of the same duration from either list. Saved baselines last until you reload this tab.';
  }
  let changed=0;
  metrics.forEach(([key,,unit],i)=>{
   const cells=rows[i].cells,a=base[key],b=test[key],d=delta(a,b);
   cells[1].textContent=a.toFixed(2)+suffix(unit);
   cells[2].textContent=b.toFixed(2)+suffix(unit);
   cells[3].textContent=(d>0?'+':d<0?'−':'')+Math.abs(d).toFixed(2)+suffix(unit==='%'?'pp':unit);
   rows[i].classList.toggle('different',d!==0);
   if(d&&key!=='rainSeconds')changed++;
  });
  const result=changed===0?'All driving measures match at the precision shown.':
   changed===1?'One driving measure differs.':changed+' driving measures differ.';
  get('Finding').textContent=result+(continuous?
   ' The speed model uses throttle changes with zero brake input. Weather only keeps the dry driving pattern.':
   ' Weather alone does not change the scripted driver.');
  get('Pin').textContent=options[1].value==='current'?'Use current as baseline':'Use test as baseline';
 }
 options.forEach((select,i)=>{
  const name=slots[i],file=get(name+'File');
  select.onchange=()=>{
   requests[i]++;
   if(select.value==='browse'){
    select.value=prior[i];
    file.click();
    return;
   }
   if(!i)saved.base=select.value;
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
    const summary=continuous?summarizeDriveCSV(text):summarizeCSV(text);
    if(continuous&&summary.duration!==current.summary.duration){
     throw Error('Choose a '+current.summary.duration+'-second drive to match the current duration.');
    }
    saved[name]={summary,name:source.name};
    select.querySelector('[value=file]').hidden=false;
    select.value='file';
    if(!i)saved.base='file';
    showError('');render();
   }catch(e){
    if(request===requests[i])showError('Could not load '+source.name+'. '+e.message+' The comparison is unchanged.');
   }
  };
 });
 get('Back').onclick=()=>hide();
 get('SpeedCSV').onclick=()=>download('DriverScope-speed-comparison.csv',speedComparisonCSV(...compared));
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
  open(trace,mode,rig,run=null){
   continuous=!!run;
   if(continuous){
    current=analyzeDrive(run,mode,rig);
    example=analyzeDrive(run,mode,rig,{dry:true});
    const {duration,hz}=current.summary;
    const baselines=memory.driveBaselines??={};
    saved=baselines[duration]??={base:'example'};
    get('ResultsScope').textContent=`${duration/60} min simulation · ${(duration*hz).toLocaleString('en-US')} samples at ${hz} Hz`;
    get('Basis').textContent=`The chart and table use the same ${hz} Hz simulation. Each sample covers ${1/hz} seconds. The table and peak use the whole drive, even when zoomed in. The peak shows the first sample with the largest speed deficit, or the largest increase if there is no deficit.`;
    get('Assumptions').textContent='The dry drive matches the current setup with weather cleared. Shading marks positive rain in the run named in the chart legend. Inspect a time by dragging or using the arrow keys. Imported files supply their own simulated values. These comparisons cannot measure human responses.';
   }else{
    current={summary:summarizeCSV(scenarioCSV(trace,mode,rig))};
    scriptExample??={summary:summarizeCSV(scenarioCSV(freshScenario(),'Manual',rig))};
    example=scriptExample;
    saved=memory.baselineStudy??={base:'example'};
    panel.querySelector('.enHint').textContent='Choose a DriverScope Analysis CSV from either list. A baseline saved here lasts until you reload this tab.';
    get('ResultsScope').textContent='38-second simulation · 1,140 frames per run';
    get('Basis').textContent='Values use the entire 38-second drive at 30 Hz. Each frame counts for 1/30 second.';
    get('Assumptions').textContent='The example uses manual control, daylight and clear weather. Changing the appearance alone keeps driving behaviour fixed. The summary reflects the supplied simulation fields. It cannot measure how a person would respond to weather.';
   }
   metrics=continuous?driveMetrics:scriptMetrics;
   panel.querySelector('tbody').innerHTML=metricRows(metrics);
   rows=panel.querySelectorAll('[data-metric]');
   panel.querySelector('h1').textContent=continuous?'Drive comparison':'Baseline comparison';
   get('Back').innerHTML=icon('fold')+(continuous?' Back to drive':' Back to scenario');
   chart.hidden=!continuous;
   get('SpeedCSV').hidden=!continuous;
   if(!continuous)chart.replaceChildren();
   options[0].querySelector('[value=example]').textContent=continuous?'Matched dry drive':'Clear day example';
   options[1].querySelector('[value=current]').textContent=continuous?'Current drive':'Current scenario';
   options[0].querySelector('[value=pinned]').hidden=!saved.pinned;
   options.forEach((select,i)=>{
    requests[i]++;
    select.querySelector('[value=file]').hidden=!saved[slots[i]];
    select.value=i?'current':saved.base;
   });
   showError('');panel.hidden=false;render();host.scrollTop=0;
   get('Back').focus({preventScroll:true});
  },
  close(){requests[0]++;requests[1]++}
 };
}
