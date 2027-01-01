import {driverViews,extraDriver,timelineToggle} from './driver-views.js'
import {icon} from './icons.js'
import {mountDriver} from './wet-dwam-driver.js'
import {makeLiveDrive} from './wet-dwam-signals.js'
import {defaults,groups,resources,fit,estimate,completeDrive,names,modes,missingAt,association,demoScales,regionalAssociation,unitLabels} from './wet-dwam-model.js'


import {description,formula,allMeasures,selection,renderSingle,splitControls,updateAreas} from './wet-dwam-panel.js'

const keys={V:'eye',head:'head',upper:'arms',lower:'legs'}
const titles=description
const color={V:'#286abb',head:'#00837d',upper:'#7854bb',lower:'#bf611b'}
const tabs={live:'Live drive',summary:'Drive summary',model:'Model settings'}
const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
function num(v,d=2,sign=false){
  if(!Number.isFinite(v))return '—'
  const fixed=v.toFixed(d)
  return (+fixed>0&&sign?'+':'')+(+fixed===0?Math.abs(+fixed).toFixed(d):fixed.replace(/^-/,'−'))
}
const pairsLabel=n=>n+(n===1?' pair':' pairs')
const signed=v=>num(v,2,true)
const select=(obj,value)=>Object.entries(obj).map(([k,label])=>'<option value="'+k+'" '+(k==value?'selected':'')+'>'+label+'</option>').join('')
const bar=(obj,key,attr)=>Object.entries(obj).map(([id,name])=>'<button type="button" data-'+attr+'="'+id+'" aria-pressed="'+(key===id)+'">'+name+'</button>').join('')
const info=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>'
const mark=k=>'<i class="dw-dot" style="--c:'+color[k]+'">'+icon(keys[k])+'</i>'
const seed=42
const terms={V:'Fixation ratio',head:'Head yaw activity',upper:'Right hand velocity',lower:'Right foot velocity'}
const eyeKeys={V:'PS',head:'FR',upper:'VR',lower:'BR'}
const eyeNames={V:'Pupil diameter',head:'Fixation time',upper:'Display visits',lower:'Blink rate'}
const eyeUnits={V:'mm',head:'%',upper:'/s',lower:'/min'}
const diameter=(p,rest)=>Number.isFinite(p.PS)?p.PS+rest:null
const eyeSignals=(p,rest)=>({V:diameter(p,rest),head:Number.isFinite(p.FR)?100*p.FR:null,upper:p.VR,lower:p.BR})
const units={V:'%',head:'°/s',upper:'m/s',lower:'m/s'}
const zero='Zero is D01’s mean across the four support conditions. Negative scores are below that mean. There is no combined physical score.'
const modelTag=m=>(m.scaleSource==='simulated'?'Simulated scales':'Entered pooled SDs')+(m.recipe.profile==='custom'?' · Custom weights':' · Equal weights')
const settings={graphs:true,focus:'all',gaze:true,body:true,head:true,split:47,big:false,areas:false,scales:null,page:'live',id:'D01',mode:'Manual',horizon:6,t:0,speed:1,view:'orbit',plot:'score',pair:'head',gap:'none',recipe:defaults()}
const phases={orbit:'Driver',face:'Face',eyes:'Eyes',arms:'Arms',hands:'Hands',legs:'Legs',feet:'Feet'}
const pages=new Set(Object.keys(tabs))
const seriesValue=(s,k)=>s?.[k]

function chart(data,key,raw,label){
  const values=data.map(s=>seriesValue(s,key))
  const active=values.filter(Number.isFinite)
  if(!active.length)return '<div class="dw-blank"></div>'
  const lo=Math.min(...active),hi=Math.max(...active)
  const mid=(lo+hi)/2, range=Math.max(hi-lo,raw?.0001:.25)*1.18
  const x=i=>(i+1)*440/38,y=v=>24-(v-mid)*42/range
  const col=color[key]
  let lines='',fill='',current=[],point=''
  function flush(){
    if(!current.length)return
    const first=current[0][0],last=current.at(-1)[0]
    const path='M'+current.map(([x,y])=>x.toFixed(2)+','+y.toFixed(2)).join(' L')
    if(current.length>1){
      fill+=path+' L'+last+',48 L'+first+',48 Z '
      lines+=path+' '
    }else point+='<circle cx="'+first+'" cy="'+current[0][1]+'" r="2" fill="'+col+'"/>'
    current=[]
  }
  values.forEach((v,i)=>Number.isFinite(v)?current.push([x(i),y(v)]):flush())
  flush()
  const end=values.at(-1), pos=x(values.length-1)
  return '<svg viewBox="-3 -2 449 53" preserveAspectRatio="none" role="img" aria-label="'+label+', range '+num(lo,3)+' to '+num(hi,3)+'">'+
    '<defs><linearGradient id="dgrad'+key+'" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="'+col+'" stop-opacity=".20"/><stop offset="1" stop-color="'+col+'" stop-opacity=".015"/></linearGradient></defs>'+
    '<path d="M0 0v48M115.8 0v48M231.6 0v48M347.4 0v48M440 0v48" stroke="#dfE8ee" stroke-dasharray="2 3"/>'+
    '<path d="'+fill+'" fill="url(#dgrad'+key+')"/><path d="'+lines+'" fill="none" stroke="'+col+'" vector-effect="non-scaling-stroke" stroke-width="2" stroke-linejoin="round"/>'+point+
    (Number.isFinite(end)?'<circle cx="'+pos+'" cy="'+y(end)+'" r="4" stroke="white" stroke-width="1.4" fill="'+col+'"/>':'')+'</svg>'
}
function readings(q){
  return info('Fixation time',Number.isFinite(q.FR)?num(q.FR*100,1)+'%':'—')+
    info('Display entries',q.visits??'—')+info('Pupil vs rest',Number.isFinite(q.PS)?num(q.PS,2,true)+' mm':'—')+info('Blinks',q.blinks??'—')
}
function liveMarkup(s,model){
  return '<div class="dw-tools"><div class="dw-control" aria-label="Support condition" role="group">'+bar(modes,s.mode,'mode')+'</div>'+
    '<div class="dw-config"><span class="dw-code">D01</span>'+
    '<label>Window<select id="dw-window">'+select({2:'2 s',6:'6 s',10:'10 s',38:'Drive so far'},s.horizon)+'</select></label>'+
    '<button type="button" id="dw-graphs" aria-controls="dw-graphs-pane"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v17h18M6 15l5-6 4 3 6-7"/></svg><span></span></button><button type="button" id="dw-expand"></button></div></div>'+
    '<section class="dw-card dw-stage"><div class="dw-pair">'+
    '<div class="dw-model"><div class="vp-cameras"></div><div class="dw-camera" aria-label="Camera angle" role="group">'+bar(phases,s.view,'view')+'</div>'+
    '<div id="dw-deck"><div class="vp-primary"><div id="dw-driver"></div></div>'+extraDriver+'</div>'+
    '<div id="dw-height" role="separator" aria-label="Resize driver height" title="Drag to resize height · Double-click to reset" tabindex="0" aria-orientation="horizontal"></div>'+
    '<div class="dw-guides" role="group" aria-label="Driver guides">'+Object.entries({gaze:'Gaze',head:'Head',body:'Limbs'}).map(([id,n])=>'<button data-guide="'+id+'" aria-pressed="'+s[id]+'">'+n+'</button>').join('')+'<b id="dw-target"></b></div>'+
    '<div class="dw-actor"><span id="dw-steer"></span><span id="dw-pedals"></span></div></div>'+
    '<div id="dw-divider" role="separator" aria-label="Resize driver and graph panels" title="Drag to resize panels · Double-click to reset" tabindex="0" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70"></div>'+
    '<div class="dw-plot" id="dw-graphs-pane"><div class="dw-between"><div class="dw-switch" role="group" aria-label="Chart type">'+bar({score:'Workload',pwr:'PWR',eye:'Eye metrics',signal:'Signals',overlay:'Compare'},s.plot,'plot')+'</div></div>'+
    '<div class="dw-between dw-focus"><h2 id="dw-title">Live estimates</h2><select id="dw-focus" aria-label="Show only one measure">'+allMeasures+'</select></div>'+
    '<div id="dw-single" hidden></div><div id="dw-overlay" hidden></div><div class="dw-lanes">'+resources.map(k=>'<div class="dw-lane" style="--c:'+color[k]+'" data-lane="'+k+'">'+
    '<div class="dw-between"><button class="dw-isolate-button" data-focus="'+k+'" title="Focus on one measure">'+mark(k)+'<b></b></button><output></output></div><div class="dw-graph"></div></div>').join('')+'</div>'+
    '<div class="dw-timeaxis"></div><small id="dw-range"></small></div></div>'+
    '<div class="dw-player"><button id="dw-play" class="primary"></button><button id="dw-restart" title="Start over" aria-label="Start over">'+icon('repeat')+'</button>'+
    '<time id="dw-clock"></time><input type="range" min="0" max="38" step=".1" aria-label="Drive time in seconds" id="dw-scrub">'+
    '<span id="dw-total" class="dw-length">00:38</span><select id="dw-speed" aria-label="Playback speed">'+select({0.5:'0.5×',1:'1×',2:'2×',4:'4×'},s.speed)+'</select></div></section>'+
    '<section class="dw-card dw-eyes"><div class="dw-between"><div class="dw-switch">'+bar({screen:'Whole screen',areas:'By area'},s.areas?'areas':'screen','scope')+'</div><span id="dw-look"></span></div><div id="dw-screen"><small id="dw-eye-window"></small><div id="dw-eye-stats" class="dw-values"></div><button id="dw-compare-eye" type="button">Compare pupil diameter →</button></div><div id="dw-areas"></div></section>'+
    '<section id="dw-corr" class="dw-card"></section>'+
    '<details class="dw-card dw-note"><summary>How this simulation works</summary><p>'+zero+' Each score uses completed seconds from the window you choose. The first estimate appears at two seconds. The four conditions replay the same fictional driver. Switching conditions keeps the playhead in place.</p>'+
    '<p>Fixation time, display entry rate, pupil change and blink rate form the visual estimate. A glance from the road to an instrument on the same display stays within one visit. Blinks count once the eyes reopen.</p>'+
    '<p>Eye metrics shows the mean diameter in millimetres over valid fixation bins, alongside fixation time, visits per second and blinks per minute. The latter is a rate scaled from the selected window. All four measures update after each complete second. The resting diameter is constant, so subtracting it leaves the Pearson correlation unchanged.</p>'+
    '<p>Eye curves have separate vertical scales. Each Pearson r uses all available pairs so far, including shorter windows at startup or after a gap. A dash means fewer than three pairs or no variation in one measure. The simulated blink schedule follows the same driver animation in all four conditions.</p>'+
    '<p>Physical Workload Redistribution (PWR) uses 12 indicators in non-overlapping two-second windows starting at 0 s. Scores hold the last completed window at odd seconds. The three regions remain separate. Static effort is unobserved.</p>'+
    '<p>The 38 seconds represent the retained interval after any support transition. All four variants run on the same clock. Live estimates use the selected interval across those four variants. The full-drive calculation in Drive summary uses the entire retained interval and requires at least ten complete motion windows.</p>'+
    '<p>The avatar illustrates the synthetic signals. The virtual hands and feet are illustrative poses. The movement estimates use the underlying synthetic signals and can vary even when a limb looks still. No hardware or personal records are connected. The clock covers 38 seconds, so the summary uses this clip only. These examples cannot establish actual driver workload.</p>'+
    '<label>Test a sensor gap from 14 to 18 seconds<select id="dw-gap">'+select({none:'No gap',eye:'Eye tracker offline',body:'Motion tracker offline',all:'Both offline'},s.gap)+'</select></label></details>'
}
function live(host,s,model,ctx,getRow){
  host.innerHTML=liveMarkup(s,model)
  const q=sel=>host.querySelector(sel)
  let row=getRow(), driver=mountDriver(q('#dw-driver'),row,ctx.stage)
  driver.view(s.view)
  const layout=splitControls(host,s)
  const cameras=driverViews({host,driver,primary:s.view,onLayout:()=>layout.refresh()})
  timelineToggle(q('.dw-player'),[q('#dw-scrub'),q('#dw-total')])
  const focus=q('#dw-focus')
  const showFocus=id=>{
    s.focus=id
    if(id!=='all'){
      const k=selection(id).region
      if(k==='head')s.head=true
      else if(k==='V')s.gaze=true
      else s.body=true
      const related={head:['eyes','face'],upper:['arms','hands'],lower:['legs','feet'],V:['eyes','face']}
      if(!q('.dw-camera').hidden&&s.view!=='orbit'&&!related[k].includes(s.view))q('[data-view="orbit"]').click()
    }
    paint(true)
  }
  focus.onchange=()=>showFocus(focus.value)
  q('#dw-single').onclick=e=>{
    const btn=e.target.closest('[data-only]')
    if(btn)showFocus(s.focus===btn.dataset.only?s.focus.replace(/\d$/,''):btn.dataset.only)
  }
  const signalIds={V:'V0',head:'head1',upper:'upper1',lower:'lower1'}
  const eyeIds={V:'V4',head:'V0',upper:'V1',lower:'V3'}
  host.querySelectorAll('[data-focus]').forEach(btn=>btn.onclick=()=>{
    const k=btn.dataset.focus
    showFocus(s.plot==='eye'?eyeIds[k]:s.plot==='signal'?signalIds[k]:k)
  })
  const guides=host.querySelectorAll('[data-guide]')
  guides.forEach(btn=>btn.onclick=()=>{s[btn.dataset.guide]=!s[btn.dataset.guide];paint(true)})
  let playing=s.playing!==false&&s.t<38&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden
  let last,lastSec=-1,cache=new Map()
  function sample(t){
    if(!cache.has(t))cache.set(t,estimate(row,t,model,s.horizon,s.gap))
    return cache.get(t)
  }
  function paint(force=false){
    const end=Math.floor(s.t)
    ctx.seek(s.t)
    driver.update(row,s.t)
    const look=q('#dw-look')
    const point=Math.min(37.9999,s.t)
    const fixation=row.gazeEvents.find(e=>e.start<=point&&point<e.end)
    const blink=row.blinkRanges.some(([a,b])=>a<=point&&point<b)
    const eyeOff=missingAt(point,s.gap,'eye')
    const gaze=eyeOff?'Tracking unavailable':blink?'Blink':fixation?fixation.area:'Between fixations'
    if(look.textContent!==gaze){
      look.textContent=gaze
      q('#dw-target').textContent=gaze
    }
    const selected=selection(s.focus)
    if(selected.region==='all'&&s.plot==='overlay')selected.region=s.pair
    driver.guides({...selected,gaze:s.gaze,head:s.head,body:s.body,eyeAvailable:!eyeOff,motionAvailable:!missingAt(point,s.gap,'body')})
    if(s.areas&&(force||Math.floor(s.t*10)!==+q('#dw-areas').dataset.at)){
      q('#dw-areas').dataset.at=Math.floor(s.t*10)
      updateAreas(q('#dw-areas'),row,s)
    }
    q('#dw-scrub').value=s.t
    q('#dw-scrub').style.setProperty('--fill',s.t/38*100+'%')
    if(!force&&end===lastSec)return
    lastSec=end
    q('#dw-clock').textContent=clock(s.t)
    guides.forEach(b=>b.setAttribute('aria-pressed',s[b.dataset.guide]))
    q('#dw-areas').hidden=!s.areas
    q('#dw-screen').hidden=s.areas
    q('#dw-scrub').setAttribute('aria-valuetext',clock(s.t))
    const current=sample(end)
    const trace=Array.from({length:end},(_,i)=>sample(i+1))
    const eye=s.plot==='eye',signal=s.plot==='signal'
    const history=eye?trace.map(p=>eyeSignals(p,row.rest)):signal?trace.map(({t})=>{
      const a=row.series[t-1]
      const track=!missingAt(t-1,s.gap,'eye'),move=!missingAt(t-1,s.gap,'body')
      return {V:track?a.fixation*100:null,head:move?a.head:null,upper:move?a.upper:null,lower:move?a.lower:null}
    }):trace
    const single=s.focus!=='all',pwr=s.plot==='pwr',overlay=!single&&s.plot==='overlay'
    focus.value=s.focus
    q('#dw-title').textContent=single?'One measure':eye?'Whole display':signal?'Raw signals':overlay?'Compare scores':pwr?'Physical workload distribution':'Live estimates'
    q('#dw-overlay').hidden=!overlay
    q('#dw-single').hidden=!single
    q('.dw-lanes').hidden=q('.dw-timeaxis').hidden=overlay||single
    if(overlay)renderOverlay(q('#dw-overlay'),trace,s)
    if(single)renderSingle(q('#dw-single'),row,s,model,trace,current,color)
    const labels=eye?eyeNames:signal?terms:titles
    q('#dw-compare-eye').textContent=eye?'Back to workload scores ←':'Compare pupil diameter →'
    for(const k of resources){
      const lane=q('[data-lane="'+k+'"]'),value=history.at(-1)?.[k]
      lane.hidden=pwr&&k==='V'
      lane.querySelector('b').textContent=labels[k]
      lane.querySelector('i').innerHTML=icon(eye?'eye':keys[k])
      let compare=lane.querySelector('.dw-eye-r')
      if(!compare){
        compare=document.createElement('small')
        compare.className='dw-eye-r'
        lane.querySelector('.dw-between').insertBefore(compare,lane.querySelector('output'))
      }
      compare.hidden=!eye||k==='V'
      if(!compare.hidden){
        const a=association(trace,'PS',eyeKeys[k])
        compare.textContent='r '+signed(a.r)+' · '+pairsLabel(a.n)
        compare.title='Pearson correlation with pupil diameter so far'
      }
      lane.querySelector('output').innerHTML=Number.isFinite(value)?
        (eye?num(value,k==='head'||k==='lower'?1:2):signal?num(value,k==='V'||k==='head'?1:3):signed(value))+' <small>'+(eye?eyeUnits[k]:signal?units[k]:'')+'</small>':
        '<small>'+(eye||signal?(end?'Unavailable':'Waiting'):end<2?'Ready in '+(2-end)+' s':current.reasons[k]||'Unavailable')+'</small>'
      const previous=history.at(-2)?.[k]
      const output=lane.querySelector('output')
      output.removeAttribute('title')
      if(eye&&Number.isFinite(previous)&&Number.isFinite(value)){
        const digits=k==='head'||k==='lower'?1:2
        const delta=+(value-previous).toFixed(digits)
        const arrow=delta>0?'↑':delta<0?'↓':'→'
        const description='Change since the previous update '+num(delta,digits,true)+' '+(k==='head'?'percentage points':eyeUnits[k])
        output.title=description
        output.insertAdjacentHTML('afterbegin','<span class="dw-trend" aria-label="'+description+'">'+arrow+'</span> ')
      }
      lane.querySelector('.dw-graph').innerHTML=chart(history,k,signal||eye,labels[k])
    }
    q('#dw-range').textContent=single?(selected.indicator===null?'Live estimate · '+modelTag(model):selected.region==='V'?'Whole display · Visual input':'Raw signal · One point per second'):eye?'Pearson r with pupil so far · Arrows compare consecutive seconds · Window up to '+s.horizon+' s':signal?'One point per second · Each line has its own scale.':s.plot==='overlay'?'Shared scale · '+modelTag(model):
      modelTag(model)+' · Physical estimates every 2 s · Separate axes'
    q('.dw-timeaxis').innerHTML=[0,10,20,30,38].map(d=>'<span style="left:'+d/38*100+'%">'+d+' s</span>').join('')
    q('#dw-eye-stats').innerHTML=readings(current)
    q('#dw-eye-window').textContent='VWI inputs'+(current.eyeSeconds?' · last '+current.eyeSeconds+' s':'')
    const corr=q('#dw-corr')
    if(!corr.childElementCount){
      corr.innerHTML='<div class="dw-between"><h2>Visual and physical workload</h2><small>Pearson r · D01</small></div><div class="dw-coefs">'+resources.slice(1).map(k=>'<button data-pair="'+k+'">'+mark(k)+'<span>'+names[k]+'</span><strong></strong><small></small></button>').join('')+'</div><small>Select a region to compare it with VWI at two-second endpoints. One fictional driver.</small>'
      corr.querySelectorAll('[data-pair]').forEach(btn=>btn.onclick=()=>{
        s.pair=btn.dataset.pair
        q('[data-plot="overlay"]').click()
        if(innerWidth<850)q('.dw-plot').scrollIntoView({block:'nearest'})
      })
    }
    for(const b of corr.querySelectorAll('[data-pair]')){
      const a=regionalAssociation(trace,b.dataset.pair)
      b.setAttribute('aria-pressed',s.plot==='overlay'&&s.pair===b.dataset.pair)
      b.querySelector('strong').textContent=signed(a.r)
      b.querySelector('small').textContent=pairsLabel(a.n)
    }
  }
  function tick(now){
    if(playing){
      if(last!==undefined)s.t=Math.min(38,s.t+Math.max(0,now-last)*s.speed/1000)
      last=now
      paint()
      if(s.t>=38)setPlaying(false)
    }
    driver.render(now)
  }
  function setPlaying(value){
    playing=value
    last=undefined
    if(value&&s.t>=38)s.t=0
    const btn=q('#dw-play')
    btn.innerHTML=icon(value?'pause':'play')
    btn.title=value?'Pause drive':s.t>=38?'Replay drive':'Play drive'
    btn.setAttribute('aria-label',btn.title)
  }
  function visibility(){if(document.hidden)setPlaying(false)}
  function redraw(){
    row=getRow()
    cache.clear()
    const steering=s.mode==='Manual'||s.mode==='ACC',pedals=s.mode==='Manual'||s.mode==='LKA'
    q('#dw-steer').innerHTML=icon('wheel')+' Steering <b>'+(steering?'Driver':'System')+'</b>'
    q('#dw-pedals').innerHTML=icon('pedal')+' Pedals <b>'+(pedals?'Driver':'System')+'</b>'
    last=undefined
    paint(true)
  }
  function choose(attr,handler){
    const buttons=host.querySelectorAll('[data-'+attr+']')
    buttons.forEach(b=>b.onclick=()=>{
      buttons.forEach(a=>a.setAttribute('aria-pressed',b===a))
      handler(b.dataset[attr])
    })
  }
  choose('mode',value=>{s.mode=value;redraw()})
  choose('plot',value=>{s.plot=value;s.focus='all';layout.show();paint(true)})
  choose('scope',value=>{s.areas=value==='areas';paint(true)})
  choose('view',value=>{s.view=value;cameras.select(value)})
  q('#dw-speed').onchange=e=>{s.speed=+e.target.value;last=undefined}
  q('#dw-window').onchange=e=>{s.horizon=+e.target.value;redraw()}
  q('#dw-gap').onchange=e=>{s.gap=e.target.value;if(s.gap!=='none')s.t=16;redraw()}
  q('#dw-scrub').oninput=e=>{s.t=+e.target.value;setPlaying(false);paint(true)}
  q('#dw-compare-eye').onclick=()=>{
    q('[data-plot="'+(s.plot==='eye'?'score':'eye')+'"]').click()
    q('.dw-plot').scrollIntoView({block:'nearest'})
  }
  q('#dw-play').onclick=()=>setPlaying(!playing)
  q('#dw-restart').onclick=()=>{s.t=0;setPlaying(true);paint(true)}
  document.addEventListener('visibilitychange',visibility)
  redraw()
  setPlaying(playing)
  return {tick,dispose(){s.playing=playing;document.removeEventListener('visibilitychange',visibility);layout.dispose();cameras.dispose();driver.dispose()}}
}

function renderOverlay(host,trace,s){
  if(!host.querySelector('select')){
    host.innerHTML='<div class="dw-between dw-picks"><b>Visual workload</b> with <select aria-label="Compare visual workload with">'+select({head:'Head',upper:'Upper body',lower:'Lower body'},s.pair)+'</select><output></output></div><div class="dw-shared"></div>'
    host.querySelector('select').onchange=e=>document.querySelector('#dw-layer [data-pair="'+e.target.value+'"]').click()
  }
  host.querySelector('select').value=s.pair
  const a=regionalAssociation(trace,s.pair)
  const badge=host.querySelector('output')
  badge.textContent='r = '+signed(a.r)
  const pair=['V',s.pair]
  const bound=Math.max(1,...trace.flatMap(r=>pair.map(k=>Number.isFinite(r[k])?Math.ceil(Math.abs(r[k])):0)))
  const x=i=>38+i/38*406,y=v=>114-v*100/bound
  let body='<svg role="img" aria-label="Visual and '+names[s.pair]+' estimates on a common scale" viewBox="0 0 456 251">'
  for(const v of [bound,bound/2,0,-bound/2,-bound])body+='<path d="M38 '+y(v)+'H444" stroke="'+(v===0?'#9aafbd':'#e4edf1')+'"/><text x="29" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>'
  for(const t of [0,10,20,30,38])body+='<text x="'+x(t)+'" y="237" text-anchor="middle">'+t+'s</text>'
  for(const k of pair){
    let d='',continuous=false
    for(const p of trace){
      if(!Number.isFinite(p[k])){continuous=false;continue}
      d+=(continuous?'L':'M')+x(p.t).toFixed(1)+' '+y(p[k]).toFixed(1)
      continuous=true
    }
    body+='<path d="'+d+'" fill="none" stroke="'+color[k]+'" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'
    const p=trace.at(-1)
    if(p&&Number.isFinite(p[k]))body+='<circle cx="'+x(p.t)+'" cy="'+y(p[k])+'" r="4.5" fill="'+color[k]+'" stroke="white" stroke-width="1.5"/>'
  }
  const legend=pair.map(k=>'<span style="color:'+color[k]+'">'+mark(k)+names[k]+' <b>'+signed(trace.at(-1)?.[k])+'</b></span>').join('')
  host.querySelector('.dw-shared').innerHTML=body+'</svg><div class="dw-between">'+legend+'</div>'
}

// Each panel holds one condition. Keep measured units, common axes and paired timestamps.
function pupilReport(host,s,model){
  const rows=Object.keys(modes).map(mode=>{
    const row=model.conditions.find(r=>r.mode===mode)
    const trace=Array.from({length:38},(_,i)=>estimate(row,i+1,model,s.horizon,s.gap))
    return {mode,trace:trace.map(p=>({...eyeSignals(p,row.rest),t:p.t}))}
  })
  const metrics={head:'Fixation time (%)',upper:'Display visits per second',lower:'Blinks per minute'}
  host.innerHTML='<div class="dw-between"><h2>Pupil diameter and eye activity</h2><select aria-label="Compare pupil diameter with">'+select(metrics,'head')+'</select></div>'+
    '<p>One fictional driver in four conditions. Each dot pairs pupil diameter (horizontal, mm) with the selected measure (vertical) at the same second. All four plots share the same scales.</p>'+
    '<div class="dw-scatter"></div><small>Each r describes a single drive. Windows overlap and grow up to '+s.horizon+' seconds. Missing pairs are omitted. A dash means too few pairs or no variation. The blink schedule is shared across conditions.</small>'
  const choice=host.querySelector('select')
  function draw(){
    const key=choice.value
    const panels=rows.map(({mode,trace})=>({mode,points:trace.filter(p=>Number.isFinite(p.V)&&Number.isFinite(p[key])),...association(trace,'V',key)}))
    const all=panels.flatMap(d=>d.points)
    const extents=(k,d)=>{
      const nums=all.map(p=>p[k])
      if(!nums.length)return [0,1]
      const a=Math.floor(Math.min(...nums)*d)/d,b=Math.ceil(Math.max(...nums)*d)/d
      return a===b?[a-1/d,b+1/d]:[a,b]
    }
    const [xlo,xhi]=extents('V',10),[ylo,yhi]=extents(key,key==='upper'?10:1)
    const x=v=>38+198*(v-xlo)/(xhi-xlo),y=v=>136-111*(v-ylo)/(yhi-ylo)
    host.querySelector('.dw-scatter').innerHTML=panels.map(({mode,points,n,r})=>{
      const title=modes[mode]+' · '+metrics[key]+' vs pupil diameter'
      let svg='<svg viewBox="0 0 260 170" role="img" aria-label="'+title+', correlation '+signed(r)+', '+n+' pairs">'
      for(const f of [0,.5,1]){
        const u=xlo+f*(xhi-xlo),v=ylo+f*(yhi-ylo)
        svg+='<path d="M38 '+y(v)+'H236 M'+x(u)+' 25V136" stroke="#dbe6ed" fill="none"/>'+
        '<text x="30" y="'+(y(v)+4)+'" text-anchor="end">'+Number(v.toFixed(2))+'</text><text x="'+x(u)+'" y="157" text-anchor="middle">'+num(u,2)+'</text>'
      }
      for(const p of points)svg+='<circle cx="'+x(p.V)+'" cy="'+y(p[key])+'" r="3.6" fill="'+color[key]+'" fill-opacity=".63"><title>'+p.t+' s · '+num(p.V,3)+' mm · '+num(p[key],2)+' '+eyeUnits[key]+'</title></circle>'
      return '<div data-scatter="'+mode+'"><b>'+modes[mode]+'</b>'+svg+'</svg><div class="dw-between"><strong>r = '+signed(r)+'</strong><small>'+n+' pairs</small></div></div>'
    }).join('')
  }
  choice.onchange=draw
  draw()
}
function distribution(s,model,current){
  const all=model.conditions.map(r=>[r.mode,completeDrive(r,38,model,s.gap)])
  const ranges=['head','upper','lower']
  const max=Math.max(.01,...all.flatMap(([,m])=>ranges.map(k=>Math.abs(m[k]??0))))
  return '<section class="dw-card dw-distribution"><div class="dw-between"><h2>Physical workload redistribution · PWR</h2><small>'+modelTag(model)+'</small></div>'+
   '<p>Each bar starts at the driver’s four-condition mean. Left is lower, right is higher. Δ compares each condition with no support.</p>'+
   '<div class="dw-physical">'+ranges.map(k=>'<div style="--c:'+color[k]+'"><h3>'+mark(k)+titles[k]+'</h3>'+
    all.map(([mode,m])=>{
      const v=m[k],width=48*Math.abs(v??0)/max
      return '<div class="dw-level" data-condition="'+mode+'" data-current="'+(s.mode===mode)+'"><div class="dw-between"><span>'+modes[mode]+'</span><b>'+signed(v)+'</b><small>Δ '+signed(m.delta[k])+'</small></div>'+
       '<div class="dw-scale"><i style="width:'+width+'%;left:'+(v<0?50-width:50)+'%"></i></div></div>'
    }).join('')+'</div>').join('')+'</div>'+
   '<details id="dw-math"><summary>Inspect the calculation for '+modes[s.mode]+'</summary><p>Visual inputs are whole-display values. Physical inputs are means of the log-transformed two-second windows. The four-condition mean is subtracted before dividing by the stated SD. Contributions add to the score within each group.</p>'+
   '<div class="dw-scroll"><table><thead><tr><th>Indicator</th><th>Input</th><th>Driver mean</th><th>SD</th><th>z</th><th>Signed weight</th><th>Contribution</th></tr></thead><tbody>'+
   resources.map(k=>'<tr><th colspan="7">'+titles[k]+' · '+signed(current[k])+'</th></tr>'+groups[k].map((name,j)=>{
    const a=current.components[k]?.[j]
    return '<tr><td>'+name+'</td>'+['value','center','sd','z','weight','contribution'].map(key=>'<td>'+num(a?.[key],5)+'</td>').join('')+'</tr>'
   }).join('')).join('')+'</tbody></table></div></details></section>'
}
function summary(host,s,model,row){
  const m=completeDrive(row,38,model,s.gap)
  const trace=Array.from({length:38},(_,i)=>estimate(row,i+1,model,s.horizon,s.gap))
  const events=row.gazeEvents.filter(e=>!missingAt(e.start,s.gap,'eye')&&!missingAt(e.end-.00001,s.gap,'eye'))
  const entries=[...new Set(events.map(e=>e.area))].map(area=>{
    const found=events.filter(e=>e.area===area)
    return [area,found.length,found.reduce((sum,e)=>sum+e.end-e.start,0)]
  }).sort((a,b)=>b[2]-a[2])
  const max=Math.max(1,...entries.map(v=>v[2]))
  host.innerHTML='<div class="dw-card dw-report"><div class="dw-between"><h2>Full 38-second preview</h2><small>D01 · '+modes[s.mode]+' · Simulated</small></div>'+
    '<p>'+modelTag(model)+'. This simulation uses the full 38 seconds and 19 two-second motion windows. '+zero+'</p>'+
    '<div class="dw-values">'+resources.map(k=>info(titles[k],signed(m[k]))).join('')+'</div>'+
    (Object.keys(m.reasons).length?'<p>'+[...new Set(Object.values(m.reasons))].join(' · ')+'</p>':'')+
    '<div class="dw-values">'+readings(m)+'</div></div>'+
    distribution(s,model,m)+
    '<div class="dw-report-pair"><div class="dw-card"><h2>Where the eyes rested</h2>'+
    entries.map(([area,n,t])=>'<div class="dw-fix"><b>'+area+'</b><span>'+n+' fixations · '+num(t,2)+' s</span><i style="width:'+t/max*100+'%"></i></div>').join('')+
    '<p>Areas share one driving display. Each visit starts on re-entry from outside that display.</p></div>'+
    '<div class="dw-card"><h2>Changes alongside visual workload</h2>'+
    resources.slice(1).map(k=>{const a=regionalAssociation(trace,k);return '<div class="dw-mstat">'+mark(k)+'<b>'+names[k]+'</b><small>'+a.n+' paired points</small><strong>r = '+signed(a.r)+'</strong></div>'}).join('')+
    '<p>Pearson correlation of matched '+s.horizon+' s estimates at two-second endpoints. A shared event can move two signals together. This describes one script and cannot establish causation or generalize to drivers.</p></div></div>'+
    '<section id="dw-pupil-summary" class="dw-card"></section>'+
    '<details class="dw-card dw-note"><summary>Inspect all 38 seconds</summary><p>Each row shows the estimate at the end of that second using up to the preceding '+s.horizon+' seconds of data. Blink rate scales the count in that window to a per-minute rate.</p><div class="dw-scroll"><table><thead><tr><th>End (s)</th><th>Visual</th><th>Head</th><th>Upper body</th><th>Lower body</th><th>Pupil (mm)</th><th>Fixation (%)</th><th>Visits/s</th><th>Blinks/min</th><th>Blinks in window</th></tr></thead><tbody>'+
    trace.map(p=>'<tr><th>'+p.t+'</th>'+resources.map(k=>'<td>'+signed(p[k])+'</td>').join('')+resources.map(k=>'<td>'+num(eyeSignals(p,row.rest)[k],k==='V'?3:2)+'</td>').join('')+'<td>'+(p.blinks??'—')+'</td></tr>').join('')+
    '</tbody></table></div></details>'
  pupilReport(host.querySelector('#dw-pupil-summary'),s,model)
}
function editModel(host,s,go){
  const draft=structuredClone(s.recipe)
  host.innerHTML='<form class="dw-card dw-settings">'+
  '<div class="dw-between"><h2>Indicator weights</h2><div class="dw-switch">'+bar({equal:'Equal',custom:'Custom'},draft.profile,'recipe')+'</div></div>'+
  '<p>Each group sums to 100% after normalization. The default model gives equal weight to indicators within a group. Custom weights are exploratory. Display entries and blinks have reversed signs.</p>'+
  '<div class="dw-grid">'+resources.map(k=>'<fieldset><legend>'+mark(k)+titles[k]+'</legend>'+
    groups[k].map((name,i)=>'<label>'+name+'<input type="number" required step="any" min="0" max="100" data-group="'+k+'" data-index="'+i+'" value="'+draft.weights[k][i]+'"><small></small></label>').join('')+
  '</fieldset>').join('')+'</div>'+
  '<div class="dw-cal"><div class="dw-between"><h2>Standard deviations</h2><select id="dw-scaling" aria-label="Standard deviation source">'+select({demo:'Simulated scales',pooled:'Enter pooled SDs'},s.scales?'pooled':'demo')+'</select></div>'+
  '<p>Method A centres each indicator on D01’s four-condition mean, then divides by its pooled sample standard deviation. One driver cannot provide the study scale. The demo uses illustrative values. You can enter the 16 aggregate SDs here without loading any participant records.</p>'+
  '<div id="dw-sds" class="dw-grid">'+resources.map(k=>'<fieldset><legend>'+mark(k)+titles[k]+'</legend>'+
    groups[k].map((name,i)=>'<label>'+name+'<input type="number" required step="any" min="0" data-sd="'+k+'" data-index="'+i+'" value="'+(s.scales?.[k][i]??'')+'"></label>').join('')+
  '</fieldset>').join('')+'</div><small id="dw-sd-hint"></small></div>'+
  '<div class="dw-between"><span id="dw-error" role="alert"></span><button class="primary" id="dw-apply">Apply to live drive</button></div></form>'+
  '<details class="dw-card dw-note"><summary>Calculation and assumptions</summary>'+
  '<p>The 38 seconds represent the retained time of interest, after the five-second transition for assisted modes. The signal generator uses fictional settings to illustrate the calculation. Differences between conditions are scripted. All four modes use the same fictional D01.</p>'+
  '<p>Whole-screen VWI uses fixation time divided by elapsed time, display visits per second, pupil score and blinks per minute. Pupil score is the average of valid 200 ms bin values minus a simulated resting reference. Blinks span 3 to 60 binocular invalid samples at 100 Hz. Fixations are scripted. Subareas are a separate exploration.</p>'+
  '<p>Motion uses the root mean square across three velocity axes, or across wrapped angle changes per frame. The initial angle change is zero. Yaw and pitch each use one axis. The change indicators are converted to degrees per second at 60 Hz. We take log(1 + mean) for each aligned two-second window, then average these transformed window values per indicator and condition.</p>'+
  '<p>For each indicator, z = (condition value − driver mean across four conditions) / pooled SD. The pooled SD is calculated from centred participant-condition values, with one degree of freedom removed. The final components average the oriented z values. Live curves apply this calculation to matched intervals, an extension of the full-drive method. The demo uses 19 complete physical windows, requires at least 10 and withholds full-clip scores for incomplete streams.</p>'+
  resources.map(k=>'<p><b>'+titles[k]+'</b> = '+formula[k]+'</p>').join('')+
  '<div class="dw-scroll"><table><thead><tr><th>Indicator</th><th>Input unit</th><th>Illustrative SD</th></tr></thead><tbody>'+
  resources.map(k=>groups[k].map((name,i)=>'<tr><td>'+name+'</td><td>'+unitLabels[k][i]+'</td><td>'+demoScales[k][i]+'</td></tr>').join('')).join('')+'</tbody></table></div></details>'
  const source=host.querySelector('#dw-scaling')
  const inputs=[...host.querySelectorAll('[data-sd]')]
  const scales=()=>source.value==='demo'?null:Object.fromEntries(resources.map(k=>[k,inputs.filter(el=>el.dataset.sd===k).map(el=>el.valueAsNumber)]))
  source.onchange=refresh
  inputs.forEach(input=>input.oninput=refresh)
  function refresh(){
    const equal=draft.profile==='equal'
    host.querySelectorAll('[data-recipe]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.recipe===draft.profile))
    const target=equal?defaults():draft
    for(const input of host.querySelectorAll('[data-group]')){
      input.disabled=equal
      const w=target.weights[input.dataset.group]
      if(equal)input.value=1
      const total=w.reduce((a,b)=>a+b,0)
      input.nextElementSibling.textContent=total?num(100*w[input.dataset.index]/total,1)+'%':'—'
    }
    const pooled=source.value==='pooled'
    host.querySelector('#dw-sds').hidden=!pooled
    inputs.forEach(el=>el.disabled=!pooled)
    host.querySelector('#dw-sd-hint').textContent=pooled?'Enter positive sample SDs from centred values, after log transformation for physical indicators. Only the scales are needed.':'These scales are simulated. The 16 pooled SDs are unavailable in this preview.'
    try{fit(target,[],scales());host.querySelector('#dw-error').textContent='';host.querySelector('#dw-apply').disabled=false}
    catch(e){host.querySelector('#dw-error').textContent=e.message;host.querySelector('#dw-apply').disabled=true}
  }
  host.querySelectorAll('[data-recipe]').forEach(b=>b.onclick=()=>{
    draft.profile=b.dataset.recipe
    if(draft.profile==='custom')for(const el of host.querySelectorAll('[data-group]'))el.value=draft.weights[el.dataset.group][el.dataset.index]
    refresh()
  })
  host.querySelectorAll('[data-group]').forEach(input=>input.oninput=()=>{draft.weights[input.dataset.group][input.dataset.index]=input.valueAsNumber;refresh()})
  host.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    s.scales=scales()
    s.recipe=draft.profile==='equal'?defaults():draft
    go('live')
  }
  refresh()
}

function exportDemo(s,row,model){
  const csv=[['source','driver','condition','end_s','window_s','eye_seconds','motion_pairs','visual_proxy','head_proxy','upper_proxy','lower_proxy','fixation_ratio','display_visits_per_s','pupil_delta_mm','blink_rate_per_min','eye_coverage','yaw_deg_s','right_hand_m_s','right_foot_m_s','weights','gap_test','signed_indicator_weights_V_head_upper_lower','pupil_rest_mm','pupil_diameter_mm','pupil_bins','r_pupil_fixation','n_pupil_fixation','r_pupil_visits','n_pupil_visits','r_pupil_blinks','n_pupil_blinks']]
  const columns=resources.flatMap(k=>groups[k].map((_,j)=>[k,j]))
  csv[0].push('scope','sd_source','motion_end_s','V','P_head','P_upper','P_lower','delta_V','delta_P_head','delta_P_upper','delta_P_lower',
    ...columns.flatMap(([k,j])=>{
      const id=groups[k][j].toLowerCase().replaceAll(/[- ]/g,'_')
      return ['input','driver_mean','sd','z','contribution'].map(stat=>id+'_'+stat)
    }))
  const trace=[]
  for(let i=1;i<=row.seconds;i++){
    const v=estimate(row,i,model,s.horizon,s.gap),a=row.series[i-1]
    trace.push(v)
    const relations=['FR','VR','BR'].flatMap(key=>{const a=association(trace,'PS',key);return [a.r,a.n]})
    csv.push(['SIMULATED',row.id,row.mode,i,s.horizon,v.eyeSeconds,v.windows,v.V,v.head,v.upper,v.lower,v.FR,v.VR,v.PS,v.BR,v.coverage,...(missingAt(i-1,s.gap,'body')?[null,null,null]:[a.head,a.upper,a.lower]),s.recipe.profile,s.gap,resources.map(k=>model.calibration[k].signed.join('|')).join('/'),row.rest,diameter(v,row.rest),v.pupilBins,...relations,
      'rolling_estimate',model.scaleSource,v.motionEnd,...resources.map(k=>v[k]),...resources.map(k=>v.delta[k]),
      ...columns.flatMap(([k,j])=>{
        const item=v.components[k]?.[j]
        return [item?.value,item?.center,model.calibration[k].spread[j],item?.z,item?.contribution]
      })])
  }
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([csv.map(line=>line.map(v=>v??'').join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  link.href=url;link.download='DriverScope-simulated-D01-'+row.mode+'-38s.csv';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
export function mountWorkload(dialog,ctx){
  const s=settings
  s.page='live';s.mode=ctx.mode;s.t=ctx.initial;s.gap='none';s.playing=true
  const query=new URL(location.href).searchParams
  const entry=query.get('workload')
  if(entry==='pwr'){
    s.areas=true
    if(query.get('hold')==='1')s.playing=false
  }
  if(entry==='eyes'||entry==='pwr'){
    s.plot=entry==='eyes'?'eye':'pwr'
    s.focus='all';s.graphs=true
  }
  let chartView
  const rows=Object.keys(modes).map(mode=>makeLiveDrive(seed,s.id,mode))
  const getRow=()=>rows.find(d=>d.mode===s.mode)
  const calibrated=()=>fit(s.recipe,rows,s.scales)
  dialog.innerHTML='<div class="dw-shell"><div class="dw-top"><div><h1 id="dw-heading">Driver workload</h1><span>Simulated</span></div>'+
    '<div class="dw-tabs" role="group" aria-label="Workload view"></div><div class="dw-actions"><button id="dw-export" title="Export entire fictional drive as CSV">'+icon('save')+'<span>Export CSV</span></button>'+
    '<button id="dw-close" aria-label="Close workload layer" title="Close workload layer">'+icon('close')+'</button></div></div><div id="dw-content"></div></div>'
  const host=dialog.querySelector('#dw-content')
  function go(page){
    chartView?.dispose()
    chartView=null
    s.page=page
    const button=dialog.querySelector('.dw-tabs')
    button.innerHTML=bar({...tabs,model:s.recipe.profile==='equal'?'Model settings':'Custom weights'},page,'page')
    button.querySelectorAll('button').forEach(b=>b.onclick=()=>{go(b.dataset.page);button.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
    if(page==='live')chartView=live(host,s,calibrated(),ctx,getRow)
    else if(page==='summary')summary(host,s,calibrated(),getRow())
    else editModel(host,s,go)
    dialog.scrollTop=0
  }
  dialog.querySelector('#dw-export').onclick=()=>exportDemo(s,getRow(),calibrated())
  dialog.querySelector('#dw-close').onclick=ctx.leave
  dialog.onkeydown=e=>{
    if(e.code==='Space'&&!e.target.closest('input,button,select,summary')&&s.page==='live'){
      e.preventDefault()
      if(!e.repeat)dialog.querySelector('#dw-play').click()
    }
  }
  go('live')
  dialog.querySelector('#dw-close').focus({preventScroll:true})
  return {tick:now=>chartView?.tick(now),dispose(){chartView?.dispose();dialog.onkeydown=null}}
}
