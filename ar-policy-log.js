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
   pending.delete(q.id)
   const d=q.decision,key=[d.policy,d.action,d.source,d.reason,d.messageId,d.fusion,d.staleAtDisplay,d.heldZone,d.zone,q.cueLevel,q.shown,q.cueText,q.lockedTo].join('|')
   if(key===previous.get(q.id))continue
   previous.set(q.id,key)
   out.push({time:t,item:q.id,shown:q.shown,local:q.car,present:q.road,cueTime:q.cueTime,...d})
  }
  for(const id of pending){
   previous.delete(id)
   out.push({time:t,item:id,shown:'nothing',action:'end',reason:'Object left sample'})
  }
 }
 return out
}
