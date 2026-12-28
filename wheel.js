import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Model in mm and bake the conversion into the meshes. Local +Z points
// down the column and -Z faces the driver. The grip centreline is circular.
export function createWheel() {
  const group = new T.Group();
  group.name = 'Steering wheel';
  const rotor = new T.Group();
  rotor.name = 'Wheel rotor';
  group.add(rotor);
  const hazard={value:0};
  // Two soft sources approximate spill near the outer ends of the light
  // guides. Keep them on the rotor and share the LED's on/off uniform.
  const guides={value:[new T.Vector3(),new T.Vector3()]};
  group.lightGuides={hazard,guides};
  group.setSteer = (radians=0,hazardsOn=false) => {
    rotor.rotation.z = radians;
    hazard.value=hazardsOn?1:0;
    if(hazardsOn){
      for(const [i,point] of guides.value.entries()){
        const angle=(i?-.59:.59)-radians;
        point.set(.196*Math.sin(angle),.196*Math.cos(angle),-.011).applyMatrix4(group.matrixWorld);
      }
    }
  };
  const { PI, cos, sin, abs, pow } = Math;
  const mat = (name, color, roughness, metalness = 0) =>
    new T.MeshStandardMaterial({name,color,roughness,metalness});
  const leather = mat('Nappa',0x313437,.57);
  const shell = mat('Graphite polymer',0x303338,.45,.08);
  const satin = mat('Satin aluminium',0xd6dbdf,.3,.62);
  const smoked = mat('Smoked aluminium',0x747d84,.32,.56);
  const bezel = mat('Black bezel',0x15181a,.21,.19);
  const thread = mat('Upholstery thread',0x666865,.8);
  const ceramic = mat('Pearl inlay',0xe2e8e9,.43,.10);
  const batch = new Map();
  function add(material,geometry,x=0,y=0,z=0) {
    geometry.translate(x,y,z);
    if (!batch.has(material)) batch.set(material,[]);
    batch.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function bake(parent,prefix) {
    for(const [material,parts] of batch) {
      const g=mergeGeometries(parts);
      g.scale(.001,.001,.001);
      const mesh=new T.Mesh(g,material);
      mesh.name=prefix+' · '+material.name;
      mesh.castShadow=mesh.receiveShadow=true;
      parent.add(mesh);
    }
    batch.clear();
  }
  function box(material,x,y,z,w,h,d,r,angle=0) {
    add(material,new RoundedBoxGeometry(w,h,d,2,r).rotateZ(angle),x,y,z);
  }
  function drum(material,x,y,z,r1,r2,h,n=48) {
    add(material,new T.CylinderGeometry(r2,r1,h,n).rotateX(PI/2),x,y,z);
  }
  function stroke(material,a,b,r=0.55) {
    const path = new T.LineCurve3(new T.Vector3(...a),new T.Vector3(...b));
    add(material,new T.TubeGeometry(path,1,r,5));
  }
  // A common loft for the leather sections and horn pad profiles.
  function loft(material,steps,rows,pos,planar=false) {
    const xyz=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++) for(let i=0;i<=steps;i++) {
      const point=pos(i/steps,j/rows);
      xyz.push(...point);
      if(planar) uv.push(point[0]/288,point[1]/115);
      else uv.push(i/steps,j/rows);
      if (i && j) {
        const a=j*(steps+1)+i,b=a-steps-1;
        idx.push(b-1,b,a,b-1,a,a-1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Keep the two UV edges separate, but blend their normals so the
    // highlights wrap around the rim and horn without a specular seam.
    const n=g.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
    const join=(a,b)=>{
      v.fromBufferAttribute(n,a).add(w.fromBufferAttribute(n,b)).normalize();
      n.setXYZ(a,v.x,v.y,v.z);n.setXYZ(b,v.x,v.y,v.z);
    };
    if(planar)for(let j=0;j<=rows;j++)join(j*(steps+1),j*(steps+1)+steps);
    else for(let i=0;i<=steps;i++)join(i,rows*(steps+1)+i);
    add(material,g);
  }

  // Tiny staggered punch pattern, filtered by mipmaps at normal viewing range.
  const grip = mat('Perforated leather',0x333639,.55);
  function leatherGrain(material,perforated) {
    const pixels = new Uint8Array(256*256*4);
    let seed=721;
    for (let j=0;j<256;j++) for (let i=0;i<256;i++) {
      const x=((i+4*(j>>3))%8)-3.5, y=j%8-3.5;
      seed=(1664525*seed+1013904223)>>>0;
      const grain=26*(seed/4294967296-.5);
      const hole=perforated ? 196*Math.exp(-(x*x+y*y)*.48) : 0;
      const c=241+grain-hole;
      pixels.set([c,c,c,255],4*(j*256+i));
    }
    const texture = new T.DataTexture(pixels,256,256);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(2.5,1);
    texture.generateMipmaps=true;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    material.map=material.bumpMap=texture;
    material.bumpScale=.00065;
  }
  leatherGrain(grip,true);leatherGrain(leather,false);
  group.gripMaterial=grip;

  // Two flush light guides in the crown, separated by the ceramic centre
  // mark. Work in rotor-local mm so they stay fixed to the leather, with
  // no new collision surfaces or light showing through the driver's hands.
  leather.customProgramCacheKey=()=>'wheel-light-guides';
  leather.onBeforeCompile=shader=>{
    shader.uniforms.hazard=hazard;
    shader.vertexShader='varying vec3 rimPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n rimPoint=position*1000.;');
    shader.fragmentShader='varying vec3 rimPoint; uniform float hazard;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        // Unwrap both the rim arc and its elliptical cross section. The
        // diffuser rolls over the crown towards the driver's eye point.
        float arc=180.*atan(abs(rimPoint.x),max(.01,rimPoint.y));
        float wrap=18.*(atan(rimPoint.z,(length(rimPoint.xy)-180.)*1.04)+.24);
        vec2 corner=abs(vec2(arc-60.,wrap))-vec2(48.,11.);
        float edge=length(max(corner,0.))+min(max(corner.x,corner.y),0.)-4.;
        float aa=clamp(.5*fwidth(edge),.15,3.);
        float lens=step(115.,rimPoint.y)*(1.-smoothstep(-aa,aa,edge));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.017,.021),lens);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.26,lens);
      `).replace('#include <colorspace_fragment>',`
        #include <colorspace_fragment>
        float core=1.-smoothstep(1.,13.,abs(wrap));
        vec3 amber=mix(vec3(1.,.39,.015),vec3(1.,.91,.54),core);
        float spill=step(115.,rimPoint.y)*(1.-smoothstep(-2.,7.,edge));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(1.,.41,.03),.36*spill*hazard);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,amber,lens*hazard);
      `);
  };

  function ring(a,b,offset=0) {
    // Subtle palm swell above the two side spokes.
    const swell = 2.4*Math.exp(-(((sin(a)-.36)/.14)**2));
    const radial = 180+(17.7+swell+offset)*cos(b);
    return [radial*cos(a),radial*sin(a),(18.4+swell*.56+offset)*sin(b)];
  }
  const section = (m,start,end,extra=0,steps=48) =>
    loft(m,steps,32,(u,v)=>ring(start+(end-start)*u,2*PI*v,extra));
  for (let i=0;i<4;i++) {
    const a=(i-.5)*PI/2;
    section(i%2 ? leather:grip,a,a+PI/2);
    section(bezel,a-.006,a+.006,.32,2);
  }
  // Keep the witness mark legible in whole-driver view, inside the 16 mm
  // gap between the two light guides. It rotates with the physical rim.
  section(smoked,PI/2-.036,PI/2+.036,.26,6);
  section(ceramic,PI/2-.029,PI/2+.029,.53,6);
  // The seam follows the changing grip diameter. Separate short diagonal
  // stitches sit flush with the leather instead of bridging the palm swell.
  const lip=new T.CatmullRomCurve3(Array.from({length:150},(_,i)=>
    new T.Vector3(...ring(i*2*PI/150,PI,0))),true);
  add(bezel,new T.TubeGeometry(lip,180,.4,5,true));
  for(let k=0;k<198;k++) {
    const a=k*2*PI/198;
    stroke(thread,ring(a,PI-.115,-.08),ring(a+.014,PI+.115,-.08),.39);
    stroke(thread,ring(a+.016,PI+.115,-.08),ring(a+.030,PI-.115,-.08),.39);
  }

  // Continuous three-spoke structure, tapering down to the rim. Cubic
  // segments keep both the rear shell and aluminium reveal rounded.
  function mould(material,s,outline,z,depth,bevel,bow=0) {
    const p = new T.Shape();
    for (const [i,point] of outline.entries()) {
      const xy=point.map((x,j)=>j%2 ? x:s*x);
      if(!i) p.moveTo(...xy);
      else if(xy.length===2) p.lineTo(...xy);
      else p.bezierCurveTo(...xy);
    }
    p.closePath();
    const shape = new T.ExtrudeGeometry(p,{depth,curveSegments:10,
      bevelThickness:bevel,bevelSize:bevel,bevelSegments:4});
    if(bow) {
      const pos = shape.attributes.position;
      const vertical = outline[0][0]<0;
      for(let i=0;i<pos.count;i++) {
        const distance=vertical ? -pos.getY(i) : s*pos.getX(i);
        pos.setZ(i,pos.getZ(i)+bow*(1-distance/180));
      }
    }
    add(material,toCreasedNormals(shape,.80),0,0,z);
  }
  for(const s of [-1,1]) {
    mould(shell,s,[[29,12],[85,14,134,8,171,-20],[163,-56],
      [118,-32,89,-56,38,-43]],-3,16,6,16);
    mould(satin,s,[[48,-25],[110,-23,135,-14,158,-24],[157,-42],
      [116,-28,103,-45,48,-43]],-7,7,2.4,13);
    const switchPlate=[[46,11],[88,9,121,6,138,-4],[145,-8,149,-14,149,-20],
      [150,-26,144,-29,136,-29],[51,-37]];
    mould(satin,s,switchPlate,-7,7,4.1,11);
    mould(bezel,s,switchPlate,-10,7,2.1,11);
    // Raised rocker, scalloped rotary roller and directional keys.
    for(const k of [-1,1]) {
      const x=s*85,y=-11+k*9;
      box(shell,x,y,-6.2,20,16,6,2.8,-s*.065);
      stroke(ceramic,[x-3.4,y,-9.4],[x+3.4,y,-9.4]);
      if(k>0) stroke(ceramic,[x,y-3.4,-9.4],[x,y+3.4,-9.4]);
      const bx=s*127,by=-15.5+k*6.6;
      box(shell,bx,by,-8.4,17,11.8,5,2,-s*.065);
      for(const j of [-1,1]) stroke(ceramic,[bx+3*j,by-k,-11.1],[bx-.35*j,by+k*1.4,-11.1]);
    }
    drum(smoked,s*107,-11,-6.4,10.9,11.8,4,32);
    drum(bezel,s*107,-11,-8.75,9,9,2.8,32);
    box(satin,s*107,-11,-10.8,12.8,7,5,2);
    for(let j=-3;j<=3;j++) box(smoked,s*107+j*1.42,-11,-13.26,.54,4.7,.55,.25);
    // Back shroud recess, access screw and paddles.
    drum(bezel,s*92,-17,27.6,5,4,3.2,20);
    drum(smoked,s*92,-17,28.8,2.4,2.4,1.2,6);
    box(shell,s*93,3,32,64,16,11,4,s*.26);
    const paddle=[[108,-15],[113,20,106,44,103,52],[104,55],
      [118,56,124,55,126,53],[137,25,131,-2,127,-15]];
    mould(smoked,s,paddle,39,5,2.7);
    mould(satin,s,paddle,37,3,1.6);
    stroke(bezel,[s*113,43,35.3],[s*121,43,35.3],.7);
    if(s<0) stroke(bezel,[s*117,39,35.3],[s*117,47,35.3],.7);
    for(let j=0;j<5;j++)stroke(shell,[s*115,14+j*3,46.75],[s*125,14+j*3,46.75],.55);
  }
  mould(shell,1,[[-44,-39],[-22,-92,-13,-132,-27,-169],[27,-169],
    [13,-132,22,-92,44,-39]],-5,18,5,18);
  mould(satin,1,[[-49,-36],[-28,-89,-12,-127,-21,-162],[21,-162],
    [12,-127,28,-89,49,-36]],-8,8,2.3,14);
  mould(bezel,1,[[-31,-44],[-18,-78,-11,-107,-9,-137],[-8,-142,8,-142,9,-137],
    [11,-107,18,-78,31,-44]],-11,8,2.4,13);
  mould(smoked,1,[[-17,-46],[-8,-77,-5,-101,-3,-118],[3,-118],
    [5,-101,8,-77,17,-46]],-12,4,1.9,13);

  // Flattened oval cushion, with a rolled perimeter and subtle horn emboss.
  function cushionPoint(r,a,z) {
    const f = n => Math.sign(n)*pow(abs(n),.81);
    return [69*r*f(cos(a))*(1+.093*sin(a)),58*r*f(sin(a)),z];
  }
  function pad(material,rows) {
    loft(material,72,rows.length-1,(u,v)=>{
      const [r,z] = rows[Math.round(v*(rows.length-1))], a=u*2*PI;
      return cushionPoint(r,a,z);
    },true);
  }
  pad(shell,[[0,6],[.91,6],[1.02,10],[1.045,18],[1,31],[.93,37],[.68,49],[.5,51],[0,51]]);
  pad(smoked,[[.90,1.7],[.985,2],[1.027,5],[1.033,10],[1.01,13]]);
  pad(bezel,[[.9,-.7],[.97,-.3],[.995,3],[.98,5]]);
  pad(leather,[[0,-11],[.33,-10.6],[.70,-8.6],[.83,-7],[.87,-6.1],[.92,-4.2],[.95,-1.9],[.966,1],[.956,4]]);
  const seam=new T.CatmullRomCurve3(Array.from({length:72},(_,i)=>
    new T.Vector3(...cushionPoint(.844,2*PI*i/72,-6.77))),true);
  add(bezel,new T.TubeGeometry(seam,120,.52,5,true));
  const stitchCount=76;
  for(let i=0;i<stitchCount;i++){
    const end=n=>seam.getPointAt((i+n)/stitchCount).setZ(-7.18).toArray();
    stroke(thread,end(.1),end(.77),.35);
  }
  // Glazed neutral horn boss, polished edge and a fine reveal around the
  // cushion. Surface of revolution from the centre out, facing the driver.
  function boss(material,profile) {
    loft(material,72,profile.length-1,(u,v)=>{
      const [r,z]=profile[Math.round(v*(profile.length-1))];
      return [r*cos(2*PI*u),r*sin(2*PI*u)+4,z];
    },true);
  }
  boss(bezel,[[0,-11.5],[28,-11.5],[29,-10.5],[30,-8]]);
  boss(satin,[[22,-11],[23.5,-12.7],[24.5,-13.5],[25.3,-13.4],[26.5,-12],[27.5,-10]]);
  boss(bezel,[[0,-14.3],[14,-13.9],[21,-13],[23,-12.8],[24,-11]]);
  add(smoked,new T.TorusGeometry(20,.5,7,64),0,4,-13);
  // A slightly domed, brushed-metal centre picks up a moving reflection.
  boss(smoked,[[0,-17],[6,-16.9],[12,-16.4],[17,-15.5],[18,-15],[18.5,-13]]);
  const horn=[[-6,-35],[-3,-35],[2,-32],[2,-40],[-3,-37],[-6,-37],[-6,-35]];
  for(let i=1;i<horn.length;i++) stroke(smoked,[...horn[i-1],-9.35],[...horn[i],-9.35],.48);
  for(const sign of [-1,0,1]) stroke(smoked,[4,-36+sign*1.7,-9.2],[6.5,-36+sign*3,-9.2],.48);

  // End the rotating assembly here. The column and stalks share materials
  // with the spokes but stay fixed to the housing when the wheel turns.
  bake(rotor,'Wheel');
  // Column and concentric bellows are also visible from outside the glass.
  for(const [m,z,h,r1,r2] of [
    [bezel,52,13,45,43],[smoked,59,4,44,44],[shell,74,28,43,47],
    [bezel,96,20,47,48],[shell,132,55,54,58],[smoked,158,3,58,58],
    [shell,189,62,57,63],[bezel,222,5,63,60],[shell,225,4,57,55],
    [smoked,228,3,32,30],[bezel,230,4,29,27],[shell,232,3,23,21]
  ]) drum(m,0,0,z,r1,r2,h);
  for(let i=0;i<4;i++) drum(shell,0,0,89+4.5*i,48,50,3.4);
  for(const s of [-1,1]) {
    stroke(shell,[s*38,0,118],[s*122,20,101],8);
    box(bezel,s*132,23,99,49,23,27,10,s*.19);
    box(shell,s*136,24,99,27,24,28,7,s*.19);
    box(smoked,s*128,22.5,99,14,24.5,28.5,6,s*.19);
    box(shell,s*131,23,99,17,25,29,7,s*.19);
  }
  bake(group,'Column');
  return group;
}
