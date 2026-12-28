import {icon} from './icons.js';
import {download} from './lab-suite.js';

const $=id=>document.getElementById(id);
const tone=type=>['braking','escalated','direct'].includes(type)?'urgent':
 ['request','monitor','stopped'].includes(type)?'alert':'normal';
export function runReview(journal,{clock,pause,seek,replay,fresh}){
 const dialog=document.createElement('dialog');
 dialog.id='runReview';dialog.setAttribute('aria-labelledby','runTitle');
 dialog.innerHTML=`<div class="historyHeading"><h2 id="runTitle">Run history</h2>
  <button id="reviewClose" aria-label="Close run history" autofocus>${icon('close')}</button></div>
  <p id="runSummary"></p><p id="laneSummary" hidden></p><div id="runEvents"></div>
  <p>Choose an event to inspect it in 360°. Changing a driving control in the past replaces subsequent events. A new drive clears this history.</p>
  <div class="runActions"><button id="runReplay">${icon('play')} Replay run</button>
  <button id="runCSV">${icon('save')} This run CSV</button><button id="runNew">New drive</button></div>
  <small>Simulated · 60 Hz warning checks · CSV at 10 Hz plus event times and endpoint. Includes reconstructed intervals skipped during seeking.</small>`;
 document.body.append(dialog);
 const owner=document.createElement('div');
 owner.id='activeControl';
 $('pedalSignals').before(owner);
 let stamp,stages=[],active=-1;
 const names={
  monitor:['Lapse','eye'],request:['Reminder','alert'],escalated:['Urgent','alert'],
  direct:['Take control','wheel'],braking:['Emergency stop','hazards'],
  takeover:['Steering returned','wheel'],stopped:['Stopped','hazards']
 };
 function stopChapters(){
  const row=$('chapters');
  row.querySelectorAll('[data-stage]').forEach(n=>n.remove());
  active=-1;
  stages=journal.plan&&!document.body.classList.contains('weatherRun')?
   journal.events.filter(e=>names[e.type]):[];
  row.classList.toggle('eventChapters',!!stages.length);
  row.setAttribute('aria-label',stages.length?'Emergency replay':'Scenarios');
  for(const event of stages){
   const b=document.createElement('button');
   const [name,id]=event.type==='monitor'?(event.trigger==='hands'?['Hands off','hand']:['Eyes away','eye']):names[event.type];
   b.dataset.stage=event.type;b.title=event.label+' · '+event.t.toFixed(2)+' s';
   b.innerHTML=icon(id)+'<span>'+name+'</span>';
   b.onclick=()=>seek(event.t);
   row.append(b);
  }
 }
 function highlight(t){
  if(!stages.length)return;
  const index=stages.findLastIndex(e=>e.t<=t);
  if(index===active)return;
  active=index;
  $('chapters').querySelectorAll('[data-stage]').forEach((el,i)=>{
   el.setAttribute('aria-current',String(i===index));
   if(i===index)$('chapters').scrollLeft=el.offsetLeft-$('chapters').offsetLeft-($('chapters').clientWidth-el.offsetWidth)/2;
  });
 }
 function step(direction){
  if(!stages.length)return false;
  const at=direction===1?stages.find(e=>e.t>clock()+.001)??stages[0]:
   stages.findLast(e=>e.t<clock()-.001)??stages.at(-1);
  seek(at.t);return true;
 }
 function paint(limit,s){
  const steer=s.systemSteering?'System':s.lane?.assisted&&Math.abs(s.lane.trim)>.0001?'Driver + assist':'Driver',brake=s.systemPedals?'System':'Driver';
  const label='Steer · '+steer+'   '+(s.emergency&&!s.speed?'Hold':'Brake')+' · '+brake;
  if(owner.textContent!==label)owner.textContent=label;
  owner.hidden=s.mode==='Manual'&&!s.emergency;
  const next=journal.serial+'-'+limit;
  if(next===stamp){highlight(s.t);return}
  stamp=next;stopChapters();highlight(s.t);
  const marks=[];
  for(const event of journal.events){
   if(event.t===0||event.t>=limit||event.type==='input')continue;
   const node=document.createElement('i');node.dataset.tone=tone(event.type);
   node.style.left=100*event.t/limit+'%';marks.push(node);
  }
  $('runMarks').replaceChildren(...marks);
  $('runHistory').classList.toggle('hasEvents',journal.events.length>1);
 }
 $('runHistory').onclick=()=>{
  pause();
  const t=clock(),events=journal.events;
  $('runSummary').textContent='360° simulation   ·   '+t.toFixed(2)+' s selected   ·   '+journal.end.toFixed(2)+' s reviewed';
  const state=journal.current?.signals,lane=state?.lane;
  $('laneSummary').hidden=!lane||!['Manual','Pedal Support'].includes(state.mode)||!!state.emergency;
  if(lane)$('laneSummary').textContent='Simulated · '+state.mode+' · '+Math.abs(lane.offset).toFixed(2)+' m from center · '+
   (Math.abs(lane.offset)<.005?'Tyres':lane.side==='right'?'Right tyre':'Left tyre')+' '+Math.abs(lane.clearance).toFixed(2)+
   (lane.crossed?' m over the line':' m clear')+' · System correction '+(lane.trim*180/Math.PI).toFixed(1)+'°';
  $('runEvents').replaceChildren(...events.map(({t:at,label,type},i)=>{
   const b=document.createElement('button');b.dataset.event=type;b.dataset.tone=tone(type);
   b.setAttribute('aria-current',String(at<=t&&(events[i+1]?.t??Infinity)>t));
   const time=document.createElement('strong');time.textContent=at.toFixed(2)+' s';
   b.append(time,label);
   b.onclick=()=>{dialog.close();seek(at)};
   return b;
  }));
  dialog.showModal();
  $('runEvents').querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
 };
 $('reviewClose').onclick=()=>dialog.close();
 $('runNew').onclick=()=>{dialog.close();fresh()};
 $('runReplay').onclick=()=>{dialog.close();replay()};
 $('runCSV').onclick=()=>download('DriverScope-360-run.csv',journal.csv());
 return {paint,step,get open(){return dialog.open}};
}
