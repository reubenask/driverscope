import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cameraFixture,cameraSession,frameTiming,headZone,staleFrame} from '../wet-camera.js';
import {prepareSource,snapshot,windows} from '../wet-time.js';
import {blankStudy} from '../wet-example.js';
import {writeJSON,readTables} from '../wet-io.js';

function setup(request){
  const events=[],listeners=new Set();
  let stopped=0,active=false,timer=null,callback=null;
  const track={
    muted:false,readyState:'live',
    stop(){stopped++;track.readyState='ended'},
    addEventListener(type,fn){assert.equal(type,'ended');listeners.add(fn)},
    removeEventListener(type,fn){assert.equal(type,'ended');listeners.delete(fn)}
  };
  const stream={getVideoTracks:()=>[track],getTracks:()=>[track]};
  const video={
    srcObject:null,async play(){active=true},pause(){active=false},
    requestVideoFrameCallback(fn){callback=fn;return 0},cancelVideoFrameCallback(id){assert.equal(id,0);callback=null}
  };
  const session=cameraSession({
    request:request===false?null:request||(()=>Promise.resolve(stream)),video,
    status:(...args)=>events.push(args),timing:(...args)=>events.push(['timing',...args]),
    now:()=>1200,poll:fn=>{timer=fn;return 0},clear:id=>{assert.equal(id,0);timer=null}
  });
  const clean=()=>{
    assert.equal(active,false);assert.equal(video.srcObject,null);assert.equal(listeners.size,0);
    assert.equal(timer,null);assert.equal(callback,null);
  };
  return {events,session,track,stream,video,listeners,clean,stopped:()=>stopped,fire:(...args)=>callback(...args),poll:()=>timer()};
}

test('no device call before affirmative consent and no microphone in requested constraints',async()=>{
  let count=0;
  const f=setup(opts=>{count++;assert.equal(opts.audio,false);assert.equal(opts.video.frameRate.max,20);return f.stream});
  await f.session.start(false);
  await f.session.start('true');
  assert.equal(count,0);
  await f.session.start(true);
  assert.equal(count,1);
  assert.equal(f.events.at(-1)[0],'live');
  f.session.stop();
  f.session.stop();
  assert.equal(f.stopped(),1);
  f.clean();
});

test('denial, no camera, unavailable API and unreadable devices return to a closed preview',async()=>{
  for(const [name,message] of [['NotAllowedError',/denied/],['NotFoundError',/No matching/],['NotReadableError',/unavailable/],['SecurityError',/blocked/]]){
    const fixture=setup(()=>Promise.reject({name}));
    await fixture.session.start(true);
    assert.match(fixture.events.at(-1)[1],message);
    fixture.clean();
  }
  const fixture=setup(false);
  await fixture.session.start(true);
  assert.match(fixture.events.at(-1)[1],/unavailable/);
  fixture.clean();
});

test('disconnect, already ended and failed playback release tracks and callbacks',async()=>{
  const f=setup();
  await f.session.start(true);
  for(const listener of f.listeners)listener();
  assert.equal(f.stopped(),1);
  assert.match(f.events.at(-1)[1],/disconnected/);
  f.clean();
  for(const fail of ['before','playback']){
    const failed=setup();
    if(fail==='before')failed.track.readyState='ended';
    else failed.video.play=async()=>{throw new Error('test playback error')};
    await failed.session.start(true);
    assert.equal(failed.stopped(),1);
    failed.clean();
  }
});

test('permission arriving after dismissal never starts preview and all late tracks stop',async()=>{
  let grant;
  const f=setup(()=>new Promise(resolve=>{grant=resolve}));
  const pending=f.session.start(true);
  assert.equal(f.events.at(-1)[0],'pending');
  f.session.stop();
  grant(f.stream);
  await pending;
  assert.equal(f.stopped(),1);
  assert.equal(f.events.some(([stage])=>stage==='live'),false);
  f.clean();
});

test('timing separates missing capture time from callback count, staleness and media timestamps',async()=>{
  const a=frameTiming(null,{presentedFrames:3,mediaTime:0},120);
  const b=frameTiming(a,{presentedFrames:7,mediaTime:.3,captureTime:370},420);
  assert.equal(a.captureMs,null);
  assert.equal(a.media,0);
  assert.equal(b.skipped,3);
  assert.equal(b.captureMs,370);
  assert.equal(staleFrame(b,1170),false);
  assert.equal(staleFrame(b,1171),true);
  const f=setup();
  await f.session.start(true);
  f.fire(100,{presentedFrames:0,mediaTime:0});f.poll();
  assert.equal(f.events.at(-1)[2],true);
  f.fire(1180,{presentedFrames:5,mediaTime:.15});f.poll();
  assert.equal(f.events.at(-1)[2],false);
  assert.equal(f.events.at(-1)[1].skipped,4);
  f.track.muted=true;f.poll();
  assert.equal(f.events.at(-1)[2],true);
  f.session.stop();
  f.clean();
});

test('simulated points retain gaps, stale and occluded intervals, calibration and source provenance on replay',async()=>{
  const source=cameraFixture(5);
  const study=blankStudy();study.sources.push(source);
  const restored=await readTables(new File([writeJSON(study)],'synthetic.json'));
  assert.deepEqual(restored.study.sources[0],source);
  const p=prepareSource(restored.study.sources[0]);
  assert.equal(p.quality.gaps,1);
  assert.deepEqual(p.quality.errors,[]);
  assert.equal(p.source.provenance,'SIMULATED');
  assert.equal(snapshot(p,47/20).rowIndex,null);
  const occluded=snapshot(p,21/20).values;
  assert.equal(occluded.quality,'Head occluded');
  assert.equal(occluded.head_yaw,null);
  assert.equal(occluded.head_zone,null);
  assert.equal(typeof occluded.right_wrist_x,'number');
  const stale=snapshot(p,64/20).values;
  assert.equal(stale.head_yaw,null);
  assert.equal(stale.right_wrist_x,null);
  assert.equal(stale.quality,'Stale');
  assert.equal(stale.sample_age_ms,950);
  assert.deepEqual(windows(p,0,6).map(w=>w.channels.head_yaw.count),[35,38,40]);
  assert.equal(headZone(21,null),null);
  assert.equal(headZone(21,5),'Right');
  assert.equal(headZone(21,6),'Forward');
  assert.equal(headZone(-20,5),'Left');
  assert.throws(()=>cameraFixture(null));
  for(const key of ['gaze_x','pupil','left_hand','right_hand','applied_steer'])assert.equal(source.headers.includes(key),false);
});

if(process.argv.includes('--browser'))test('mock-only browser flow closes on collapse, stop, tab hide and exit without device or network',async()=>{
  const {build}=await import('esbuild');
  const {studioBrowser}=await import('./studio.mjs');
  const {outputFiles:[bundle]}=await build({entryPoints:['wet-camera.js'],bundle:true,write:false,target:'es2021',format:'iife',globalName:'fixture'});
  const browser=await studioBrowser();
  try{
    const page=await browser.newPage({viewport:{width:375,height:720}});
    const errors=[];
    page.on('request',req=>errors.push(req.url()));
    page.on('pageerror',err=>errors.push(err.message));
    await page.setContent('<main id="root"></main>');
    await page.addScriptTag({content:bundle.text});
    await page.evaluate(()=>{
      // about:blank lacks the secure-origin UUID helper used on localhost.
      if(!crypto.randomUUID)Object.defineProperty(crypto,'randomUUID',{value:()=> 'synthetic-id'});
      window.testState={requests:0,stops:0,denied:false};
      const state=window.testState;
      const fakeDevices={getUserMedia:async()=>{
        state.requests++;
        if(state.denied)throw {name:'NotAllowedError'};
        const track=Object.assign(new EventTarget(),{stop(){state.stops++},readyState:'live'});
        return {getTracks:()=>[track],getVideoTracks:()=>[track]};
      }};
      Object.defineProperty(navigator,'mediaDevices',{value:fakeDevices,configurable:false,writable:false});
      if(navigator.mediaDevices!==fakeDevices)throw Error('Missing media mock');
      window.dispose=window.fixture.mountCamera(document.querySelector('main'),{
        ingest:s=>{state.generated=s.provenance},go:()=>{},openFiles:k=>{state.mapping=k},videoInput:()=>state.file=true
      });
      const video=document.querySelector('video');
      Object.defineProperty(video,'srcObject',{value:null,writable:true});
      video.play=async()=>{};
      video.pause=()=>{};
    });
    const read=()=>page.evaluate(()=>window.testState);
    const click=sel=>page.locator(sel).click({timeout:3000});
    const start=async()=>{await click('#cameraConsent');await click('#cameraStart')};
    await click('#cameraPanel summary');
    assert.equal(await page.locator('#cameraStart').isDisabled(),true);
    assert.equal((await read()).requests,0);
    await start();
    assert.equal((await read()).requests,1);
    await click('#cameraPanel summary');
    await page.waitForFunction(()=>window.testState.stops===1);
    await click('#cameraPanel summary');
    await start();await click('#cameraStop');
    assert.equal((await read()).stops,2);
    await start();
    await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      window.testState.denied=true;
    });
    assert.equal((await read()).stops,3);
    await start();
    assert.match(await page.textContent('#cameraStatus'),/denied/);
    await page.evaluate(()=>window.testState.denied=false);
    await click('#cameraVideo');await click('#cameraCsv');await click('#cameraAdd');
    await start();await page.evaluate(()=>window.dispose());
    assert.deepEqual(await read(),{requests:5,stops:4,denied:false,file:true,mapping:'body',generated:'SIMULATED'});
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
});
