// The menu and direct links share an event index in the standard 38 s drive.
// The entries select a preview moment, never a new driver or a control policy.
export const scenes=[
 ['City & navigation',[
  ['city','City drive',1.2],['turn','Right turn preview',6.1],['station','Station approach',29.5],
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
// Place every repeat on a real junction. The pedestrian and bike use the
// upstream zebra, the ambulance uses the centre of the transverse road.
export function crossingAt(name,d){
 const kind=({junction:'walk',call:'walk',walk:'walk',blind:'walk',quiet:'walk',bike:'bike',forecast:'bike',deer:'deer',
  early:'ambulance',ambulance:'ambulance'})[name]
 if(!kind)return null
 const [location,rate,center,w,h,depth,label]={
  walk:[80.5,.161,18,1.08,1.79,.58,'Pedestrian crossing'],
  bike:[80.5,.46,18,1.89,1.77,.68,'Cyclist crossing'],
  ambulance:[92,.89,25,6.42,2.87,2.68,'Ambulance crossing'],
  deer:[312,.61,25,2.24,1.64,.64,'Deer crossing']
 }[kind]
 const distance=mod(location-d+35,330)-35
 const x=5.75+(distance-center)*rate
 const blocked=name==='blind'&&distance>32&&distance<65
 return {distance,x,kind,w,h,depth,label,blocked,rate,
  visible:distance>0&&Math.abs(x)<36,
  marked:!blocked&&distance<39&&distance>2&&x>-5,
  forecast:name==='forecast'&&distance>12&&distance<33,
  aheadOfSight:name==='early'&&distance>39&&distance<=62}
}
export function roadEvent(name,d){
 const crossing=crossingAt(name,d),local=mod(d,330)
 const alpine=name==='alpine'||name==='deer'||name==='fog'
 const turn=name==='turn'?mod(92-d+24,330)-24:null
 const lost=name==='loss'&&local>=31&&local<61
 const works=name==='works'?mod(104-d+28,330)-28:null
 const closing=name==='brake'
 const gap=closing?16-9*Math.cos((local-330)*Math.PI*2/110):17.4+3.1*Math.sin(d*.041)
 const second=name==='junction'?crossingAt('bike',d-4.9):null
 const move=name==='left'?-1:name==='right'?1:0
 const rearDistance=move?12.8-(mod(d-(move<0?95:135)+165,330)-165)*.32:null
 const conflict=!!move&&rearDistance<=16&&rearDistance>-7.8
 const warning=conflict?(move<0?'Vehicle on left':'Vehicle on right'):second?.marked&&crossing.marked?'Two road users':second?.marked?second.label:crossing?.forecast?'Possible cyclist path':crossing?.blocked?'View blocked · crossing':crossing?.aheadOfSight?'Possible cross traffic':
  crossing?.marked?crossing.label:works>0&&works<60?'Right lane closed':
  closing&&gap<11?'Short gap · '+Math.round(gap)+' m':lost?'Tracking unavailable':''
 return {name,crossing,alpine,turn,lost,works,gap,warning,local,
  second,move,rearDistance,conflict,
  showCall:name==='call'?local>=16&&local<85:name==='quiet'&&((local>=16&&local<38)||(local>=86&&local<111)),
  deferred:name==='quiet'&&local>=38&&local<86,
  showLead:!crossing&&turn===null&&name!=='station',
  showTrip:name==='trip',station:name==='station'}
}
