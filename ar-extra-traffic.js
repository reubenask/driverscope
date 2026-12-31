// Independent, illustrative straight-road encounters. Coordinates are road
// metres (x right, s forward). Timing and weather are authored stimulus
// settings. No driver response is inferred from a cue or from visibility.
const left=2.15,centre=5.75,right=9.35
const clip=u=>Math.min(1,Math.max(0,u))
const smooth=u=>u*u*(3-2*u)
const sweep=u=>u*u*u*(10+u*(6*u-15))
const area=(t,a,b)=>{
 if(t<=a)return 0
 if(t>=b)return t-(a+b)/2
 const u=(t-a)/(b-a)
 return (b-a)*u*u*u*(1-u/2)
}

// Anchor each road user's longitudinal position at 29 s so the gap at the
// encounter is explicit. Each change is [from, to, target metres/second].
// Integrate the speed envelope exactly for frame-rate-independent seeks.
function along(station,v,...changes){
 return t=>{
  let p=station+(t-29)*v,rate=v,last=v
  for(const [a,b,target] of changes){
   const delta=target-last
   p+=delta*(area(t,a,b)-area(29,a,b))
   rate+=delta*smooth(clip((t-a)/(b-a)))
   last=target
  }
  return {p,rate}
 }
}
// A lane transition meets each straight with zero lateral speed and acceleration.
function across(lane,...changes){
 return t=>{
  let x=lane,dx=0,last=lane
  for(const [a,b,target] of changes){
   const u=clip((t-a)/(b-a))
   x+=(target-last)*sweep(u)
   dx+=(target-last)*30*u*u*(1-u)*(1-u)/(b-a)
   last=target
  }
  return {x,dx}
 }
}
function track(lateral,longitudinal){
 const sideways=typeof lateral==='number'?across(lateral):lateral
 return t=>{
  const {x,dx}=sideways(t),{p:s,rate}=longitudinal(t)
  const h=rate<0?Math.PI+Math.atan2(-dx,-rate):Math.atan2(dx,rate)
  return {x,s,h,speed:3.6*Math.hypot(rate,dx)}
 }
}
function moving(kind,lateral,longitudinal){
 const at=track(lateral,longitudinal)
 return t=>{
  const {x,s,h}=at(t)
  return {kind,x,s,h}
 }
}
const parked=(kind,x,s,h=0)=>()=>({kind,x,s,h})
function drive(ego,...actors){
 return t=>{
  const {x,s,h,speed}=ego(t)
  return {ego:{x,s,h},actors:actors.map(sample=>sample(t)),speed}
 }
}

const cases={
 // Connected-perception fixture. The cyclist travels behind a stopped van,
 // across the road and onto the far verge. The camera car stops in advance.
 blindcycle:drive(
  track(centre,along(420,10.8,[26.2,31.4,0],[33.5,38.5,10.2])),
  t=>{
   const walked=2.8*(area(t,25.7,26.3)-area(t,33.5,34.1))
   return {kind:'cyclist',x:11-walked,s:437,h:-Math.PI/2,walked}
  },
  parked('van',right,430.5)
 ),
 // Returning overtaker, with a longitudinal opening before it crosses the line.
 passback:drive(
  track(centre,along(420,12.5,[27.5,31,10.5],[33,37,12.5])),
  moving('lead',across(left,[27.2,31.9,centre]),along(437,17.8,[32,37,13]))
 ),
 // Two slow vehicles leave a corridor. The motorcycle moves away from
 // the divider only after its rear wheel has passed the van's bumper.
 filtering:drive(
  track(5.42,along(420,5.2,[23,27,2.2],[31,34,6.4],[36,41,10])),
  moving('motorbike',across(7.4,[28.5,32.8,centre]),along(432.5,7.2,[31,35,12])),
  moving('van',9.66,along(423.5,3.8,[24,28,2],[31,38,7.5]))
 ),
 shoulder:drive(
  track(across(right,[25.8,29.4,8.55],[32.7,36.4,right]),along(420,10.7,[25.5,29,8],[32.3,36.3,10.7])),
  t=>({kind:'person',x:11.13,s:439-1.35*(t-29),h:Math.PI,walked:1.35*t})
 ),
 // The queue is present from the start. Only the moving van changes its
 // sightline. Never make a hidden object appear by toggling its existence.
 hiddenqueue:drive(
  track(across(centre,[29.3,34.8,left],[41.5,46,centre]),along(420,11.6,[25.8,31,2.5],[35,42,11])),
  parked('queue',centre,440),
  moving('van',across(centre,[24.2,28.2,left]),along(449,11.6))
 ),
 cycleout:drive(
  track(across(right,[27.2,32.4,centre],[37,42,right]),along(420,11,[24,28.5,8],[32,36.5,11])),
  passingCycle(),
  parked('parked',10.10,444.6)
 ),
 // Head-on van on the opposite carriageway. The pedestrian travels
 // behind its rear bumper, then across the central lines from the left.
 leftwalk:drive(
  track(left,along(420,10.8,[26.2,31.4,0],[32.5,38.5,10.2])),
  t=>{
   const walked=1.4*(area(t,20,20.6)-area(t,36,36.6))
   return {kind:'person',x:-11.2+walked,s:435.2,h:Math.PI/2,walked}
  },
  parked('van',-left,430.5,Math.PI)
 ),
 headlights:drive(
  track(left,along(420,13.3,[26,30,11.2],[31,35,13.3])),
  moving('lead',-left,along(446,-16.5)),
  moving('van',-centre,along(470,-12.85))
 ),
 // The camera car waits in the right lane until the ambulance has
 // passed, then follows it around the stationary vehicles.
 rescue:drive(
  track(across(right,[29.7,34.8,centre],[40,45,right]),along(420,8.6,[22.8,28.4,3.2],[35,40,9.5])),
  moving('ambulance',across(centre,[32,36.6,right]),along(436,12.6)),
  parked('queue',right,446)
 ),
 // A small lateral approach is reversed. The second move starts only
 // once the faster van has passed. No assertion about a mirror check.
 retry:drive(
  track(across(centre,[23.8,25.9,5.2],[25.9,28.3,centre],[30.5,35,left],[47,52,centre]),
   along(420,11.8,[24.2,27.8,9.4],[35,39.6,14])),
  moving('van',left,along(435,16.8)),
  moving('lead',centre,along(442,9.2))
 ),
 rolling:drive(
  track(right,along(420,12.2,[24.6,29.5,7.4],[32.5,38.8,11.7])),
  moving('van',right,along(437.5,7.4,[30.7,37,11.7])),
  moving('lead',centre,along(441,9.6,[25,28,7]))
 ),
 turnback:drive(
  track(across(right,[30.4,34.2,8.35],[35.5,39.6,right]),along(420,10.5,[25.6,30,2.6],[32,36,10.5])),
  t=>{
   // Stop before turning. Distance continues increasing on the return
   // leg so the pedestrian never walks backwards in the animation.
   const outward=1.2*(area(t,25.4,26)-area(t,27.9,29))
   const back=1.2*(area(t,29.9,31)-area(t,32.9,33.5))
   const h=-Math.PI*(.5+smooth(clip((t-29)/.9)))
   return {kind:'person',x:11.2-outward+back,s:436.4,h,walked:outward+back}
  }
 )
}

function passingCycle(){
 const at=track(across(10.15,[23.9,28.5,7.58],[31.3,36,10.15]),along(440,4.65,[25,28,4.25],[31,34,5.2]))
 // Wheel rotation uses distance along the curved path, not forward travel
 // alone. Tabulate the speed integral once, then interpolate within a tick.
 const hz=60,distance=new Float64Array(60*hz+1)
 for(let i=1;i<distance.length;i++)distance[i]=distance[i-1]+at((i-.5)/hz).speed/(3.6*hz)
 return t=>{
  const {x,s,h}=at(t),q=t*hz,i=Math.min(Math.floor(q),distance.length-2)
  const walked=distance[i]+(q-i)*(distance[i+1]-distance[i])
  return {kind:'cyclist',x,s,h,walked}
 }
}
const info=(name,detail,category,preview,weather='Clear',light='day')=>({name,detail,category,preview,weather,light})
export const extraTraffic={
 passback:info('Overtaking car returns to lane','Car moving right','Highway',29.5),
 filtering:info('Motorcycle between slow lanes','Motorcycle passing','Highway',29,'Cloudy'),
 shoulder:info('Walker facing traffic','Walker on the right','Visibility',29,'Rain','dusk'),
 hiddenqueue:info('Van reveals a stopped queue','Queue ahead','Braking',28.6,'Cloudy'),
 cycleout:info('Cyclist moves around a parked car','Cyclist ahead','Obstacles',28.8),
 leftwalk:info('Pedestrian behind a van on the left','Pedestrian from left','Crossings',28.8,'Cloudy'),
 headlights:info('Oncoming headlights at dusk','Oncoming car','Visibility',29.2,'Rain','dusk'),
 rescue:info('Ambulance passes a stopped queue','Ambulance on left','Emergency',29.1,'Clear','night'),
 retry:info('Lane change delayed by a van','Van passing on left','Highway',29),
 rolling:info('Slow traffic side by side','Slow van ahead','Braking',29.2,'Snow'),
 turnback:info('Pedestrian turns back','Pedestrian in road','Crossings',29.3)
}
export function additional(id,t){
 if(!Object.hasOwn(cases,id)||!Number.isFinite(t))throw Error('Unknown traffic case or invalid time.')
 return cases[id](Math.max(0,Math.min(60,t)))
}

// Plan-view sightline to the primary actor's centre only. Supply the actual
// road-frame actors and ego for case 18, or to reuse a sampled scene.
export function vanBlocks(id,t,actors,ego){
 if(id!=='hiddenqueue'&&id!=='leftwalk'&&id!=='18'&&id!=='blindcycle')return false
 if(!actors&&id!=='18')({actors,ego}=additional(id,t))
 const van=actors?.find(a=>a.kind==='van'),target=actors?.[0]
 if(!van||!ego||van===target)return false
 // Clip the finite eye–target segment in the van's own coordinate frame.
 // Use its opaque panel body, excluding the mirrors and rear step.
 const c=Math.cos(van.h),s=Math.sin(van.h)
 const x=ego.x-van.x,y=ego.s-van.s,dx=target.x-ego.x,dy=target.s-ego.s
 let enter=0,leave=1
 function overlaps(origin,delta,half){
  if(Math.abs(delta)<1e-10)return Math.abs(origin)<=half
  const a=(-half-origin)/delta,b=(half-origin)/delta
  enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b))
  return enter<=leave
 }
 return overlaps(c*x-s*y,c*dx-s*dy,1)&&overlaps(s*x+c*y,s*dx+c*dy,2.77)
}
