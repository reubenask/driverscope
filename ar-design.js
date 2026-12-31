// Decides what the car knows, what it shows, and what the driver can see.
// No drawing here, so every rule can be tested without a browser.
// Metres: x right, y up, z ahead. The camera is 1.5 m above the road.
export const eye=1.5,horizon=57,focal=.46
const deg=180/Math.PI
export const angles=p=>({side:Math.atan2(p.x,p.z)*deg,up:Math.atan2(p.y-eye,p.z)*deg})
export function project(p,w){ // same camera as drawRoad(): the frame is 100 units high
 const k=w*focal/Math.max(1,p.z)
 return {x:w/2+p.x*k,y:horizon+(eye-p.y)*k,k}
}
// Degrees from straight ahead. "Today" is about 10 by 5 degrees.
export const sizes={
 today:{label:'10° × 5° example',side:5,down:-4.2,up:.8},
 huawei:{label:'13° × 5° example',side:6.5,down:-4.2,up:.8}, // its height on the glass is assumed
 wide:{label:'Wider concept',side:12,down:-9,up:3},
 full:{label:'Whole windscreen',side:90,down:-90,up:90}
}
export const faults={
 none:'Working',missed:'Car misses the hazard',washed:'Sun washes it out',shifted:'Marker in the wrong place',double:'Double image',off:'No AR'
}
export const inside=(p,size)=>{const a=angles(p),s=sizes[size];return Math.abs(a.side)<=s.side&&a.up>=s.down&&a.up<=s.up}
// Where did the message stop? The first failure wins.
export function fate(hazard,size,fault){
 if(!hazard)return 'nothing'
 if(fault==='missed')return 'missed'
 if(fault==='off')return 'off'
 const at={x:hazard.x+(fault==='shifted'?3:0),y:(hazard.y0??0)+hazard.h/2,z:hazard.z}
 if(!inside(at,size))return 'outside'
 if(fault==='washed')return 'washed'
 return fault==='shifted'?'misplaced':fault==='double'?'doubled':'shown'
}
// One main message at a time. Higher level wins; ties keep the first.
export const levels={status:0,guide:1,caution:2,act:3}
export const mainMessage=list=>list.reduce((a,b)=>!a||levels[b.level]>levels[a.level]?b:a,null)
const mix=(a,b,u)=>a+(b-a)*u
export const speed=50/3.6 // 50 km/h, illustrative
// u runs from 0 to 1 through a scene. Distances and thresholds are illustrative.
export const scenes={
 cruise:{title:'Normal driving',at:.4,make:()=>({steer:'car',messages:[]})},
 left:{title:'Left turn approach',at:.42,make:u=>{
  const z=mix(34,13,u),car={kind:'car',front:true,name:'Oncoming car',x:-3.6,z:mix(70,16,u),h:1.45,w:1.8}
  return {steer:'you',junction:z,route:'left',hazard:car,messages:[
   {level:'guide',text:'Turn left · '+Math.round(z)+' m'},...(car.z<58?[{level:'caution',text:'Give way',hazard:true}]:[])]}
 }},
 right:{title:'Right turn approach',at:.5,make:u=>{
  const z=mix(32,13,u),bike={kind:'bike',name:'Cyclist',x:2.6,z:mix(16,9.5,u),h:1.75,w:.7}
  return {steer:'you',offset:3.6,junction:z,route:'right',hazard:bike,messages:[
   {level:'guide',text:'Turn right · '+Math.round(z)+' m'},{level:'caution',text:'Cyclist on your right',hazard:true}]}
 }},
 hazard:{title:'Person crossing',at:.6,make:u=>{
  const person={kind:'person',name:'Pedestrian',x:mix(5.2,.7,u),z:mix(32,10,u),h:1.72,w:.65}
  return {steer:'car',hazard:person,messages:[person.z<20?{level:'act',text:'Brake',hazard:true}:{level:'caution',text:'Person ahead',hazard:true}]}
 }},
 change:{title:'Lane change preview',at:.75,make:u=>{
  const clear=u>.5,lead={kind:'car',name:'Slow car',x:0,z:mix(34,20,u),h:1.45,w:1.8}
  return {steer:'you',lead,change:clear?'clear':'wait',messages:[clear?{level:'guide',text:'Check left mirror'}:{level:'caution',text:'Wait · car on your left'}]}
 }},
 follow:{title:'Car ahead',at:.65,make:u=>{
  const lead={kind:'car',name:'Car ahead',x:0,z:mix(42,13,u),h:1.45,w:1.8},gap=lead.z/speed
  return {steer:'you',hazard:lead,gap,messages:gap<2?[{level:gap<1.2?'act':'caution',text:gap<1.2?'Too close · brake':'Gap '+gap.toFixed(1)+' s',hazard:true}]:[]}
 }},
 lost:{title:'Lane assist stops',at:.7,make:u=>({steer:u<.35?'car':'you',faded:u>=.2,
  messages:u<.35?[]:[{level:'caution',text:'Lane assist stopped',reason:'It cannot see the lane lines.'}]})},
 night:{title:'Night and fog',at:.45,make:u=>({period:'Night',fog:55,steer:'car',
  hazard:{kind:'person',name:'Pedestrian',x:mix(2.9,1.7,u),z:mix(44,18,u),h:1.72,w:.65},messages:[{level:'caution',text:'Person ahead',hazard:true}]})},
 takeover:{title:'Take over',at:.4,make:u=>({steer:'handover',seconds:Math.max(1,Math.ceil(mix(7,0,u))),
  hazard:{kind:'works',name:'Road works',x:0,z:mix(50,16,u),h:1.1,w:3},escape:'left',
  messages:[{level:'act',text:'Take over',reason:'Road works ahead.'}]})},
 crossing:{title:'Crossing ahead',at:.45,make:u=>({steer:'you',crossing:mix(34,11,u),messages:[{level:'caution',text:'Crossing ahead',reason:'A crossing is ahead. It sees nobody there now.'}]})},
 redlight:{title:'Red light before a turn',at:.4,make:u=>{const z=mix(34,15,u);return {steer:'you',junction:z,route:'left',stop:z-6.6,
  hazard:{kind:'light',name:'Red light',x:1.9,y0:4.4,z:z+6,h:1.1,w:.45},messages:[{level:'act',text:'Stop · red light',hazard:true},{level:'guide',text:'Turn left · '+Math.round(z)+' m'}]}}},
 sudden:{title:'Car pulls out',at:.5,make:u=>{const z=mix(28,12,u);return {steer:'you',junction:z,
  hazard:{kind:'side',name:'Car pulling out',x:mix(9,1.6,u),z:z-.5,h:1.45,w:4.3},messages:[{level:u>.3?'act':'caution',text:u>.3?'Brake · car pulling out':'Car on your right',hazard:true}]}}},
 exit:{title:'Exit approach',at:.45,make:u=>({steer:'you',offset:3.6,exit:mix(30,8,u),messages:[{level:'guide',text:'Exit ahead on the right'}]})},
 limit:{title:'Speed limit changes',at:.5,make:u=>({steer:'you',limit:30,
  hazard:{kind:'sign',name:'30 limit sign',x:4.6,y0:1.7,z:mix(34,13,u),h:.9,w:.9},messages:[{level:'caution',text:'Slow down · limit 30',hazard:true}]})},
 drift:{title:'Drifting out of lane',at:.6,make:u=>{const x=1.25*u,near=1.8-.9-x // metres from tyre to line
  return {steer:'you',offset:x,drift:near<.35,messages:near<.35?[{level:'caution',text:'Drifting right · steer left'}]:[]}}},
 bend:{title:'Hidden bend in fog',at:.5,make:u=>{const z=mix(17,10,u);return {steer:'you',speed:40,bend:z,
  hazard:{kind:'bend',name:'Hidden bend',x:1.5,z:z+8,h:.6,w:1},messages:[{level:'caution',text:'Sharp bend right · slow down',hazard:true}]}}},
 parking:{title:'Finding a parking space',at:.5,make:u=>({steer:'you',speed:10,offset:1.2,bay:mix(18,9,u),messages:[{level:'guide',text:'Space on your right · fits'}]})},
 several:{title:'Several hazards at once',at:.4,make:u=>({steer:'you',speed:25,moving:1,
  bike:{x:1.1,z:mix(21,15,u),h:1.75,w:.7},unmarked:{x:mix(5.2,2.4,u),z:mix(20,12,u),h:1.72,w:.65}, // the car never marks this person
  hazard:{kind:'person',name:'Person crossing from the left',x:mix(-4.6,-1.2,u),z:mix(19,11,u),h:1.72,w:.65},messages:[{level:'act',text:'Brake · person from left',hazard:true}]})},
 // Future ideas for testing. None of these is claimed to be on sale.
 hidden:{title:'See behind a van',future:true,at:.45,make:u=>({steer:'you',van:{x:3.5,z:mix(24,10,u)},hidden:true,
  hazard:{kind:'person',name:'Child behind the van',x:mix(4.6,4.3,u),z:mix(28,14,u),h:1.25,w:.55},messages:[{level:'caution',text:'Child behind van',hazard:true}]})},
 unsure:{title:'The car is not sure',future:true,at:.5,make:u=>({steer:'car',fog:70,confidence:Math.round(mix(35,85,u)),
  hazard:{kind:'person',name:'Possible person',x:2.3,z:mix(32,13,u),h:1.72,w:.65},messages:[{level:'caution',text:u<.7?'Something ahead · not sure':'Person ahead',hazard:true}]})},
 gaze:{title:'Guide my eyes',future:true,at:.5,make:u=>({steer:'you',gaze:{x:-17+8*u,y:1.2,z:26},
  hazard:{kind:'person',name:'Pedestrian',x:mix(5,2.6,u),z:mix(27,13,u),h:1.72,w:.65},messages:[{level:'caution',text:'Look right',hazard:true}]})},
 next:{title:'What happens next',future:true,at:.4,make:u=>({steer:'car',predict:true,
  hazard:{kind:'person',name:'Pedestrian',x:mix(4.6,1.6,u),z:mix(26,12,u),h:1.72,w:.65},messages:[{level:'caution',text:'Person may cross',hazard:true}]})},
 ghost:{title:'Ghost car to follow',future:true,at:.5,make:u=>({steer:'you',ghost:{kind:'car',x:-3.6*Math.min(1,u*1.3),z:15,h:1.45,w:1.8},messages:[{level:'guide',text:'Follow the blue car'}]})},
 score:{title:'Mock score',future:true,at:.45,make:u=>({steer:'car',score:true,
  hazard:{kind:'person',name:'Pedestrian',x:mix(4,.9,u),z:mix(27,12,u),h:1.72,w:.65},messages:[{level:'caution',text:'Person ahead',hazard:true}]})},
 pillar:{title:'See through the pillar',future:true,at:.5,make:u=>({steer:'you',pillar:true,
  hazard:{kind:'person',name:'Person behind the pillar',x:mix(-7.4,-5,u),z:mix(13,8.6,u),h:1.72,w:.65},messages:[{level:'caution',text:'Person on your left',hazard:true}]})},
 siren:{title:'Ambulance out of view',future:true,at:.25,make:u=>{const x=mix(-32,40,u),coming=x<3 // the car announces only the first vehicle
  return {steer:'you',speed:0,junction:13,siren:true,second:{x:mix(58,-3,u),z:12},
  hazard:{kind:'amb',name:'Ambulance',x,z:14.5,h:2.3,w:5},messages:coming?[{level:'act',text:'Ambulance from left · stop',hazard:true}]:[]}}},
 film:{title:'Film for the passenger',future:true,at:.35,make:u=>({steer:'you',film:true,
  hazard:{kind:'person',name:'Person crossing',x:mix(7,.4,u),z:mix(24,13,u),h:1.72,w:.65},messages:[{level:u>.4?'act':'caution',text:u>.4?'Brake':'Person on your right',hazard:true}]})},
 limits:{title:'What the car cannot see',future:true,at:.45,make:u=>({steer:'car',van:{x:3.5,z:mix(22,10,u)},blind:true,messages:[{level:'caution',text:'Cannot see behind van',reason:'It cannot see behind the van.'}]})}
}
export const amounts={needed:'Only what is needed',busy:'Everything at once'}
export function view(id,u,size='full',fault='none',source=scenes[id].make(u)){
 const s={id,offset:0,period:'Day',fog:0,...source},outcome=fate(s.hazard,size,fault)
 // A missed hazard must also remove its words, or the display would reveal it.
 const known=s.messages.filter(m=>!(fault==='missed'&&m.hazard))
 const main=fault==='off'?null:mainMessage(known)
 // Five-second approach sketches stop before the manoeuvre. Use the
 // actual movement of the junction or ramp for road travel and speed.
 const point=s.exit?'exit':s.junction?'junction':null
 if(point){
  const start=scenes[id].make(0)[point]
  s.travel=start-s[point]
  s.speed=Math.round((start-scenes[id].make(1)[point])*3.6/5)
 }
 // Preserve the deliberately missed-hazard condition in the fault demo.
 const turnCue=!s.route||!main?null:main.level==='guide'?'preview':s.stop?'stop':'yield'
 // A missed sign leaves the old limit on the road, which looks just as certain.
 const shownLimit=s.limit?(fault==='missed'?50:s.limit):null
 // The score only reflects what the car detected, so a missed hazard leaves it high.
 const score=s.score?(fault==='missed'?85:40):null
 return {...s,outcome,main,score,shownLimit,turnCue,readable:fault!=='washed'&&fault!=='off'}
}
