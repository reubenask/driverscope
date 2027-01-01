import {modes,arFaults} from './transitions-engine.js'
import {behaviours,policies} from './transitions-itinerary.js'
import {cueText} from './transitions-observe.js'

export const journeyTools=`<section id="jr-tools" hidden>
 <div id="jr-offer" hidden><span></span><button id="jr-accept" class="ct-primary">Accept</button><button id="jr-decline">Decline</button></div>
 <div class="jr-inputs">
  <span id="jr-progress"></span>
  <button data-input="steer">Steer</button><button data-input="accelerate">Accelerate</button><button data-input="brake">Brake</button>
  <button id="jr-report" title="Report a hazard at the last displayed frame">Report hazard · R</button>
  <label>AR <select id="jr-fault" aria-label="Simulated AR operation">${Object.entries(arFaults).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
 </div>
 <small id="jr-note" role="status"></small>
</section>`
export function journeyUI(q,{command,display,report}){
 const show=(id,v)=>{if(q(id).textContent!==v)q(id).textContent=v}
 q('#jr-accept').onclick=()=>command(null,'accept')
 q('#jr-decline').onclick=()=>command(null,'decline')
 for(const b of q('#jr-tools').querySelectorAll('[data-input]'))b.onclick=()=>command(null,b.dataset.input)
 q('#jr-fault').onchange=e=>display(e.target.value,'fault')
 q('#jr-report').onclick=()=>report('button')
 let notice='',until=0
 return {
  clear(){until=0},
  notify(message){notice=message;until=performance.now()+2400;show('#jr-note',message)},
  update(run,s,t,limit,replay){
   const enabled=!!run.road.itinerary
   q('#jr-tools').hidden=!enabled
   if(!enabled){q('#jr-cue').hidden=true;return}
   const time=run.frame(t,s),context=run.road.contextAt(time)
   const finished=t>=limit
   const disabled=!!replay||finished
   q('#jr-offer').hidden=!s.offer
   if(s.offer)show('#jr-offer span',modes[s.offer]+' available · '+modes[s.mode]+' still active')
   for(const b of q('#jr-tools').querySelectorAll('button,select'))b.disabled=disabled
   if(q('#jr-fault').value!==s.arFault)q('#jr-fault').value=s.arFault
   const d=Math.round(run.road.distanceAt(time))
   show('#jr-progress',finished&&time>=run.road.duration&&s.phase==='driving'?'Destination · '+d+' m':(context.segment+1)+' / '+run.plan.clips.length+' · '+d+' m')
   const note=performance.now()<until?notice:
    s.partialAt!=null&&s.phase==='request'?'One axis returned. Take the other axis or choose Take control.':
    context.behaviour!=='normal'?'Scripted pose · '+behaviours[context.behaviour]:
    s.arFault==='conflict'?'Simulated conflict. Dashboard shows actual control.':
    (run.plan.policy!=='authored'?policies[run.plan.policy]+' · ':'')+'Inputs change control roles. The route sets speed and path.'
   show('#jr-note',note)
  },
  frame(frame){
   const text=cueText(frame.context)
   const el=q('#jr-cue')
   el.hidden=!text
   if(text){el.classList.toggle('jr-weak',frame.context.fault==='degraded');show('#jr-cue',text)}
  }
 }
}
