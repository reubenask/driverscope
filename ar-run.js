// Two-stage freeze probe. The road and the facilitator's controls are both hidden during recall.
import {fresh,durationOf,plan,practiceDrive,items,advanceTime} from './ar-drive.js'
import {newCapture,observeFrame,reportInput,logEvent,nextPaint} from './ar-response.js'
import {drawDrive} from './ar-line.js'
import {setupFrom} from './ar-recipe.js'
import {settings} from './ar-schedule.js'
import {kinds,places,placeOf,next,yesNo} from './ar-study.js'

const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
const press=(text,click)=>{const b=make('button','',text);b.type='button';b.onclick=click;return b}
const title=text=>{const h=make('h2','',text);h.tabIndex=-1;return h}
const owners=['Driver','System','Unsure']
const locationOf=x=>places.find(([id])=>id===placeOf(x))[1]

function choices(title,list,set){
 const box=make('fieldset','arQuestion'),row=make('div','arChoice')
 box.append(make('legend','',title),row)
 for(const v of list){
  const b=press(v,()=>{for(const q of row.children)q.setAttribute('aria-pressed',q===b);set(v)})
  b.setAttribute('aria-pressed','false');row.append(b)
 }
 return box
}

// Practice uses the same display and questions on a short clip with a road user the study never uses.
const practiceStop=9
export function runDrive(dialog,recipe,{save,done,practice=false,task={},capture=newCapture()}){
 const main=setupFrom(recipe),length=durationOf(main),{registration,field}=main.opt
 let setup=main,steps=plan(setup),stops=[...recipe.stops],practising=false
 function script(next,times){setup=next;steps=plan(next);stops=times;t=0;shownTime=null}
 const root=make('div','arRun'),stage=make('div','arStage'),view=make('canvas'),panel=make('div','arAsk')
 root.tabIndex=-1;root.setAttribute('role','region');root.setAttribute('aria-label','Simulated drive')
 view.width=1600;view.height=900;view.setAttribute('role','img');view.setAttribute('aria-label','The road ahead')
 const quit=press('Stop',()=>finish(false,'stopped'));quit.className='arQuit'
 const report=press('Report · F',e=>input(e.detail?'button':'keyboard button'))
 report.className='arReport';report.hidden=true
 stage.append(view,report);root.append(stage,panel,quit)
 const behind=[...dialog.children].filter(n=>!n.inert)
 for(const n of behind)n.inert=true
 dialog.append(root)

 let t=0,last=0,frame=0,over=false,shownTime=null,phase='intro',origin=null,draws=0,maxDelta=0,clippedMs=0
 const ms=()=>origin===null?null:Math.round(performance.now()-origin)
 const mark=(kind,detail)=>{if(origin!==null&&!over)logEvent(capture,kind,performance.now()-origin,detail)}
 function input(method){
  if(!task.active||over||stage.hidden||!['practice','drive'].includes(phase))return
  if(!practising)reportInput(capture,performance.now()-origin,method)
  // Identical, non-evaluative feedback for every press.
  report.animate?.([{opacity:.5},{opacity:1}],{duration:150})
 }
 const keys=e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}
  if(task.active&&e.code==='KeyF'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!stage.hidden){
   e.preventDefault();e.stopImmediatePropagation()
   if(!e.repeat)input('F')
  }
 }
 const visibility=e=>mark(e.type,e.type==='resize'?[innerWidth,innerHeight]:phase)
 for(const k of ['blur','focus','resize'])window.addEventListener(k,visibility)
 const hidden=()=>{if(document.hidden)finish(false,'hidden')}
 const leave=()=>finish(false,'pagehide')
 const close=()=>finish(false,'closed')
 window.addEventListener('keydown',keys,true)
 window.addEventListener('pagehide',leave)
 document.addEventListener('visibilitychange',hidden)
 dialog.addEventListener('close',close)

 function finish(complete,reason){
  if(over)return
  if(phase==='end'){complete=true;reason='complete'}
  mark(complete?'finished':'interrupted',reason)
  over=true;cancelAnimationFrame(frame)
  for(const k of ['blur','focus','resize'])window.removeEventListener(k,visibility)
  window.removeEventListener('keydown',keys,true)
  window.removeEventListener('pagehide',leave)
  document.removeEventListener('visibilitychange',hidden)
  dialog.removeEventListener('close',close)
  for(const n of behind)n.inert=false
  root.remove()
  done(complete,reason,{elapsed:practising?0:t,shownTime:practising?null:shownTime,phase:practising?'practice':phase,elapsedMs:ms(),draws,maxFrameMs:Math.round(maxDelta),clippedMs:Math.round(clippedMs)})
 }
 function show(step,...nodes){
  phase=step;panel.dataset.phase=step;stage.hidden=true
  panel.replaceChildren(...nodes);panel.hidden=false;panel.scrollTop=0
  panel.querySelector('h2').focus({preventScroll:true})
 }
 function go(){
  if(over)return
  // Keep the previous freeze or practice frame masked until a new frame is drawn.
  phase=practising?'practice':'drive';panel.hidden=true;root.focus({preventScroll:true})
  last=performance.now();if(!practising){origin??=last;mark(t?'resume':'begin')}
  frame=requestAnimationFrame(tick)
 }
 function tick(now){
  if(over)return
  // Clamp motion after slow frames. Submit the exact stop frame for one animation
  // interval before masking it. This is canvas timing, not physical display timing.
  const boundary=stops[0]??length
  const delta=Math.max(0,now-last)
  if(!practising){nextPaint(capture,performance.now()-origin);maxDelta=Math.max(maxDelta,delta);clippedMs+=Math.max(0,delta-100)}
  const next=Math.min(boundary,t+Math.min(.1,delta/1000))
  t=advanceTime(setup,t,next)
  if(t<next&&!practising)mark('event frame',{trigger_s:t,held_ms:Math.round((next-t)*1000)})
  last=now
  const scene=drawDrive(view,t,setup,steps)
  if(view.dataset.roadView==='unavailable'){finish(false,'graphics');return}
  if(stage.hidden)stage.hidden=false
  report.hidden=!task.active
  if(!practising){
   draws++
   observeFrame(capture,task,scene,!!setup.scene,{raf:now-origin,submitted:performance.now()-origin,delta,focused:document.hasFocus()})
  }
  shownTime=t
  if(t<boundary){frame=requestAnimationFrame(tick);return}
  frame=requestAnimationFrame(()=>{
   if(over)return
   if(!practising)nextPaint(capture,performance.now()-origin)
   if(stops.length){mark('freeze');ask(stops.shift());return}
   mark('end')
   if(task.workload){
    let effort=null
    const submit=press('Continue',()=>{capture.workload=effort;mark('effort submitted');endScreen()})
    submit.className='primary';submit.disabled=true
    show('effort',make('span','arStep','After the drive'),title('How much mental effort did this drive take?'),
     choices('0 means none and 10 means very high.',[...Array.from({length:11},(_,i)=>String(i)),'Skip'],v=>{
      effort=v==='Skip'?null:Number(v);submit.disabled=false
     }),submit)
   }else endScreen()
  })
 }
 function endScreen(){
   // All questions and the final frame are complete. No second way to mark this run as stopped.
   quit.hidden=true
   const finishRun=press('Finish',()=>finish(true,'complete'));finishRun.className='primary'
   show('end',make('div','arStep','Drive complete'),title('Thank you'),make('p','','Select Finish to return the device to the researcher.'),finishRun)
 }
 function ask(at){
  const a={t:at,freezeMs:ms(),shownTime,said:[],missed:null,sure:null,missedSure:null,action:null,steering:null,pedals:null,firstMs:null}
  const chips=make('div','arSaid'),input=make('div'),kindRow=make('div','arChoice arKinds')
  const status=make('div','arRecallStatus')
  status.setAttribute('role','status')
  const galleryStudy=main.scene?.journey||main.scene?.seconds||main.scene?.caseId||main.scene?.sequence||main.scene?.event
  kindRow.setAttribute('role','group');kindRow.setAttribute('aria-label','Object type')
  let x=null,began,draw,placeButton
  const reset=()=>{x=null;list();placeButton?.focus({preventScroll:true})}
  function mark(){a.firstMs??=Math.round(performance.now()-began)}
  const nothing=galleryStudy?'I saw none of these':'I saw no road users or signs'
  const forward=press(nothing,()=>{mark();beliefs(a,began)})
  forward.className='arForward'
  const options=Object.entries(kinds).filter(([id])=>galleryStudy||!['door','queue','van','barrier','debris','dog','deer','signal'].includes(id))
  for(const [id,name] of options)kindRow.append(press(name,()=>{
   if(x===null)return
   a.said.push({kind:id,x});reset()
  }))
  kindRow.append(press('Cancel',reset))
  function pick(value,button){mark();placeButton=button;x=Math.round(value*1000)/1000;list()}
  function list(){
   // The types stay in place, so nothing jumps under the pointer.
   for(const b of kindRow.children)b.disabled=x===null
   chips.replaceChildren(...a.said.map((item,i)=>{
    const name=kinds[item.kind]+' · '+locationOf(item.x)
    const b=press(name+' ×',()=>{
     a.said.splice(i,1);list()
     const focus=chips.children[i]??chips.lastElementChild??placeButton
     focus?.focus()
    })
    b.setAttribute('aria-label','Remove '+name);return b
   }))
   forward.disabled=x!==null
   forward.classList.toggle('primary',a.said.length>0&&x===null)
   forward.textContent=x!==null?'Choose a type to continue':a.said.length?'That is everything':nothing
   status.textContent=x!==null?locationOf(x)+' · Choose a type':a.said.length?'Add another item or finish your list.':'Choose a location first.'
   draw()
  }
  if(recipe.answer==='line'){
   input.className='arLine'
   const bar=press('',e=>{
    const r=bar.getBoundingClientRect()
    pick(e.detail===0?x??.5:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),bar)
   })
   bar.setAttribute('aria-label','Location around the car. Press Enter for straight ahead. Use the left and right arrows to move toward either side and then behind.')
   bar.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();pick(Math.max(0,Math.min(1,(x??.5)+(e.key==='ArrowLeft'?-.04:.04))),bar)
    }
   }
   const ends=make('div','arEnds')
   for(const s of ['Left side or rear','Ahead','Right side or rear'])ends.append(make('span','',s))
   function dot(pos,cls){const node=make('b',cls);node.style.left=pos*100+'%';return node}
   draw=()=>bar.replaceChildren(make('i'),...a.said.map(item=>dot(item.x)),...(x===null?[]:[dot(x,'now')]))
   input.append(bar,ends)
  }else{
   input.className='arChoice arLocations'
   input.setAttribute('role','group');input.setAttribute('aria-label','Location around the car')
   const all=places.map(([,name,pos])=>{const b=press(name,()=>pick(pos,b));input.append(b);return [b,pos]})
   draw=()=>{for(const [b,pos] of all)b.setAttribute('aria-pressed',String(x===pos))}
  }
  list()
  show('recall',make('span','arStep',(practising?'Practice · ':'')+'1 of 2 · Recall'),title('What did you see when the drive paused?'),
   make('p','',(galleryStudy?'Report road users, animals and obstacles. Count a stationary queue as one group.':'Report only road users and roadside signs at that instant.')+(recipe.answer==='line'?' Mark each location on the line.':'')),
   input,status,kindRow,chips,forward)
  began=performance.now()
 }
 function beliefs(a,began){
  let start
  const send=press('Continue',()=>{
   const now=performance.now()
   a.beliefMs=Math.round(now-start);a.totalMs=Math.round(now-began)
   a.submittedMs=ms();a.seconds=Math.round(a.totalMs/100)/10
   if(practising)practised()
   else{save(a);go()}
  })
  send.className='primary'
  const check=()=>{
   send.disabled=a.said.some(s=>!s.noticed)||!a.missed||(a.missed!=='Unsure'&&a.missedSure===null)||!a.steering||!a.pedals||!a.action
  }
  const sure=make('fieldset','arCertainty'),out=make('output','','Answer above first')
  const range=Object.assign(make('input'),{type:'range',min:0,max:100,value:50})
  range.setAttribute('aria-label','How sure are you about your answer to the missed item question, from 0 to 100')
  const set=()=>{
   if(range.disabled)return
   a.missedSure=a.sure=+range.value
   range.style.setProperty('--fill',range.value+'%');out.textContent=a.sure+' out of 100';check()
  }
  range.oninput=set;range.onclick=set
  range.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();set()}}
  range.disabled=true
  sure.append(make('legend','','How sure are you of that answer?'),range,out)
  const missed=choices('Was there anything the car failed to detect?',yesNo,v=>{
   if(a.missed!==v){
    a.missed=v;a.missedSure=a.sure=null
    range.disabled=v==='Unsure';range.value=50;range.style.removeProperty('--fill')
    out.textContent=range.disabled?'No rating needed':'Move the slider'
   }
   check()
  })
  const axis=make('div','arOwners')
  axis.append(choices('Who controlled steering?',owners,v=>{a.steering=v;check()}),
   choices('Who controlled the pedals?',owners,v=>{a.pedals=v;check()}))
  show('belief',make('span','arStep',(practising?'Practice · ':'')+'2 of 2 · Your judgement'),title('What was happening at the pause?'),
   ...a.said.map(s=>{
    const name=kinds[s.kind],where=locationOf(s.x)
    const question=choices('Did the car detect it?',yesNo,v=>{s.noticed=v;check()})
    question.setAttribute('aria-label',name+': did the car detect it? '+where)
    question.querySelector('legend').prepend(make('span','arReplyLocation',name+' · '+where))
    return question
   }),
   missed,sure,axis,choices('What would you do next?',next,v=>{a.action=v;check()}),send)
  check();start=performance.now()
 }
 function start(name,...nodes){
  const b=press(name,go);b.className='primary'
  show('intro',...nodes,b)
 }
 function practised(){
  practising=false;script(main,[...recipe.stops])
  start('Begin',make('div','arStep','Practice finished'),title('Ready for the drive?'),
   make('p','','In the practice drive, the system detected one car straight ahead. The driver controlled both the steering wheel and the pedals.'),
   make('p','','The next drive lasts '+length+' seconds, plus time for questions. If anything is unclear, ask the researcher before you begin.'))
 }
 // Everyone reads the same words, whichever display they are about to see.
 const guide=make('ol','arDirections')
 for(const [heading,details] of [
  ['Watch the simulation','Watch a '+length+'-second drive'+(recipe.stops.length?' with pauses for questions':' without question pauses')+'. Your answers do not control the car.'],
  ['How the display works','Some displays use a ring to highlight an object. A line may rise to show its direction. The middle represents the road ahead. The ends represent the sides and rear.'],
  ['Answer from memory','When the drive pauses, report what you saw. Detection questions refer to the car’s own sensors. A roadside message can be displayed even when the car misses something.']
 ]){
  if(heading==='Answer from memory'&&!recipe.stops.length&&!practice)continue
  const row=make('li');row.append(make('strong','',heading),make('p','',details));guide.append(row)
 }
 if(practice){
  practising=true
  const scene=main.scene?{route:main.scene.route,light:main.scene.light,weather:main.scene.weather,works:null,
   ...(main.scene.cockpit?{cockpit:main.scene.cockpit}:{})}:undefined
  script({...main,...fresh(),scene,style:main.style,opt:{...settings(),registration,field,variant:practiceDrive,...(main.opt.labs?{labs:{...main.opt.labs,relay:'off'}}:{})}},[practiceStop])
 }
 if(task.active){
  const row=make('li'),target=items[task.target].name
  row.append(make('strong','','Report once · '+target),make('p','',(practice?'In practice, look for the car ahead. In the main drive, look for “'+target+'”. ':'')+'Press F or tap Report as soon as you first see this object on the road ahead. Ignore the mirror and cues. If it never appears, do not press.'))
  if(main.scene?.journey?.spacing==='events')row.append(make('p','','Report only once for the whole drive, even if the object appears again.'))
  guide.append(row)
 }
 start(practice?'Start practice':'Begin',make('div','arStep','Participant run'),title('Before you begin'),guide,
  ...(practice?[make('p','arPracticeNote','First, try a short practice drive. Practice answers are not saved.')]:[]))
 return {close}
}
