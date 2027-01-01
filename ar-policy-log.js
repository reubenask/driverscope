import {durationOf,plan} from './ar-drive.js'
import {presentation} from './ar-presentation.js'

// Reconstructed decisions at 10 Hz and the endpoint, not evidence of display
// delivery. Retain each message and suppression, not a repeated entry per frame.
export function policyLog(setup,untilS){
 if(!setup.opt?.labs||!Number.isFinite(untilS)||untilS<0)return []
 const end=Math.min(durationOf(setup),untilS),steps=plan(setup),out=[],previous=new Map()
 for(let i=0;i<=Math.ceil(end*10);i++){
  const t=Math.min(i/10,end),frame=presentation(t,setup,steps),pending=new Set(previous.keys())
  for(const q of frame.list){
   const ref=q.eventNumber?q.eventNumber+'/'+q.id:q.id
   pending.delete(ref)
   const d=q.decision,key=[d.policy,d.action,d.source,d.reason,d.messageId,d.fusion,d.staleAtDisplay,d.heldZone,d.zone,q.cueLevel,q.shown,q.cueText,q.lockedTo].join('|')
   if(key===previous.get(ref)?.key)continue
   const identity={item:q.id,...(q.eventNumber?{item_event_number:q.eventNumber}:{})}
   previous.set(ref,{key,identity})
   out.push({time:t,...identity,shown:q.shown,local:q.car,present:q.road,cueTime:q.cueTime,...d})
  }
  for(const ref of pending){
   out.push({time:t,...previous.get(ref).identity,shown:'nothing',action:'end',reason:'Object left sample'})
   previous.delete(ref)
  }
 }
 return out
}
