import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Model in mm and bake the conversion into the meshes. Local +Z points
// down the column and -Z faces the driver. The grip centreline is circular.
export function createWheel() {
  const group = new T.Group();
  group.name = 'Steering wheel';
  const rotor = new T.Group();
  rotor.name = 'Wheel rotor';
  group.add(rotor);
  group.setSteer = (radians=0) => { rotor.rotation.z = radians; };
  const { PI, cos, sin, abs, pow } = Math;
  const mat = (name, color, roughness, metalness = 0) =>
    new T.MeshStandardMaterial({name,color,roughness,metalness});
  const leather = mat('Nappa',0x292e34,.64);
  const shell = mat('Graphite polymer',0x353b42,.48,.1);
  const satin = mat('Satin aluminium',0xbec7ce,.32,.57);
  const smoked = mat('Smoked aluminium',0x68717b,.36,.50);
  const bezel = mat('Black bezel',0x14191e,.27,.16);
  const thread = mat('Upholstery thread',0x82878b,.79);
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
  function loft(material,steps,rows,pos,flip=false) {
    const xyz=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++) for(let i=0;i<=steps;i++) {
      xyz.push(...pos(i/steps,j/rows));
      uv.push(i/steps,j/rows);
      if (i && j) {
        const a=j*(steps+1)+i,b=a-steps-1;
        if (flip) idx.push(b-1,a,b,b-1,a-1,a);
        else idx.push(b-1,b,a,b-1,a,a-1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(material,g);
  }

  // Tiny staggered punch pattern, filtered by mipmaps at normal viewing range.
  const grip = mat('Perforated leather',0x2b3035,.59);
  const pixels = new Uint8Array(256*256*4);
  for (let j=0;j<256;j++) for (let i=0;i<256;i++) {
    const x=((i+4*(j>>3))%8)-3.5, y=j%8-3.5;
    const noise = 5*sin((i*38+j*79)*i+j*1.9);
    const c=242+noise-185*Math.exp(-(x*x+y*y)*.58);
    pixels.set([c,c,c,255],4*(j*256+i));
  }
  const texture = new T.DataTexture(pixels,256,256);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.repeat.set(2.5,1);
  texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  grip.map = texture;

  function ring(a,b,offset=0) {
    // Subtle palm swell above the two side spokes.
    const swell = 2.4*Math.exp(-(((sin(a)-.36)/.14)**2));
    const radial = 180+(17.7+swell+offset)*cos(b);
    return [radial*cos(a),radial*sin(a),(18.4+swell*.56+offset)*sin(b)];
  }
  const section = (m,start,end,extra=0,steps=48) =>
    loft(m,steps,24,(u,v)=>ring(start+(end-start)*u,2*PI*v,extra));
  for (let i=0;i<4;i++) {
    const a=(i-.5)*PI/2;
    section(i%2 ? leather:grip,a,a+PI/2);
    section(bezel,a-.006,a+.006,.32,2);
  }
  section(ceramic,PI/2-.024,PI/2+.024,.45,4);
  // Inside seam and two interleaved laces.
  const seam = new T.TorusGeometry(162.36,.57,5,160);
  add(bezel,seam);
  for(let k=0;k<174;k++) {
    const a=k*2*PI/174;
    stroke(thread,ring(a,PI-.15,.28),ring(a+.018,PI+.15,.28),.49);
    stroke(thread,ring(a+.018,PI+.15,.28),ring(a+.033,PI-.15,.28),.49);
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
    const shape = new T.ExtrudeGeometry(p,{depth,curveSegments:6,
      bevelThickness:bevel,bevelSize:bevel,bevelSegments:3});
    if(bow) {
      const pos = shape.attributes.position;
      const vertical = outline[0][0]<0;
      for(let i=0;i<pos.count;i++) {
        const distance=vertical ? -pos.getY(i) : s*pos.getX(i);
        pos.setZ(i,pos.getZ(i)+bow*(1-distance/180));
      }
      shape.computeVertexNormals();
    }
    add(material,shape,0,0,z);
  }
  for(const s of [-1,1]) {
    mould(shell,s,[[29,12],[85,14,134,8,171,-20],[163,-56],
      [118,-32,89,-56,38,-43]],-3,16,6,16);
    mould(satin,s,[[48,-25],[110,-23,135,-14,158,-24],[157,-42],
      [116,-28,103,-45,48,-43]],-7,7,2.4,13);
    mould(bezel,s,[[46,11],[88,9,121,6,142,-7],[149,-20],
      [150,-26,144,-29,136,-29],[51,-37]],-8,10,3,11);
    // Raised rocker, scalloped rotary roller and directional keys.
    for(const k of [-1,1]) {
      const x=s*85,y=-11+k*9;
      box(shell,x,y,-5.6,20,16,6,2.8,-s*.065);
      stroke(ceramic,[x-3.4,y,-8.8],[x+3.4,y,-8.8]);
      if(k>0) stroke(ceramic,[x,y-3.4,-8.85],[x,y+3.4,-8.85]);
      const bx=s*127,by=-13+k*7;
      box(shell,bx,by,-7.7,17,12,5,2,-s*.065);
      for(const j of [-1,1]) stroke(ceramic,[bx+3*j,by-k,-10.45],[bx,by+k*1.4,-10.45]);
    }
    drum(smoked,s*107,-11,-6.4,10.9,11.8,4,32);
    drum(bezel,s*107,-11,-8.75,9,9,2.8,32);
    box(satin,s*107,-11,-10.8,12.8,7,5,2);
    for(let j=-2;j<3;j++) box(smoked,s*107+j*2,-11,-13.26,.68,4.7,.55,.25);
    // Back shroud recess, access screw and paddles.
    drum(bezel,s*92,-17,27.6,5,4,3.2,20);
    drum(smoked,s*92,-17,28.8,2.4,2.4,1.2,6);
    box(shell,s*93,3,32,64,16,11,4,s*.26);
    box(smoked,s*124,14,42,22,76,9,4.5,-s*.14);
    box(satin,s*124,17,39,19,70,6,3,-s*.14);
    stroke(ceramic,[s*118,39,35.8],[s*126,39,35.8],.7);
    if(s<0) stroke(ceramic,[s*122,35,35.8],[s*122,43,35.8],.7);
  }
  mould(shell,1,[[-44,-39],[-22,-92,-13,-132,-27,-169],[27,-169],
    [13,-132,22,-92,44,-39]],-5,18,5,18);
  mould(satin,1,[[-49,-36],[-28,-89,-12,-127,-21,-162],[21,-162],
    [12,-127,28,-89,49,-36]],-8,8,2.3,14);
  mould(bezel,1,[[-26,-44],[-18,-63,-5,-97,-5,-124],[5,-124],
    [5,-97,18,-63,26,-44]],-9,8,1.8,13);

  // Flattened oval cushion, with a rolled perimeter and subtle horn emboss.
  function pad(material,rows) {
    loft(material,56,rows.length-1,(u,v)=>{
      const [r,z] = rows[Math.round(v*(rows.length-1))], a=u*2*PI;
      const f = n => Math.sign(n)*pow(abs(n),.81);
      return [69*r*f(cos(a))*(1+.093*sin(a)),58*r*f(sin(a)),z];
    });
  }
  pad(shell,[[0,6],[.91,6],[1.02,10],[1.045,18],[1,31],[.93,37],[.68,49],[.5,51],[0,51]]);
  pad(smoked,[[.90,1.7],[.985,2],[1.027,5],[1.033,10],[1.01,13]]);
  pad(bezel,[[.9,-.7],[.97,-.3],[.995,3],[.98,5]]);
  pad(leather,[[0,-11],[.33,-10.6],[.70,-8.6],[.88,-6],[.943,-3],[.966,1],[.956,4]]);
  const horn=[[-6,-22],[-3,-22],[2,-19],[2,-27],[-3,-24],[-6,-24],[-6,-22]];
  for(let i=1;i<horn.length;i++) stroke(smoked,[...horn[i-1],-10.2],[...horn[i],-10.2],.48);
  for(const sign of [-1,0,1]) stroke(smoked,[4,-23+sign*1.7,-10.2],[6.5,-23+sign*3,-10.2],.48);

  // End the rotating assembly here. The column and stalks share materials
  // with the spokes but stay fixed to the housing when the wheel turns.
  bake(rotor,'Wheel');
  // Column and concentric bellows are also visible from outside the glass.
  for(const [m,z,h,r1,r2] of [
    [bezel,52,13,45,43],[smoked,59,4,44,44],[shell,74,28,43,47],
    [bezel,96,20,47,48],[shell,132,55,54,58],[smoked,158,3,58,58],
    [shell,189,62,57,63]
  ]) drum(m,0,0,z,r1,r2,h);
  for(let i=0;i<4;i++) drum(shell,0,0,89+4.5*i,48,50,3.4);
  for(const s of [-1,1]) {
    stroke(shell,[s*38,0,118],[s*122,20,101],8);
    box(bezel,s*132,23,99,49,23,27,10,s*.19);
    box(shell,s*136,24,99,27,24,28,7,s*.19);
    box(smoked,s*126,22,99,2,24.5,28.5,.9,s*.19);
  }
  bake(group,'Column');
  return group;
}
