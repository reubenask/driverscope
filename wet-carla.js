import {carlaSource,carlaFixture,readCarla,carlaDocument,replayCarlaFixture} from './wet-carla-contract.js';
export {carlaSource,carlaFixture,readCarla,replayCarlaFixture};
import {mountExchange} from './wet-exchange.js';

export function mountCarla(host,ctx){
  const q=selector=>host.querySelector(selector);
  host.innerHTML='<section class="panel wc-carla">'+
    '<div class="line"><div><div class="overline">Analytical Workbench · Read only</div><h2>CARLA capture frames</h2></div><button id="carlaBack">Back to Sources</button></div>'+
    '<p>Inspect a local 0.9.16 export or replay a fictional packet stream. No simulator connection or vehicle control.</p>'+
    '<div class="actions"><button id="carlaOpen">Open JSON log</button><input id="carlaFile" type="file" accept=".json" hidden>'+
    '<button id="carlaStream">Play mock stream</button><button id="carlaExample">Download example</button></div>'+
    '<div class="wc-run"><div class="line"><strong id="carlaName"></strong><span id="carlaOrigin" class="badge"></span></div>'+
    '<div id="carlaData"></div><progress id="carlaProgress" aria-label="Mock snapshots received" hidden></progress><p id="carlaState" role="status"></p></div>'+
    '<p id="carlaError" class="caution" role="alert" hidden></p>'+
    '<div class="actions"><button class="primary" id="carlaAdd">Add source</button><small>Replays use capture time. Unlogged authority stays unknown.</small></div></section>'+
    '<details class="panel"><summary>Export format and interpretation</summary>'+
    '<p>One JSON log per simulator run, map and actor. Use the downloaded example as a template. Native recorder binaries and live data are unavailable. Use Sources for other tables.</p>'+
    '<p>Capture time is elapsed simulation time in seconds. Applied control needs a matching frame number. Steering is normalized from −1 to 1. Pedals range from 0 to 1. Human and machine requests require separate experiment logs.</p>'+
    '<p>Weather describes the simulated world. It does not measure cabin illumination, attention or human response. Vehicle coordinates are in the simulator world frame.</p></details>';
  let selected,stop,disposed=false,current;
  const cleanup=mountExchange(host,ctx,()=>{
    if(add.disabled)throw Error('Finish loading or select a valid log first.');
    return {data:current,filename:selected.filename};
  });
  const open=q('#carlaOpen'),add=q('#carlaAdd'),stream=q('#carlaStream'),progress=q('#carlaProgress'),error=q('#carlaError');
  const controls=(busy,playing=false)=>{
    open.disabled=add.disabled=busy;
    stream.disabled=busy && !playing;
    progress.hidden=!playing;
    stream.textContent=playing?'Stop mock stream':'Play mock stream';
  };
  function display(values){
    const box=q('#carlaData');
    box.replaceChildren(...values.map(([label,value])=>{
      const cell=document.createElement('div'),name=document.createElement('small'),data=document.createElement('strong');
      name.textContent=label;data.textContent=value??'Unknown';
      cell.append(name,data);return cell;
    }));
  }
  function show(source,log=current){
    current=log;
    selected=source;
    controls(false);
    q('#carlaName').textContent=source.label;
    q('#carlaOrigin').textContent=source.provenance;
    let min=Infinity,max=-Infinity,late=0,previous=-Infinity;
    for(const row of source.rows){
      min=Math.min(min,row[0]);max=Math.max(max,row[0]);
      if(row[0]<previous)late++;
      previous=row[0];
    }
    display([['Snapshots',source.rows.length],['Frame range',min+' – '+max],['Absent frames',max-min+1-source.rows.length],['Out of order',late]]);
    q('#carlaState').textContent=source.filename+' · '+(source.rateHz?source.rateHz+' Hz':'Rate unknown')+' · '+(source.anchors.length?'Clock anchored':'Clock unknown');
  }
  function fail(err){error.hidden=false;error.textContent=err.message}
  const example=carlaFixture();
  show(carlaSource(example,'synthetic-carla.json'),example);
  open.onclick=()=>q('#carlaFile').click();
  q('#carlaFile').onchange=async event=>{
    const file=event.target.files[0];event.target.value='';
    if(!file)return;
    error.hidden=true;
    controls(true);
    try {const log=await carlaDocument(file);if(!disposed)show(carlaSource(log,file.name),log)}
    catch(err){if(!disposed){fail(err);controls(false);add.disabled=true}}
  };
  q('#carlaExample').onclick=()=>{
    const a=document.createElement('a');
    const url=URL.createObjectURL(new Blob([JSON.stringify(carlaFixture(),null,2)],{type:'application/json'}));
    a.href=url;a.download='synthetic-carla.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000);
  };
  stream.onclick=()=>{
    if(stop){stop();stop=null;show(selected);return}
    error.hidden=true;
    controls(true,true);
    q('#carlaOrigin').textContent='SIMULATED';
    q('#carlaName').textContent='Synthetic route · Local replay';
    q('#carlaState').textContent='Frame 119 arrives after 120. Frame 121 is absent.';
    stop=replayCarlaFixture((row,n,total)=>{
      progress.max=total;progress.value=n;
      display([['Received',n+' / '+total],['Capture frame',row.frame],['Capture time',row.elapsed_seconds+' s'],['Weather',row.weather]]);
    },log=>{stop=null;show(carlaSource(log,'synthetic-carla.json'),log)});
  };
  add.onclick=()=>{try{ctx.ingest(selected)}catch(err){fail(err)}};
  q('#carlaBack').onclick=()=>ctx.go('sources');
  return ()=>{disposed=true;stop?.();cleanup()};
}
