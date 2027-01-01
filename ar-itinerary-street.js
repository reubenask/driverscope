// Station-based roadside geometry. All environments share the same
// carriageway, actor coordinates and bend projection. No new traffic
// actors are introduced by a change of surroundings or traffic pace.
import * as T from 'three'
import {addCountry} from './ar-country.js'
import {addCity} from './ar-city-buildings.js'
import {addTrees} from './ar-city-trees.js'
import {verge,home,pavement,barrier,gantry} from './ar-suburban.js'

function stretches(rows){
 const result=[]
 for(const {road,start,end} of rows){
  if(result.at(-1)?.road===road)result.at(-1).end=end
  else result.push({road,start,end})
 }
 // Continue beyond the start and destination, including in the mirrors.
 result[0].start=-Infinity
 result.at(-1).end=Infinity
 return result
}

// Reserve the full intersection around crossings and stack footprints.
// The separate collector lane, where present, still fits inside a wide bore.
export function tunnelSpans(rows,openings=[]){
 const spans=[]
 for(const {road,start,end} of stretches(rows)){
  if(road!=='tunnel')continue
  let a=start
  const wide=openings.some(o=>o.rightOnly&&o.station+o.radius>=start&&o.station-o.radius<=end)
  const gaps=openings.filter(o=>!o.rightOnly).map(o=>[o.station-o.radius-2,o.station+o.radius+2])
  for(const [left,right] of gaps.sort((x,y)=>x[0]-y[0])){
   if(right<=a||left>=end)continue
   if(left-a>=6)spans.push({start:a,end:left,wide})
   a=right
  }
  if(end-a>=6)spans.push({start:a,end,wide})
 }
 return spans
}

export function tunnelCover(spans,s){
 for(const {start,end} of spans)
  if(s>=start&&s<=end)return T.MathUtils.smoothstep(Math.min(s-start,end-s),0,5)
 return 0
}

// Each half of the bore is a single batch with its neighbouring roadside.
// The first solid surface above the travel lanes is over six metres high.
function tunnel({box,face},width,start,end,span){
 const left=Math.max(start,span.start),right=Math.min(end,span.end)
 if(right<=left)return
 for(let s=left;s<right;s+=4){
  const e=Math.min(s+4,right),length=e-s
  const panel=(x,y,u,v,tone)=>face(tone,[x,y,s],[x,y,e],[u,v,e],[u,v,s])
  // Stay below the separately marked collector lane, above terrain.
  panel(11.7,-.025,width,-.025,0x363d43)
  panel(width,-.04,width,5.96,0x999ea2)
  panel(width-.01,4.3,width-.01,5.96,0x78818a)
  panel(width-.02,3.9,width-.02,4.1,0xcdd1cf)
  panel(width-.02,5.62,width-.02,5.96,0x55606a)
  panel(width,5.96,width-2,7.55,0x707780)
  panel(width-2,7.55,0,7.55,0x343b43)
  panel(width-.06,1.17,width-.06,1.43,0x126168)
  panel(width-.06,1.5,width-.06,1.57,0xe9ece3)
  panel(width-.4,.08,width-.27,.78,0x6b7477)
  panel(width-.27,.78,width,.82,0xc2c4bb)
  panel(8.15,7.49,8.86,7.49,0x1e252c)
  panel(2,7.49,2.47,7.49,0x1e252c)
  if(length<.65)continue
  box(0x565f67,width-.04,.8,s,.05,5.17,.04)
  box(0xf6d790,width-.43,.55,s,.12,.15,.16)
  for(const u of [2.23,8.5]){
   const a=s+.25,b=e-.2
   face(0xe9f9ff,[u-.16,7.44,a],[u+.16,7.44,a],[u+.16,7.44,b],[u-.16,7.44,b],2.2)
  }
 }
 for(const s of [span.start,span.end])if(s>=start&&s<end){
  // Retaining wings outside the shoulders, with stepped concrete caps.
  for(const d of [-.43,.43]){
   face(0x808a8a,[width+2,.0,s+d],[width+7.6,.0,s+d],[width+7.6,1.28,s+d],[width+2,7.6,s+d])
   face(0xb9bcb7,[width+2,7.45,s+d],[width+7.6,1.16,s+d],[width+7.6,1.5,s+d],[width+2,7.8,s+d])
  }
  box(0x97999c,width,-.5,s-.42,2.25,8.45,.84)
  box(0x969da2,0,7.48,s-.42,width,1.1,.84)
  box(0xc8cbcc,0,8.55,s-.57,width+2.3,.22,1.14)
  for(const d of [-.43,.43]){
   face(0x81888c,[width,5.9,s+d],[width,7.5,s+d],[width-2.1,7.5,s+d],[width,5.9,s+d])
   for(let k=0;k<6;k++){
    const x=width+.3,y=.36+k*.58
    face(0xe6e2d3,[x,y,s+d],[x+.71,y+.34,s+d],[x+.71,y+.58,s+d],[x,y+.24,s+d])
   }
  }
 }
}

export function shadeTunnelRoad(road,spec,rows){
 const spans=tunnelSpans(rows,spec.openings)
 if(!spans.length)return
 const geometry=road.geometry,mat=road.material,p=geometry.attributes.position
 const coverage=new Float32Array(p.count)
 for(let i=0;i<p.count;i++)coverage[i]=tunnelCover(spans,p.getY(i)-road.position.z-spec.leadIn)
 geometry.setAttribute('shelter',new T.BufferAttribute(coverage,1))
 // Sample cover by original station, so a bend or a seek never shifts
 // the road shadow relative to a portal or an interruption in the roof.
 const compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
 mat.customProgramCacheKey=()=>key+'-tunnel'
 mat.onBeforeCompile=(shader,renderer)=>{
  compile.call(mat,shader,renderer)
  const varying='varying float roof;\n'
  shader.vertexShader='attribute float shelter;\n'+varying+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nroof=shelter;')
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',
   '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.36,.43,.52)+vec3(.016,.017,.018),roof);')
 }
}

// For long routes retain full-precision positions. Use 16-bit colour
// storage on the static landscape, including highlights brighter than 1.
function packColors(block){
 for(const mesh of block.children){
  const g=mesh.geometry,c=g.getAttribute('color')
  if(!c)continue
  const rgb=new Uint16Array(c.array.length)
  for(let i=0;i<rgb.length;i++)rgb[i]=T.DataUtils.toHalfFloat(c.array[i])
  g.setAttribute('color',new T.Float16BufferAttribute(rgb,c.itemSize))
 }
}

export function addItinerary(block,random,spec,rows,avenue,longRoute=false){
 const {sections,leadIn,openings}=spec
 const ranges=stretches(rows),spans=tunnelSpans(rows,openings)
 const within=(road,s,r=0)=>ranges.some(q=>q.road===road&&s-r>=q.start&&s+r<=q.end)
 const rural=(s,r)=>within('country',s,r)
 const frontage={rural,setback:s=>!rural(s,7)&&!within('highway',s,7),
  underRoof:s=>spans.some(q=>s>=q.start-1&&s<=q.end+1),
  draw(batch,side,start,end,clear,shrub){
   const road=verge(batch,side,leadIn)
   for(const span of spans)tunnel(road,side>0&&span.wide?18.65:12.8,start,end,span)
   for(const q of ranges){
    const a=Math.max(start,q.start),b=Math.min(end,q.end)
    if(a>=b)continue
    if(q.road==='highway'){
     for(let s=a;s<b;s+=3){
      const l=Math.min(b-s,3)
      if(clear(side,s+l/2,l/2))barrier(road,s,l)
     }
     if(side>0){
      // Keep the entrance sign out of a shared crossing or flyover.
      let sign=Math.max(q.start,0)
      while(sign<b&&(!clear(-1,sign,2)||!clear(1,sign,2)))sign+=3
      if(sign>=a&&sign<b-1)gantry(block,road,sign,leadIn)
     }
    }
    if(q.road==='city'||q.road==='suburb'){
     for(let s=a;s<b;s+=2){
      const l=Math.min(b-s,2)
      if(clear(side,s+l/2,l/2))pavement(road,s,l)
     }
     for(let s=a+9;s<b;s+=31){
      if(!clear(side,s,1))continue
      road.box(0x8f9596,12.21,.1,s,.13,6.08,.13)
      road.box(0x50585b,11.91,6.17,s-.1,.74,.13,.33)
     }
    }
   }
   for(let s=start+10;s<end-6;s+=16){
    if(!within('suburb',s,7)||!clear(-1,s,7))continue
    const shift=clear(side,s,7)?0:4
    const index=Math.imul(s+leadIn+side,2654435761)>>>16
    home(shift?verge(batch,side,leadIn,shift):road,side,s,index)
    for(const t of [-4.7,-3.2,6])shrub(16.5+shift,s+t)
   }
  }}
 const horizon=addCountry(block,random,{...spec,frontage})
 if(rows.some(q=>q.road==='city'))addCity(block,random,.15,false,{sections,
  setback:(side,d,w)=>within('city',d-leadIn+w/2,w/2)?avenue.setback(side,d,w):Infinity})
 if(rows.some(q=>q.road==='city'||q.road==='suburb'))addTrees(block,random,.15,false,{sections,
  // Use alternate tree plots on long routes to bound mesh storage.
  clear:(side,d,r)=>(longRoute&&Math.floor((d%110)/16)%2===1)||avenue.clear(side,d,r)||
   !(within('city',d-leadIn,r)||within('suburb',d-leadIn,r))})
 if(longRoute)packColors(block)
 return horizon
}
