import {probeExposure,exposureRule} from './ar-exposure.js'
import {items} from './ar-drive.js'
export function inspectFrame(host,scene,setup){
 if(!host.open)return
 const records=probeExposure(scene,setup)
 const box=host.querySelector('div')
 const fragment=document.createDocumentFragment()
 const add=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;fragment.append(n);return n}
 const pct=v=>v==null?'—':Math.round(v*100)+'%'
 add('small','Simulated forward view · '+scene.t.toFixed(2)+' s')
 for(const o of scene.list.filter(o=>o.road)){
  const r=records.get(o.id)
  const label=r.eligible?'Eligible':r.eligible===null?'Unknown':'Excluded'
  add('strong',items[o.id].name+' · '+label).className=r.eligible?'arOn':'arReview'
  add('span',r.reason+' · '+r.view+' · exposed '+pct(r.visibleFraction)+' · width '+(r.angularSizeDeg==null?'—':r.angularSizeDeg.toFixed(2)+'°'))
  add('span','Continuous '+(r.exposureMs==null?'—':r.exposureMs+' ms')+' · prior 2 s '+(r.priorExposureMs==null?'—':r.priorExposureMs+' ms')+' · marker overlap '+pct(r.cueOverlapFraction))
 }
 if(!scene.list.some(o=>o.road))add('span','No physical target in this frame.')
 add('small','Requires a clear centre, ≥50% exposed and ≥0.5° wide for '+exposureRule.minMs+' ms. Based on modeled shapes. Mirror views are separate. Perception and gaze are unknown.')
 box.replaceChildren(fragment)
}
