import {kinds,placeOf,places} from './ar-study.js'

// The answer interface offers five directions. A position on the horizontal
// response line is binned the same way as the exported location. Radius,
// bearing within a sector, fixation and depth were never measured.
const marks={
 door:'M10 19V5l8-2 2 14-10 2Zm1-9 7-1m-4 4h2M4 20V4m3 13-3-3-3 3',
 barrier:'M2 7h20v7H2ZM5 7l4 7m3-7 4 7m2-7 4 7M5 14v6m14-6v6',
 van:'M2 17V6h13l6 6v5h-2M3 17h1m4 0h7M14 6v7h7M4 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0m11 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
 queue:'M2 19v-5l2-4h10l2 4v5ZM2 14h14M8 7l1-2h10l3 5v5h-3',
 debris:'M4 8l8-5 8 5-8 5ZM4 8v9l8 5 8-5V8m-8 5v9',
 dog:'M2 7l4 4h9l2-6 5 3-2 3h-2l-2 4H7l-2-5m3 5-3 5m10-5 2 5',
 deer:'M3 9l2 2h9l3-7 5 3-2 2h-2l-2 6H7l-2-5m3 5-4 6m11-6 3 6M17 5l-4-3m4 3 2-3',
 car:'M4 10l2-5h12l2 5M3 17v-5l2-2h14l2 2v5H3ZM5 17v2m14-2v2M6 14h2m8 0h2',
 person:'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 2-2 6-5 6m5-6 5 2 2 4M4 13l4-4h4l4 4h4',
 bike:'M8.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm14 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 16l4-7h7l-4 7H5Zm7 0L8 6M6 6h4m9 10L15 4h-3',
 moto:'M8 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM3 10h6l2 2h3l3-3m-5-4h3l4 11M7 11l4 5h2l3-6h-6',
 siren:'M2 17V6h12v11m0-8h4l4 5v3H2m4-6h4m-2-2v4m-3 4a2 2 0 1 0 4 0m7 0a2 2 0 1 0 4 0M6 4h4',
 limit:'M20 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 18v4M8 10h8',
 other:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 4 3l-1 1v1m0 3v.1'
}
export const objectIcon=kind=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${marks[kind]??marks.other}"/></svg>`

const ns='http://www.w3.org/2000/svg'
function svg(tag,attrs,text){
 const el=document.createElementNS(ns,tag)
 for(const [attr,value] of Object.entries(attrs))el.setAttribute(attr,value)
 if(text!==undefined)el.textContent=text
 return el
}
const pt=(a,r)=>[200+r*Math.sin(a*Math.PI/180),177-r*Math.cos(a*Math.PI/180)]
const arc=(a,b,r)=>`M${pt(a,r)} A${r} ${r} 0 0 1 ${pt(b,r)}`
const labels=['Left side / rear','Ahead left','Ahead','Ahead right','Right side / rear']
const anchors=[[66,207],[59,60],[200,19],[341,60],[334,207]]

export function reportMap(stop){
 const known=Array.isArray(stop?.said),reports=known?stop.said:[]
 const map=svg('svg',{class:'arReportMap',viewBox:'0 0 400 225',role:'img'})
 const zones=places.map(([code])=>reports.filter(r=>placeOf(r.x)===code))
 const count=zones.reduce((n,z)=>n+z.length,0)
 const empty=!known?'No response recorded':!reports.length?'No objects reported':!count?'Location unknown':''
 const keys=zones.flatMap((z,i)=>z.map(r=>(kinds[r.kind]||'Other')+' · '+places[i][1]))
 if(count<reports.length)keys.push('Location unknown')
 map.setAttribute('aria-label',empty||'Reported directions. '+keys.join('. '))
 const grid=svg('g',{fill:'none',stroke:'#83b8c7','stroke-opacity':.24})
 const type=svg('g',{'text-anchor':'middle',fill:'#c7dce6','font-size':14,'font-weight':480})
 const signs=svg('g',{})
 map.append(grid,type,signs)
 for(let i=0;i<5;i++){
  const a=i*36-90,b=a+36,active=zones[i].length>0
  grid.append(svg('path',{d:arc(a+1,b-1,144)+'L200 177Z',fill:active?'#51d9c4':'#93bccc','fill-opacity':active?.14:.035,stroke:'none'}))
  grid.append(svg('path',{d:arc(a+1,b-1,144),stroke:active?'#82efdb':'#8db7c7','stroke-opacity':active?1:.58,'stroke-width':active?3:1.4}))
  type.append(svg('text',{x:anchors[i][0],y:anchors[i][1],fill:active?'#95f4df':'#cfdee5'},labels[i]))
  if(!active)continue
  const [x,y]=pt(a+18,106),group=svg('g',{transform:`translate(${x} ${y})`})
  group.append(svg('circle',{r:25,fill:'#092d38',stroke:'#83e8d6','stroke-width':1.5}))
  const kind=zones[i][0].kind
  for(const r of zones[i])group.append(svg('title',{'data-report-kind':r.kind},kinds[r.kind]||'Other'))
  if(zones[i].length===1)group.append(svg('path',{transform:'translate(-14 -14) scale(1.167)',d:marks[kind]??marks.other,stroke:'#97f7df','stroke-width':1.65,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}))
  else group.append(svg('text',{x:0,y:6,'text-anchor':'middle','font-size':19,'font-weight':640,fill:'#96f4df'},zones[i].length))
  signs.append(group)
 }
 for(let k=0;k<=50;k++){
  const a=k*3.6-90
  grid.append(svg('path',{d:`M${pt(a,k%5?137:133)}L${pt(a,141)}`}))
 }
 for(const r of [45,80,113])grid.append(svg('path',{d:arc(-90,90,r),'stroke-dasharray':r===80?'3 4':'none'}))
 for(let k=0;k<=5;k++)grid.append(svg('path',{d:`M200 177L${pt(k*36-90,144)}`}))
 grid.append(svg('path',{d:'M194 158Q200 155 206 158L208 164V189Q200 193 192 189V164ZM194 164H206L204 169H196ZM196 183H204L206 187H194Z',stroke:'#deedf4',fill:'#193749','stroke-opacity':1,'stroke-width':1.4}))
 if(empty){
  signs.append(svg('rect',{x:109,y:83,width:182,height:32,rx:7,fill:'#152f41'}))
  signs.append(svg('text',{x:200,y:104,'text-anchor':'middle','font-weight':500,'font-size':14,fill:'#f1f7f8'},empty))
 }
 return map
}
