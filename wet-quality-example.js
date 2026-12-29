import {blankStudy} from './wet-example.js'

// Synthetic regression target, not a reconstruction of any participant.
// The aggregate checks and three event times come from the independent review.
// The invented wave, quality scores, rejection positions and scales are illustrative.
export function qualityExample(){
 const s=blankStudy('Fictional quality check','SIM-QUALITY')
 const origin=530,rateHz=256,cue=535.79296875,trigger=(cue-origin)*rateHz
 const source=(id,label,category,headers,channels)=>({
  id,label,category,headers,channels,timeIndex:0,timeUnit:'s',rateHz,provenance:'SIMULATED',
  sheet:'Generated',filename:'fictional-'+id+'.csv',anchors:[{local:origin,study:0}],rows:[]
 })
 const eye=source('eyes','Pupil screening · fictional','eye',['timestamp','PupilDiameter','PupilDiameterQ'],[
  {key:'pupil',type:'scalar',unit:'m',column:1,validityIndex:2,qualityRule:{kind:'numeric',unit:'unitless',op:'>',threshold:0}},
  {key:'quality_score',type:'scalar',unit:'unitless',column:2}
 ])
 const events=source('events','Event codes · fictional','vehicle',['timestamp','request_code','mode_code'],[
  {key:'tor',column:1,type:'event',unit:'code'},{key:'mode',column:2,type:'categorical',unit:'code'}
 ])
 let k=0
 for(let i=0;i<3840;i++){
  const t=origin+i/rateHz,excluded=i%89===0&&i<43*89
  const diameter=excluded ? .004:.0033906821630043846+.0004*Math.sin(10*Math.PI*k++/3797)
  eye.rows.push([t,diameter,excluded?0:(1+(i*37)%99)/100])
  events.rows.push([t,i<trigger?14:3,i<trigger+1049?1:i<trigger+1075?-1:0])
 }
 s.sources=[eye,events]
 s.episodes=[{id:'coded',run:'Synthetic test',road:'Fictional',incident:'Takeover cue',mode:'unknown',anchor:cue-origin,from:-1,to:5,
  rules:[{event:'request',eligible:'yes',source:'events',key:'tor',test:'onset',value:'3'},
   {event:'mode',eligible:'yes',source:'events',key:'mode',test:'change',value:''},
   {event:'human',eligible:'yes',source:'events',key:'human_brake',test:'above',value:'0'}]}]
 return s
}
