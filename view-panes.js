import {icon} from './icons.js'

// Visibility is a presentation preference. Preserve the actual canvases,
// players, observers, zoom handles and analysis controls in their owners.
let sequence=0
function button(name,value,graphic){
 const b=document.createElement('button')
 b.type='button'
 b.dataset[name]=value
 if(graphic)b.innerHTML=icon(graphic)
 return b
}
function describe(b,text){
 b.title=text
 b.setAttribute('aria-label',text)
}
export function mountPanes({bar,container,panes,initial,max=panes.length,title='Visible views',onChange=()=>{}}){
 const all=panes.map(p=>p.id)
 const start=initial??all
 const root=document.createElement('div')
 root.className='vp-bar'
 root.setAttribute('role','group')
 root.setAttribute('aria-label',title)
 const restoreButton=button('paneRestore','','reset')
 restoreButton.append('Restore')
 describe(restoreButton,'Restore default views')
 let current=[],prior=[],disposed=false
 const entries=panes.map(p=>{
  const {element,id,controls}=p
  const assigned=!element.id,hidden=element.getAttribute('aria-hidden')
  if(assigned)element.id='vp-item-'+(++sequence)
  element.classList.add('vp-item')
  const toggle=button('paneToggle',id,'check'),name=document.createElement('span')
  toggle.setAttribute('aria-controls',element.id)
  toggle.append(name)
  root.append(toggle)
  const actions=document.createElement('div')
  actions.className='vp-actions'+(controls?' vp-inline':'')
  const focus=button('paneFocus',id),hide=button('paneHide',id,'minus')
  actions.append(focus,hide)
  ;(controls||element).append(actions)
  function activate(){
   if(current.includes(id)){
    if(current.length>1)set(current.filter(k=>k!==id))
    return
   }
   // Keep the most recently added pane if another replaces an older one.
   const retained=current.slice(Math.max(0,current.length+1-max))
   set([...retained,id])
  }
  toggle.onclick=activate
  hide.onclick=e=>{e.stopPropagation();activate()}
  focus.onclick=e=>{
   e.stopPropagation()
   if(current.length>1)set([id])
   else if(prior.includes(id))set(prior)
   else set([id,...all.filter(k=>k!==id)].slice(0,max))
  }
  return {...p,hidden,assigned,toggle,name,actions,focus,hide}
 })
 root.append(restoreButton)
 bar.append(root)
 const label=p=>typeof p.label==='function'?p.label():p.label
 function refresh(){
  const solo=current.length===1
  for(const p of entries){
   const visible=current.includes(p.id)
   const text=label(p)
   p.name.textContent=text
   const action=visible?solo?'Only visible view':'Hide':'Show'
   describe(p.toggle,action+' '+text)
   p.toggle.setAttribute('aria-pressed',String(visible))
   p.toggle.setAttribute('aria-disabled',String(visible&&solo))
   describe(p.hide,'Hide '+text)
   p.hide.hidden=solo
   describe(p.focus,solo?(prior.includes(p.id)?'Restore previous views':'Show two views'):'Focus on '+text)
   p.focus.innerHTML=icon(solo?'split':'expand')
   p.focus.hidden=entries.length===1
   p.element.classList.toggle('vp-hidden',!visible)
   if(!visible)p.element.setAttribute('aria-hidden','true')
   else if(p.hidden==null)p.element.removeAttribute('aria-hidden')
   else p.element.setAttribute('aria-hidden',p.hidden)
  }
  restoreButton.disabled=start.length===current.length&&start.every(id=>current.includes(id))
  container.dataset.paneCount=String(current.length)
 }
 function set(ids){
  if(disposed)return
  if(!ids.length||ids.some(k=>!all.includes(k))||new Set(ids).size!==ids.length)throw Error('Choose distinct available views.')
  const active=document.activeElement
  const move=entries.find(p=>!ids.includes(p.id)&&p.element.contains(active))
  if(current.length>1)prior=current
  current=[...ids]
  refresh()
  if(active===restoreButton&&restoreButton.disabled){
   entries.find(p=>current.includes(p.id))?.toggle.focus({preventScroll:true})
  }else if(move){
   const target=move.toggle.getClientRects().length?move.toggle:entries.find(p=>current.includes(p.id))?.focus
   target?.focus({preventScroll:true})
  }
  onChange([...current])
 }
 const restore=()=>set(start)
 restoreButton.onclick=restore
 restore()
 return {
  set,restore,refresh,get ids(){return [...current]},
  dispose(){
   disposed=true
   root.remove()
   delete container.dataset.paneCount
   for(const p of entries){
    p.actions.remove()
    p.element.classList.remove('vp-item','vp-hidden')
    if(p.hidden===null)p.element.removeAttribute('aria-hidden')
    else p.element.setAttribute('aria-hidden',p.hidden)
    if(p.assigned)p.element.removeAttribute('id')
   }
  }
 }
}
