// Only the two camera tracks change size. The renderer observes their
// rectangles and keeps both orbit targets and the current pose intact.
export function cameraDivider(deck,id,invalidate=()=>{}){
 const bar=document.createElement('div')
 bar.id=id
 bar.className='camera-divider'
 bar.hidden=true
 bar.tabIndex=0
 bar.setAttribute('role','separator')
 bar.setAttribute('aria-valuemin','30')
 bar.setAttribute('aria-valuemax','70')
 bar.title='Drag to resize cameras · Double-click or press Enter for equal sizes'
 bar.innerHTML='<span aria-hidden="true"></span>'
 deck.append(bar)
 let share=50,stacked=false,drag,lastTap,first,second
 function describe(){
  bar.setAttribute('aria-valuenow',share)
  bar.setAttribute('aria-valuetext',first+' '+share+'%, '+second+' '+(100-share)+'%')
 }
 function set(value){
  const next=Math.min(70,Math.max(30,Math.round(value)))
  if(share===next)return
  share=next
  deck.style.setProperty('--camera-share',share+'%')
  describe()
  invalidate()
 }
 function cancel(){
  const id=drag?.id
  drag=null
  delete bar.dataset.dragging
  if(id!=null&&bar.hasPointerCapture(id))bar.releasePointerCapture(id)
 }
 function orient(){
  if(bar.hidden)return
  const nextStacked=getComputedStyle(deck).getPropertyValue('--stack-cameras').trim()==='1'
  if(stacked!==nextStacked){cancel();lastTap=null}
  stacked=nextStacked
  bar.setAttribute('aria-orientation',stacked?'horizontal':'vertical')
 }
 const observer=new ResizeObserver(orient)
 observer.observe(deck)
 bar.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||drag)return
  orient()
  const bounds=deck.getBoundingClientRect()
  bar.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,share,span:stacked?bounds.height:bounds.width}
  bar.dataset.dragging=''
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<3)return
  drag.moved=true
  lastTap=null
  set(drag.share+100*(stacked?dy:dx)/drag.span)
 }
 bar.onpointermove=move
 bar.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  move(e)
  if(!drag.moved&&e.pointerType==='touch'){
   if(lastTap&&e.timeStamp-lastTap.time<380&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<24){
    set(50);lastTap=null
   }else lastTap={x:e.clientX,y:e.clientY,time:e.timeStamp}
  }
  cancel()
 }
 bar.onlostpointercapture=bar.onpointercancel=e=>{if(drag?.id===e.pointerId)cancel()}
 bar.ondblclick=()=>set(50)
 bar.onkeydown=e=>{
  const step=e.shiftKey?1:5
  if(e.key===(stacked?'ArrowDown':'ArrowRight'))set(share+step)
  else if(e.key===(stacked?'ArrowUp':'ArrowLeft'))set(share-step)
  else if(e.key==='Home')set(30)
  else if(e.key==='End')set(70)
  else if(e.key==='Enter')set(50)
  else return
  e.preventDefault()
  e.stopPropagation()
 }
 return {
  show(a,b,controls){
   cancel()
   lastTap=null
   bar.hidden=!a||!b
   if(bar.hidden)return
   first=a;second=b
   bar.setAttribute('aria-label','Resize '+a+' and '+b+' views')
   bar.setAttribute('aria-controls',controls)
   describe()
   orient()
  },
  dispose(){cancel();observer.disconnect();bar.remove();deck.style.removeProperty('--camera-share')}
 }
}
