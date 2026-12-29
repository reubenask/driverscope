import {PerspectiveCamera} from 'three';
import {aims,aimLens,pairPresets} from './coverage.js';
import {compare,keys,reportCSV} from './coverage-study.js';
import {placementWarning,assessSet} from './visibility.js';
import {duration,sample,chapters} from './motion.js';
import {icon} from './icons.js';
import {renderFeeds} from './lab-feeds.js';

const version='sedan-v4-3c1b252/scripted-grip/geometry-v5.1',hz=10,bins=duration*hz;
const ids=['A','B'],names=['Left eye','Right eye','Left palm','Right palm','Left instep','Right instep'];
const colors={visible:'#00877c',outside:'#8292a6',blocked:'#dc792a',invalid:'#be4565',unknown:'#aa96ce'};
const words={visible:'Visible',outside:'Out of frame',blocked:'Occluded',invalid:'Invalid',unknown:'Unknown'};
const storageKey='driverscope.v5.pair.1';
const pct=v=>v==null?'—':v.toFixed(1)+'%';
const pp=v=>v==null?'—':(v>0?'+':'')+v.toFixed(1)+' pp';
const sec=v=>v==null?'—':v.toFixed(1)+' s';
const label=key=>names[keys.indexOf(key)];
const blind=r=>r?.status==='blocked'||r?.status==='outside';
const events=m=>m.series.flatMap((r,i)=>blind(r)&&!blind(m.series[i-1])?[i]:[]);
function normalize({x,y,z,aim,target,fov}){
 if(target)aim=Object.keys(aims).find(id=>aims[id].every((v,i)=>v===target[i]));
 if(!Object.hasOwn(aims,aim)||[[x,-55,55],[y,15,140],[z,24,112],[fov,25,105]]
 .some(([v,min,max])=>!Number.isFinite(v)||v<min||v>max))throw Error('Invalid saved mount');
 return {x,y,z,aim,fov};
}
function defaults(){
 return Object.fromEntries(ids.map((id,i)=>[id,{lenses:pairPresets.slice(0,i+1).map(normalize),required:[...keys],view:i}]));
}
function load(){
 const data=JSON.parse(localStorage.getItem(storageKey));
 if(!data||data.version!==version)throw Error('Missing saved pair');
 return Object.fromEntries(ids.map(id=>{
  const {lenses,required,view}=data[id];
  if(![1,2].includes(lenses.length)||!Array.isArray(required)||!required.length||required.some(k=>!keys.includes(k)))throw Error();
  return [id,{lenses:lenses.map(normalize),required:keys.filter(k=>required.includes(k)),view:view===1&&lenses.length===2?1:0}];
 }));
}
export function cameraPair(memory,viewer){
 const pair=memory.cameras?.pair??defaults();
 if(!viewer?.length)return pair;
 return {...pair,Viewer:{lenses:viewer.map(s=>normalize(s.cfg))}};
}
export function lens(cfg,stage){
 const camera=new PerspectiveCamera(cfg.fov,16/9,.015,8);
 aimLens({cfg,camera});
 const target=aims[cfg.aim],position=camera.position.toArray();
 const warning=position.every((v,i)=>Math.abs(v-target[i])<1e-9)?'Aim coincides with lens':placementWarning(camera,stage);
 return {camera,warning,meta:{position,target,quaternion:camera.quaternion.toArray(),fov:cfg.fov,
  aspect:camera.aspect,near:camera.near,far:camera.far}};
}
function layout(id){
 return `<section data-side="${id}" class="labCard">
 <div class="camHeading"><b>${id}</b><select class="viewLens" aria-label="Setup ${id} preview lens"></select>
 <button class="cameraCount"></button><button class="editLens" title="Adjust the displayed lens in the 3D viewer">Edit in 3D</button></div>
 <div class="camFrame"><canvas class="feed" width="640" height="360" aria-label="Setup ${id} synchronized camera"></canvas><span class="feedState"></span></div>
 <div class="camWarning" role="alert" hidden></div>
 <details class="camConfig"><summary></summary>
 <div class="camMeta"></div><button class="copyViewer">Use current viewer cameras</button>
 <b>Required landmarks</b><div class="camRequired">${keys.map(k=>`<button data-need="${k}">${label(k)}</button>`).join('')}</div>
 </details>
 <div class="camScope"><strong></strong><span>0 s</span><span>38 s</span><span>Visible</span></div>
 <div class="camRows">${keys.map(k=>`<button data-key="${k}"><span>${label(k)}</span><span class="heat"></span><strong>—</strong></button>`).join('')}</div>
 <div class="camSummary"></div><div class="camFacts"></div>
 </section>`;
}
export function mountCameras(host,{stage,memory,params,getSensors,edit,download}){
 const saved=memory.cameras??={pair:defaults(),bin:0,key:'rightFoot'};
 const at=Number(params.get('time'));
 if(params.has('time')&&Number.isFinite(at))saved.bin=Math.max(0,Math.min(bins-1,Math.floor(at*hz)));
 if(keys.includes(params.get('point')))saved.key=params.get('point');
 let pair=saved.pair,rigs,frames,results,setups,rows,playing=false,origin,dirty=true;
 host.innerHTML=`<div id="camStudy">
 <div class="labIntro"><div><h1>Camera coverage &amp; placement</h1>
 <p>Compare clear sightlines to six points over the same 38 s drive.</p></div>
 <div class="labActions"><button id="savePair">Save pair</button><button id="restorePair">Restore</button>
 <button id="resetPairLab" title="Restore default pair">${icon('reset')} Reset</button>
 <button class="primary" id="exportPair" disabled>${icon('save')} CSV</button></div></div>
 <div id="camNotice" role="status" hidden></div>
 <div class="labCard camTransport"><button id="camPlay" aria-label="Play comparison">${icon('play')}</button>
 <output id="camTime"></output><input id="camScrub" aria-label="Matched time" type="range" min="0" max="${bins-1}" value="${saved.bin}">
 <span id="camChapter"></span><span id="camRun" role="status"></span>
 <button id="camSplit" aria-expanded="false" aria-controls="camStrip">${icon('split')} Pair</button>
 <div id="camStrip" hidden>${ids.map(id=>`<div><canvas width="320" height="180" aria-label="Setup ${id}"></canvas><b>${id}</b></div>`).join('')}</div></div>
 <div class="camLegend">${Object.keys(words).map(k=>`<span style="--swatch:${colors[k]}">${words[k]}</span>`).join('')}<em>Each row combines all lenses in its setup. Select a point or time.</em></div>
 <div class="camPair">${ids.map(layout).join('')}</div>
 <div class="camDelta labCard"></div>
 <p class="labNote">Geometric visibility only. A clear point says nothing about visible body area, sensor detection or compliance. The stylized cabin uses simplified obstructions and excludes the translucent shell. Mount warnings check the optical center at the initial pose. Each sample represents the next 0.1 s. Gaps count only known occlusions and out-of-frame time. Partial coverage is a lower bound over all 380 samples. Changes are in percentage points (pp).</p>
 </div>`;
 const $=s=>host.querySelector(s),study=$('#camStudy'),play=$('#camPlay'),slider=$('#camScrub'),notice=$('#camNotice');
 const side=id=>$('[data-side='+id+']');
 $('#camSplit').onclick=()=>{
  const strip=$('#camStrip');
  strip.hidden=!strip.hidden;$('#camSplit').setAttribute('aria-expanded',!strip.hidden);dirty=true;
 };
 function message(text){notice.hidden=!text;notice.textContent=text}
 function pause(){
  playing=false;play.innerHTML=icon('play');play.setAttribute('aria-label','Play comparison');
 }
 function seek(bin){
  saved.bin=Math.max(0,Math.min(bins-1,Math.round(bin)));dirty=true;
 }
 function jump(t){pause();seek(t*hz);slider.focus({preventScroll:true})}
 slider.oninput=()=>{pause();seek(+slider.value)};
 play.onclick=()=>{
  if(playing)return pause();
  if(saved.bin===bins-1)seek(0);
  playing=true;origin=performance.now()-saved.bin*1000/hz;
  play.innerHTML=icon('pause');play.setAttribute('aria-label','Pause comparison');
 };
 $('#savePair').onclick=()=>{
  try{localStorage.setItem(storageKey,JSON.stringify({version,...pair}));message('Both setups saved in this browser.')}
  catch{message('Browser storage unavailable. Export the CSV to keep a record.')}
 };
 $('#restorePair').onclick=()=>{
  try{saved.pair=pair=load()}catch{return message('No compatible pair saved in this browser.')}
  start();message('Saved pair restored.');
 };
 $('#resetPairLab').onclick=()=>{saved.pair=pair=defaults();seek(0);start()};
 $('#exportPair').onclick=()=>download('DriverScope-v5-coverage.csv',reportCSV({setups,frames,hz,version}));

 function configure(id){
  const card=side(id),q=s=>card.querySelector(s),p=pair[id],n=p.lenses.length;
  const view=q('.viewLens');
  q('.camScope strong').textContent=n===1?'Single lens':'Dual-lens union';
  view.innerHTML=p.lenses.map((cfg,i)=>`<option value="${i}">Lens ${i+1} · ${cfg.aim}</option>`).join('');
  view.value=p.view;view.disabled=n===1;
  view.onchange=()=>{p.view=+view.value;dirty=true;configure(id)};
  q('.cameraCount').textContent=n===1?'+ Lens 2':'− Lens 2';
  q('.cameraCount').onclick=()=>{
   if(n===1){p.lenses.push(normalize(pairPresets[1]));p.view=1}
   else{p.lenses.pop();p.view=0}
   start();
  };
  q('.editLens').onclick=()=>{
   pause();
   edit(p.lenses[p.view],saved.bin/hz,sensors=>{
    if(sensors?.length===1)p.lenses[p.view]=normalize(sensors[0].cfg);
    else if(sensors?.length===2){p.lenses=sensors.map(s=>normalize(s.cfg));p.view=0}
   });
  };
  const cfg=p.lenses[p.view];
  q('summary').textContent=`${cfg.fov}° FOV · ${cfg.x}, ${cfg.y}, ${cfg.z} cm · ${p.required.length} required`;
  q('.camMeta').textContent=rigs[id].map(({meta:m},j)=>`Lens ${j+1} · XYZ (m) ${m.position.join(', ')} · aim (m) ${m.target.join(', ')} · vertical ${m.fov}° · XYZW ${m.quaternion.map(x=>x.toFixed(5)).join(', ')}`).join('\n');
  const warnings=rigs[id].map(({warning},i)=>warning?`Lens ${i+1} invalid · ${warning}`:'').filter(Boolean);
  q('.camWarning').hidden=!warnings.length;q('.camWarning').textContent=warnings.join(' · ');
  q('.copyViewer').disabled=!getSensors();
  q('.copyViewer').onclick=()=>{p.lenses=getSensors().map(s=>normalize(s.cfg));p.view=0;start()};
  for(const b of card.querySelectorAll('[data-need]')){
   const k=b.dataset.need,on=p.required.includes(k);
   b.setAttribute('aria-pressed',on);b.disabled=on&&p.required.length===1;
   b.onclick=()=>{
    p.required=keys.filter(key=>key===k?!on:p.required.includes(key));
    setups[id].required=p.required;
    configure(id);summarize();
   };
  }
 }
 function summarize(){
  if(!results)return;
  const key=saved.key;
  for(const id of ids){
   const card=side(id),m=results[id][key],required=pair[id].required;
   const clear=frames.filter((_,i)=>required.every(k=>results[id][k].series[i].status==='visible')).length;
   for(const b of card.querySelectorAll('[data-key]')){
    const k=b.dataset.key;
    b.setAttribute('aria-pressed',k===key);
    b.classList.toggle('optional',!required.includes(k));
    b.title=label(k)+(required.includes(k)?' · required':' · optional');
   }
   const facts=card.querySelector('.camFacts');
   card.querySelector('.camSummary').textContent=`All ${required.length} required points visible together · ${sec(clear/hz)} of 38 s`;
   const starts=events(m);
   facts.innerHTML=`<div class="camTitle"><b>${label(key)} · ${pct(m.pct)}</b>
    <span>${m.cameras.length===1?'':'Lens 2 gain '+pp(m.gain)}</span></div>
    <div class="camNumbers">${Object.keys(words).map(k=>`<span>${words[k]}<b>${sec(m[k])}</b></span>`).join('')}</div>
    <button class="firstFail" ${m.first==null?'disabled':''}>First failure <b>${m.first==null?'None observed':sec(m.first)+' · '+m.reason}</b></button>
    <button class="longGap" ${m.start==null?'disabled':''}>Longest blind interval <b>${m.start==null?'None observed':sec(m.longest)+' · '+m.start.toFixed(1)+'–'+sec(m.end)}</b></button>
    <div class="camEvents" ${starts.length<2?'hidden':''}>${starts.length} blind intervals
    <button class="previousGap">Previous</button><button class="nextGap">Next</button></div>
    <div class="camNow"></div>`;
   facts.querySelector('.previousGap').onclick=()=>jump((starts.filter(i=>i<saved.bin).at(-1)??starts.at(-1))/hz);
   facts.querySelector('.nextGap').onclick=()=>jump((starts.find(i=>i>saved.bin)??starts[0])/hz);
   facts.querySelector('.firstFail').onclick=()=>jump(m.first);
   facts.querySelector('.longGap').onclick=()=>jump(m.start);
  }
  $('.camDelta').innerHTML=`<strong>B − A</strong>${keys.map(k=>`<button data-change="${k}" aria-pressed="${key===k}">${label(k)}<b>${pp(results.B[k].delta)}</b></button>`).join('')}`;
  for(const b of host.querySelectorAll('[data-change]'))b.onclick=()=>select(b.dataset.change);
  dirty=true;
 }
 function select(key){saved.key=key;summarize()}
 function complete(){
  results=compare(frames,hz,setups);
  for(const id of ids)for(const btn of side(id).querySelectorAll('[data-key]')){
   const k=btn.dataset.key,m=results[id][k];
   let start=0,stops=[];
   for(let i=1;i<=bins;i++)if(m.series[start].status!==m.series[i]?.status){
    stops.push(`${colors[m.series[start].status]} ${start/bins*100}% ${i/bins*100}%`);
    start=i;
   }
   btn.querySelector('.heat').style.background='linear-gradient(to right,'+stops.join(',')+')';
   btn.querySelector('.heat').innerHTML=events(m).map(i=>`<i style="left:${100*i/bins}%;background:${colors[m.series[i].status]}"></i>`).join('');
   btn.querySelector('strong').textContent=pct(m.pct);
   btn.disabled=false;
   btn.onclick=e=>{
    select(k);
    if(e.target.matches('.heat')){
     const rect=e.target.getBoundingClientRect();
     jump(Math.floor((e.clientX-rect.x)/rect.width*bins)/hz);
    }
   };
  }
  summarize();$('#exportPair').disabled=false;study.dataset.complete='yes';
  $('#camRun').textContent='380 bins · 10 Hz';
 }
 function poseAt(bin){
  const state=sample(bin/hz),pose=stage.driver.pose(state);
  stage.pedals.setPose(state);stage.wheel.setSteer(pose.steer);
  return pose;
 }
 function observations(pose){
  const data=assessSet(rows.map(r=>r.camera),pose,stage);
  const record=rows.map(({warning},i)=>warning?keys.map(key=>({key,status:'invalid',reason:warning})):data[i]);
  const mid=rigs.A.length;
  return {A:record.slice(0,mid),B:record.slice(mid)};
 }
 function start(){
  pause();message('');dirty=true;frames=[];results=null;
  study.dataset.complete='no';$('#exportPair').disabled=true;$('#camRun').textContent='Sampling…';
  stage.belt.visible=stage.seat.visible=true;stage.camModel.setVisibility(0);
  stage.updateSeat();poseAt(0);
  rigs={};setups={};$('.camDelta').textContent='Measuring both setups at identical poses…';
  for(const id of ids){
   rigs[id]=pair[id].lenses.map(cfg=>lens(cfg,stage));
   setups[id]={cameras:rigs[id].map(r=>r.meta),required:pair[id].required};
   configure(id);
   for(const b of side(id).querySelectorAll('[data-key]')){
    b.disabled=true;b.querySelector('.heat').style.background='';b.querySelector('.heat').replaceChildren();b.querySelector('strong').textContent='—';
   }
   side(id).querySelector('.camFacts').textContent='';side(id).querySelector('.camSummary').textContent='';
  }
  rows=ids.flatMap(id=>rigs[id]);
 }
 function paint(){
  dirty=false;
  const {key,bin}=saved,t=bin/hz;
  slider.value=bin;slider.style.setProperty('--fill',100*bin/(bins-1)+'%');
  study.style.setProperty('--at',100*bin/bins+'%');
  $('#camTime').textContent=sec(t);$('#camChapter').textContent=chapters.filter(c=>c[1]<=t).at(-1)[0];
  const pose=poseAt(bin),current=frames[bin]||observations(pose);
  const cameras=ids.map(id=>rigs[id][pair[id].view].camera);
  renderFeeds(stage,pose,cameras,ids.map(id=>side(id).querySelector('.feed')),(i,ctx)=>{
   const id=ids[i],q=s=>side(id).querySelector(s);
   const view=pair[id].view,reading=current[id][view].find(r=>r.key===key);
   if(reading?.point&&['visible','blocked'].includes(reading.status)){
    const v=reading.point.clone().project(cameras[i]);
    ctx.beginPath();ctx.arc((v.x+1)*320,(1-v.y)*180,10,0,Math.PI*2);
    ctx.lineWidth=6;ctx.strokeStyle='white';ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle=colors[reading.status];ctx.stroke();
   }
   q('.feedState').textContent=`Lens ${view+1} · ${label(key)} · ${words[reading?.status||'unknown']}`;
   if(!$('#camStrip').hidden){
    const thumb=host.querySelectorAll('#camStrip canvas')[i];
    thumb.getContext('2d').drawImage(ctx.canvas,0,0,320,180);
   }
   if(results){
    const m=results[id][key];
    const combined=m.cameras.length>1?'Combined '+words[m.series[bin].status].toLowerCase()+' · ':'';
    q('.camNow').textContent=`${sec(t)}  ·  `+combined+m.cameras.map((cam,j)=>{
     const r=cam.series[bin];
     return `L${j+1} ${r.status==='blocked'?'blocked by ':''}${r.reason}`;
    }).join('  /  ');
   }
  });
 }
 start();
 return {get exampleTime(){return saved.bin/hz},invalidate(){dirty=true},tick(now){
  if(!results){
   const until=performance.now()+22;
   do{frames.push(observations(poseAt(frames.length)))}while(frames.length<bins&&performance.now()<until);
   $('#camRun').textContent=`${frames.length} / ${bins} bins`;
   if(frames.length===bins)complete();
  }
  if(playing){
   const bin=Math.floor((now-origin)*hz/1000);
   if(bin!==saved.bin)seek(bin);
   if(bin>=bins)pause();
  }
  if(dirty)paint();
 }};
}
