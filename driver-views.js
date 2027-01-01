import {cameraDivider} from './camera-divider.js'
import {mountPanes} from './view-panes.js'
import {icon} from './icons.js'

export const driverAngles={orbit:'Driver',face:'Face',eyes:'Eyes',arms:'Arms',hands:'Steering',legs:'Legs',feet:'Pedals'}
export const extraDriver='<div class="vp-secondary"><div id="dw-second-driver"></div>'+
 '<select id="vp-detail" aria-label="Second camera">'+Object.entries(driverAngles)
 .map(([k,name])=>'<option value="'+k+'">'+name+'</option>').join('')+'</select></div>'

// Keep camera choice, visibility, graphs and the clock as independent inputs.
// Both labs retain their original primary view controls and driver instance.
export function driverViews({host,driver,primary,road,onLayout}){
 const q=s=>host.querySelector(s)
 const deck=q(road?'.ct-stage':'#dw-deck')
 const divider=cameraDivider(deck,'vp-divider')
 const secondary=q('#dw-second-driver')
 const detail=q('#vp-detail')
 const initial=road?['road','driver']:['driver']
 const query=new URLSearchParams(location.search)
 const requested=query.get('panes')?.split(',')
 let second=primary==='hands'?'feet':'hands',paired=null
 if(requested?.includes('pedals')&&primary!=='feet')second='feet'
 function options(){
  detail.value=second
  for(const option of detail.options)option.disabled=option.value===primary
 }
 function updateDivider(ids){
  if(ids.includes('driver')&&ids.includes('detail'))divider.show(driverAngles[primary],driverAngles[second],'dw-driver dw-second-driver')
  else divider.show()
 }
 options()
 const panes=mountPanes({
  title:'Visible cameras',bar:q('.vp-cameras'),container:deck,initial,max:2,
  panes:[
   ...(road?[{id:'road',label:'Road',element:q('#ct-screen')}]:[]),
   {id:'driver',label:()=>driverAngles[primary],element:q('.vp-primary')},
   {id:'detail',label:()=>driverAngles[second],element:q('.vp-secondary')}
  ],
  onChange(ids){
   const side=ids.includes('detail')
   deck.classList.toggle('vp-no-road',!ids.includes('road'))
   if(side&&paired!==second){
    driver.pair(secondary,second)
    paired=second
   }
   if(!road)q('.dw-camera').hidden=!ids.includes('driver')
   onLayout(ids)
   // Move the shared canvas before observer delivery. Reparenting it
   // during a resize notification can trigger a WebKit layout loop.
   driver.resize()
   updateDivider(ids)
  }
 })
 if(requested?.length<=2){
  const ids=requested.map(k=>['steering','pedals'].includes(k)?'detail':k)
  if(ids.every(id=>['driver','detail',...(road?['road']:[])].includes(id))&&new Set(ids).size===ids.length)panes.set(ids)
 }
 detail.onchange=()=>{
  second=detail.value
  driver.pair(secondary,second)
  paired=second
  panes.refresh()
  updateDivider(panes.ids)
 }
 return {
  select(key){
   if(key===second){
    second=primary
    if(panes.ids.includes('detail')){
     driver.pair(secondary,second)
     paired=second
    }
   }
   primary=key
   options()
   driver.view(key)
   panes.refresh()
   updateDivider(panes.ids)
  },
  dispose(){divider.dispose();panes.dispose()}
 }
}

// Folding the timeline only hides seeking controls. Transport and the
// elapsed-time readout remain usable, even when every graph is folded.
export function timelineToggle(player,parts){
 const button=document.createElement('button')
 button.type='button'
 button.className='vp-timeline'
 button.setAttribute('aria-controls',parts.map(p=>p.id).join(' '))
 function fold(hidden){
  player.classList.toggle('vp-folded',hidden)
  for(const part of parts)part.classList.toggle('vp-no-time',hidden)
  button.innerHTML=icon(hidden?'plus':'minus')+'<span>Timeline</span>'
  button.setAttribute('aria-expanded',String(!hidden))
  button.title=(hidden?'Show':'Hide')+' timeline'
  button.setAttribute('aria-label',button.title)
 }
 button.onclick=()=>fold(!player.classList.contains('vp-folded'))
 player.append(button)
 fold(false)
}
