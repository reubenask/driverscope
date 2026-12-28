import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V=(...p)=>new T.Vector3(...p), Q=()=>new T.Quaternion();
const X=V(1,0,0), Y=V(0,1,0);
const clamp=v=>T.MathUtils.clamp(v??0,0,1);
const rot=(axis,angle)=>Q().setFromAxisAngle(axis,angle);
const world=b=>b.getWorldPosition(V());
const orient=b=>b.getWorldQuaternion(Q());

// Metres, X positive to the driver's left. A suspended lever carries each
// self-levelling tread. The broad left pad is an immobile footrest.
const floor=.025;
const brake={name:'Brake', pivot:V(-.023,.455,.958), home:V(-.023,.201,.787),
  heel:V(-.023,floor,.660), arc:.22, w:.146, h:.082};
const throttle={name:'Accelerator', pivot:V(-.185,.425,1.003), home:V(-.185,.180,.843),
  heel:V(-.185,floor,.687), arc:.125, w:.065, h:.134};
const rest={name:'Footrest',home:V(.185,.190,.810),heel:V(.185,floor,.656),w:.134,h:.266};
function lever(spec,amount=0){
  const swing=-(spec.arc||0)*clamp(amount);
  const center=spec.pivot
    ? spec.home.clone().sub(spec.pivot).applyAxisAngle(X,swing).add(spec.pivot)
    : spec.home.clone();
  const pitch=Math.atan2(center.y-floor,center.z-spec.heel.z);
  return {swing,center,pitch};
}
const left=lever(rest);

// The shoe's local forward axis is the projection of the toe bone onto the
// ground in bind pose. These offsets come from the model's actual outsole.
function makeLeg(bones,side){
  const thigh=bones[side+'UpLeg'],shin=bones[side+'Leg'];
  const foot=bones[side+'Foot'],toe=bones[side+'ToeBase'];
  const bind=[thigh,shin,foot].map(b=>b.quaternion.clone());
  const upper=world(thigh).distanceTo(world(shin)),lower=world(shin).distanceTo(world(foot));
  const forward=world(toe).sub(world(foot));
  const straight=rot(Y,-Math.atan2(forward.x,forward.z)).multiply(orient(foot));
  const sign=side==='Left'?1:-1;
  function aim(joint,child,to){
    const from=world(child).sub(world(joint)).normalize();
    const target=to.clone().sub(world(joint)).normalize();
    const q=Q().setFromUnitVectors(from,target).multiply(orient(joint));
    joint.quaternion.copy(orient(joint.parent).invert().multiply(q)).normalize();
  }
  return function solve(heel,pitch){
    [thigh,shin,foot].forEach((b,i)=>b.quaternion.copy(bind[i]));
    const ankle=V(0,.101,.0727).applyAxisAngle(X,-pitch).add(heel);
    const a=world(thigh),d=ankle.clone().sub(a);
    const reach=Math.min(d.length(),upper+lower-.00001);
    d.normalize();
    // Project a slightly splayed knee pole into the plane perpendicular to
    // the hip-to-ankle vector. This preserves both lower-limb segment lengths.
    const pole=V(sign*.154,1,0).projectOnPlane(d).normalize();
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
    const knee=a.clone().addScaledVector(d,along)
      .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
    aim(thigh,shin,knee);
    aim(shin,foot,ankle);
    foot.quaternion.copy(orient(shin).invert().multiply(rot(X,-pitch)).multiply(straight)).normalize();
  };
}

// When the machine owns the pedals the driver withdraws the right shoe
// onto the floor. The heel sits on the carpet and the toe on the raised
// tread. Keep this independent of both moving pedal linkages.
const parkedHeel=V(-.175,.02395,.449),parkedPitch=.022;
function heelAt(transfer,lift,footRest=0){
  if(footRest===1)return parkedHeel.clone();
  // Lift and withdraw the sole to clear the taller brake before sweeping
  // across. The heel replants for each press, so only the ankle rocks.
  const heel=throttle.heel.clone().lerp(brake.heel,transfer);
  heel.y+=.032*lift;
  heel.z-=.054*lift;
  if(footRest){
    heel.lerp(parkedHeel,footRest);
    const arc=Math.sin(footRest*Math.PI);
    heel.z-=.006*arc;
    heel.y+=.009*(1-lift)*arc;
  }
  return heel;
}

export function createLegPose(bones){
  const leftLeg=makeLeg(bones,'Left'),rightLeg=makeLeg(bones,'Right');
  return function legPose(s={}){
    const transfer=clamp(s.transfer),lift=clamp(s.lift);
    const acc=lever(throttle,s.throttle),stop=lever(brake,s.brake);
    const footRest=clamp(s.footRest),heel=heelAt(transfer,lift,footRest);
    const active=T.MathUtils.lerp(acc.pitch,stop.pitch,transfer)+.062*lift;
    // Withdraw the toe clear of the pad before lowering it toward the mat.
    const pitch=footRest?T.MathUtils.lerp(active,parkedPitch,footRest*footRest):active;
    leftLeg(rest.heel,left.pitch);
    rightLeg(heel,pitch);
  };
}

export function createPedals(){
  const group=new T.Group();group.name='Automatic footwell';
  const material=(name,color,roughness,metalness=0)=>{
    const m=new T.MeshStandardMaterial({color,roughness,metalness});
    m.name=name;
    return m;
  };
  const alloy=material('Satin aluminium',0xb9c5ce,.32,.75);
  const steel=material('Brushed steel',0x627180,.38,.62);
  const enamel=material('Pedal linkage',0x414649,.44,.4);
  const carcass=material('Anthracite moulding',0x292e31,.69,.08);
  const tread=material('Pedal grip rubber',0x1a1d21,.93);
  const carpet=material('Charcoal carpet',0x44474a,.97);
  const piping=material('Carpet binding',0x696c6e,.92);
  // Small-scale ambient occlusion at both heel contacts, which fall
  // outside the sun's shadow frustum. In Blender these are ray traced.
  const rightHeel={value:throttle.heel.clone()};
  for(const material of [carcass,enamel,carpet]){
    material.onBeforeCompile=shader=>{
      shader.uniforms.rightHeel=rightHeel;
      shader.vertexShader='varying vec3 solePoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\n solePoint=(modelMatrix * vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 solePoint; uniform vec3 rightHeel;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>', `
          #include <color_fragment>
          vec3 delta=(solePoint-rightHeel)*vec3(17.0,28.0,20.0);
          vec3 fixedDelta=(solePoint-vec3(.185,.025,.656))*vec3(17.0,28.0,20.0);
          diffuseColor.rgb*=1.0-.81*exp(-dot(delta,delta))-.81*exp(-dot(fixedDelta,fixedDelta));
          // Filter the stipple before it can shimmer at a distant angle.
          vec3 p=solePoint*735.;
          float detailed=1.-smoothstep(.35,1.8,length(fwidth(p)));
          vec3 seed=fract(floor(p)*vec3(.1031,.11369,.13787));
          seed+=dot(seed,seed.yzx+19.19);
          float stipple=fract((seed.x+seed.z)*seed.y);
          diffuseColor.rgb*=1.+detailed*(stipple-.5)*.34;
          vec2 underSeat=max(abs(solePoint.xz-vec2(0.,.085))-vec2(.178,.198),0.);
          diffuseColor.rgb*=1.-.56*exp(-dot(underSeat,underSeat)*95.)*(1.-smoothstep(.026,.08,solePoint.y));
        `);
    };
  }
  const add=(parent,name,p=V())=>{
    const node=new T.Group();node.name=name;node.position.copy(p);parent.add(node);return node;
  };
  // Bake fixed fasteners and grip ribs by material into each moving part.
  function batch(node){
    const pieces=new Map();
    function piece(g,m,p,q=Q()){
      if(g.index)g=g.toNonIndexed();
      g.applyQuaternion(q);g.translate(...p.toArray());
      if(!pieces.has(m))pieces.set(m,[]);
      pieces.get(m).push(g);
    }
    function box(m,w,h,d,r,p,rx=0){
      piece(new RoundedBoxGeometry(w,h,d,2,r),m,p,rot(X,rx));
    }
    function axle(m,r,w,p){
      piece(new T.CylinderGeometry(r,r,w,28),m,p,rot(V(0,0,1),Math.PI/2));
    }
    function link(m,a,b,w,d,r=.003){
      const dir=b.clone().sub(a);
      piece(new RoundedBoxGeometry(w,dir.length()+r*2,d,3,r),m,a.clone().lerp(b,.5),
        Q().setFromUnitVectors(Y,dir.normalize()));
    }
    function finish(){
      for(const [m,parts] of pieces){
        const mesh=new T.Mesh(mergeGeometries(parts),m);
        mesh.name=node.name+' · '+m.name;
        mesh.receiveShadow=mesh.castShadow=true;node.add(mesh);
      }
    }
    return {piece,box,axle,link,finish};
  }

  const chassis=add(group,'Footwell and hanger');
  const frame=batch(chassis);
  // The seat rail flanges sit directly on the low rear section.
  frame.box(carcass,.635,.020,1.295,.009,V(0,-.0647,.412));
  frame.box(steel,.638,.004,1.289,.0019,V(0,-.068,.412));
  frame.box(carcass,.625,.064,1.272,.022,V(0,-.023,.412));
  for(const s of [-1,1]){
    // Recessed runners carry the exhibit down to the tyre contact plane.
    frame.box(carcass,.077,.082,1.173,.011,V(.249*s,-.115,.412));
    frame.box(tread,.081,.018,1.164,.005,V(.249*s,-.165,.412));
    frame.box(steel,.003,.007,1.185,.001,V(.312*s,-.025,.412));
    frame.box(enamel,.015,.025,1.2,.006,V(.298*s,.006,.408));
    frame.box(steel,.006,.003,.763,.001,V(.298*s,.019,.441));
  }
  frame.box(piping,.604,.010,.695,.005,V(0,.012,.694));
  frame.box(carpet,.588,.011,.678,.005,V(0,.017,.694));
  frame.box(carcass,.515,.005,.248,.002,V(0,.0225,.669));
  for(let i=-6;i<=6;i++) frame.box(enamel,.487,.0015,.003,.0007,V(0,.0249,.669+i*.017));
  for(let x of [-.269,.269]){
    frame.box(piping,.0013,.001,.619,.0004,V(x,.0225,.691));
    for(let z of [.412,.949]){
      frame.box(carcass,.027,.004,.027,.002,V(x,.023,z));
      frame.box(steel,.012,.003,.012,.001,V(x,.026,z));
    }
  }
  // Compact carrier, suspended from the underside of the instrument panel.
  frame.box(enamel,.312,.039,.084,.009,V(-.102,.456,.983));
  frame.box(carcass,.288,.014,.107,.005,V(-.107,.586,.849));
  frame.box(steel,.266,.004,.082,.001,V(-.107,.577,.853));
  for(let x of [-.239,.025]){
    frame.link(enamel,V(x,.46,.989),V(x,.585,.855),.018,.026,.005);
    frame.axle(steel,.014,.035,V(x,.543,.897));
    frame.axle(alloy,.008,.037,V(x,.543,.897));
  }
  // An inclined, rigid dead pedal. No clutch or gear selector.
  const footrest=add(group,'Left footrest',left.center);
  footrest.rotation.x=Math.PI/2-left.pitch;
  const fixed=batch(footrest);
  // The rest is upholstered into a floor wedge to distinguish it from
  // both hanging pedals, even in a tightly framed close-up.
  const section=new T.Shape();
  section.moveTo(-.566,.029);
  section.lineTo(-.790,.269);
  section.quadraticCurveTo(-.801,.280,-.817,.278);
  section.lineTo(-.840,.274);
  section.quadraticCurveTo(-.853,.272,-.853,.257);
  section.lineTo(-.853,.029);
  section.closePath();
  const wedge=new T.ExtrudeGeometry(section,{depth:.138,bevelSize:.006,
    bevelThickness:.006,bevelSegments:4,curveSegments:6});
  frame.piece(wedge,carpet,V(.116,0,.11),rot(Y,Math.PI/2));
  fixed.box(carcass,rest.w,.332,.014,.006,V(0,-.041,.010));
  for(let i=-4;i<=4;i++)fixed.box(tread,.008,.307,.005,.002,V(i*.013,-.041,.0025));
  fixed.finish();

  const pads={};
  function suspension(spec){
    const {name,pivot,home,w,h}=spec;
    const arm=add(group,name+'Pivot',pivot);
    const offset=home.clone().sub(pivot);
    const pad=add(arm,name+'Pad',offset);
    pads[name]={pad,w,h};
    const assembly=batch(arm),face=batch(pad);
    frame.axle(carcass,.023,.076,pivot);
    frame.axle(steel,.016,.082,pivot);
    frame.axle(alloy,.009,.085,pivot);
    const joint=offset.clone().add(V(0,-.016,.023));
    const bend=V(0,offset.y*.63,offset.z*.37);
    assembly.link(enamel,V(),bend,.022,.025);
    assembly.link(enamel,bend,joint,.022,.025);
    assembly.axle(enamel,.015,.022,bend);
    assembly.axle(carcass,.013,.052,joint);
    assembly.axle(steel,.007,.056,joint);
    assembly.axle(alloy,.004,.059,joint);
    for(let k of [-1,1]){
      const dx=V(k*.011,0,0);
      assembly.link(steel,V(0,-.025,-.009).add(dx),bend.clone().add(dx),.0015,.004,.0007);
    }
    face.box(carcass,w,h,.021,.008,V(0,0,.015));
    face.box(alloy,w-.004,h-.004,.005,.0024,V(0,0,.0045));
    // Machined face with proud, rounded rubber traction bars.
    const rows=spec===throttle?9:5;
    for(let i=0;i<rows;i++){
      const y=(i-(rows-1)*.5)*.013;
      face.box(tread,w-.020,.007,.005,.002,V(0,y,.0025));
    }
    assembly.finish();face.finish();
    return amount=>{
      const {swing,pitch}=lever(spec,amount);
      arm.rotation.x=swing;
      pad.rotation.x=Math.PI/2-pitch-swing;
    };
  }
  const setBrake=suspension(brake),setAccelerator=suspension(throttle);
  frame.finish();
  function setPose(s={}){
    rightHeel.value.copy(heelAt(clamp(s.transfer),clamp(s.lift),clamp(s.footRest)));
    setBrake(s.brake);setAccelerator(s.throttle);
  }
  setPose();
  return {group,setPose,pads};
}
