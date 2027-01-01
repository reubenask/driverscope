import {groups,resources,unitLabels,missingAt} from './wet-dwam-model.js'
import {areaActivity} from './wet-dwam-aoi.js'

export const description={V:'Visual workload · VWI',head:'Head physical workload',upper:'Upper-body physical workload',lower:'Lower-body physical workload'}
export const formula={V:'(zFR − zVR + zPS − zBR) / 4',head:'(zAngular + zYaw + zPitch) / 3',upper:'(zHand L + zHand R + zElbow L + zElbow R + zShoulder L + zShoulder R) / 6',lower:'(zLower leg R + zFoot R + zAnkle R) / 3'}
const regionName={V:'Whole display',head:'Head · HAP',upper:'Upper body · UBCA',lower:'Lower body · LBCA'}
const eyeFields=['FR','VR','PS','BR']
export const allMeasures='<option value="all">All measures</option><optgroup label="Workload">'+
 resources.map(k=>'<option value="'+k+'">'+description[k]+'</option>').join('')+'</optgroup>'+
 resources.map(k=>'<optgroup label="'+regionName[k]+'">'+groups[k].map((n,i)=>'<option value="'+k+i+'">'+n+'</option>').join('')+
 (k==='V'?'<option value="V4">Pupil diameter</option>':'')+'</optgroup>').join('')
const finite=Number.isFinite
const fmt=(v,d=3)=>finite(v)?(+v.toFixed(d)).toFixed(d).replace(/^-/,'−'):'—'
function label(k,i){
 return i===null?description[k]:k==='V'&&i===4?'Pupil diameter':groups[k][i]
}
export const selection=id=>({region:id.replace(/\d+$/,''),indicator:/\d$/.test(id)?+id.slice(-1):null})
function raw(row,p,k,i,gap){
 if(k==='V')return i===4?(finite(p.PS)?p.PS+row.rest:null):p[eyeFields[i]]
 return !p.t||missingAt(p.t-1,gap,'body')?null:row.series[p.t-1].motion[k][i]
}
export function renderSingle(host,row,s,model,trace,current,color){
 const {region:k,indicator:i}=selection(s.focus)
 const index=i===null,name=label(k,i)
 const values=trace.map(p=>index?p[k]:raw(row,p,k,i,s.gap))
 const valid=values.filter(finite)
 const unit=index?'relative units':i===4&&k==='V'?'mm':unitLabels[k][i]
 const digits=unit==='m/s'?4:unit==='rad/s'?3:2
 const currentValue=values.at(-1)
 const [min,max]=[Math.min(...valid),Math.max(...valid)]
 const lo=valid.length?Math.min(0,min):0,hi=valid.length?Math.max(0,max):1
 const low=!index&&min>0?min:lo
 const span=hi-low||1,pad=span*.09
 const x=t=>48+t*390/38,y=v=>159-145*(v-low+pad)/(span+2*pad)
 let axes='',paths='',dots='',connected=false
 for(let a=0;a<=4;a++){
  const v=low+span*a/4
  axes+='<path d="M48 '+y(v)+'H438" stroke="#d9e6ec"/><text x="43" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v,digits)+'</text>'
 }
 for(const t of [0,10,20,30,38])axes+='<text x="'+x(t)+'" y="177" text-anchor="middle">'+t+'s</text>'
 values.forEach((v,j)=>{
  if(!finite(v)){connected=false;return}
  paths+=(connected?'L':'M')+x(j+1)+' '+y(v)+' '
  dots+='<circle cx="'+x(j+1)+'" cy="'+y(v)+'" r="'+(j===values.length-1?3.6:1.9)+'"><title>'+(j+1)+' s · '+fmt(v,digits)+' '+unit+'</title></circle>'
  connected=true
 })
 const svg='<svg viewBox="0 0 456 190" role="img" aria-label="'+name+' through '+current.t+' seconds">'+axes+
 '<path d="'+paths+'" fill="none" stroke="'+color[k]+'" stroke-width="2.2" stroke-linejoin="round"/><g fill="'+color[k]+'">'+dots+'</g></svg>'
 const w=model.calibration[k].signed
 const rule=model.recipe.profile==='equal'?formula[k]:'Custom weighted mean · exploratory'
 const related=groups[k].map((n,j)=>'<button data-only="'+k+j+'" aria-pressed="'+(i===j||i===4&&k==='V'&&j===2)+'">'+n+'<b>'+fmt(raw(row,current,k,j,s.gap),unitLabels[k][j]==='m/s'?4:3)+' '+unitLabels[k][j]+'</b></button>').join('')
 const details=index?rule:'Weight in '+regionName[k].split(' · ')[0]+' · '+fmt(100*w[i===4?2:i],1)+'%'+(i===4?' after resting correction':'')
 const title='<div class="dw-between"><h2>'+name+'</h2><output style="color:'+color[k]+'">'+fmt(currentValue,digits)+' <small>'+unit+'</small></output></div>'
 if(!host.querySelector('.dw-isolate')||host.dataset.choice!==s.focus){
  host.dataset.choice=s.focus
  host.innerHTML='<div class="dw-isolate"></div><div class="dw-formula">'+details+'</div><div class="dw-related">'+related+'</div>'
 }
 host.querySelector('.dw-isolate').innerHTML=title+svg
 host.querySelectorAll('[data-only]').forEach((el,j)=>{
  const u=unitLabels[k][j]
  el.querySelector('b').textContent=fmt(raw(row,current,k,j,s.gap),u==='m/s'?4:3)+' '+u
 })
}
export function updateAreas(host,row,s){
 const areas=areaActivity(row,s.t,s.gap)
 const time=s.t.toFixed(1)
 host.innerHTML='<div class="dw-between"><b>Areas of interest</b><small>'+time+' s elapsed'+(areas[0].partial?' · Tracking gap':'')+'</small></div>'+
 '<div class="dw-area-row"><small>Area</small><small>Visits</small><small>Fixations</small><small>Fixated</small></div>'+
 areas.map(a=>'<div class="dw-area-row" data-active="'+a.active+'"><span>'+a.area+'</span><b>'+a.visits+'</b><b>'+a.fixations+'</b><b>'+fmt(a.seconds,2)+' s</b></div>').join('')+
 '<small>Observed since the start. A mirror check can begin a local visit without leaving the screen. These counts stay separate from VWI.</small>'
}

// Keep the original canvas mounted through every layout change.
export function splitControls(host,s){
 const q=sel=>host.querySelector(sel)
 const stage=q('.dw-stage'),pair=q('.dw-pair'),divider=q('#dw-divider'),height=q('#dw-height')
 const graph=q('#dw-graphs'),expand=q('#dw-expand'),narrow=matchMedia('(max-width:870px)')
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
 function set(){
  const stacked=narrow.matches
  const min=stacked?210:235,max=stacked?700:850
  s.split=clamp(s.split,30,70)
  const h=s[stacked?'phoneHeight':'stageHeight']
  stage.style.setProperty('--driver-width',s.split+'%')
  stage.style.setProperty('--frame-height',h?(clamp(h,min,max)+(stacked?0:138))+'px':stacked?'clamp(245px,68vw,390px)':'clamp(455px,52vh,615px)')
  stage.classList.toggle('dw-wide',s.big)
  host.classList.toggle('dw-enlarged',s.big)
  stage.classList.toggle('dw-no-graphs',!s.graphs)
  q('.dw-plot').hidden=!s.graphs
  divider.hidden=!s.graphs||stacked
  divider.setAttribute('aria-valuenow',Math.round(s.split))
  divider.setAttribute('aria-valuetext',Math.round(s.split)+'% driver')
  height.setAttribute('aria-valuemin',min)
  height.setAttribute('aria-valuemax',max)
  height.setAttribute('aria-valuenow',Math.round(clamp(q('#dw-deck').clientHeight,min,max)))
  height.setAttribute('aria-valuetext',Math.round(q('#dw-deck').clientHeight)+' pixels')
  graph.setAttribute('aria-expanded',s.graphs)
  graph.setAttribute('aria-pressed',s.graphs)
  graph.querySelector('span').textContent=s.graphs?'Hide graphs':'Show graphs'
  expand.setAttribute('aria-pressed',s.big)
  expand.textContent=s.big?'Restore':'Enlarge'
 }
 function resize(el,vertical){
  let start
  const coord=e=>vertical?e.clientY:e.clientX
  const key=()=>vertical?narrow.matches?'phoneHeight':'stageHeight':'split'
  const current=()=>vertical?q('#dw-deck').clientHeight:s.split
  const change=value=>{s[key()]=vertical?clamp(value,narrow.matches?210:235,narrow.matches?700:850):clamp(value,30,70);set()}
  el.onpointerdown=e=>{
   if(e.button!==0)return
   start={at:coord(e),size:current()}
   el.setPointerCapture(e.pointerId)
  }
  el.onpointermove=e=>{
   if(start&&el.hasPointerCapture(e.pointerId))change(start.size+(coord(e)-start.at)*(vertical?1:100/pair.clientWidth))
  }
  el.onlostpointercapture=()=>{start=null}
  el.ondblclick=()=>{s[key()]=vertical?null:47;set()}
  el.onkeydown=e=>{
   const d=vertical?32:4
   const step=vertical?{ArrowUp:-d,ArrowDown:d}:{ArrowLeft:-d,ArrowRight:d}
   if(e.key in step)change(current()+step[e.key])
   else if(e.key==='Home'||e.key==='End')change(e.key==='Home'?0:1000)
   else if(e.key==='Enter')el.ondblclick()
   else return
   e.preventDefault()
  }
 }
 resize(divider,false);resize(height,true)
 graph.onclick=()=>{s.graphs=!s.graphs;set()}
 expand.onclick=()=>{
   s.big=!s.big
   if(s.big){
    s.before=[s.stageHeight,s.phoneHeight]
    s.stageHeight=Math.max(462,innerHeight-362)
    s.phoneHeight=Math.max(310,innerHeight-342)
   }else [s.stageHeight,s.phoneHeight]=s.before
   set();host.closest('dialog').scrollTop=0
 }
 narrow.addEventListener('change',set)
 set()
 return {refresh:set,show(){s.graphs=true;set()},dispose(){narrow.removeEventListener('change',set);host.classList.remove('dw-enlarged')}}
}
