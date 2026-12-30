// Two-stage freeze probe. The road and the facilitator's controls are both hidden during recall.
import {fresh,length,plan,practiceDrive} from './ar-drive.js'
import {drawDrive} from './ar-line.js'
import {setupFrom} from './ar-recipe.js'
import {settings} from './ar-schedule.js'
import {kinds,places,next,yesNo} from './ar-study.js'

const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n}
const press=(text,click)=>{const b=make('button','',text);b.type='button';b.onclick=click;return b}
const title=text=>{const h=make('h2','',text);h.tabIndex=-1;return h}
const owners=['Driver','System','Unsure']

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
export function runDrive(dialog,recipe,{save,done,practice=false}){
 const main=setupFrom(recipe),{registration,field}=main.opt
 let setup=main,steps=plan(setup),stops=[...recipe.stops],practising=false
 function script(next,times){setup=next;steps=plan(next);stops=times;t=0;shownTime=null}
 const root=make('div','arRun'),stage=make('div','arStage'),view=make('canvas'),panel=make('div','arAsk')
 view.width=1600;view.height=900;view.setAttribute('role','img');view.setAttribute('aria-label','The road ahead')
 const quit=press('Stop',()=>finish(false,'stopped'));quit.className='arQuit'
 stage.append(view);root.append(stage,panel,quit)
 const behind=[...dialog.children].filter(n=>!n.inert)
 for(const n of behind)n.inert=true
 dialog.append(root)

 let t=0,last=0,frame=0,over=false,shownTime=null,phase='intro',origin=null,draws=0,maxDelta=0,clippedMs=0
 const ms=()=>origin===null?null:Math.round(performance.now()-origin)
 const keys=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}}
 const hidden=()=>{if(document.hidden)finish(false,'hidden')}
 const leave=()=>finish(false,'pagehide')
 const close=()=>finish(false,'closed')
 window.addEventListener('keydown',keys,true)
 window.addEventListener('pagehide',leave)
 document.addEventListener('visibilitychange',hidden)
 dialog.addEventListener('close',close)

 function finish(complete,reason){
  if(over)return
  over=true;cancelAnimationFrame(frame)
  window.removeEventListener('keydown',keys,true)
  window.removeEventListener('pagehide',leave)
  document.removeEventListener('visibilitychange',hidden)
  dialog.removeEventListener('close',close)
  for(const n of behind)n.inert=false
  root.remove()
  done(complete,reason,{elapsed:practising?0:t,shownTime:practising?null:shownTime,phase:practising?'practice':phase,elapsedMs:ms(),draws,maxFrameMs:Math.round(maxDelta),clippedMs:Math.round(clippedMs)})
 }
 function show(step,...nodes){
  phase=step;stage.hidden=true
  panel.replaceChildren(...nodes);panel.hidden=false;panel.scrollTop=0
  panel.querySelector('h2').focus({preventScroll:true})
 }
 function go(){
  if(over)return
  phase=practising?'practice':'drive';panel.hidden=true;stage.hidden=false
  last=performance.now();if(!practising)origin??=last
  frame=requestAnimationFrame(tick)
 }
 function tick(now){
  if(over)return
  // Clamp motion after slow frames. Submit the exact stop frame for one animation
  // interval before masking it. This is canvas timing, not physical display timing.
  const boundary=stops[0]??length
  const delta=Math.max(0,now-last)
  if(!practising){maxDelta=Math.max(maxDelta,delta);clippedMs+=Math.max(0,delta-100);draws++}
  t=Math.min(boundary,t+Math.min(.1,delta/1000))
  last=now
  drawDrive(view,t,setup,steps)
  shownTime=t
  if(t<boundary){frame=requestAnimationFrame(tick);return}
  frame=requestAnimationFrame(()=>{
   if(over)return
   if(stops.length){ask(stops.shift());return}
   show('end',title('That is the end. Thank you.'),make('p','','Please tell the researcher you have finished.'),press('Finish',()=>finish(true,'complete')))
  })
 }
 function ask(at){
  const a={t:at,freezeMs:ms(),shownTime,said:[],missed:null,sure:null,missedSure:null,action:null,steering:null,pedals:null,firstMs:null}
  const chips=make('div','arSaid'),input=make('div'),kindRow=make('div','arChoice')
  let x=null,began,draw
  function mark(){a.firstMs??=Math.round(performance.now()-began)}
  const forward=press('There was nothing',()=>{mark();beliefs(a,began)})
  forward.className='primary'
  for(const [id,name] of Object.entries(kinds))kindRow.append(press(name,()=>{
   if(x===null)return
   a.said.push({kind:id,x});x=null;list()
  }))
  kindRow.append(press('Cancel',()=>{x=null;list()}))
  function pick(value){mark();x=Math.round(value*1000)/1000;list()}
  function list(){
   // The types stay in place, so nothing jumps under the pointer.
   for(const b of kindRow.children)b.disabled=x===null
   chips.replaceChildren(...a.said.map((item,i)=>{
    const b=press(kinds[item.kind]+' ×',()=>{a.said.splice(i,1);list()})
    b.setAttribute('aria-label','Remove '+kinds[item.kind]);return b
   }))
   forward.disabled=x!==null
   forward.textContent=a.said.length?'That is everything':'There was nothing'
   draw()
  }
  if(recipe.answer==='line'){
   input.className='arLine'
   const bar=press('',e=>{
    const r=bar.getBoundingClientRect()
    pick(e.detail===0?x??.5:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)))
   })
   bar.setAttribute('aria-label','Line around the car. Left end is behind left, middle is ahead, right end is behind right. Arrow keys move the mark.')
   bar.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
     e.preventDefault();pick(Math.max(0,Math.min(1,(x??.5)+(e.key==='ArrowLeft'?-.04:.04))))
    }
   }
   const ends=make('div','arEnds')
   for(const s of ['Beside or behind','Ahead','Beside or behind'])ends.append(make('span','',s))
   function dot(pos,cls){const node=make('b',cls);node.style.left=pos*100+'%';return node}
   draw=()=>bar.replaceChildren(make('i'),...a.said.map(item=>dot(item.x)),...(x===null?[]:[dot(x,'now')]))
   input.append(bar,ends)
  }else{
   input.className='arChoice'
   const all=places.map(([,name,pos])=>{const b=press(name,()=>pick(pos));input.append(b);return [b,pos]})
   draw=()=>{for(const [b,pos] of all)b.setAttribute('aria-pressed',String(x===pos))}
  }
  list()
  show('recall',make('span','arStep','1 / 2 · Recall'),title('What was around you when the drive paused?'),
   make('p','','Report only road users and roadside signs at that instant. '+(recipe.answer==='line'?'Tap the line to place each one, then choose its type.':'Choose each location, then its type.')),
   input,kindRow,chips,forward)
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
  const sure=make('fieldset','arCertainty'),out=make('output','','Move the slider')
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
  sure.append(make('legend','','How sure are you about that yes or no answer?'),range,out)
  const missed=choices('Was there anything the car missed at that instant?',yesNo,v=>{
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
  show('belief',make('span','arStep','2 / 2 · Your judgement'),title('What did the car know when the drive paused?'),
   ...a.said.map(s=>choices(kinds[s.kind]+': did the car notice it?',yesNo,v=>{s.noticed=v;check()})),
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
   make('p','','At that pause there was one car straight ahead. The car had noticed it. The driver controlled both the steering and the pedals.'),
   make('p','','The drive is next. It lasts about a minute, plus the questions. Ask the researcher now if anything is unclear.'))
 }
 // Everyone reads the same words, whichever display they are about to see.
 const guide=['The drive will pause for questions. Answer from memory. You are watching a simulation, and your answers do not control the car.',
  'Some drives show cues on the windscreen. A line stands for the space around the car: its middle is ahead, and its ends are beside and behind. It rises where the car is pointing something out. A ring marks something on the road.',
  'The car can make mistakes.'].map(text=>make('p','',text))
 if(practice){
  practising=true
  script({...main,...fresh(),style:main.style,opt:{...settings(),registration,field,variant:practiceDrive}},[practiceStop])
 }
 start(practice?'Start practice':'Begin',make('div','arStep','Participant run'),title('Watch the road'),...guide)
 return {close}
}
