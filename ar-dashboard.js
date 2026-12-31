import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clusterCenter} from './motion.js'

// Same coordinate frame as the seated rig. +X is to the driver's left.
// The instruments face the physical eye point, behind the existing wheel.
function grain(){
 const size=256,pixels=new Uint8Array(size*size*4)
 let seed=127
 const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296)
 for(let i=0;i<pixels.length;i+=4){
  const n=202+Math.floor((rnd()+rnd()-.83)*43)
  pixels.set([n,n,n,255],i)
 }
 const map=new T.DataTexture(pixels,size,size)
 map.wrapS=map.wrapT=T.RepeatWrapping
 map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.needsUpdate=true
 return map
}

// A single atlas for the two glass screens, uploaded only when a readout changes.
function instruments(){
 const canvas=document.createElement('canvas'),w=640,h=266
 canvas.width=2*w;canvas.height=h
 const c=canvas.getContext('2d')
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 map.generateMipmaps=false
 map.minFilter=T.LinearFilter
 const material=new T.MeshBasicMaterial({map,toneMapped:false})
 const face=new T.PlaneGeometry(1,1)
 function screen(frame,second,width,height){
  const g=face.clone().rotateY(Math.PI).scale(width,height,1)
  const uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+Number(second))*.5)
  const mesh=new T.Mesh(g,material)
  mesh.name=second?'Navigation glass':'Speed display'
  mesh.position.z=-.004
  frame.add(mesh)
 }
 function text(label,x,y,n,color='#edfbff',weight=500,align='center'){
  c.font=weight+' '+n+'px Roboto, sans-serif';c.fillStyle=color;c.textAlign=align;c.fillText(label,x,y)
 }
 function line(x1,y1,x2,y2,width,color){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
 }
 function cluster(speed,limit=50){
  // Digital speed and a matching graduated ring, with quiet flanking ticks.
  const cx=320,cy=143
  c.lineCap='round'
  const wash=c.createRadialGradient(cx,cy,30,cx,cy,214)
  wash.addColorStop(0,'#1b4360');wash.addColorStop(.63,'#0e273d');wash.addColorStop(1,'#0b1725')
  c.fillStyle=wash;c.fillRect(0,0,w,h)
  function arc(r,a,b,color,width){
   c.beginPath();c.strokeStyle=color;c.lineWidth=width
   c.arc(cx,cy,r,a,b);c.stroke()
  }
  const start=Math.PI*.84,sweep=Math.PI*1.32
  arc(116,start,start+sweep,'#6994a7',2)
  arc(105,start,start+sweep,'#2c607d',7)
  const value=T.MathUtils.clamp(speed/160,0,1)
  if(value>0)arc(105,start,start+sweep*value,'#69ecde',7)
  for(let i=0;i<=40;i++){
   const a=start+sweep*i/40,s=Math.sin(a),q=Math.cos(a),r=i%5?123:131
   line(cx+118*q,cy+118*s,cx+r*q,cy+r*s,i%5?1.6:3.3,'#c9e6f4')
  }
  text(speed,320,154,101,'#ffffff',450)
  text('km/h',320,192,25,'#c0d8e6')
  text('D',320,241,28,'#88f4e3',600)
  for(const x of [90,550]){
   const glow=c.createRadialGradient(x,135,0,x,135,107)
   glow.addColorStop(0,'#3f779946');glow.addColorStop(1,'#32648700')
   c.fillStyle=glow;c.fillRect(x-110,24,220,218)
   for(let i=0;i<5;i++)line(x-56,125+i*10,x+56,125+i*10,3,'#5394af4f')
  }
  // The home street uses 50 km/h. Study drives can pass a new limit.
  c.beginPath();c.arc(129,127,37,0,Math.PI*2);c.fillStyle='#f7f9fa';c.fill()
  c.lineWidth=8;c.strokeStyle='#ed5c51';c.stroke()
  text(String(limit),129,140,38,'#142433',700)
  c.beginPath();c.moveTo(472,184);c.lineTo(500,82);c.lineTo(529,82);c.lineTo(558,184);c.fillStyle='#244e68';c.fill()
  for(const d of [-1,1])line(515+d*46,184,515+d*16,82,3,'#beddf3')
  for(let i=0;i<3;i++)line(515,93+i*30,515,105+i*30,3,'#cbf0fa')
 }
 function navigation(metres,turn,deferred,move,status){
  c.fillStyle='#10212f';c.fillRect(0,0,w,h)
  // Abstract schematic. Route distance shares the HUD's distance counter.
  c.save();c.beginPath();c.rect(230,0,410,h);c.clip()
  c.fillStyle='#1f4051';c.fillRect(230,0,410,h)
  const centre=430
  const delta=Number.isFinite(metres)?1-(metres%110)/110:0
  const depth=i=>(i+delta)*69
  for(let i=-1;i<=5;i++){
   const y=depth(i)
   for(let j=-3;j<3;j++){
    const x=centre+j*90
    c.fillStyle=(j===-2)?'#2c5960':'#233645'
    c.fillRect(x+5,y+5,80,59)
    c.fillStyle='#354f60'
    c.fillRect(x+11,y+11,27,42);c.fillRect(x+42,y+13,35,27)
   }
   line(226,y,646,y,5,'#5b8394')
  }
  for(let j=-2;j<3;j++)line(centre+90*j,-5,centre+90*j,272,5,'#7096a5')
  line(centre,-5,centre,275,26,'#1a2636')
  line(centre,-5,centre,275,18,'#0c908e')
  if(move&&status!=='Wait'){
   c.fillStyle='#81f1dc55';c.fillRect(centre+move*90-20,0,40,190)
  }
  if(!status)line(centre,turn?74:-5,centre,193,10,'#81f1dc')
  if(turn)line(centre,74,650,74,10,'#81f1dc')
  c.beginPath();c.moveTo(centre,146);c.lineTo(centre+24,209);c.lineTo(centre,198);c.lineTo(centre-24,209);c.closePath()
  c.fillStyle='#ffffff';c.fill();c.strokeStyle='#0c486e';c.lineWidth=3;c.stroke()
  c.restore()
  c.lineCap='round'
  if(status){
   const alert=status==='Wait'||status==='Caution'
   const color=alert?'#ffd583':'#81f1dc'
   for(const x of [65,115,165])line(x,55,x,112,9,x===115+move*50?color:'#44667b')
   text(status,115,174,38,color)
   text(move?(move<0?'Left lane':'Right lane'):'Road ahead',115,212,25,'#a9c5d3')
  }else if(turn){
   line(84,108,84,66,8,'#75e4d7');line(84,66,145,66,8,'#75e4d7')
   for(const y of [44,88])line(145,66,122,y,8,'#75e4d7')
  }else{
   for(const x of [88,142])line(115,43,x,72,8,'#75e4d7')
  line(115,43,115,107,8,'#75e4d7')
  }
  if(deferred){c.fillStyle='#0a1e2d';c.fillRect(230,189,410,80);text('Call on hold',435,241,35,'#ffd583')}
  if(!status){
   text(turn&&!metres?'Now':metres+' m',113,173,51,'#f3fcff')
   text(turn?'Turn right':metres?'Straight ahead':'Arrived',113,212,25,'#a9c5d3')
  }
 }
 let previous=''
 function studyAxes({steering,pedals}){
  c.fillStyle='#0c1927';c.fillRect(0,0,w,h)
  if(pedals===null){
   text('STEERING',w/2,102,40,'#b9d4e2',500)
   text(steering,w/2,184,74,steering==='System'?'#84f6e7':steering==='Take over'?'#ffd583':'#ffffff',550)
   return
  }
  line(w/2,36,w/2,h-36,2,'#355266')
  for(const [label,value,x] of [['STEERING',steering,w/4],['PEDALS',pedals,w*.75]]){
   text(label,x,102,40,'#b9d4e2',500)
   text(value,x,184,74,value==='System'?'#84f6e7':'#ffffff',550)
  }
 }
 function update(kmh,remaining,night,turn=false,deferred=false,move=0,status='',study){
  const speed=Number.isFinite(kmh)?Math.round(kmh):'—'
  const metres=Number.isFinite(remaining)?Math.round(remaining):'—'
  const key=[speed,metres,night,turn,deferred,move,status,study?.limit,study?.authority.steering,study?.authority.pedals].join()
  if(key===previous)return
  previous=key
  for(const second of [false,true]){
   c.save();c.translate(second?w:0,0);c.beginPath();c.rect(0,0,w,h);c.clip()
   if(second&&study)studyAxes(study.authority)
   else if(second)navigation(metres,turn,deferred,move,status)
   else cluster(speed,study?.limit)
   const light=c.createLinearGradient(0,0,w*.5,h)
   light.addColorStop(0,'#bee9f525');light.addColorStop(.6,'#a7c7d416');light.addColorStop(.61,'#bfecff09');light.addColorStop(1,'#0a142013')
   c.fillStyle=light;c.fillRect(0,0,w,h)
   if(night){c.fillStyle='#040d2640';c.fillRect(0,0,w,h)}
   c.restore()
  }
  map.needsUpdate=true
 }
 return {screen,update}
}

export function createDashboard(){
 const dash=new T.Group()
 dash.name='Windscreen · dashboard'
 const V=(...a)=>new T.Vector3(...a),paint=(color,roughness=.7,metalness=.06)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
 const trim=paint(0x9ca6af,.34,.73),shadow=paint(0x0d1117,.7,.04),gloss=paint(0x13181f,.23,.37)
 const leather=paint(0x30363c,.88,.01),pad=paint(0x222933,.8,.03),thread=paint(0x919599,.79,.05)
 const teal=new T.MeshBasicMaterial({color:0x5da89e,toneMapped:false})
 const map=grain()
 for(const mat of [leather,pad]){mat.map=mat.bumpMap=map;mat.bumpScale=.00028}
 const parts=new Map(),add=(mat,g)=>{
  if(!parts.has(mat))parts.set(mat,[])
  parts.get(mat).push(g.index?g.toNonIndexed():g)
 }
 function box(mat,x,y,z,width,height,depth,r=.002){
  add(mat,new RoundedBoxGeometry(width,height,depth,2,r).translate(x,y,z))
 }
 function strip(mat,fn,n,m=1){
  const pts=[],uv=[],idx=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const p=fn(i/n,j/m);pts.push(...p.toArray())
   uv.push(p.x*5+(p.z-.5)*.8,(p.z+p.y)*5)
   const a=j*(n+1)+i,b=a-n-1
   if(i&&j)idx.push(b-1,b,a,b-1,a,a-1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals();add(mat,g)
 }
 const x0=-1.42,x1=.59
 const profile=new T.CatmullRomCurve3([
  V(0,.438,.735),V(0,.585,.606),V(0,.644,.577),V(0,.675,.586),
  V(0,.724,.603),V(0,.746,.611),V(0,.775,.646),V(0,.792,.719),
  V(0,.801,.82),V(0,.793,.931),V(0,.778,1.083)])
 function wrap(x){return .057*(x+.39)**2+.57*Math.max(0,x-.2)**2}
 const panel=(x,v)=>{
  const p=profile.getPoint(v)
  return V(x,p.y-.018*(x+.38)**2,p.z-wrap(x))
 }
 strip(leather,(u,v)=>panel(T.MathUtils.lerp(x0,x1,u),v),100,42)
 function band(mat,from,to,forward){
  strip(mat,(u,v)=>panel(T.MathUtils.lerp(x0,x1,u),T.MathUtils.lerp(from,to,v)).add(V(0,0,-forward)),110)
 }
 band(gloss,.252,.433,.0015)
 band(trim,.405,.424,.003)
 band(teal,.428,.433,.003)
 band(trim,.252,.263,.0032)
 // Twin welt stitch seams run parallel to the defroster and fascia.
 for(const v of [.608,.625]){
  band(pad,v-.006,v+.006,.0008)
  for(let x=x0;x<x1;x+=.008){
   strip(thread,(u,j)=>panel(x+.0057*u,v+.004*(j-.5)).add(V(0,.0008,-.0017)),1)
  }
 }
 band(shadow,.971,.999,.001)
 for(const x of [-.61,0,.39]){
  const y=.801-.018*(x+.38)**2
  for(let j=0;j<4;j++)box(shadow,x,y-.001,.887-wrap(x)+j*.007,.23,.003,.003)
 }
 // Wrap to the driver's door and block the floor outside the dashboard.
 for(const s of [-1,1]){
  const x=s>0?.553:-1.375
  box(pad,x,.374,.25,.149,.812,1.62,.04)
  box(trim,x-s*.075,.715,.255,.003,.006,1.04)
  box(shadow,x-s*.073,.744,.255,.008,.036,1.04)
  box(teal,x-s*.079,.734,.255,.002,.003,1.04)
 }
 // Extend the firewall behind the pedal mechanism, not over the driver's feet.
 box(shadow,-.387,.278,1.095,2,.61,.094)
 // Knee bolster below the column and the underside of the dash.
 box(pad,.008,.526,.572,.533,.205,.152,.036)
 box(shadow,.008,.427,.652,.535,.064,.272,.023)
 box(shadow,-.387,.47,.898,2,.092,.402,.026)
 box(shadow,-.387,-.024,.185,2,.077,1.82)
 box(pad,-.41,.177,.181,.254,.36,1.28,.062)
 box(gloss,-.41,.347,.288,.205,.032,.543,.014)
 box(trim,-.41,.353,.35,.192,.023,.386,.011)
 box(shadow,-.41,.357,.35,.187,.021,.38,.01)
 // The window surround follows the A-pillar rake. A narrow, fixed front
 // pane meets a raised sill so the street cannot show through the door.
 const glass=new T.MeshBasicMaterial({color:0x5f93af,side:T.DoubleSide,transparent:true,opacity:.068,depthWrite:false})
 for(const s of [-1,1]){
  const q=s>0?.562:1.381
  const p=(u,v)=>{
   const x=s*(q-u*.12)
   return V(x+s*.014*Math.sin(v*Math.PI),.74+u*.591,1.015-.732*u-.141*v)
  }
  strip(pad,p,22,10)
  strip(shadow,(u,v)=>p(u,0).add(V(s*.054*v,.026*v,.035*v)),16)
  strip(shadow,(u,v)=>p(u,1).add(V(s*.024*v,.013*v,-.014*v)),16)
  // Soft door cap, rubber window seal, and a satin strip below the glass.
  box(leather,s*(q-.006),.809,.192,.131,.104,1.49,.031)
  box(shadow,s*(q+.01),.855,.17,.047,.029,1.417,.009)
  box(trim,s*(q-.067),.788,.118,.007,.004,1.28)
  box(pad,s*(q-.095),1.331,-.12,.129,.085,.832,.029)
  box(pad,s*(q-.045),1.078,-.376,.134,.527,.147,.033)
  const pane=(u,v)=>{
   const y=.854+u*.471
   return V(s*(q+.014-(y-.74)*.12/.591),y,T.MathUtils.lerp(-.39,.878-(y-.74)*.732/.591,v))
  }
  strip(glass,pane,8)
  // Front quarter-light post and the triangular mirror mounting trim.
  const post=(u,v)=>pane(u*(.388-.042*v),0).add(V(-s*.019,0,.901+v*.025))
  strip(gloss,post,8)
  strip(shadow,(u,v)=>post(u,0).add(V(v*s*.035,0,.004*v)),8)
  strip(pad,(u,v)=>post(.61*u,v).add(V(0,-v*.116*u,.128*v*u)),10)
 }
 // Small side and centre vent with individually inset horizontal vanes.
 for(const x of [.303,-.774]){
  const z=.588-wrap(x),width=x>0?.173:.253
  box(trim,x,.699,z,width+.005,.066,.028,.021)
  box(gloss,x,.699,z-.004,width,.061,.029,.019)
  for(let i=-2;i<=2;i++)box(pad,x,.699+i*.009,z-.019,width-.03,.004,.006)
  box(trim,x,.699,z-.024,.029,.009,.012)
 }
 const panels=instruments()
 function display(name,x,y,z,w,h,yaw,pitch,second){
  const frame=new T.Group()
  frame.name=name;frame.position.set(x,y,z)
  frame.rotation.set(pitch,yaw,0,'YXZ')
  dash.add(frame)
  for(const [mat,extra,d] of [[trim,.023,.02],[gloss,.019,.016]]){
   const b=new T.Mesh(new RoundedBoxGeometry(w+extra,h+extra,.034,3,.012),mat)
   b.position.z=d;frame.add(b)
  }
  panels.screen(frame,second,w,h)
 }
 display('Instruments',...clusterCenter,.322,.134,0,.19,false)
 display('Centre console',-.399,.786,.563,.291,.122,-.28,.25,true)
 // Shallow visor above the instrument binnacle, recessed below the glass.
 const hood=(u,v)=>{
  const x=(u-.5)*.406
  return V(x,.879-.098*(2*u-1)**12-.096*v**1.22,.589+.21*v+.024*(2*u-1)**2)
 }
 strip(pad,hood,80,16)
 strip(shadow,(u,v)=>hood(u,0).add(V(0,-v*.012,.004*v)),80)
 strip(trim,(u,v)=>hood(u,0).add(V(0,-v*.0013,-.0002)),80)
 for(const [material,geometry] of parts){
  const mesh=new T.Mesh(mergeGeometries(geometry),material)
  mesh.name='Cockpit · trim'
  mesh.receiveShadow=true
  dash.add(mesh)
 }
 dash.userData.update=panels.update
 dash.userData.update(0,0,false)
 return dash
}
