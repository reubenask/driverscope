const thresholdMs=750;
const finite=Number.isFinite;
const round=n=>Math.round(n*1e5)/1e5;

// Deliberately separate synthetic coordinates from any device preview.
export function headZone(yaw,neutral,band=15){
  if(![yaw,neutral,band].every(finite) || band<=0)return null;
  return yaw<neutral-band?'Left':yaw>neutral+band?'Right':'Forward';
}
export function cameraFixture(neutral=0,id=crypto.randomUUID()){
  if(!finite(neutral) || Math.abs(neutral)>45)throw Error('Use a synthetic neutral yaw between −45° and 45°.');
  const headers=['time_s','frame','head_yaw','head_pitch','head_zone','head_x','head_y','head_z','right_wrist_x','right_wrist_y','right_wrist_z','head_valid','wrist_valid','quality','sample_age_ms'];
  const unit=['s','frame','deg','deg','label','m','m','m','m','m','m','flag','flag','label','ms'];
  const rows=[];
  for(let f=0;f<120;f++){
    if(f===47)continue;
    const t=f/20,occluded=f>=21&&f<26,stale=f===64;
    const yaw=round(24*Math.sin(t*1.65)),head=!stale && !occluded;
    rows.push([t,f,occluded?null:yaw,occluded?null:round(3*Math.cos(t)),head?headZone(yaw,neutral):null,
      occluded?null:round(.05*Math.sin(t)),occluded?null:1.16,occluded?null:-1.55,
      round(.36+.02*Math.sin(t*2)),.76,-1.15,Number(head),Number(!stale),
      stale?'Stale':occluded?'Head occluded':'Available',stale?950:40]);
  }
  return {id,label:'Synthetic head and wrist',filename:'synthetic-landmarks.csv',category:'body',provenance:'SIMULATED',sheet:'Fictional 3D points',
    headers,rows,timeIndex:0,timeUnit:'s',rateHz:20,anchors:[{local:0,study:0}],
    channels:headers.map((key,column)=>({key,column,unit:unit[column],validityIndex:column>=2&&column<=7?11:column>=8&&column<=10?12:null})).slice(1),
    spatial:{frame:'camera',axes:'xyz',calibrated:true,width:null,height:null},
    calibration:{neutralYawDeg:neutral,zoneHalfWidthDeg:15,staleMs:thresholdMs,origin:'Synthetic camera'}};
}

// Presentation timing is not evidence of sensor capture, gaze, pose or dropped hardware frames.
export function frameTiming(previous,meta,now){
  const n=Number.isSafeInteger(meta.presentedFrames)?meta.presentedFrames:null;
  const delta=n!=null && previous?.count!=null?n-previous.count:null;
  return {count:n,media:finite(meta.mediaTime)?meta.mediaTime:null,captureMs:finite(meta.captureTime)?meta.captureTime:null,
    callbackMs:now,skipped:n==null?null:(previous?.skipped??0)+Math.max(0,(delta??1)-1)};
}
export function staleFrame(timing,now){
  return !timing || now-timing.callbackMs>thresholdMs;
}
const closeTracks=stream=>stream?.getTracks().forEach(track=>track.stop());
const failures={
  NotAllowedError:'Camera permission denied. Import landmarks or a local video instead.',
  NotFoundError:'No matching camera was found.',
  NotReadableError:'Camera unavailable. It may be in use elsewhere.',
  SecurityError:'Camera access is blocked in this browser.',
  AbortError:'Camera request interrupted.'
};

// Device access is injected so denial, disconnect and late permission can be tested without hardware.
export function cameraSession({video,request,status,timing,now=()=>performance.now(),poll=setInterval,clear=clearInterval}){
  let generation=0,stream,timer,frameId,last,detach=()=>{};
  function stop(message='Preview stopped. No recording was saved.'){
    generation++;
    detach();detach=()=>{};
    if(timer!=null)clear(timer);
    if(frameId!=null)video.cancelVideoFrameCallback?.(frameId);
    timer=frameId=last=null;
    const previous=stream;
    stream=null;
    closeTracks(previous);
    video.pause();
    video.srcObject=null;
    timing(null,false);
    status('off',message);
  }
  async function start(consent){
    if(consent!==true)return;
    stop();
    const token=generation;
    status('pending','Waiting for permission…');
    if(!request){stop('Camera unavailable. Use a secure browser with camera support.');return}
    try{
      const acquired=await request({audio:false,video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:15,max:20}}});
      if(token!==generation){closeTracks(acquired);return}
      stream=acquired;
      const tracks=stream.getVideoTracks();
      if(!tracks.length || tracks.some(track=>track.readyState==='ended')){
        stop('No active video track.');return;
      }
      const disconnect=()=>{if(token===generation)stop('Camera disconnected. Preview released.')};
      tracks.forEach(t=>t.addEventListener('ended',disconnect));
      detach=()=>tracks.forEach(t=>t.removeEventListener('ended',disconnect));
      video.srcObject=stream;
      await video.play();
      if(token!==generation)return;
      const onFrame=(time,meta)=>{
        if(token!==generation)return;
        last=frameTiming(last,meta,time);
        frameId=video.requestVideoFrameCallback(onFrame);
      };
      if(typeof video.requestVideoFrameCallback==='function'){
        frameId=video.requestVideoFrameCallback(onFrame);
        timer=poll(()=>{
          if(token===generation)timing(last,staleFrame(last,now()) || tracks.some(t=>t.muted));
        },250);
        status('live','Local preview only. No recording or landmark inference.');
      }else status('live','Preview only. This browser does not expose frame timestamps.');
    }catch(err){
      if(token===generation)stop(failures[err.name]??'Could not start camera preview.');
    }
  }
  return {start,stop};
}

export function mountCamera(host,ctx){
  host.innerHTML='<section class="panel"><div class="line"><div><div class="overline">Analytical Workbench · Local inputs</div><h2>Camera observations</h2></div><button id="cameraBack">Back to Sources</button></div>'+
    '<p>Review supplied landmarks or attach an authorized video on its own clock. Use Synchronize to align the sources.</p>'+
    '<div class="actions"><button id="cameraCsv">Import landmarks</button><button id="cameraVideo">Choose local video</button></div></section>'+
    '<section class="panel"><div class="line"><h2>Head direction and wrist position</h2><span class="badge">SIMULATED</span></div>'+
    '<p>Explore six seconds of fictional camera coordinates. The head is occluded for five frames. Frame 47 is missing and frame 64 is stale.</p>'+
    '<div class="actions"><label>Neutral head yaw (°)<input id="cameraNeutral" type="number" step="any" min="-45" max="45" value="0" required></label>'+
    '<button id="cameraAdd" class="primary">Add simulated landmarks</button></div>'+
    '<small>Left and right begin beyond 15° from the synthetic neutral pose. These illustrative zones describe head direction only. Wrist position does not establish wheel contact.</small></section>'+
    '<details id="cameraPanel" class="panel"><summary>Optional local camera preview</summary>'+
    '<p>Video only. No audio, storage, upload or automatic analysis. Stop, close this section or leave this view to release the camera.</p>'+
    '<label class="wc-consent"><input type="checkbox" id="cameraConsent">I have permission to preview this camera locally.</label>'+
    '<div class="actions"><button id="cameraStart" disabled>Start preview</button><button id="cameraStop" disabled>Stop</button></div>'+
    '<p id="cameraStatus" role="status">Camera off.</p>'+
    '<video id="cameraFeed" aria-label="Local camera preview" muted playsinline disablepictureinpicture hidden></video>'+
    '<p id="cameraTiming" hidden></p>'+
    '<small>Timing describes browser presentation. Missed callbacks do not establish camera frame loss. MediaPipe models are not installed. No gaze, pupil, hand contact or workload is estimated.</small></details>';
  const q=selector=>host.querySelector(selector);
  const panel=q('#cameraPanel'),video=q('#cameraFeed'),start=q('#cameraStart'),stop=q('#cameraStop'),consent=q('#cameraConsent'),timing=q('#cameraTiming');
  const session=cameraSession({
    video,
    request:navigator.mediaDevices?.getUserMedia?constraints=>navigator.mediaDevices.getUserMedia(constraints):null,
    status(state,message){
      const busy=state!=='off';
      video.hidden=state!=='live';
      start.disabled=true;stop.disabled=!busy;
      consent.disabled=busy;
      consent.checked=busy;
      q('#cameraStatus').textContent=message;
    },
    timing(frame,stale){
      timing.hidden=!frame && !stale;
      timing.textContent=!frame?(stale?'Waiting for a frame…':''):
        (stale?'Stale frame · ':'')+'Media '+(frame.media==null?'unknown':frame.media.toFixed(3)+' s')+
        ' · Capture '+(frame.captureMs==null?'unknown':frame.captureMs.toFixed(1)+' ms')+' · Skipped callbacks '+(frame.skipped??'unknown');
    }
  });
  const close=()=>session.stop();
  const visibility=()=>{if(document.hidden)close()};
  document.addEventListener('visibilitychange',visibility);
  panel.ontoggle=()=>{if(!panel.open)close()};
  consent.onchange=()=>{start.disabled=!consent.checked};
  start.onclick=event=>{
    if(event.isTrusted && panel.open && !document.hidden && !start.disabled && consent.checked)session.start(true);
  };
  stop.onclick=close;
  q('#cameraVideo').onclick=()=>{close();ctx.videoInput()};
  q('#cameraCsv').onclick=()=>{ctx.go('sources');ctx.openFiles('body')};
  q('#cameraBack').onclick=()=>ctx.go('sources');
  q('#cameraAdd').onclick=()=>{
    const field=q('#cameraNeutral');
    if(!field.reportValidity())return;
    try{ctx.ingest(cameraFixture(field.valueAsNumber))}
    catch(err){ctx.notice(err.message,true)}
  };
  return ()=>{document.removeEventListener('visibilitychange',visibility);panel.ontoggle=null;close()};
}
