import * as T from 'three';
import {shapeArms,cupPalms} from './armshape.js';
import {styleAvatar} from './appearance.js';
import {createLegPose} from './pedals.js';
import {postureFit} from './seat-fit.js';
const V=(...p)=>new T.Vector3(...p),Q=()=>new T.Quaternion(),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const pos=b=>b.getWorldPosition(V()), orient=b=>b.getWorldQuaternion(Q());
const rot=(axis,angle)=>Q().setFromAxisAngle(axis,angle);
const delta=(a,b)=>Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize());
const frame=(forward,top)=>{
  const z=forward.clone().normalize(),x=top.clone().cross(z).normalize(),y=z.clone().cross(x);
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
};
function turn(b,q){const parent=orient(b.parent);b.quaternion.premultiply(parent.clone().invert().multiply(q).multiply(parent)).normalize()}
function aim(b,c,v){turn(b,delta(pos(c).sub(pos(b)),v))}
export const wheelOrigin=V(0,.74,.441),tilt=.305,radius=.18;
// Slightly stagger the two grips and keep both clear of the wheel spokes.
const gripAngle=side=>side===1?.266:.203;
export const rimAt=(side,angle=gripAngle(side))=>V(side*radius*Math.cos(angle),radius*Math.sin(angle),0).applyAxisAngle(X,tilt).add(wheelOrigin);
export function dress(model){
  const bones={},face=[],rests=new Map();
  model.traverse(o=>{
    if(o.isBone){bones[o.name.replace('mixamorig','')]=o}
    if(!o.isMesh)return;

    o.frustumCulled=false;
    o.visible=['Body','Hair','Top_tee','Skin_tee','Shoes','Trousers'].includes(o.name);
    if(!o.visible)return;
    o.castShadow=o.receiveShadow=true;
    if(o.morphTargetDictionary)face.push(o);
  });
  styleAvatar(model);
  shapeArms(model,bones);
  // Work in the vehicle frame: lateral +X to driver's left, +Y up, +Z forward.
  const b=bones;
  model.position.set(0,-.579,-.014);model.updateMatrixWorld(true);
  const headRest=orient(b.Head);
  const legPose=createLegPose(b);
  const hands={};
  for(const [s,k] of [['Left',1],['Right',-1]]){
    const hand=b[s+'Hand'],finger=(name,n)=>b[s+'Hand'+name+n],index=pos(finger('Index',1)),pinky=pos(finger('Pinky',1));
    const middle=index.clone().lerp(pinky,.5);
    hands[s]={basis:frame(middle.clone().sub(pos(hand)), index.clone().sub(pinky)),local:orient(hand)};

  }
  // Lengthen the two thoracic segments without scaling the limbs or the skull.
  b.Spine1.position.x+=.013;b.Spine2.position.x+=.013;
  turn(b.Spine1,rot(X,-.352));turn(b.Spine2,rot(X,.134));
  turn(b.Neck,rot(X,.231));turn(b.Head,headRest.clone().multiply(orient(b.Head).invert()));
  for(const [s,k] of [['Left',1],['Right',-1]]){
    const collar=b[s+'Shoulder'];
    turn(collar,rot(Y,-k*(k===1?.412:.438)));
    turn(collar,rot(Z,-k*(k===1?.126:.152)));
  }
  model.updateMatrixWorld(true);
  const pivot=pos(b.Head);
  const shoulderLocals={Left:b.LeftShoulder.position.clone(),Right:b.RightShoulder.position.clone()};
  const movable=Object.values(b).filter(o=>o.isBone&&(/Hand|ForeArm|Arm$|Eye$|Head$|Neck$|Shoulder$/.test(o.name)));
  for(const o of [...movable,b.Spine1])rests.set(o,o.quaternion.clone());
  function arm(s,k,release,handTurn=0,footLift=0,transfer=0,brake=0,throttle=0,footRest=0){
    const upper=b[s+'Arm'],lower=b[s+'ForeArm'],palm=b[s+'Hand'];
    const A=pos(upper),B=pos(lower),C=pos(palm);
    const L=A.distanceTo(B),M=B.distanceTo(C);
    // Angles are measured from opposite ends of the wheel diameter.
    // Rotate the entire grasp frame, including the finger curl axes.
    const angle=gripAngle(k)+k*handTurn,contact=rimAt(k,angle),tangent=V(-k*Math.sin(angle),Math.cos(angle),0).applyAxisAngle(X,tilt);
    const cross=V(k*Math.cos(angle),Math.sin(angle),0).applyAxisAngle(X,tilt);
    const normal=Z.clone().applyAxisAngle(X,tilt);
    const wrist=contact.clone().addScaledVector(cross,.032).addScaledVector(normal,-.052).addScaledVector(tangent,-.044);
    // Open around the outside of the rim first. Retract the wrist only
    // when the fingertips have cleared the leather, then roll palm down.
    const open=T.MathUtils.smoothstep(release,0,.28);
    const lowerHand=T.MathUtils.smoothstep(release,.18,1);
    const roll=T.MathUtils.smoothstep(release,.20,.94);
    const lift=Math.sin(lowerHand*Math.PI);
    wrist.addScaledVector(cross,.063*open*open);
    // The right knee rises and moves inwards during pedal transfer.
    // Follow that motion with the relaxed wrist while preserving the grip.
    const heelArc=Math.sin(Math.PI*footRest);
    const lapHeight=k>0?.502:.481-.011*throttle+.029*transfer+.030*footLift-.015*brake+.042*footRest+.042*heelArc;
    wrist.lerp(V(k*(.173-.044*transfer+.007*footRest),lapHeight,k>0?.157:.164-.019*footLift-.014*footRest),lowerHand);
    wrist.z-=.048*lift;wrist.x+=k*.07*lift;wrist.y+=.05*lift;
    // Analytic two-link inverse kinematics. Both wrists stay pegged to the rim on grip.
    const D=wrist.clone().sub(A),dist=Math.min(D.length(),L+M-.0001);D.normalize();
    // As the released hand follows the knee inward, keep the elbow
    // outside the lap belt instead of folding through its edge.
    const pole=V(k*(.223+(.19+.22*transfer)*lowerHand),-1,0);pole.addScaledVector(D,-pole.dot(D)).normalize();
    const m=(L*L-M*M+dist*dist)/(2*dist);
    const elbow=A.clone().addScaledVector(D,m).addScaledVector(pole,Math.sqrt(Math.max(0,L*L-m*m)));
    aim(upper,lower,elbow.clone().sub(A));
    aim(lower,palm,wrist.clone().sub(pos(lower)));
    const outgoing=normal.clone().addScaledVector(tangent,.651).addScaledVector(cross,-.122);
    const relaxed=frame(V(-k*(.054+.12*transfer),.206+.22*footLift+.18*footRest,1),V(-k,.176,0));
    const knuckleAxis=Y.clone().applyQuaternion(relaxed);
    const wanted=frame(outgoing,tangent).slerp(relaxed,roll);
    const desired=wanted.multiply(hands[s].basis.clone().invert()).multiply(hands[s].local);
    // Share the wrist twist with the forearm, keeping the elbow and wrist fixed.
    const axis=pos(palm).sub(pos(lower)).normalize();
    const q=desired.clone().multiply(orient(palm).invert());if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
    const twist=2*Math.atan2(V(q.x,q.y,q.z).dot(axis),q.w);
    turn(lower,rot(axis,twist*.63));
    turn(palm,desired.multiply(orient(palm).invert()));
    const grip=1-open;
    function bend(j1,j2,direction){
      const cur=pos(j2).sub(pos(j1)).normalize();
      turn(j1,Q().slerp(delta(cur,direction),grip));
    }
    for(const [i,name] of ['Index','Middle','Ring','Pinky'].entries()){
      const j=[1,2,3].map(n=>b[s+'Hand'+name+n]);
      // The fingertips converge around the inner leather surface.
      const v1=normal.clone().multiplyScalar([.67,-.035,-.269,-.38][i]).sub(cross)
       .addScaledVector(tangent,[-.084,-.007,.048,.14][i]);
      bend(j[0],j[1],v1);
      bend(j[1],j[2],normal.clone().multiplyScalar(-1).addScaledVector(cross,-[1.65,.75,.91,1.395][i]).addScaledVector(tangent,[-.068,0,.031,.109][i]));
      turn(j[2],rot(tangent,-k*.97*grip));
      if(roll>0){
        // When unloaded the ring and little fingers curl slightly more.
        turn(j[0],rot(Y,roll*k*[.118,.047,-.048,-.117][i]));
        turn(j[1],rot(knuckleAxis,-k*roll*(.126+i*.04)));
        turn(j[2],rot(knuckleAxis,-k*roll*(.092+i*.023)));
      }
    }
    const thumb=[1,2,3].map(n=>b[s+'HandThumb'+n]);
    bend(thumb[0],thumb[1],tangent.clone().multiplyScalar(1.34).addScaledVector(cross,-.98).addScaledVector(normal,.18));
    bend(thumb[1],thumb[2],normal.clone().addScaledVector(cross,-1.08).addScaledVector(tangent,1.17));
    turn(thumb[2],rot(tangent,k*.48*grip));
    if(open>0&&open<1){
      const away=pos(thumb[2]).sub(pos(thumb[0])).normalize().cross(normal).normalize();
      turn(thumb[0],rot(away,-.215*Math.sin(Math.PI*open)));
    }

    const palmCenter=pos(palm).lerp(pos(b[s+'HandMiddle1']),.62);
    return [pos(upper),pos(lower),pos(palm),contact,palmCenter];
  }
  arm('Left',1,0);arm('Right',-1,0);
  const shapeGrip=cupPalms(model,wheelOrigin,tilt,radius);
  const base=pos(b.LeftEye).lerp(pos(b.RightEye),.5);
  const seatOrigin=model.position.z, thorax=b.Spine1.position.clone();
  function pose(scenario){
    const {yaw,pitch,target,blink,leftRelease,rightRelease,jaw,brow,throttle,transfer,brake,lift,steer=0}=scenario;
    const fit=scenario.posture?postureFit(scenario.posture):null;
    // Translate the hips first. The independent leg solver then recovers the
    // same heel and shoe contact points in the fixed vehicle frame.
    model.position.z=seatOrigin+(fit?.slide||0);
    b.Spine1.position.copy(thorax);
    legPose(scenario);
    shapeGrip(leftRelease,rightRelease);
    rests.forEach((q,o)=>o.quaternion.copy(q));
    for(const s of ['Left','Right'])b[s+'Shoulder'].position.copy(shoulderLocals[s]);
    // Let the upper back follow a glance and settle during deceleration.
    // Compute this before solving the arms, so contact points never drift.
    const t=scenario.t??0;
    const breath=.0048*Math.sin(1.43*t)+.0014*Math.sin(2.86*t);
    const load=.015*(scenario.vehicleBrake??brake)*(scenario.emergency?1:1-T.MathUtils.smoothstep(t,34.8,36.25));
    // Pivot the thorax about the lumbar joint. The leg roots are children of
    // Spine on this rig, so rotate its upper branch alone.
    if(fit?.tilt){
      const lumbar=pos(b.Spine);
      const upper=pos(b.Spine1).sub(lumbar).applyAxisAngle(X,fit.tilt).add(lumbar);
      b.Spine1.position.copy(b.Spine.worldToLocal(upper));
    }
    // The wheel always receives the full steering angle. Only a driver's
    // own steering turns the wrists, fingers and contact markers. At full
    // support the rim slides beneath two fixed points in the cabin.
    const humanTurn=steer*(1-(scenario.steeringRest??0));
    const chest=Q().setFromEuler(new T.Euler(breath+load+(fit?.tilt||0),.024*yaw+.045*humanTurn,.067*humanTurn,'YXZ'));
    turn(b.Spine1,chest);
    const shoulders={Left:pos(b.LeftShoulder),Right:pos(b.RightShoulder)};
    for(const [side,k,fraction] of [['Left',1,leftRelease],['Right',-1,rightRelease]]){
     const relax=T.MathUtils.smoothstep(fraction,.25,1);
     turn(b[side+'Shoulder'],rot(Y,k*.09*relax));
     turn(b[side+'Shoulder'],rot(Z,-k*.052*relax));
    }
    const onPedals=1-(scenario.footRest??0);
    const left=arm('Left',1,leftRelease,humanTurn),right=arm('Right',-1,rightRelease,humanTurn,lift*onPedals,transfer*onPedals,brake,throttle,scenario.footRest);
    const q=Q().setFromEuler(new T.Euler(-pitch,yaw,0,'YXZ'));
    const n=Q().slerp(q,.29);
    // The head translates with the neck but retains the scripted gaze.
    if(fit?.neck)n.premultiply(rot(X,fit.neck));
    const neckTurn=n.clone().multiply(chest.clone().invert());
    turn(b.Neck,neckTurn);turn(b.Head,q.clone().multiply(n.clone().invert()));
    // This skeleton parents both clavicles to the neck. Counter-rotate
    // the shoulder chains so a glance cannot displace either grip.
    // Also compensate for the arc swept by each shoulder's pivot.
    b.Neck.updateWorldMatrix(true,false);
    for(const s of ['Left','Right']){
      const bone=b[s+'Shoulder'];
      bone.position.copy(shoulders[s].clone().applyMatrix4(b.Neck.matrixWorld.clone().invert()));
      turn(bone,neckTurn.clone().invert());
    }
    const faceDir=Z.clone().applyQuaternion(q);
    const eyes=[b.LeftEye,b.RightEye].map(o=>pos(o));
    const center=eyes[0].clone().lerp(eyes[1],.5),direction=target.clone().sub(center).normalize();
    [b.LeftEye,b.RightEye].forEach((o,i)=>{
      const g=target.clone().sub(eyes[i]).normalize();
      turn(o,delta(faceDir,g));
    });
    for(const o of face){
      const shape=(key,t)=>{const i=o.morphTargetDictionary[key];if(i!=null)o.morphTargetInfluences[i]=t};
      for(const s of ['Left','Right']){
        shape('eyeBlink'+s,.104+.896*blink);
        shape('browInnerUp',brow);shape('browOuterUp'+s,brow*.6);
        shape('eyeSquint'+s,(1-blink)*(.165+Math.max(0,-direction.y-.1)*.34));
        shape('mouthSmile'+s,s==='Left'?.075:.05);
        shape('mouthPress'+s,Math.max(0,.14-jaw));
      }
      shape('mouthClose',Math.max(0,.16-jaw));
      shape('jawOpen',jaw);
    }
    model.updateMatrixWorld(true);
    // Both chains end at the ball of the foot. Track the shoe throughout
    // transfer, including frames when it is touching neither pedal.
    const chain=side=>{
      const [hip,knee,ankle,toe]=['UpLeg','Leg','Foot','ToeBase'].map(name=>pos(b[side+name]));
      // The hip pivots are inside the pelvis. Put each tracking origin on
      // the outside of its own upper thigh, clear of the central lap belt.
      const k=side==='Left'?1:-1;
      const thigh=hip.lerp(knee,.31).add(V(k*.056,k*.011,0));
      return [thigh,knee,ankle,toe];
    };
    const legs={left:chain('Left'),right:chain('Right')};
    return {steer,throttle,transfer,brake,lift,left,right,legs,center,eyes,faceDir,direction,q,target,blink,leftRelease,rightRelease,fit};
  }
  return {model,pose,bones,base,pivot};
}
