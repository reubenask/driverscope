import {rightTurn} from './ar-turn.js'
// The menu and direct links share an event index in the standard 38 s drive.
// The entries select a preview moment, never a new driver or a control policy.
export const scenes=[
 ['City & navigation',[
  ['city','City drive',1.2],['turn','Right turn',6.1],['station','Station approach',29.5],
  ['left','Left lane preview',7.05],['right','Right lane preview',10.94],['mirror','Rear mirror',5.04],
  ['pass','Overtaking car',3.58],['works','Lane closure',6.65],['alpine','Lakeside highway',2.2]
 ]],
 ['People & hazards',[
  ['junction','Busy crossing',6.08],['walk','Pedestrian',6.17],['bike','Cyclist',6.25],['ambulance','Ambulance',6.42],
  ['deer','Deer crossing',28.5],['brake','Closing gap',31.8]
 ]],
 ['In-car displays',[
  ['dial','Speed & media',2.52],['trip','Trip & driver mode',1.8],['call','Incoming call',6.17]
 ]],
 ['Future concepts',[
  ['early','Early alert',3.35],['blind','Hidden crossing',4.04],['forecast','Possible path',5.92],
  ['fog','Lane beacons',2.21],['quiet','Call deferral',6.17],['loss','Tracking loss',3.32]
 ]]
]
export const moments=Object.fromEntries(scenes.flatMap(([,items])=>items.map(([id,,t])=>[id,t])))
const mod=(n,k)=>((n%k)+k)%k
// The next crossing and its neighbours must also be open in the mirrors.
// Use physical stations, not the index of a recycled stretch of guardrail.
export function deerOpenings(d){
 const mid=312+330*Math.round((d-312)/330)
 return [mid-330,mid,mid+330]
}
export const previewReach=27.2
const vehicleHalfLength=2.45
// The camera car stays in its lane during a mirror check. Keep the other
// lane occupied until the back of the passing car clears the whole preview.
export function passingTraffic(name,d){
 const move=name==='left'?-1:name==='right'?1:0
 if(!move&&name!=='pass')return null
 const spacing=330*(move ? .32 : .435)
 const z=move?12.8+((move<0?95:135)-d)*.32:7-d*.435
 const rearDistance=mod(z+spacing/2,spacing)-spacing/2
 return {move,rearDistance,spacing,conflict:!!move&&rearDistance<=16&&-rearDistance<=previewReach+vehicleHalfLength}
}

// One cue state for the road, windshield and dashboard. A mirror check
// never requests a turn. A hazard temporarily replaces route guidance.
export function guidance(event,remaining){
 const {move,warning,conflict,showLead,gap}=event
 const turn=!!event.route&&event.route.phase!=='exit'
 const check=move<0?'Check left':move>0?'Check right':''
 const status=conflict?'Wait':warning?'Caution':check
 const extent=Math.min(remaining,showLead?gap-.5:Infinity)
 const straight=!turn&&!status&&!event.alpine&&event.name!=='brake'&&extent>2
 return {turn,check,status,extent:straight?extent:0}
}
// Place every repeat on a real junction. The pedestrian and bike use the
// upstream zebra, the ambulance uses the centre of the transverse road.
export function crossingAt(name,d,eyeX=5.75){
 const kind=({junction:'walk',call:'walk',walk:'walk',blind:'walk',quiet:'walk',bike:'bike',forecast:'bike',deer:'deer',
  early:'ambulance',ambulance:'ambulance'})[name]
 if(!kind)return null
 const [location,rate,center,w,h,depth,label]={
  walk:[80.5,.161,18,1.08,1.79,.58,'Pedestrian crossing'],
  bike:[80.5,.46,18,1.89,1.77,.68,'Cyclist crossing'],
  ambulance:[92,.89,25,6.42,2.87,2.68,'Ambulance crossing'],
  deer:[312,.61,25,2.24,1.64,.64,'Deer crossing']
 }[kind]
 const distance=mod(location-d+120,330)-120
 const targetX=5.75+(distance-center)*rate
 // The lakeside road ends in a bank. Wait at the verge until crossing.
 const x=kind==='deer'?Math.min(12.65,targetX):targetX
 // Horizontal sightline to the pedestrian's centre against the body of
 // the parked SUV. This ignores transparent windows and partial visibility.
 const parked=name==='blind'?{x:9.35,distance:distance-10}:null
 const lineAt=z=>eyeX+(x-eyeX)*z/distance
 const blocked=!!parked&&parked.distance>2.45&&
  lineAt(parked.distance-2.45)<parked.x+.95&&lineAt(parked.distance+2.45)>parked.x-.95
 const visible=distance>0&&(kind==='deer'?distance<94:Math.abs(x)<(kind==='ambulance'?36:15.5))
 return {distance,x,kind,w,h,depth,label,blocked,rate,parked,
  visible,marked:visible&&!blocked&&distance<39&&distance>2&&x>-5,
  forecast:name==='forecast'&&distance>12&&distance<33,
  aheadOfSight:name==='early'&&distance>39&&distance<=62}
}
export function roadEvent(name,d,recorded=false,currentRoute=null,eyeX=5.75){
 const crossing=crossingAt(name,d,eyeX),local=mod(d,330)
 const alpine=name==='alpine'||name==='deer'||name==='fog'
 const route=name==='turn'?currentRoute??rightTurn(d,recorded):null
 const turn=route?.remaining??null
 const lost=name==='loss'&&local>=31&&local<61
 const works=name==='works'?mod(104-d+135,330)-135:null
 const closing=name==='brake'
 const gap=closing?16-9*Math.cos((local-330)*Math.PI*2/110):17.4+3.1*Math.sin(d*.041)
 const second=name==='junction'?crossingAt('bike',d-4.9):null
 const traffic=passingTraffic(name,d)
 const {move=0,rearDistance=null,conflict=false}=traffic??{}
 const passing=name==='pass'&&rearDistance<1&&rearDistance>-18
 const warning=conflict?(move<0?'Vehicle on left':'Vehicle on right'):second?.marked&&crossing.marked?'Two road users':second?.marked?second.label:crossing?.forecast?'Possible cyclist path':crossing?.blocked?'View blocked · crossing':crossing?.aheadOfSight?'Possible cross traffic':
  crossing?.marked?crossing.label:passing?'Passing on the left':works!==null&&works> -18&&works<60?'Right lane closed':
  closing&&gap<11?'Short gap · '+Math.round(gap)+' m':lost?'Tracking unavailable':''
 return {name,crossing,alpine,turn,route,lost,works,gap,warning,local,
  second,move,rearDistance,conflict,traffic,passing,
  showCall:name==='call'?local>=16&&local<85:name==='quiet'&&((local>=16&&local<38)||(local>=86&&local<111)),
  deferred:name==='quiet'&&local>=38&&local<86,
  showLead:!crossing&&turn===null&&name!=='station',
  showTrip:name==='trip',station:name==='station'}
}
