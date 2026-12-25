// Retain the avatar's weights, expressions and UVs. Smooth the silhouette in
// bind space, sharing positions across UV islands while keeping each UV split.
import * as T from 'three';
const {sin,cos,abs,exp,sqrt,hypot,round}=Math;
const smooth=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
const bump=(x,w)=>exp(-(x*x)/(w*w));
const V=(...args)=>new T.Vector3(...args);
function topology(g){
  const p=g.attributes.position, id=[],unique=new Map(),edges=new Map(),adj=new Map(),boundary=new Set();
  for(let i=0;i<p.count;i++){
    const key=[round(p.getX(i)*1e5),round(p.getY(i)*1e5),round(p.getZ(i)*1e5)].join();
    if(!unique.has(key)){unique.set(key,i);adj.set(i,new Set())}
    id.push(unique.get(key));
  }
  const edge=(a,b)=>a<b?a*p.count+b:b*p.count+a;
  const idx=g.index.array;
  for(let j=0;j<idx.length;j+=3)for(let k=0;k<3;k++){
    const x=idx[j+k],y=idx[j+(k+1)%3],a=id[x],b=id[y],c=id[idx[j+(k+2)%3]],key=edge(a,b);
    if(!edges.has(key))edges.set(key,{x,y,opp:[]});
    edges.get(key).opp.push(c);adj.get(a).add(b);adj.get(b).add(a);
  }
  const border=[];
  for(const {x,y,opp} of edges.values())if(opp.length===1){boundary.add(id[x]);boundary.add(id[y]);border.push([x,y])}
  return {id,edge,idx,edges,adj,border,boundary};
}
function subdivide(g,amount){
  const {id,edge,idx,edges,adj,boundary}=topology(g);
  const attr=g.attributes,p=attr.position;
  const fac=typeof amount==='function'?i=>amount(p.getX(i),p.getY(i),p.getZ(i)):()=>amount;
  const points=[],cuts=new Map(),tri=[];
  for(let n=0;n<p.count;n++){
    const i=id[n],neighbours=adj.get(i),m=neighbours.size;
    // Keep boundaries between separate garment and skin meshes coincident.
    const w=boundary.has(i)||!m ? 0 : fac(i)*(m===3?9/16:3/8);
    points.push({blend:w?[i,1-w,...[...neighbours].flatMap(j=>[j,w/m])]:[i,1],uv:[n,1]});
  }
  function half(i,j){
    const key=edge(i,j);
    if(cuts.has(key))return cuts.get(key);
    const a=id[i],b=id[j],opp=edges.get(edge(a,b)).opp;
    const w=opp.length===2?(fac(a)+fac(b))/16:0;
    const index=points.push({blend:w?[a,.5-w,b,.5-w,opp[0],w,opp[1],w]:[a,.5,b,.5],uv:[i,.5,j,.5]})-1;
    cuts.set(key,index);return index;
  }
  for(let k=0;k<idx.length;k+=3){
    const x=idx[k],y=idx[k+1],z=idx[k+2],a=half(x,y),b=half(y,z),c=half(z,x);
    tri.push(x,a,c,y,b,a,z,c,b,a,b,c);
  }
  function interpolate(attribute,uv=false){
    const s=attribute.itemSize,arr=new Float32Array(points.length*s),src=attribute.array;
    for(let i=0;i<points.length;i++){
      const mix=uv?points[i].uv:points[i].blend;
      for(let j=0;j<mix.length;j+=2)for(let d=0;d<s;d++)arr[i*s+d]+=mix[j+1]*src[mix[j]*s+d];
    }
    const att=new T.BufferAttribute(arr,s);att.name=attribute.name;return att;
  }
  const dst=new T.BufferGeometry();dst.setIndex(tri);dst.setAttribute('position',interpolate(p));
  dst.setAttribute('uv',interpolate(attr.uv,true));
  const bone=new Uint16Array(points.length*4),weight=new Float32Array(points.length*4);
  for(const [i,{blend}] of points.entries()){
    const influences=new Map();
    for(let j=0;j<blend.length;j+=2)for(let k=0;k<4;k++){
      const key=attr.skinIndex.getComponent(blend[j],k),v=attr.skinWeight.getComponent(blend[j],k);
      if(v>0)influences.set(key,(influences.get(key)||0)+blend[j+1]*v);
    }
    const sorted=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=sorted.reduce((s,a)=>s+a[1],0);
    sorted.forEach(([b,w],j)=>{bone[i*4+j]=b;weight[i*4+j]=w/total});
  }
  dst.setAttribute('skinIndex',new T.BufferAttribute(bone,4));
  dst.setAttribute('skinWeight',new T.BufferAttribute(weight,4));
  dst.morphTargetsRelative=g.morphTargetsRelative;
  for(const [name,targets] of Object.entries(g.morphAttributes))dst.morphAttributes[name]=targets.map(a=>interpolate(a));
  dst.setAttribute('normal',interpolate(attr.normal));dst.normalizeNormals();
  return dst;
}
export function normals(g,blend=1){
  const {id}=topology(g),src=g.attributes.normal.clone();
  g.computeVertexNormals();
  const n=g.attributes.normal,totals=new Map(),tmp=V();
  for(let i=0;i<n.count;i++){
    if(!totals.has(id[i]))totals.set(id[i],V());
    totals.get(id[i]).add(tmp.fromBufferAttribute(n,i));
  }
  for(let i=0;i<n.count;i++){
    const sum=totals.get(id[i]);
    tmp.fromBufferAttribute(src,i).lerp(sum.normalize(),blend).normalize();n.setXYZ(i,tmp.x,tmp.y,tmp.z);
  }
}
// Sew a return on each open edge of the shirt. The extra rings close the gap
// between the cotton and the skin at the upper arms and the collar.
function hem(g){
  const {border}=topology(g),index=[...g.index.array],columns={},ids=new Map();
  for(const [name,a] of Object.entries(g.attributes))columns[name]=[...a.array];
  const newPoint=(i,d,shade)=>{
    const j=columns.position.length/3;
    for(const [name,a] of Object.entries(g.attributes)){
      for(let c=0;c<a.itemSize;c++){
        let v=a.getComponent(i,c);
        if(name==='position')v-=g.attributes.normal.getComponent(i,c)*d;
        if(name==='color')v*=shade;
        columns[name].push(v);
      }
    }
    return j;
  };
  for(const pair of border)for(const i of pair)if(!ids.has(i)){
    const depth=g.attributes.position.getY(i)<1.02?.016:.012;
    ids.set(i,[i,newPoint(i,.0015,.89),newPoint(i,depth,.39)]);
  }
  for(const [a,b] of border){
    const x=ids.get(a),y=ids.get(b);
    for(let k=1;k<=2;k++)index.push(x[k-1],x[k],y[k-1],y[k-1],x[k],y[k]);
  }
  for(const [name,a] of Object.entries(g.attributes))g.setAttribute(name,new T.BufferAttribute(new a.array.constructor(columns[name]),a.itemSize));
  g.setIndex(index);
}
function garment(g,tee){
  const {position:p,normal:n}=g.attributes,color=new Float32Array(p.count*3);
  const edge=tee?topology(g).border:[],neck=[],sleeve=[],a=V(),delta=V();
  for(const [i,j] of edge){
    if(p.getY(i)<1.15)continue;
    const v=V().fromBufferAttribute(p,i),d=V().fromBufferAttribute(p,j).sub(v);
    (p.getY(i)>1.4?neck:sleeve).push({v,d,f:1/Math.max(1e-10,d.lengthSq())});
  }
  function distance(list){
    let best=Infinity;
    for(const {v,d,f} of list){
      delta.copy(a).sub(v);const t=Math.min(1,Math.max(0,delta.dot(d)*f));
      best=Math.min(best,delta.addScaledVector(d,-t).lengthSq());
    }
    return sqrt(best);
  }
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i);
    const {x,y,z}=a,l=abs(x);
    let depth=0,shade=1;
    if(tee){
      const collar=distance(neck),cuff=distance(sleeve),base=y-.9682;
      const sleeveMask=smooth(l,.165,.244);
      // Local compression at the waist and tension between chest and armpit.
      // Each fold has a crest, a shaded trough and two tapered ends.
      function fold(d,width,amplitude,taper){
        const f=amplitude*taper*(.59-.16*sleeveMask);
        depth+=f*(bump(d,width)-.32*bump(d+1.45*width,width*.91));
        shade-=f*13*bump(d+1.25*width,width);
      }
      const front=smooth(z,-.055,.065),side=smooth(l,.045,.15);
      const reach=(1-sleeveMask)*front;
      const arc=sin(13*x+4*z);
      fold(y-1.018-.017*arc-.1*l,.012,.009,reach*(.4+.6*side));
      fold(y-1.066+.018*arc+.025*cos(x*10),.010,.006,reach*bump(x-.04,.13));
      fold(y-1.084-.033*arc+.026*cos(x*14),.015,.0085,reach*bump(x+.109,.125));
      fold(y-1.104-.043*arc+.023*cos(x*19),.013,.005,reach*bump(x-.083,.08));
      fold(y-1.177+.3*x-.06*sin(x*10),.014,.005,reach*bump(x+.124,.105));
      fold(y-1.171-.85*l+.105,.021,.008,reach*side);
      fold(y-1.206-.85*l+.105,.009,.004,reach*side);
      fold(y-1.27-.45*l+.05,.024,.004,reach*(.25+.75*side));
      fold(y-1.353-.63*l+.05,.014,.004,reach*(.2+.8*side));
      fold(y-1.452-.1*x-.05*cos(12*x),.015,.003,reach*smooth(collar,.012,.055));
      // Let the fabric hang smoothly between the armhole and the cuff.
      // Only the inside of the bent sleeve gathers appreciably.
      fold(cuff-.045+.36*z,.013,.005,sleeveMask*bump(z+.022,.063));
      fold(cuff-.071-.51*z,.018,.005,sleeveMask);
      const armhole=front*bump(y-1.338,.087)*bump(l-.145,.07);
      fold(y-1.372+.35*l+.019*sin(x*9),.011,.006,armhole);
      fold(y-1.414+.52*l+.014*sin(x*9),.006,.0035,armhole);
      fold(cuff-.055-.54*z+.012*cos(16*x),.011,.0034,sleeveMask*bump(z+.058,.04));
      const trim=Math.min(collar,cuff,base),width=collar<cuff&&collar<base?.019:.016;
      const band=1-smooth(trim,width-.003,width+.002);
      depth+=.0062+.0019*band-.0014*bump(trim-width,.0025)+.0008*bump(trim-.004,.002);
      shade*=(1-.16*band-.18*bump(trim-width,.002)-.095*bump(trim-.004,.0016));
      shade*=1-.095*bump(cuff-.006,.0016)-.14*bump(cuff-.017,.0023);
      shade*=1-.32*bump(collar,.024)-.21*bump(base,.037);
      // Soft occlusion under each sleeve and in the underarms.
      shade*=1-.35*bump(l-.185,.055)*bump(y-1.33,.07);
      shade*=.74+.26*smooth(z,-.145,.012);
    }else{
      const kneefold=bump(y-.494,.115),ankle=bump(y-.166,.065);
      const wave=sin(113*y+17*x+36*z)+.41*cos(154*y-21*z+23*x);
      depth+=(.0017*kneefold+.0021*ankle)*wave*smooth(y,.103,.139);
      depth+=.0016*smooth(y,.102,.185);
      shade*=1-(.052*kneefold+.078*ankle)*Math.max(0,-wave);
      shade*=1-.36*bump(x,.056)*smooth(y,.48,.91)-.32*smooth(y,.89,1);
    }
    a.addScaledVector(delta.fromBufferAttribute(n,i),depth);
    p.setXYZ(i,a.x,a.y,a.z);color.fill(Math.max(.21,shade),i*3,i*3+3);
  }
  g.setAttribute('color',new T.BufferAttribute(color,3));
  if(tee)hem(g);
  normals(g,.86);
}
// Make the upper and lower lid rims meet along a common arc during a
// blink. The tear ducts, eyeballs and the open-eye pose stay in place.
function fitBlink(mesh,g){
  const {position:p,uv}=g.attributes;
  for(const side of ['Left','Right']){
    const shape=g.morphAttributes.position[mesh.morphTargetDictionary['eyeBlink'+side]];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)*(side==='Left'?1:-1),y=p.getY(i),dy=shape.getY(i);
      if(x<.019||x>.048||uv.getY(i)>.4||p.getZ(i)<.1)continue;
      const arc=1.6806+20.5*(x-.0338)**2;
      const span=smooth(x,.019,.024)*(1-smooth(x,.044,.048));
      if(dy<0){
        const fall=smooth(-dy,.0004,.0036);
        const edge=1-smooth(y+dy-arc,.0009,.003);
        shape.setY(i,dy+span*fall*edge*(arc-.00053-y-dy));
      }else if(y>1.673&&y<1.685){
        const lift=(arc-y)*span*bump(y-arc,.0027);
        shape.setY(i,lift);
      }
    }
  }
}
function woven(m){
  // A fine, low-contrast knit with distance falloff, locked to the cloth.
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 clothPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n clothPoint=position;');
    shader.fragmentShader='varying vec3 clothPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 texel=clothPoint*1130.;
      float grain=fract(sin(dot(floor(texel),vec3(22.32,16.03,46.77)))*2173.791);
      float thread=sin(texel.y*4.)*cos(4.*(texel.x+texel.z));
      float fade=1.-smoothstep(1.,6.,length(fwidth(texel)));
      diffuseColor.rgb*=1.+fade*((grain-.5)*.16+.038*thread);
    `);
  };
}
export function styleAvatar(model){
  model.traverse(o=>{
    if(!o.isMesh||!o.visible)return;
    const m=o.material;
    m.metalness=0;m.envMapIntensity=.42;
    if(m.map)m.map.anisotropy=8;
    let g=o.geometry;
    if(m.normalScale)m.normalScale.setScalar(.54);
    if(o.name==='Top_tee'||o.name==='Trousers'){
      const tee=o.name==='Top_tee';
      g=subdivide(g,tee?.7:.59);g=subdivide(g,.84);
      if(tee)g=subdivide(g,.75);
      garment(g,tee);
      m.color.set(tee?'#99462e':'#39475b');m.roughness=.97;
      m.normalScale?.setScalar(tee?.74:.68);
      m.roughnessMap=null;m.vertexColors=true;woven(m);
    }
    if(o.name==='Hair'){
      m.transparent=false;m.alphaTest=.38;m.alphaToCoverage=false;m.side=T.DoubleSide;m.depthWrite=true;
      m.roughness=1;m.envMapIntensity=.10;m.color.set('#e9ded5');
      const {position:p,normal:n}=g.attributes;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        // Set the crown cards closer to the scalp, keeping the wisps at the front.
        const drop=.0045*smooth(y,1.755,1.818);
        p.setXYZ(i,x*.983,y-drop,z*.987);
        const a=V(x,y-1.699,z).normalize();
        const b=V().fromBufferAttribute(n,i);if(a.dot(b)<0)a.negate();b.lerp(a,.75).normalize();n.setXYZ(i,b.x,b.y,b.z);
      }
    }
    if(o.name==='Body'){
      // Keep the eye aperture and mouth stable through all 52 facial shapes.
      g=subdivide(g,(x,y,z)=>abs(x)>.069&&abs(y-1.653)<.044&&abs(z)<.035?.94:
        z>.078&&y>1.56&&y<1.712?.14:.54);
      fitBlink(o,g);
      const points=g.attributes.position;
      for(let i=0;i<points.count;i++){
        const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
        const rim=smooth(abs(x),.079,.099)*bump(y-1.67,.033)*bump(z+.008,.034);
        points.setX(i,x-Math.sign(x)*rim*.0045);
      }
      normals(g,.69);m.roughness=.72;m.color.set('#fffdfa');m.normalScale?.setScalar(.14);
      m.envMapIntensity=.39;
      // Add a restrained beard shadow in the bind pose, leaving the lips,
      // teeth and eyes untouched. These colors follow expression morphs.
      const {position:p,uv,normal}=g.attributes,color=new Float32Array(3*p.count);
      for(let i=0;i<p.count;i++){
        const x=abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
        // Soften abrupt facets on the thin cartilage while preserving
        // the relief of the ear and the crease against the scalp.
        const ear=smooth(x,.069,.079)*(1-smooth(abs(y-1.653),.026,.043))*(1-smooth(abs(z),.018,.033));
        if(ear>0){
          const n=V().fromBufferAttribute(normal,i),side=Math.sign(p.getX(i));
          n.lerp(V(side,(y-1.65)*4,z*5),.64*ear).normalize();
          normal.setXYZ(i,n.x,n.y,n.z);
        }
        const beardLine=1.589+.061*smooth(x,.022,.076);
        const jaw=smooth(y,1.519,1.56)*smooth(z,.01,.054)*(1-smooth(y,beardLine-.007,beardLine+.011));
        const upper=bump(y-1.629,.0053)*bump(x,.024)*smooth(z,.122,.131);
        const shade=uv.getY(i)>.69?0:Math.max(.045*jaw,.044*upper);
        color.set([1-shade,1-.87*shade,1-.72*shade],3*i);
      }
      g.setAttribute('color',new T.BufferAttribute(color,3));m.vertexColors=true;
    }
    if(o.name==='Skin_tee'){
      // The left and right arm islands share the same layout. Mirror the
      // undecorated arm island onto the opposite sleeve for a neutral outfit.
      const {position:p,uv}=g.attributes;
      for(let i=0;i<p.count;i++)if(p.getX(i)<0)uv.setX(i,1.0013-uv.getX(i));
      g=subdivide(g,.55);g=subdivide(g,.64);normals(g,.62);
      m.color.set('#e6d0c5');m.roughness=.65;m.normalScale?.setScalar(.21);
      const color=new Float32Array(3*g.attributes.position.count);
      for(let i=0;i<g.attributes.position.count;i++){
        const a=g.attributes.position,x=abs(a.getX(i)),y=a.getY(i);
        const v=1-.48*bump((x-.286)*.72-(y-1.318)*.69,.017);
        // Blood vessels are more visible over the elbow and knuckles.
        const warmth=.058*bump(x-.393,.054)+.032*bump(x-.652,.072);
        color.set([v,v*(1.005-warmth),v*(1.08-.86*warmth)],3*i);
      }
      g.setAttribute('color',new T.BufferAttribute(color,3));m.vertexColors=true;
    }
    if(o.name==='Shoes'){
      g=subdivide(g,(x,y)=>smooth(y,.005,.036)*.39);m.roughness=.74;m.envMapIntensity=.84;
      // The original leather texture is nearly black, lift it in linear space.
      m.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec2 shoeProfile;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n shoeProfile=position.yz;');
        shader.fragmentShader='varying vec2 shoeProfile;\n'+shader.fragmentShader.replace('#include <color_fragment>', ` 
          #include <color_fragment>
          float welt=.017+.012*(1.-smoothstep(-.035,.028,shoeProfile.y));
          float upper=smoothstep(welt-.001,welt+.001,shoeProfile.x);
          float seam=1.-smoothstep(.0002,.0013,abs(shoeProfile.x-welt+.003));
          vec3 base=pow(diffuseColor.rgb,vec3(.76))*1.42;
          vec3 leather=vec3(.017,.009,.005)+base*vec3(1.53,1.11,.86);
          vec3 outsole=vec3(.012,.011,.010)+base*.55;
          diffuseColor.rgb=mix(outsole,leather,upper)+seam*vec3(.036,.025,.017);
        `);
      };
    }
    o.geometry=g;
  });
}
