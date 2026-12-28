import {createIllustration} from './posture-illustration.js';
import {chapters,duration,sample} from './motion.js';
import {gripName} from './grip.js';
import {icon} from './icons.js';

const styles=`
#fallback{position:fixed;inset:0;overflow:auto;background:#f0f5f8;font-variant-numeric:tabular-nums;color:var(--ink);outline:none}
#fallback .fbBar{display:flex;align-items:center;justify-content:space-between;padding:10px max(14px,3vw);gap:8px;background:#fff;border-bottom:1px solid var(--line)}
#fallback .fbBrand{display:flex;align-items:center;font-size:18px}
#fallbackRetry{color:var(--teal);font-size:13px;border:1px solid #bbd8d6;padding:0 12px}
#fallback section{max-width:1080px;margin:auto;padding:clamp(14px,3vh,34px) 20px}
#fallback h1{font-size:clamp(19px,2vw,25px);margin:0 0 6px}
#fallback p{font-size:13px;color:#4c6273;line-height:1.5}
#fallback .fbCard{background:white;border-radius:15px;border:1px solid #d9e5eb;box-shadow:var(--shadow);margin:15px 0;padding:18px}
#fallback .fbGrid{display:grid;grid-template-columns:minmax(0,1fr) 192px;align-items:center;gap:20px}
#fallback .fbDiagram{height:clamp(225px,45vh,390px);background:radial-gradient(ellipse,#f4fafa,white 73%)}
#fallback dl{margin:0;padding:6px 14px;background:#f5f9fa;border:1px solid var(--line);border-radius:12px}
#fallback dl div{padding:10px 0}
#fallback dl div+div{border-top:1px solid var(--line)}
#fallback dt{font-size:12px;color:#536b7b}
#fallback dd{margin:3px 0 0;font-weight:610}
#fallback .fbTransport{display:flex;align-items:center;gap:14px;margin:14px 0}
#fallbackPlay{height:38px;width:38px;flex:none;border-radius:50%;color:white;background:#132e40}
#fallbackPlay:hover{background:#007e73}
#fallback time{white-space:nowrap;font-weight:550;font-size:13px;min-width:10ch}
#fallbackTime{min-width:0;height:34px}
#fallback .fbScenes{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px}
#fallback .fbScenes button{background:#eef3f6;color:#344f61;font-size:12px;border:1px solid transparent}
#fallback .fbScenes button:hover{background:#e1edf1}
#fallback .fbScenes [aria-current=true]{color:#006b61;background:#e2f6f2;border-color:#84c7bf;font-weight:650}
@media(max-width:920px){#fallback .fbScenes{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:710px){
 #fallback section{padding:15px 12px}
 #fallback .fbBrand{font-size:16px}
 #fallback .fbCard{padding:12px;margin:12px 0}
 #fallback .fbGrid{display:block}
 #fallback .fbDiagram{height:clamp(145px,46vw,274px)}
 #fallback dl{display:grid;grid-template-columns:1fr 1fr;margin-top:10px;padding:5px 12px}
 #fallback dl div,#fallback dl div+div{padding:6px 0;border:none}
 #fallback .fbTransport{gap:10px;margin:10px 0}
 #fallback .fbScenes button{font-size:11px;height:38px;white-space:normal}
 #fallback p{font-size:12px}
}
@media(max-width:365px){#fallback .fbScenes{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;

// This view only reads the deterministic driving script. It does not call
// the visibility solver or substitute default camera results for missing data.
export function showFallback(){
 if(document.getElementById('fallback'))return;
 const root=document.createElement('div');
 root.id='fallback';
 root.tabIndex=-1;
 root.setAttribute('role','main');
 root.setAttribute('aria-labelledby','fallbackTitle');
 root.innerHTML=`<style>${styles}</style>
  <div class="fbBar"><a class="fbBrand brandHome" aria-label="DriverScope home" title="DriverScope home"></a>
   <button id="fallbackRetry">${icon('reset')}Retry 3D</button></div>
  <section>
   <h1 id="fallbackTitle">3D unavailable · 2D camera overview</h1>
   <p>The 3D scene could not load. ${window.BIN?.models?'Check your connection and choose':'Choose'} <strong>Retry 3D</strong>. If it still fails, try a browser with WebGL 2 enabled.</p>
   <div class="fbCard">
    <div class="fbGrid">
     <div class="fbDiagram"></div>
     <dl aria-label="Scripted driver signals">
      <div><dt>Gaze target</dt><dd></dd></div><div><dt>Eyes</dt><dd></dd></div>
      <div><dt>Hands on wheel</dt><dd></dd></div><div><dt>Right foot</dt><dd></dd></div>
     </dl>
    </div>
    <div class="fbTransport">
     <button id="fallbackPlay"></button><time></time>
     <input id="fallbackTime" type="range" min="0" max="${duration}" step="0.01" aria-label="Scripted time in seconds">
    </div>
    <div class="fbScenes" role="group" aria-label="Scripted scenarios">
     ${chapters.map(([name])=>'<button>'+name+'</button>').join('')}
    </div>
   </div>
   <p>Playback follows the 38-second simulation. The diagram is schematic. The six eye, palm and instep points cannot establish body-area visibility, sensor detection or compliance.</p>
   <p>These are example mounts. The 3D scene is needed to check your placements, compare sightlines and export coverage.</p>
  </section>`;
 const find=q=>root.querySelector(q);
 const brand=find('.fbBrand');
 brand.href=document.getElementById('brandHome').href;
 for(const node of document.querySelectorAll('header .logo,header .wordmark'))brand.append(node.cloneNode(true));
 if(!brand.childElementCount)brand.textContent='DriverScope';
 for(const node of document.querySelectorAll('body > :is(header,main,footer,dialog)')){
  if(node.open)node.close();
  node.hidden=node.inert=true;
 }
 document.body.append(root);
 // Stop shortcuts reaching the original viewer. Native button, slider
 // and scrolling behavior is preserved since no defaults are canceled.
 window.addEventListener('keydown',event=>event.stopPropagation(),true);
 find('#fallbackRetry').onclick=()=>location.reload();
 const draw=createIllustration(find('.fbDiagram'));
 const fields=root.querySelectorAll('dd'),buttons=root.querySelectorAll('.fbScenes button');
 const scrub=find('#fallbackTime'),play=find('#fallbackPlay'),clock=find('time');
 let t=0,playing=false,frame,previous,chapter;
 function render(at){
  t=Math.max(0,Math.min(duration,at));
  const state=sample(t);
  draw({mode:'cameras',state});
  [state.zone,state.eyeState,gripName(state),state.feet.right.state].forEach((s,i)=>{
   if(fields[i].textContent!==s)fields[i].textContent=s;
  });
  if(chapter!==state.chapter){
   buttons[chapter]?.removeAttribute('aria-current');
   chapter=state.chapter;
   buttons[chapter].setAttribute('aria-current','true');
  }
  scrub.value=t;
  scrub.style.setProperty('--fill',100*t/duration+'%');
  scrub.setAttribute('aria-valuetext',t.toFixed(2)+' seconds, '+chapters[state.chapter][0]);
  clock.textContent=t.toFixed(2)+' / '+duration+' s';
 }
 function tick(now){
  if(!playing)return;
  render(t+Math.min(.25,(now-previous)/1000));
  previous=now;
  if(t>=duration)pause();else frame=requestAnimationFrame(tick);
 }
 function pause(){
  cancelAnimationFrame(frame);
  playing=false;
  play.innerHTML=icon('play');play.setAttribute('aria-label','Play 2D simulation');
 }
 play.onclick=()=>{
  if(playing)return pause();
  if(t>=duration)render(0);
  playing=true;previous=performance.now();
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause 2D simulation');
  frame=requestAnimationFrame(tick);
 };
 scrub.oninput=()=>{pause();render(scrub.valueAsNumber)};
 buttons.forEach((b,i)=>b.onclick=()=>{pause();render(chapters[i][3])});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 const at=Number(new URLSearchParams(location.search).get('time'));
 pause();render(Number.isFinite(at)?at:0);
 document.body.dataset.ready='fallback';
 root.focus({preventScroll:true});
}
