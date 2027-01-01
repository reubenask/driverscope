// One catalogue for the home menu and the Workbench's links back to Illustration.
// The main viewer keeps ownership of its existing camera and replay commands.
export const toolGroups=[
 {id:'observe',name:'Cameras & visibility',icon:'eye',items:[
  ['coverageToggle','Camera coverage','coverage=dual'],
  ['cameras','Compare cameras','lab=cameras'],
  ['visibility','Driver visibility','experiment=visibility'],
  ['gaze','Gaze analysis','experiment=visibility&study=gaze']
 ]},
 {id:'seating',name:'Seating & posture',icon:'seat',items:[
  ['posture','Posture','experiment=posture'],
  ['fit','Seat fit','experiment=fit'],
  ['driver','3D driver','experiment=driver'],
  ['period','Over time','experiment=period']
 ]},
 {id:'interaction',name:'Interaction & HMI',icon:'wheel',items:[
  ['interaction','Who is in control','lab=interaction'],
  ['transitions','Control transitions','transitions=setup'],
  ['warnings','Warnings','lab=warnings'],
  ['ar','AR windscreen','lab=ar'],
  ['comprehension','Comprehension','lab=comprehension']
 ]},
 {id:'signals',name:'Signals & replay',icon:'pulse',items:[
  ['sync','Signal timing','lab=sync'],
  ['openTwin','Drive replay','replay=synthetic']
 ]},
 {id:'scenarios',name:'Scenarios',icon:'weather',items:[
  ['environment','Environment & weather','lab=environment'],
  ['synthetic','Synthetic drivers','lab=synthetic']
 ]}
];

export function resolveToolLink(params){
 const route=params.get('experiment');
 if(route!=='cameras'&&route!=='signals')return;
 if(!params.has('lab'))params.set('lab',route==='cameras'?'cameras':'sync');
 params.delete('experiment');
}
