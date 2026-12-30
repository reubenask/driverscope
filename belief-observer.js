import {axes,displays,storyById,resolveStory,storyEnd,frameAt} from './belief-engine.js'
import {cockpit,paintScene} from './belief-scene.js'
import {interactionMotion} from './interaction-pose.js'
import {authority} from './interaction-study.js'

// This observer-only link carries a public case key. No study or response data.
export function observerReplay(stage){
 const s=storyById(new URLSearchParams(location.search).get('observeCase'))
 if(!s)return false
 const frames=resolveStory(s),end=storyEnd(frames)
 const byId=id=>document.getElementById(id)
 document.body.classList.add('belief-observer')
 document.title='Observer replay · '+s.title+' · DriverScope'
 const hud=document.createElement('section')
 hud.id='beliefReplay'
 hud.innerHTML=`<aside><div><small>SIMULATED · ${axes[s.axis]}</small><h2>${s.title}</h2></div>
  ${cockpit()}
  <div><small>DRIVER DISPLAY · ${displays[s.display]}</small><strong></strong>
  <p>Scripted pose with the same authority changes. The observer sees the answer. Button presses and road events appear in the inset.</p></div></aside>
  <section><button id="brPlay">Play</button><input id="brTime" type="range" min="0" max="${end}" step=".01" value="0" aria-label="Observer replay time"><output></output>
  <button id="brReset">Reset view</button></section>`
 document.body.append(hud)
 const play=byId('brPlay'),seek=byId('brTime')
 const full=byId('webgl'),viewer=byId('viewer')
 let time=0,playing=false,last=0,dirty=true
 function resize(){
  stage.resize({top:0,left:0,width:viewer.clientWidth,height:viewer.clientHeight,phone:false,scale:Math.min(devicePixelRatio,2)})
  dirty=true
 }
 new ResizeObserver(resize).observe(full)
 resize()
 stage.setup('orbit',true)
 stage.controls.addEventListener('change',()=>dirty=true)
 byId('brReset').onclick=()=>{stage.setup('orbit',true);dirty=true}
 const mode=f=>!f.active?'Manual':s.axis==='steer'?'Steering Support':'Pedal Support'
 function draw(){
  const f=frameAt(frames,time)
  // Rebuild transitions so backwards seeks and linear playback yield the same limbs.
  const motion=interactionMotion()
  for(const key of frames)if(key.time<=time)motion.set(authority(mode(key),key.time),key.time===0)
  const pose=motion.pose(authority(mode(f),time))
  stage.pedals.setPose(pose)
  stage.render(stage.driver.pose(pose),null)
  paintScene(hud,s,f,time)
  hud.querySelector('strong').textContent=axes[s.axis]+' command · '+(f.active?'System':'Driver')
  // Never round a scrubber forward to a handover that has not happened yet.
  const centis=Math.floor(time*100+1e-8)
  hud.querySelector('output').textContent=(Math.floor(centis/10)/10).toFixed(1)+' / '+end+' s'
  seek.value=centis/100
 }
 function playState(value){
  playing=value;last=performance.now()
  if(playing&&time>=end)time=0
  play.textContent=playing?'Pause':time>=end?'Replay':'Play'
 }
 seek.oninput=()=>{time=seek.valueAsNumber;playState(false);dirty=true}
 play.onclick=()=>playState(!playing)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)playState(false)})
 function tick(now){
  const moved=stage.update(now)
  if(playing){
   time=Math.min(end,time+Math.max(0,now-last)/1000);last=now;dirty=true
   if(time===end)playState(false)
  }
  if(moved||dirty){dirty=false;draw()}
  requestAnimationFrame(tick)
 }
 byId('loading').hidden=true
 document.body.dataset.ready='yes'
 tick(performance.now())
 return true
}
