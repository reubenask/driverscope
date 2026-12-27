// Both runs use the same elapsed clock. Sample i represents [i/hz, (i+1)/hz).
const pad=n=>String(n).padStart(2,'0');
const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
const instant=t=>clock(t)+t.toFixed(1).slice(-2);
const speed=v=>v.toFixed(2)+' km/h';
function difference(v){
 if(Math.abs(v)<1e-9)return speed(0);
 const sign=v<0?'−':'+';
 return Math.abs(v)<.005?(v<0?'>':'<')+sign+speed(.01):sign+speed(Math.abs(v));
}

// Find positive rain samples, including partial fades. The shaded spans
// indicate presence, while the cursor reports the actual sampled intensity.
function rainSpans(values){
 const spans=[];
 for(let i=0;i<values.length;i++){
  if(values[i]<=0)continue;
  const start=i;
  while(i+1<values.length&&values[i+1]>0)i++;
  spans.push({start,end:i+1});
 }
 return spans;
}

function measure(a,b){
 let lowest=Infinity,highest=-Infinity,slow=0,fast=0,slowAt=0,fastAt=0;
 for(let i=0;i<a.length;i++){
  lowest=Math.min(lowest,a[i],b[i]);
  highest=Math.max(highest,a[i],b[i]);
  const diff=b[i]-a[i];
  // Keep the first sample on a plateau, ignoring floating-point noise.
  if(diff<slow-1e-9){slow=diff;slowAt=i}
  if(diff>fast+1e-9){fast=diff;fastAt=i}
 }
 const step=[1,2,5,10,20,50,100].find(s=>s*4>=highest-lowest)??Math.ceil((highest-lowest)/4);
 const low=Math.max(0,Math.floor((lowest-.2)/step)*step);
 const high=Math.max(low+2*step,Math.ceil((highest+.2)/step)*step);
 return {low,high,step,peak:slow||fast,at:slow?slowAt:fastAt};
}

export function renderDriveChart(host,base,test){
 const {duration,hz}=test,a=base.speeds,b=test.speeds;
 const {low,high,step,peak,at}=measure(a,b);
 const useBase=!test.rain.some(v=>v>0)&&base.rain.some(v=>v>0);
 const rain=useBase?base.rain:test.rain,source=useBase?'Baseline':'Test';
 const spans=rainSpans(rain);
 const windows=spans.map(({start,end})=>({
  from:Math.max(0,Math.floor(start/hz)-15),
  to:Math.min(duration,Math.ceil(end/hz)+30)
 })).filter(({from,to})=>from>0||to<duration);
 const whole={from:0,to:duration};
 const title=peak<0?'Peak slowdown':'Peak increase';
 host.innerHTML=`<section class="enDriveChart labCard" aria-label="Speed comparison">
  <div class="enDriveHeading">
   <div><h2>Speed <span>(km/h)</span></h2>
    <div class="enDrivePeak">${peak?title+' <b>'+difference(peak)+'</b> at '+instant(at/hz):'Speeds match throughout the drive.'}<span hidden> · full drive</span></div>
   </div>
   <div class="enDriveZoom" ${windows.length?'':'hidden'}>
    <select aria-label="Rain interval" ${windows.length>1?'':'hidden'}>${windows.map(({from,to})=>
     `<option>${clock(from)}–${clock(to)}</option>`).join('')}</select>
    <div class="enModes" role="group" aria-label="Chart range">
     <button data-drive-range="focus">Rain window</button>
     <button data-drive-range="full">Full drive</button>
    </div>
   </div>
  </div>
  <div class="enDrivePlot">
   <div class="enDriveGrid" aria-hidden="true"></div>
   <svg viewBox="0 0 1000 140" preserveAspectRatio="none" aria-hidden="true">
    <polyline class="enTestLine"/><polyline class="enBaseLine"/>
   </svg>
   <div class="enDriveCursor" role="slider" aria-label="Inspect speed and rain at elapsed time"
    tabindex="0"><i><b></b><b></b></i></div>
  </div>
  <div class="enDriveReadings">
   <b class="enDriveTime"></b>
   <span>Baseline <b class="enDriveBase"></b></span>
   <span>Test <b class="enDriveTest"></b></span>
   <span>Test − baseline <b class="enDriveDelta"></b></span>
   <span>${source} rain <b class="enDriveRain"></b></span>
  </div>
 </section>`;
 const get=selector=>host.querySelector(selector);
 const slider=get('.enDriveCursor'),cursor=get('.enDriveCursor i');
 const focus=get('[data-drive-range=focus]'),full=get('[data-drive-range=full]');
 const select=get('.enDriveZoom select');
 const readouts=['Time','Base','Test','Delta','Rain'].map(name=>get('.enDrive'+name));
 const y=v=>(high-v)/(high-low);
 let first,last,current;
 const x=i=>(i-first)/(last-first);
 function inspect(index){
  current=Math.max(first,Math.min(last-1,index));
  const i=current,t=i/hz;
  cursor.style.left=x(i)*100+'%';
  cursor.children[0].style.top=y(a[i])*100+'%';
  cursor.children[1].style.top=y(b[i])*100+'%';
  const intensity=rain[i]>0&&rain[i]<.05?'<0.1%':Number(rain[i].toFixed(1))+'%';
  const readings=[instant(t),speed(a[i]),speed(b[i]),difference(b[i]-a[i]),intensity];
  readouts.forEach((element,j)=>element.textContent=readings[j]);
  slider.setAttribute('aria-valuenow',t);
  slider.setAttribute('aria-valuetext',`${t} seconds, baseline ${readings[1]}, test ${readings[2]}, change ${readings[3]}, ${source} rain ${intensity}`);
 }
 function show(zoom){
  const {from,to}=zoom?windows[select.selectedIndex]:whole;
  first=from*hz;last=to*hz;
  focus.setAttribute('aria-pressed',zoom);
  full.setAttribute('aria-pressed',!zoom);
  slider.setAttribute('aria-valuemin',from);
  slider.setAttribute('aria-valuemax',(last-1)/hz);
  let grid='';
  for(const {start,end} of spans){
   const left=Math.max(first,start),right=Math.min(last,end);
   if(right>left)grid+=`<i style="left:${100*x(left)}%;width:${100*(x(right)-x(left))}%"></i>`;
  }
  for(let v=low;v<=high;v+=step){
   grid+=`<span style="top:${100*y(v)}%"><b>${v}</b></span>`;
  }
  const intervals=(to-from)%4===0?4:6;
  for(let j=0;j<=intervals;j++){
   const t=Math.round(from+(to-from)*j/intervals);
   grid+=`<small class="${intervals===6&&j%2?'enDriveMinor':''}" style="left:${100*x(t*hz)}%">${clock(t)}</small>`;
  }
  get('.enDriveGrid').innerHTML=grid;
  function draw(selector,values){
   const points=[];
   for(let i=first;i<last;i++)points.push((1000*x(i)).toFixed(2)+','+(140*y(values[i])).toFixed(2));
   points.push('1000,'+(140*y(values[last-1])).toFixed(2));
   get(selector).setAttribute('points',points.join(' '));
  }
  draw('.enBaseLine',a);
  draw('.enTestLine',b);
  const inRange=i=>i>=first&&i<last;
  get('.enDrivePeak span').hidden=!peak||inRange(at);
  inspect(inRange(current)?current:peak&&inRange(at)?at:Math.floor((first+last)/2));
 }
 focus.onclick=select.onchange=()=>show(true);
 full.onclick=()=>show(false);
 slider.onkeydown=e=>{
  const targets={Home:first,End:last-1,PageUp:current+5*hz,PageDown:current-5*hz,
   ArrowLeft:current-1,ArrowDown:current-1,ArrowRight:current+1,ArrowUp:current+1};
  if(!Object.hasOwn(targets,e.key))return;
  e.preventDefault();inspect(targets[e.key]);
 };
 function locate(event){
  const {left,width}=slider.getBoundingClientRect();
  inspect(Math.round(first+(last-first)*(event.clientX-left)/width));
 }
 slider.onpointerdown=e=>{
  slider.setPointerCapture(e.pointerId);
  slider.focus({preventScroll:true});locate(e);
 };
 slider.onpointermove=e=>{if(e.pointerType==='mouse'||slider.hasPointerCapture(e.pointerId))locate(e)};
 show(windows.length===1&&(!peak||at/hz>=windows[0].from&&at/hz<windows[0].to));
}
