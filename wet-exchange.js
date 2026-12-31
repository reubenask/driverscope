import {exchange,trajectoryXML,roadXML} from './wet-scenario-package.js';
import {carlaDocument,carlaSource} from './wet-carla-contract.js';
import {toCode} from './ar-recipe.js';

export function mountExchange(host,ctx,log){
 const root=document.createElement('section');
 root.className='panel wc-exchange';
 root.innerHTML=`<div class="overline">Offline · One source at a time</div>
  <h2>Scenario exchange</h2>
  <p>Open a setup saved in AR windscreen, a CARLA observer log or a DriverScope scenario package. Each file keeps its own clock.</p>
  <div class="actions"><button id="cxOpen">Open scenario JSON</button><input id="cxFile" type="file" accept=".json" hidden>
   <button id="cxLog">Use log above</button></div>
  <p id="cxError" role="alert" class="caution" hidden></p>
  <div id="cxDetails" hidden>
   <div id="cxStatus" role="status"></div><p id="cxBasis"></p>
   <div class="actions"><button class="primary" id="cxSave">Save scenario package</button>
    <button id="cxExtract"></button><button id="cxAdd">Add log to study</button>
    <a id="cxReplay" target="_blank" rel="noopener">Open in AR ↗</a></div>
   <details><summary>ASAM export and limitations</summary>
    <p id="cxQuality"></p><ul id="cxLoss"></ul>
    <div class="actions"><button id="cxPath">Trajectory catalog · .xosc</button><button id="cxRoad">Straight road · .xodr</button></div>
    <p>Experimental XML subset. A receiving tool must check the mapping before use. No XML import or simulator connection.</p>
   </details>
  </div>`;
 host.querySelector('.wc-carla').after(root);
 const q=id=>root.querySelector('#cx'+id);
 let pack,filename,disposed=false;
 function fail(err){q('Error').hidden=false;q('Error').textContent=err.message}
 function inspect(input,name){
  pack=exchange(input).pack;
  filename=name;
  const {mapping:m,setup_id:id,source,kind,script}=pack;
  const observer=kind==='observer';
  q('Status').textContent=[name,source,observer?'Frame IDs · capture seconds':script.duration_s+' s · '+script.events.length+' scripted items · '+id].join(' · ');
  q('Basis').textContent=observer?'Includes original rows in delivery order. A recorded log describes the simulator alone.':'The package keeps the programmed switches and question times. It contains no participant answers.';
  q('Quality').textContent=[m.xosc?'OpenSCENARIO XML '+m.xosc+' · '+m.ranges.length+' segments · '+m.exported_samples+' of '+m.total_samples+' points':'No trajectory',
   m.xodr?'OpenDRIVE '+m.xodr:'No road map'].join(' · ');
  q('Loss').replaceChildren(...[m.basis,...m.warnings].map(t=>{
   const li=document.createElement('li');li.textContent=t;return li;
  }));
  q('Path').disabled=!m.xosc;q('Road').disabled=!m.xodr;
  q('Add').hidden=!observer;
  q('Replay').hidden=true;
  if(!observer){
   const code=toCode(pack.payload);
   if(code.length<=6000){q('Replay').href='./?lab=ar&recipe='+code;q('Replay').hidden=false}
  }
  q('Extract').textContent=observer?'Extract CARLA log':'Extract AR setup';
  q('Details').hidden=false;
 }
 function clear(){
  pack=null;q('Details').hidden=true;q('Error').hidden=true;
  q('Replay').removeAttribute('href');
 }
 q('Log').onclick=()=>{
  clear();
  try{const current=log();inspect(current.data,current.filename)}catch(e){fail(e)}
 };
 q('Open').onclick=()=>q('File').click();
 q('File').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  clear();q('Log').disabled=q('Open').disabled=true;
  try{
   const raw=await carlaDocument(file);
   if(!disposed)inspect(raw,file.name);
  }catch(e){if(!disposed)fail(e)}
  finally{q('Log').disabled=q('Open').disabled=false}
 };
 q('Add').onclick=()=>{try{ctx.ingest(carlaSource(pack.payload,filename))}catch(e){fail(e)}};
 const save=(name,make,type='application/json')=>()=>{
  try{ctx.download(name,make(),type)}catch(e){fail(e)}
 };
 q('Save').onclick=save('driverscope-scenario.json',()=>JSON.stringify(pack));
 q('Extract').onclick=()=>save(pack.kind==='observer'?'carla-log.json':'ar-setup.json',()=>JSON.stringify(pack.payload))();
 q('Path').onclick=save('ego-trajectory.xosc',()=>trajectoryXML(pack),'application/xml');
 q('Road').onclick=save('straight-road.xodr',()=>roadXML(pack),'application/xml');
 return ()=>{disposed=true;pack=null};
}
