// The same stimulus drives the participant screen, timeline and 3D inspection.
// Only the visible action, public display and road cue are rendered here.
let next=0
export function cockpit(){
 const id='bd'+(++next)
 const trees=Array.from({length:44},(_,i)=>{
  const n=i%22,t=(n+1)/22,x=320+(i<22?-1:1)*((173+30*Math.cos(i*13))*t+12),y=100+t*64
  return '<use href="#'+id+'tree" transform="translate('+x+' '+y+') scale('+(t*.82+.07)+')" fill="'+['#496965','#597975','#355457'][i%3]+'"/>'
 }).join('')
 return `<div class="bd-cockpit">
  <svg viewBox="0 0 640 265" aria-hidden="true">
   <defs>
    <linearGradient id="${id}sky" x2="0" y2="1"><stop stop-color="#84b4da"/><stop offset="1" stop-color="#e4ede7"/></linearGradient>
    <linearGradient id="${id}road" x2="0" y2="1"><stop stop-color="#829398"/><stop offset="1" stop-color="#384455"/></linearGradient>
    <linearGradient id="${id}dash" x2="0" y2="1"><stop stop-color="#3d586b"/><stop offset=".44" stop-color="#1b364a"/><stop offset="1" stop-color="#101f2c"/></linearGradient>
    <path id="${id}tree" d="M0 -88L-11 -54H-7L-17 -32H-12L-22 -8H-3V0H3V-8H22L12 -32H17L7 -54H11Z"/>
   </defs>
   <path fill="url(#${id}sky)" d="M0 0H640V130H0Z"/>
   <circle cx="451" cy="50" r="28" fill="#fff5df" opacity=".22"/><circle cx="451" cy="50" r="19" fill="#fff7df"/>
   <path fill="#92aeb7" d="M0 66L73 33 115 56 160 42 204 71 247 47 305 84 378 45 438 84 567 26 640 50V118H0Z"/>
   <path fill="#65858c" d="M0 82L78 61 171 83 234 70 320 101 415 83 536 56 640 72V127H0Z"/>
   <path fill="#819686" d="M0 81L220 104 320 101 640 84V226H0Z"/>${trees}
   <path d="M306 100H334L622 220H18Z" fill="#a2aaa0"/>
   <path d="M310 100H330L590 220H50Z" fill="url(#${id}road)"/>
   <g class="bd-lines" fill="#f3f5e9">
    <path d="M311 100L92 204H105ZM329 100L548 204H535Z"/>
    <path class="bd-dashes"/>
   </g>
   <path d="M0 0H25L119 177L98 184L0 55ZM640 0H615L521 177L542 184L640 55Z" fill="#1e3341"/>
   <path d="M0 173Q320 142 640 173V265H0Z" fill="url(#${id}dash)" stroke="#718491" stroke-width="2"/>
   <path d="M0 208Q320 175 640 208" stroke="#90b1c2" stroke-width="2" fill="none"/>
   <path d="M102 261Q121 171 176 171H464Q519 171 538 261" fill="#102535" stroke="#647a88" stroke-width="3"/>
   <path d="M60 284Q73 138 320 141T580 284" stroke="#0f212e" stroke-width="20" fill="none"/>
   <path d="M60 281Q73 135 320 138T580 281" stroke="#4a6271" stroke-width="2.5" fill="none"/>
   <g fill="#e1f3fc" text-anchor="middle" font-family="Roboto, sans-serif">
    <text x="320" y="203" font-size="15" letter-spacing="3">DRIVE</text>
    <text class="bd-readout" x="320" y="239" font-size="26" font-weight="550"></text>
   </g>
  </svg>
  <div class="bd-caption"></div></div>`
}
export function paintScene(el,s,f,t){
 const svg=el.querySelector('svg')
 svg.querySelector('.bd-lines').style.opacity=s.axis==='steer'&&f.obscured?'.08':'1'
 const paths=[]
 for(let i=0;i<8;i++){
  const u=(i+(t*1.6)%1)/8
  const p=u*u,q=(u+.042)**2
  if(p>.49)continue
  paths.push('M'+(320-7*p)+' '+(101+110*p)+'h'+(14*p)+'L'+(320+7*q)+' '+(101+110*q)+'h'+(-14*q)+'Z')
 }
 svg.querySelector('.bd-dashes').setAttribute('d',paths.join(''))
 svg.querySelector('.bd-readout').textContent=f.screen
 const caption=el.querySelector('.bd-caption')
 if(caption.dataset.t!==String(f.time)){
  caption.dataset.t=f.time;caption.textContent=f.action
  caption.setAttribute('aria-label',f.action+' Display '+(f.screen==='—'?'blank':f.screen))
 }
}
