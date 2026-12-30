// Fictional interfaces. Each request is an idempotent ON command, never a toggle.
// The authority state and the evidence available to a hypothetical driver are separate.
export const axes={steer:'Steering',speed:'Speed control'}
export const displays={silent:'No feedback',receipt:'Button receipt',status:'State confirmed'}
export const defaultRules=()=>[
 {name:'Trust the request',silent:100,receipt:100,loss:0},
 {name:'Keep the last state',silent:0,receipt:0,loss:0}
]
const check=(ok,message='Invalid theory settings.')=>{if(!ok)throw Error(message)}
export function validateRules(rules){
 check(Array.isArray(rules)&&rules.length===2)
 for(const rule of rules){
  check(typeof rule?.name==='string'&&rule.name.trim()&&rule.name.length<=48,'Give each theory a short name.')
  check(['silent','receipt','loss'].every(k=>Number.isInteger(rule[k])&&rule[k]>=0&&rule[k]<=100),'Use whole percentages from 0 to 100.')
 }
}
const stories=[
 // A hidden lockout holds the visible scene constant across acceptance/rejection.
 ['blocked','Request declined',0,0,['request']],
 ['clear','Request accepted',0,1,['request']],
 ['repeat','Two requests while unavailable',0,0,['request','request']],
 ['cancel','Request then cancel',0,1,['request','cancel']],
 ['loss','Assistance drops out',1,1,['loss']],
 ['return','Conditions recover',1,1,['loss','recover']],
 ['resume','Request after recovery',1,1,['loss','recover','request']],
 ['retry','Request after dropout',1,1,['loss','request']],
 ['override','Manual override',1,1,['override']],
 ['again','Override then request',1,1,['override','request']],
 ['end','Request then dropout',0,1,['request','loss']],
 ['withdraw','Two requests then cancel',0,0,['request','request','cancel']]
]
export const library=Object.keys(axes).flatMap(axis=>Object.keys(displays).flatMap(display=>
 stories.map(([key,title,initial,available,events])=>({
  id:[axis,display,key].join('-'),axis,display,key,title,initial,available,events
 }))))
export const storyById=id=>library.find(s=>s.id===id)
export function resolveStory(s){
 const lane=s.axis==='steer'
 const labels={
  request:lane?'You press lane assist ON.':'You press speed assist ON.',
  cancel:'You press Cancel.',loss:lane?'Lane markings fade.':'The forward sensor is obscured.',
  recover:lane?'Lane markings return.':'The sensor clears.',
  override:lane?'You steer firmly.':'You tap the brake.'
 }
 let active=s.initial,available=s.available,obscured=s.key==='repeat'
 const state=()=>(lane?'Lane assist':'Speed assist')+' · '+(active?'Active':'Off')
 const opening=obscured?(lane?'The lane markings are missing.':'The forward sensor is obscured.'):'The drive begins.'
 const frames=[{time:0,event:'start',action:opening,screen:state(),active,available,obscured}]
 for(const event of s.events){
  const button=event==='request'||event==='cancel'
  if(event==='loss'){available=0;obscured=true}
  if(event==='recover'){available=1;obscured=false}
  if(event==='request')active=available
  if(['cancel','loss','override'].includes(event))active=0
  const repeated=event==='request'&&frames.at(-1).event==='request'
  const action=repeated?labels[event].slice(0,-1)+' again.':labels[event]
  frames.push({time:frames.length*2,event,action,active,available,obscured,
   screen:s.display==='status'?state():s.display==='receipt'&&button?'Button received':'—'})
 }
 return frames
}
export function predict(s,rules){
 // Independent update probabilities applied to the prior on every relevant event.
 // No probability model for Unsure. Conditional forecasts concern binary choices.
 const frames=resolveStory(s)
 let prior=[s.initial,s.initial]
 for(const f of frames){
  prior=rules.map((r,i)=>{
   if(s.display==='status'||f.event==='start')return f.active
   const old=prior[i],q=r[s.display]/100
   switch(f.event){
    case 'request':return old+(1-old)*q
    case 'cancel':return old*(1-q)
    case 'loss':case 'override':return old*(1-r.loss/100)
    default:return old
   }
  })
  f.beliefs=prior
 }
 const {active,beliefs}=frames.at(-1),errors=beliefs.map(p=>active?1-p:p)
 return {...s,frames,active,beliefs,errors,risk:Math.max(...errors),gap:Math.abs(beliefs[0]-beliefs[1])}
}
export function rankStories(rules,mode,axis='all',display='all'){
 validateRules(rules)
 check(['hunter','duel'].includes(mode))
 const metric=mode==='hunter'?'risk':'gap'
 // Prefer shared errors in ties for Hunter. Preserve controls even with zero separation.
 return library.filter(s=>(axis==='all'||axis===s.axis)&&(display==='all'||display===s.display))
  .map(s=>predict(s,rules)).sort((a,b)=>b[metric]-a[metric]||(mode==='hunter'?a.gap-b.gap:0)||a.events.length-b.events.length)
}
export const frameAt=(frames,t)=>frames.findLast(f=>f.time<=t)??frames[0]
export const storyEnd=frames=>frames.at(-1).time+2
