// Side elevation of the near arm and right leg. All angles are in degrees.
// The drawing follows the simulation's joint targets, not measured anatomy.
let counter=0;
const radians=Math.PI/180, deg=r=>r/radians;
const clamp=v=>Math.max(0,Math.min(1,v));
const rotate=([x,y],[a,b],degrees)=>{
  const c=Math.cos(degrees*radians),s=Math.sin(degrees*radians);
  return [a+(x-a)*c-(y-b)*s,b+(x-a)*s+(y-b)*c];
};
const aim=([x,y],[u,v])=>'translate('+x+' '+y+') rotate('+deg(Math.atan2(v-y,u-x))+')';
const hipOrigin=[217,230], units=.32;
const dist=([x,y],[u,v])=>Math.hypot(u-x,v-y);
const fitPoint=(a,b,d)=>{
  const f=Math.min(1,d/dist(a,b));
  return a.map((v,k)=>v+(b[k]-v)*f);
};
// Keep the shoulder, head and pivot calculations in the same coordinate
// frame as the drawing. These are scenario dimensions, not clinical limits.
function geometry({angle,back=14,slide=0,height=175,headForward=0,headHeight=0,headRest=false}){
  const scale=height/175, dx=slide*units, tilt=14-(angle??back),recline=14-back;
  const hip=[217+dx,230];
  const trunk=(x,y)=>rotate([217+dx+(x-217)*scale,230+(y-230)*scale],hip,tilt);
  const shoulder=trunk(188,112),neck=trunk(193,78);
  const pad=rotate([150+dx+headForward*units,50-headHeight*units],hip,recline);
  const head=[neck[0]-31,neck[1]-27];
  const padEdge=pad[0]+(head[1]-pad[1])*Math.tan((9-recline)*radians);
  const alignment=head[1]-pad[1];
  // At the edge of the cushion the rounded pad loses some horizontal reach.
  const limit=padEdge-Math.max(0,Math.abs(alignment)-17)*.32;
  const offset=Math.max(limit-head[0],headRest?-17:0);
  head[0]+=offset;
  return {scale,dx,tilt,recline,hip,shoulder,head,pad,offset,gap:head[0]-limit,alignment};
}
function lowerBody(hip,scale,{transfer=1,lift=0,throttle=0,brake=0}={}){
  const shoeAngle=16*(1-transfer)+10*throttle+9*brake-13*lift;
  const [ax,ay]=rotate([465,288],[466,311],shoeAngle);
  const targetX=ax-8*lift+1.6*brake,y=ay-7*lift;
  // The underside of the thigh cannot pass through the seat cushion.
  const limit=ankleY=>hip[0]+Math.sqrt((144*scale)**2-15**2)
    +Math.sqrt((133*scale)**2-(ankleY-215)**2);
  const ankle=[Math.min(targetX,limit(y)),y],knee=joint(hip,ankle,144*scale,133*scale,-1);
  const angle=deg(Math.acos(Math.max(-1,Math.min(1,(144**2+133**2-(dist(hip,ankle)/scale)**2)/(2*144*133)))));
  return {ankle,knee,angle:Math.round(angle),reach:Math.round((limit(288)-465)/units),
    shoe:'translate('+(ankle[0]-ax)+' '+(ankle[1]-ay)+') rotate('+shoeAngle+' 466 311)'};
}
export function postureFit(settings,state){
  const {scale,hip,gap,alignment}=geometry(settings);
  const leg=lowerBody(hip,scale,state);
  return {gap:Math.round(gap/units),alignment:Math.round(alignment/units),
    knee:leg.angle,reach:leg.reach};
}
// Intersect two circles to preserve segment lengths through seat and pedal travel.
function joint([x,y],[u,v],a,b,side){
  const d=Math.hypot(u-x,v-y),l=(a*a-b*b+d*d)/(2*d),h=side*Math.sqrt(Math.max(0,a*a-l*l));
  return [x+(l*(u-x)-h*(v-y))/d,y+(l*(v-y)+h*(u-x))/d];
}

export function createIllustration(host){
  const uid='ds-position-'+(++counter);
  host.innerHTML=`<svg viewBox="0 -26 690 358" class="ds-posture" style="width:100%;height:100%;display:block;overflow:visible" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Side view of a driver moving from accelerator to brake">
    <style>
      .ds-posture{--edge:#597183;--rule:#adbfcb;--paper:#fff;--trim:#dce6ee;--surface:#f1f6fa;--cloth:#d1eeea;--a:#007e73;--b:#c86a11}
      .ds-posture :is(path,rect,circle,ellipse,line){stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
      .ds-posture text{font-family:Roboto,sans-serif;fill:#536a7d;font-weight:470;letter-spacing:0}
      .ds-posture text.value{fill:#163449;font-weight:660;font-variant-numeric:tabular-nums}
      .ds-posture [hidden]{display:none}
    </style>
    <defs>
      <g id="${uid}-cam">
        <rect x="-13" y="-8" width="20" height="16" rx="3" fill="var(--paper)" stroke="var(--a)" stroke-width="1.4"/>
        <path d="M7 -4L14 -8V8L7 4Z" stroke="var(--a)" fill="var(--a)"/>
        <circle cx="-5" cy="0" r="3" fill="var(--a)"/>
      </g>
    </defs>
    <g stroke="var(--rule)" fill="none">
      <path d="M99 314H546L567 293M129 321H365M375 321H499"/>
      <path d="M73 -10H339Q365 -10 399 25L464 95M384 21L459 98M411 108L464 98L521 102M456 166L504 189L538 313"/>
      <path d="M406 113Q420 95 447 103L478 111L471 164L453 173L398 150Z" fill="var(--surface)"/>
      <path d="M417 116L469 123M419 121L465 127M436 134L463 140"/>
    </g>
    <g fill="var(--surface)" stroke="var(--edge)" stroke-width="1.1">
      <path d="M146 303H364V311H146Z" />
      <g data-el="seat">
        <path d="M167 285H346V298H167Z"/>
        <path d="M184 284L211 284L198 302H171ZM296 285H320L337 302H312Z" fill="var(--trim)"/>
        <g data-el="backrest">
          <path data-el="stalk" fill="var(--trim)"/>
          <path data-el="rest" d="M111 37Q113 28 132 27Q147 24 149 37L152 62Q153 70 136 73L121 74Q110 71 111 37Z"/>
          <path d="M131 85Q142 77 159 84L172 148L203 222Q223 243 211 264L185 274Q159 245 139 166Q125 118 131 85Z"/>
          <path d="M145 87Q134 103 149 153L177 231Q182 241 196 247" fill="none" stroke="var(--rule)"/>
          <g data-el="pad" stroke="var(--a)" fill="#9fddd3">
            <path d="M167 150Q187 153 192 181L197 216Q195 224 189 220Q173 195 167 150Z"/>
            <path d="M173 166L182 163M177 178L188 175M180 190L191 187M184 202L193 199"/>
          </g>
        </g>
        <path d="M185 258Q261 258 338 227Q360 223 365 239Q370 259 341 267L209 288H183Z"/>
        <path d="M162 258Q171 244 206 248Q251 257 290 246L348 239Q364 241 359 259L346 277Q311 287 204 293Q162 296 162 258Z" fill="var(--trim)"/>
        <path d="M172 264Q179 250 208 255Q239 262 292 252L345 246" fill="none" stroke="var(--paper)"/>
        <circle cx="186" cy="270" r="12"/><circle cx="186" cy="270" r="5" fill="var(--trim)"/>
        <rect x="226" y="269" width="36" height="6" rx="3"/>
      </g>
      <path d="M361 121L444 145L438 160L355 137Z" fill="var(--trim)"/>
      <g transform="translate(360 129) rotate(17)">
        <rect x="-7" y="-64" width="14" height="128" rx="7" fill="#72889a"/>
        <rect x="-4" y="-24" width="22" height="48" rx="6"/>
        <rect x="15" y="-13" width="14" height="26" rx="2" fill="var(--trim)"/>
      </g>
      <g data-el="gas" stroke="var(--rule)">
        <path d="M493 201L519 268" stroke-width="2"/>
        <rect x="514" y="244" width="7" height="50" rx="3" transform="rotate(43 517 269)" fill="var(--trim)"/>
      </g>
      <g data-el="pedal">
        <path d="M468 178H476L512 244L504 248Z" fill="var(--trim)"/>
        <rect x="500" y="226" width="8" height="44" rx="3" transform="rotate(29 504 248)" fill="var(--edge)"/>
        <circle cx="472" cy="178" r="6"/><circle cx="472" cy="178" r="2"/>
      </g>
    </g>
    <g stroke="var(--edge)" stroke-width="1.15" fill="var(--surface)">
      <g data-el="torso">
        <path d="M175 63Q179 83 167 91L206 108L200 77L205 72Z" fill="var(--paper)"/>
        <g data-el="head">
          <path d="M174 71Q163 59 165 43Q166 23 191 23Q211 23 218 40L219 53L226 63L220 65L220 69L217 71L219 74L215 81Q211 85 199 81L189 77" fill="var(--paper)"/>
          <path d="M175 72Q163 60 162 48Q159 35 167 29Q165 24 178 23Q189 14 209 22Q220 21 221 33L216 41L207 35L197 40L193 54L188 55L186 48L180 50L183 61Z" fill="#8299ac"/>
          <path d="M187 53Q180 46 180 55Q182 64 187 61M204 49Q207 46 215 48M213 70L219 69" fill="none"/>
          <path data-el="eye" d="M208 54H214" stroke="#1d3445"/>
          <circle data-el="pupil" cx="212" cy="54" r="1.6" fill="#1d3445" stroke="none"/>
        </g>
        <path d="M169 85Q156 88 158 106Q168 153 177 174Q179 197 192 222L261 220Q244 198 239 168Q238 149 225 124L205 94Q184 96 169 85Z" fill="var(--cloth)"/>
        <path d="M168 90Q190 101 207 98M191 216Q219 220 255 211" fill="none" stroke="#75b3ae"/>
      </g>
      <path data-el="thigh" d="M0 -24Q56 -29 109 -20L145 -17Q164 -13 162 1Q161 17 137 18Q98 23 22 30Q-28 37 -26 4Q-25 -20 0 -24Z" fill="var(--trim)"/>
      <path data-el="calf" d="M1 -17Q20 -18 54 -18L127 -10L135 -11L136 11Q113 10 80 15Q31 25 -2 17Q-17 14 -16 0Q-15 -14 1 -17Z" fill="#e6eef4"/>
      <g data-el="shoe" fill="#afc1ce">
        <path d="M451 306L459 281L473 279L481 251Q490 234 502 236L505 240L469 307Q464 316 451 306Z"/>
        <path d="M453 302Q462 310 466 304L502 236M481 255L487 258M479 262L485 265M477 269L483 272" fill="none"/>
      </g>
      <g data-el="upper">
        <path d="M0 -17Q38 -21 78 -14L91 -12Q104 -11 104 2Q104 14 90 14Q46 18 0 17Q-21 0 0 -17Z" fill="var(--paper)"/>
        <path d="M-5 -21Q13 -25 43 -19L44 20Q14 24 -6 22Q-21 19 -22 3Q-23 -14 -5 -21Z" fill="var(--cloth)"/>
        <path d="M39 -19L40 20" stroke="#75b3ae"/>
      </g>
      <path data-el="forearm" d="M0 -12Q19 -16 42 -13L91 -8L91 8L48 12Q17 17 0 13Q-13 11 -13 0Q-12 -11 0 -12Z" fill="var(--paper)"/>
      <g data-el="hand">
        <path d="M-3 -9Q10 -15 18 -14Q25 -17 26 -12L34 -10Q38 -8 36 -4L34 7Q33 12 25 12L8 7L-1 10" fill="var(--paper)"/>
        <path d="M25 -6L36 -3M23 -1L35 2M22 4L33 7" fill="none"/>
      </g>
    </g>
    <g data-el="sensing">
      <g fill="none" stroke="#7a91a1">
        <path data-el="backLine"/>
        <path d="M398 139L486 72H584"/>
        <path data-el="brakeLine"/>
      </g>
      <path data-el="mat" d="M157 104Q165 143 181 182" stroke-width="4" fill="none"/>
      <path data-el="arrow" d="M402 120L353 105M363 101L353 105L359 114" stroke="var(--b)" stroke-width="2" fill="none"/>
      <g stroke="var(--paper)" stroke-width="1.8">
        <circle data-el="backDot" r="6.5"/>
        <circle data-el="wheelDot" cx="398" cy="139" r="6.5"/>
        <circle data-el="brakeDot" cx="506" cy="250" r="6.5" fill="var(--a)"/>
      </g>
      <g transform="translate(5 153)">
        <text>Backrest</text>
        <text class="value" data-el="backText"></text>
      </g>
      <g transform="translate(524 60)">
        <text>Wheel pull</text>
        <text class="value" data-el="wheelText"></text>
      </g>
      <g transform="translate(542 291)">
        <text>Brake travel</text>
        <text class="value" data-el="brakeText"></text>
      </g>
    </g>
    <g data-el="fit" hidden>
      <g stroke="var(--a)" stroke-width="1.2" fill="none">
        <path data-el="gapLine"/>
        <path data-el="alignLine"/>
        <path data-el="kneeLine"/>
        <path data-el="legLine" stroke-dasharray="4 5"/>
      </g>
      <g stroke="white" stroke-width="1.7">
        <circle data-el="padPin" r="5" fill="var(--a)"/>
        <circle data-el="headPin" r="5" fill="var(--a)"/>
        <circle data-el="kneePin" r="6" fill="var(--a)"/>
      </g>
      <g transform="translate(6 160)"><text>Pad offset</text><text class="value" data-el="alignText"/></g>
      <g transform="translate(501 49)"><text>Head gap</text><text class="value" data-el="gapText"/></g>
      <g transform="translate(534 227)"><text data-el="kneeTitle">Knee angle</text><text class="value" data-el="kneeText"/></g>
    </g>
    <g data-el="cameras" hidden>
      <g stroke="var(--a)" stroke-width="1" stroke-dasharray="4 3" fill="#00988810">
        <path d="M416 90L184 14L188 83Z"/>
        <path d="M309 24L278 174L395 125Z"/>
        <path d="M479 178L410 307L529 304Z"/>
      </g>
      <g stroke="var(--edge)" stroke-width="1" fill="none">
        <path d="M310 23L352 14H496"/>
        <path d="M415 90H506"/>
        <path d="M478 178L519 191H563"/>
        <path d="M35 166H112L199 122" stroke-dasharray="3 3"/>
      </g>
      <use href="#${uid}-cam" transform="translate(416 90) rotate(190)"/>
      <use href="#${uid}-cam" transform="translate(309 24) rotate(73)"/>
      <use href="#${uid}-cam" transform="translate(479 178) rotate(98)"/>
      <g transform="translate(201 122)" stroke="var(--a)" fill="var(--paper)" stroke-width="1.5">
        <circle r="11"/><circle r="6"/><circle r="2" fill="var(--a)"/>
      </g>
      <g transform="translate(514 22)"><text class="value">Overhead</text><text>Hands</text></g>
      <g transform="translate(520 99)"><text class="value">Dashboard</text><text>Face</text></g>
      <g transform="translate(529 222)"><text class="value">Footwell</text><text>Both shoes</text></g>
      <g transform="translate(5 147)"><text>Torso</text><text class="value">Side view</text></g>
    </g>
  </svg>`;
  const svg=host.firstElementChild;
  const el=Object.fromEntries([...svg.querySelectorAll('[data-el]')].map(n=>[n.dataset.el,n]));
  function set(node,key,v){
    if(node.getAttribute(key)!==String(v))node.setAttribute(key,v);
  }
  const transform=(key,v)=>set(el[key],'transform',v);
  const write=(key,s)=>{if(el[key].textContent!==s)el[key].textContent=s};
  const descriptions=[...svg.querySelectorAll('text:not(.value)')];
  function resize(){
    const {width,height}=svg.getBoundingClientRect();
    if(!width || !height)return;
    const size=Math.max(13.3,Math.min(24,11.5/Math.min(width/690,height/358)));
    svg.style.fontSize=size+'px';
    for(const text of descriptions)set(text,'y',(text.previousElementSibling?1:-1)*1.22*size);
  }
  new ResizeObserver(resize).observe(svg);
  resize();
  return function update(settings){
    const {support,supportType,headHeight=0,headForward=0,lean,mode,state={},pull,contact}=settings;
    const {brake=0,throttle=0,steer=0,pitch=0,blink=0,rightRelease=0,leftRelease=0}=state;
    const {scale,dx,tilt,recline,hip,shoulder,head,pad,offset}=geometry(settings);
    const chair='translate('+dx+' 0) rotate('+recline+' 217 230)';
    transform('seat','translate('+dx+' 0)');
    transform('backrest','rotate('+recline+' 217 230)');
    const headX=headForward*units,headY=-headHeight*units;
    transform('rest','translate('+headX+' '+headY+')');
    set(el.stalk,'d','M'+(134+headX)+' '+(65+headY)+'h7L152 96H145Z');
    el.pad.toggleAttribute('hidden',!support);
    transform('pad',supportType==='full'?'translate(188 210) skewX(8) scale(1.35 1.64) translate(-188 -210)':'');
    transform('torso','translate('+hip+') rotate('+tilt+') scale('+scale+') translate(-217 -230)');
    transform('head','translate(193 78) scale('+(1/scale)+') rotate('+(-tilt)+') translate('+offset+' 0) rotate('+(-deg(pitch))+') translate(-193 -78)');
    set(el.pupil,'opacity',1-blink);
    set(el.eye,'d','M208 54q3 '+(blink*3)+' 6 0');

    // Keep right heel anchored while the toe rotates towards the active pedal.
    const pedalAngle=-9*brake;
    transform('pedal','rotate('+pedalAngle+' 472 178)');
    transform('gas','rotate('+(-11*throttle)+' 493 201)');
    const {knee,ankle,shoe}=lowerBody(hip,scale,state);
    transform('shoe',shoe);
    transform('thigh',aim(hip,knee)+' scale('+scale+')');
    transform('calf',aim(knee,ankle)+' scale('+scale+')');

    const side=rightRelease>.8&&leftRelease<.8?-1:1;
    const drop=clamp(Math.min(leftRelease,rightRelease));
    const wrist=fitPoint(shoulder,[338-52*drop-17*steer*side,126+(knee[1]-160)*drop+58*steer*side],180*scale);
    const elbow=joint(shoulder,wrist,92*scale,88*scale,1);
    transform('upper',aim(shoulder,elbow)+' scale('+scale+')');
    transform('forearm',aim(elbow,wrist)+' scale('+scale+')');
    transform('hand','translate('+wrist+') rotate('+(-15*drop)+')');

    const cameras=mode==='cameras',fit=mode==='fit';
    el.cameras.toggleAttribute('hidden',!cameras);
    el.sensing.toggleAttribute('hidden',cameras||fit);
    el.fit.toggleAttribute('hidden',!fit);
    if(fit){
      const {gap,alignment,reach,knee:liveKnee}=postureFit(settings,state);
      const signed=(alignment>0?'+':'')+alignment+' mm';
      const kneeLabel=reach<0?'Reach gap':'Knee angle',kneeValue=reach<0?-reach+' mm':liveKnee+'°';
      set(el.alignLine,'d','M20 173H119L'+Math.max(125,pad[0])+' 97L'+pad);
      set(el.gapLine,'d','M'+head+'V-18H436L485 60H581');
      set(el.kneeLine,'d','M'+knee+'L425 197H487L515 242H629');
      set(el.legLine,'d','M'+hip+'L'+knee+'L'+ankle);
      for(const [pin,v] of [['headPin',head],['padPin',pad],['kneePin',knee]])transform(pin,'translate('+v+')');
      write('alignText',signed);write('gapText',gap+' mm');write('kneeTitle',kneeLabel);write('kneeText',kneeValue);
      set(svg,'aria-label','Approximate fit. Head gap '+gap+' mm, pad offset '+signed+', '+kneeLabel+' '+kneeValue+'.');
      return;
    }
    if(cameras){
      set(svg,'aria-label','Possible camera positions for the face, hands, torso and feet');
      return;
    }
    const away=lean>=5;
    const drawingPull=away&&Math.min(leftRelease,rightRelease)<.5;
    const [x,y]=rotate([167,144],[217,230],recline);
    transform('mat',chair);
    transform('backDot','translate('+(x+dx)+' '+y+')');
    set(el.mat,'stroke-dasharray',away?'4 6':'none');
    set(el.mat,'stroke',away?'var(--b)':'var(--a)');
    set(el.backDot,'fill',away?'var(--b)':'var(--a)');
    set(el.backLine,'d','M29 166H111L'+(x+dx)+' '+y);
    set(el.wheelDot,'fill',drawingPull?'var(--b)':'var(--a)');
    el.arrow.toggleAttribute('hidden',!drawingPull);
    transform('brakeDot','rotate('+pedalAngle+' 472 178)');
    set(el.brakeLine,'d','M'+rotate([506,250],[472,178],pedalAngle)+'L541 232H591');
    const travel=(100*brake).toFixed(1)+'%';
    write('backText',contact);write('wheelText',pull);write('brakeText',travel);
    set(svg,'aria-label','Side view. Backrest '+contact+', wheel pull '+pull+', brake travel '+travel+'.');
  };
}
