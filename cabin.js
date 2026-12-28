import * as T from 'three';
import {clusterCenter} from './motion.js';

// One longitudinal cut on the centreline of a low, left-hand-drive sedan.
// Dimensions are in metres. +X is outboard and +Z points down the road.
export function createCabin() {
  const group = new T.Group();
  group.name = 'Sedan  /  driver-side section';
  const materials = [];
  const ink = '#253541', mid = '#57788b', glass = '#77afbf', pearl = '#f8fdff';
  const rubber='#19252e', chrome='#c1d5de', ice='#22c8c2';
  const mix = T.MathUtils.lerp, sin = Math.sin, cos = Math.cos, PI = Math.PI;
  const ramp = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
  const blend = (a,b,t) => a.map((n,i)=>mix(n,b[i],t));
  const offset = (a,x,y,z)=>[a[0]+x,a[1]+y,a[2]+z];
  const curve = (...points)=>{
    const path = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return u=>path.getPoint(u).toArray();
  };
  const color = new T.Color();
  let vertices=[], rgba=[], faces=[], outlines=[], strokeRGBA=[];
  function vertex(p, tint, alpha, edge=false) {
    color.set(tint);
    (edge ? outlines : vertices).push(...p);
    (edge ? strokeRGBA : rgba).push(color.r, color.g, color.b, alpha);
  }
  function surface(fn, tint, alpha, cols=40, rows=12) {
    const start = vertices.length/3;
    for(let j=0; j<=rows; j++) for(let i=0; i<=cols; i++) {
      const u=i/cols, v=j/rows;
      vertex(fn(u,v),typeof tint==='function'?tint(u,v):tint,
        typeof alpha === 'function' ? alpha(u,v) : alpha);
      if(i && j) {
        const a = start + j*(cols+1)+i, b=a-cols-1;
        faces.push(b-1,b,a, b-1,a,a-1);
      }
    }
  }
  function line(fn, tint=ink, alpha=.68, n=40) {
    for(let i=0;i<=n;i++) {
      const t=i/n, p=fn(t), a = typeof alpha==='function' ? alpha(t) : alpha;
      vertex(p, tint, a, true);
      if(i && i<n) vertex(p, tint, a, true);
    }
  }
  function stripe(fn1, fn2, tint, alpha, n=40) {
    surface((u,v)=>blend(fn1(u),fn2(u),v), tint, alpha, n, 1);
  }

  // When orbiting across a panel, reduce only the fragments between
  // the camera and the head, arms and moving right foot. Far surfaces
  // stay at the selected opacity. The cabin hides as the camera enters it.
  function preserveSightline(shader,lit) {
    const surfaceShader=!lit&&shader.vertexShader.includes('#include <beginnormal_vertex>');
    const decl = 'varying vec3 bodyPanel;\n'+(surfaceShader?'varying vec3 panelNormal;\n':'');
    shader.vertexShader=decl+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      bodyPanel=(modelMatrix*vec4(position,1.)).xyz;
      ${surfaceShader?'panelNormal=mat3(modelMatrix)*normal;':''}
    `);
    shader.fragmentShader=decl+`
      float clearSubject(vec3 centre,float radius,vec3 sight){
        vec3 eye = centre-cameraPosition;
        float distToAxis = length(eye - dot(eye,sight)*sight);
        float depth = dot(centre-bodyPanel,sight);
        return (1.-smoothstep(.42*radius,radius,distToAxis))*smoothstep(.025,.11,depth);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 sight=normalize(bodyPanel-cameraPosition);
      float head=clearSubject(vec3(0.,1.11,-.056),.265,sight);
      float frame=clearSubject(vec3(0.,.69,.212),.56,sight);
      float shoe=clearSubject(vec3(-.113,.201,.756),.373,sight);
      float mask=max(head,max(.94*frame,.97*shoe));
      // Use the curvature of the section for softbox highlights. Gentle rim
      // contrast keeps the laminated glass legible against the pale stage.
      ${surfaceShader?`
      vec3 N=panelNormal*inversesqrt(max(.00001,dot(panelNormal,panelNormal)));
      vec3 spec=reflect(sight,N);
      float grazing=pow(1.-clamp(abs(dot(N,sight)),0.,1.),2.);
      float strip=smoothstep(.62,.76,spec.y)*(1.-smoothstep(.80,.96,spec.y));
      float fill=smoothstep(.02,.32,spec.y)*(1.-smoothstep(.37,.72,spec.y));
      float steel=smoothstep(.026,.32,diffuseColor.g);
      diffuseColor.rgb*=.53+.38*abs(N.y)+.13*fill;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.91,.96,1.),(.20+.56*steel)*strip+.105*fill);
      diffuseColor.a*=1.04+.43*grazing+.13*strip;
      `:lit?'':'diffuseColor.a*=.88;'}
      diffuseColor.a*=(1.-mask*(.998-.14*opacity))*smoothstep(.15,.67,length(bodyPanel-cameraPosition));
    `);
  }
  // One surface and one contour draw call per assembly. Vertex gradients
  // reproduce highlights without a screen texture or overlapping body shells.
  function finish(name,order,lit=false) {
    for (const edge of [false,true]) {
      if(!(edge?outlines:vertices).length)continue;
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(edge ? outlines : vertices,3));
      g.setAttribute('color',new T.Float32BufferAttribute(edge ? strokeRGBA : rgba,4));
      if(!edge){g.setIndex(faces);g.computeVertexNormals()}
      const Material = edge ? T.LineBasicMaterial : T.MeshBasicMaterial;
      const m = new Material({vertexColors:true, transparent:true, side:T.DoubleSide,
        depthWrite:false, forceSinglePass:true, toneMapped:false});
      m.onBeforeCompile = shader=>preserveSightline(shader,lit);
      m.customProgramCacheKey=()=>lit?'cutawayIndicator':edge?'cutawayContours':'cutawayPearl';
      if(!lit)materials.push(m);
      const obj = edge ? new T.LineSegments(g,m) : new T.Mesh(g,m);
      obj.renderOrder = order+(edge ? 1 : 0);
      obj.name = name+(edge ? ' · contours' : '');
      obj.material.name = obj.name;
      group.add(obj);
    }
    vertices=[]; rgba=[]; faces=[]; outlines=[]; strokeRGBA=[];
  }

  // A swept windshield meeting the cowl and a gently crowned roof.
  const cut=-.465;
  function shield(u,v) {
    const x=mix(cut,.445-.091*v,u),k=(x-cut)/(.91-.091*v);
    return [x,.766+.532*v+.021*(1-k*k),1.073-.627*v+.044*sin(PI*v)-.062*k*k];
  }
  const fade = u=>.18+.82*ramp(u,0,.19);
  const screenFade = (u,v)=>fade(u)*(.48+.52*ramp(v,0,.48));
  surface(shield,glass,(u,v)=>screenFade(u,v)*(.10+.21*u**8),52,22);
  line(u=>shield(u,0),ink,u=>.56*fade(u));
  line(u=>shield(u,1),mid,u=>.84*fade(u));
  stripe(u=>shield(u,.966),u=>shield(u,1),ink,u=>.38*fade(u));
  line(u=>shield(u,.966),pearl,.87);
  const pillar = t=>shield(1,t);
  const inside = t=>offset(pillar(t),-.009,.002-.011*t,-.065-.124*(1-t)**4);
  surface((u,v)=>offset(blend(pillar(u),inside(u),v),.017*sin(v*PI),.004*sin(v*PI),0),
    (u,v)=>v<.27?chrome:mid,(u,v)=>.84-.46*sin(v*PI),42,6);
  stripe(t=>inside(t),t=>offset(inside(t),-.045,-.022,-.008),ink,.4);
  line(pillar,ink,.94);line(inside,ink,.87);
  line(t=>blend(pillar(t),inside(t),.23),pearl,.93);
  function roof(u,v) {
    const [x,y,z]=shield(u,1);
    const rise = 1-(1-v)**4;
    return [x+.008*u*v,y+.043*rise-.027*v*v,z-v*(z+.55)];
  }
  const header=t=>roof(1,t), rail=t=>offset(header(t),-.005,-.041-.014*t,-.014*(1-t));
  surface(roof,mid,(u,v)=>fade(u)*(.096+.26*u**8+.28*(1-v)**8),48,24);
  stripe(header,rail,ink,.55);
  line(header,ink,.93);line(rail,ink,.86);
  line(t=>blend(header(t),rail(t),.35),pearl,.95);
  line(t=>roof(t,1),mid,t=>.39*fade(t));
  stripe(t=>roof(t,.91),t=>roof(t,1),mid,u=>.29*fade(u));
  stripe(t=>roof(.963,t),t=>roof(1,t),pearl,.63);
  // B-pillar and rocker locate the cut at the back of the front door.
  const post = t=>blend([.451,.778,-.55],header(1),t);
  const edge = t=>offset(post(t),0,0,.096+.012*t);
  stripe(post,edge,ink,.53);
  line(post,ink,.92);line(edge,mid,.8);
  stripe(t=>offset(edge(t),-.011,0,-.007),t=>offset(edge(t),-.065,0,-.046),mid,.53);
  line(t=>offset(edge(t),-.065,0,-.046),ink,.47);
  finish('Roof, laminated windscreen and pillars',5);

  // Lower dash, tapered to the front edge of the centre display.
  const profile=curve([0,.4,.884],[0,.512,.758],[0,.554,.681],[0,.637,.638],
    [0,.663,.615],[0,.711,.612],[0,.738,.626],[0,.77,.622],[0,.813,.664],
    [0,.822,.714],[0,.811,.853],[0,.786,1.042]);
  function dash(u,v) {
    const x=mix(cut,.413,u),[,y,z]=profile(v);
    const wrap=Math.max(0,Math.abs(x)-.19);
    return [x,y-.012*(x*x),z-.37*wrap*wrap+.01*cos(x*6)];
  }
  surface(dash,mid,(u,v)=>fade(u)*(.29+.39*ramp(v,.5,.81))*ramp(v,.07,.29),56,44);
  for(const v of [.24,.35,.498,.672,.804,.93]) line(u=>dash(u,v),ink,u=>.67*fade(u));
  line(v=>dash(1,v),ink,v=>.7*ramp(v,0,.22));
  line(v=>dash(0,v),mid,v=>.38*ramp(v,0,.31));
  stripe(u=>dash(u,.491), u=>dash(u,.548),ink,u=>.72*fade(u));
  stripe(u=>dash(u,.536),u=>dash(u,.544),ice,.96);
  line(u=>dash(u,.546),pearl,.99);
  stripe(t=>dash(.1+.83*t,.885),t=>dash(.1+.83*t,.908),ink,t=>.55*sin(PI*t)**.26);
  for(let j=0;j<2;j++)line(t=>dash(.11+.81*t,.887+j*.018),mid,.46);
  const wall=(u,v)=>{
    const x=mix(-.346,.414,u),y=mix(-.048,.785,v);
    return [x,y,1.05+.034*sin(v*PI)-.22*x*x];
  };
  surface(wall,mid,(u,v)=>.13*ramp(u,0,.28),24,12);
  line(v=>wall(1,v),ink,.42);
  stripe(t=>wall(t,0),t=>wall(t,.069),ink,.32);
  stripe(t=>wall(t,.583),t=>dash(.136+.864*t,.1),mid,.39);
  // The visibility study can extend just this panel to the other side
  // of the cabin. The pedal brackets and steering column are driver-only.
  const dashPanel={surface:faces.length,outline:outlines.length/3};
  // The pedal hanger fastens to the lower dash cross-member.
  const crossMember=(u,v)=>[mix(-.345,.315,u),.593+.056*v,.706+.024*v];
  surface(crossMember,ink,.52,18,2);
  stripe(u=>crossMember(u,0),u=>offset(crossMember(u,0),0,0,.224),mid,.53);
  stripe(u=>crossMember(u,1),u=>offset(crossMember(u,1),0,0,.224),chrome,.35);
  for(const k of [0,1])stripe(v=>crossMember(k,v),v=>offset(crossMember(k,v),0,0,.224),ink,.44);
  line(u=>crossMember(u,0),ink,.46);
  line(u=>crossMember(u,1),pearl,.71);
  // Show the column support and the shelf tying the overhead pedal carrier
  // to the cross-member. Keep the cut face open towards the observer.
  const brace=t=>[-.25+.286*t,.59,.827];
  stripe(brace,t=>offset(brace(t),0,.028,-.154),rubber,.68);
  stripe(brace,t=>offset(brace(t),0,0,.10),ink,.58);
  line(brace,ink,.95);
  for(const k of [-1,1]){
   const side=t=>[k*(.067+.019*t),.655-.065*t,.629+.173*t];
   stripe(side,t=>offset(side(t),0,.059,-.006),ink,.68);
   line(side,chrome,.89);
   line(t=>offset(side(t),0,.059,-.006),ink,.78);
  }
  const shroud=(u,v)=>[cos(PI*2*u)*(.062+.057*v),.671-.035*v+sin(PI*2*u)*(.062+.019*v),.643+.104*v];
  surface(shroud,rubber,.66,52,4);
  line(t=>shroud(t,.12),pearl,.95);
  line(t=>shroud(t,.25),ink,.91);
  finish('Cowl and dashboard',1);

  // Rounded rectangles in a local panel frame. The outline is divided into
  // quadrants with exact circular corners and straight tangent segments.
  function frame(center,width,height,r,yaw=0,pitch=0) {
    const basis = new T.Euler(pitch,yaw,0,'YXZ');
    function at(x,y,z=0) {
      const p = new T.Vector3(x,y,z).applyEuler(basis);
      return [center[0]+p.x,center[1]+p.y,center[2]+p.z];
    }
    function rim(u,s=1,z=0) {
      const q=Math.min(3,Math.floor(u*4));
      const t=u*4-q, a=q*PI/2;
      const w=(width*.5-r)*s,h=(height*.5-r)*s;
      const x=q===0||q===3 ? w:-w, y=q<2?h:-h;
      if(t<=.5) return at(x+r*s*cos(a+t*PI),y+r*s*sin(a+t*PI),z);
      const dx=q%2===0 ? mix(x,-x,t*2-1):x;
      const dy=q%2===1 ? mix(y,-y,t*2-1):y;
      return at(dx+r*s*cos(a+PI/2),dy+r*s*sin(a+PI/2),z);
    }
    return {rim,at};
  }
  function fascia(f,back,alpha) {
    const {rim}=f;
    stripe(t=>rim(t),t=>rim(t,0),back,alpha,80);
    stripe(t=>rim(t),t=>rim(t,.936),ink,.65,80);
    line(t=>rim(t),ink,.87,80);
    line(t=>rim(t,.94),pearl,.87,80);
  }
  // Wide driver display and the adjacent centre touchscreen in a single
  // arc. The luminous vane follows the dashboard into the door trim.
  function panel(f,shade){
    fascia(f,shade,.92);
    stripe(t=>f.rim(t),t=>f.rim(t,1.024,.012),mid,.69,64);
    line(t=>f.rim(t,1.024,.012),pearl,.95,64);
    stripe(t=>f.rim(t,1.024,.012),t=>f.rim(t,.92,.026),rubber,.58,64);
    stripe(t=>f.rim(t,.92,.026),t=>f.rim(t,0,.026),ink,.24,64);
  }
  const cluster=frame(clusterCenter,.345,.146,.014,0,.148);
  panel(cluster,rubber);
  for (const s of [-1,1]) {
    const dial=(u,r)=>{
      const a=mix(-.78,PI+.78,u);
      return cluster.at(.097*s+r*cos(a),.001+r*sin(a),-.001);
    };
    line(u=>dial(u,.051),pearl,.93);
    line(u=>dial(u,.055),ice,.86);
    for(let i=0;i<16;i++) line(t=>dial(i/15,.05-t*(i%5===0?.008:.004)),pearl,.71,1);
    line(t=>dial(s===1?.67:.39,.042*t),pearl,.97,1);
  }
  for(const k of [-1,1])line(t=>cluster.at(k*(.034-.028*t),-.048+.062*t,-.001),pearl,.87,1);
  const bridge=(u,v)=>[mix(-.146,.146,u),.822+v*.047,.654+.061*v];
  surface(bridge,ink,.67,12,2);
  stripe(u=>bridge(u,1),u=>offset(bridge(u,1),0,0,-.06),mid,.72);
  const vent=frame([.298,.734,.596],.185,.046,.018,.15,.089);
  fascia(vent,rubber,.73);
  for(let i=-1;i<=1;i++)line(t=>vent.at((t-.5)*.157,.008*i,-.001),pearl,.91,1);
  stripe(t=>vent.at(.011,.017*t-.009),t=>vent.at(.022,.017*t-.009),ink,.76,1);
  const display=frame([-.335,.667,.588],.281,.187,.019,-.23,.247);
  panel(display,ink);
  for(let i=-1;i<=1;i++){
    const c=frame(display.at(.082*i,.01,-.003),.075,.103,.01,-.23,.247);
    fascia(c,i===1?ice:mid,.47);
    for(let j=0;j<3;j++)line(t=>c.at(-.023+.046*t,-.015-j*.01,-.001),pearl,.79,1);
  }
  for(let i=-3;i<=3;i++)line(t=>display.at(.026*i-.005+.01*t,-.068,-.004),ice,.96,1);
  const ventline=t=>dash(.02+.96*t,.628);
  stripe(ventline,t=>offset(ventline(t),0,-.018,0),rubber,.71);
  stripe(ventline,t=>offset(ventline(t),0,.005,-.001),ice,.98);
  line(ventline,pearl,.91);
  line(t=>offset(ventline(t),0,-.012,0),chrome,.9);
  // Centre tunnel tapers away toward the longitudinal cut plane. No shifter.
  const stack=curve([-.435,.556,.578],[-.438,.437,.549],[-.441,.385,.49],
    [-.447,.336,.343],[-.456,.315,.153],[-.46,.362,-.086]);
  const tunnel=(u,v)=>offset(stack(u),v*(.13+.012*sin(PI*u)),.009*v,.018*v);
  surface(tunnel,ink,(u,v)=>.32*ramp(v,0,.54),38,8);
  line(t=>tunnel(t,1),mid,.49);line(t=>tunnel(t,.92),pearl,.79);
  stripe(t=>tunnel(t,1),t=>offset(tunnel(t,1),0,-.142,0),mid,t=>.14*ramp(t,0,.42));
  finish('Touch display, instruments and air outlets',3);

  // Door waist, one flush handle, embossed edge and a single sculpted sill.
  const waist = t=>[.451+.012*sin(PI*t),.778-.026*t-.009*sin(PI*t),mix(-.55,.89,t)];
  const door = (u,v)=>{
    const [x,y,z]=waist(u);
    return [x+.043*sin(PI*v)**.59-.021*(1-v)**6,
      mix(-.043+.019*u,y,v),z-.09*u**3*(1-v)+.028*(1-u)**2*(1-v)];
  };
  const sidefade = (u,v)=>.5+.5*ramp(u,0,.17);
  surface(door,(u,v)=>v<.17?mid:v>.75?glass:chrome,
    (u,v)=>sidefade(u,v)*(.22+.31*(v**4+(1-v)**4)),60,24);
  for(const v of [0,.081,.144,.789,.936,1])line(u=>door(u,v),ink,v===1?.88:v===0?.75:.48);
  line(v=>door(.898,v),ink,.75);line(v=>door(.035,v),ink,.41);
  stripe(u=>door(u,.90),u=>door(u,.934),pearl,.73);
  stripe(u=>door(u,.944),u=>door(u,.976),mid,.54);
  stripe(u=>door(u,.975),waist,ink,.69);line(u=>door(u,.986),pearl,.97);
  stripe(u=>door(u,.077),u=>door(u,.10),ink,.55);
  stripe(u=>door(u,.031),u=>door(u,.043),chrome,.91);
  stripe(u=>door(u,0),u=>offset(door(u,0),-.126,-.013,0),ink,.5);
  const floor=(u,v)=>[mix(-.362,.417,u),-.07+.016*Math.abs(2*u-1)**3,mix(-.516,1.05,v)];
  surface(floor,mid,(u,v)=>.27*ramp(u,0,.27),24,12);
  line(v=>floor(1,v),ink,.48);line(u=>floor(u,0),ink,.36);
  const inset=(u,v)=>{
    const [x,y,z]=door(.102+.626*u,.535+.085*u-.031*sin(PI*u));
    const bulge=sin(PI*u)**.61;
    return [x-.048-.094*v*bulge,y-.03*v*bulge,z];
  };
  surface(inset,mid,.52,36,5);
  stripe(t=>inset(t,1),t=>offset(inset(t,1),.009,-.069*sin(PI*t),0),ink,.42);
  line(t=>inset(t,1),ink,.72);line(t=>inset(t,.1),pearl,.9);
  const sweep=t=>offset(door(.06+.812*t,.74+.115*t-.058*sin(PI*t)),-.056,0,0);
  stripe(sweep,t=>offset(sweep(t),.003,-.039,0),ink,.39);
  stripe(sweep,t=>offset(sweep(t),0,.009,0),ice,.93);
  line(sweep,pearl,.94);
  const handle=frame([.482,.671,-.239],.16,.03,.014,-PI/2);
  fascia(handle,mid,.5);
  const latch=frame([.416,.609,.276],.154,.052,.022,-PI/2);
  fascia(latch,ink,.68);
  line(u=>latch.at(-.061+.122*u,.003,-.002),pearl,.89,1);
  const speaker=frame([.442,.453,.537],.166,.139,.059,-PI/2);
  fascia(speaker,mid,.35);
  for(let n=1;n<=4;n++)line(u=>speaker.rim(u,.16*n,-.002),pearl,.81,36);
  // Tinted side glass bounded exactly by the outer pillars.
  const glazing=(u,v)=>blend(blend(edge(0),inside(0),u),blend(edge(1),inside(1),u),v);
  surface(glazing,glass,(u,v)=>.072+.119*v**4);
  line(t=>glazing(t,1),mid,.39);
  surface((u,v)=>roof(.17+.71*u,.211+.725*v),glass,.105,28,10);
  line(t=>roof(.886,.216+.72*t),mid,.38);
  finish('Driver door, panoramic glass and sill',7);

  // Full front wheel arch. The inner body is open at the engine bay.
  const axle=1.394,cy=.171,r=.344;
  const crest = t=>[.46+.044*sin(PI*t)-.074*t**8,
    .752-.081*t-.068*t**4+.018*sin(PI*t),.89+1.044*t];
  const arch=t=>{
    const a=t*PI;
    return [.509+.006*sin(a),cy+.369*sin(a),axle-.373*cos(a)];
  };
  const wing=(u,v)=>{
    const low=arch(u),top=crest((low[2]-.89)/1.044);
    return offset(blend(low,top,v),.015*sin(v*PI),0,0);
  };
  surface(wing,mid,(u,v)=>.36+.16*sin(v*PI),64,10);
  const archLip=t=>offset(arch(t),-.008,.031*sin(PI*t),-.031*cos(PI*t));
  stripe(arch,archLip,chrome,.86,64);
  stripe(arch,t=>offset(arch(t),-.069,0,0),ink,.56,64);
  line(arch,ink,.95,72);line(archLip,ink,.55,72);
  stripe(t=>offset(arch(t),-.015,0,0),t=>offset(arch(t),-.256,.015*sin(PI*t),0),ink,.38,72);
  // Sculpted bonnet starts on the exact lower perimeter of the windshield.
  const bonnet=(u,v)=>{
    const [x0,y0,z0]=shield(u,0);
    const seam=.022*Math.exp(-Math.pow((u-.79)/.109,2))+.008*Math.exp(-Math.pow((u-.21)/.08,2));
    return [mix(x0,mix(cut,.386,u),v)+.023*u*sin(PI*v),
      mix(y0,.603+.024*(1-u*u),.38*v+.62*v**3)+seam*sin(PI*v),
      mix(z0,1.934+.141*(1-u**3),v)];
  };
  // Face of the bumper and sculpted grille on the cut side.
  const apron=(u,v)=>{
    const [x,y,z]=bonnet(u,1);
    return [x+.021*sin(PI*v)*u**6-.027*u**12*v**2, mix(y,.022-.03*u,v),
      z+.047*(1-Math.exp(-v*8))-.061*v**4+.012*sin(v*PI*3)];
  };
  const fore=(u,v)=>{
    const seam=blend(wing(1,v),apron(1,.707*(1-v)),u);
    const k=sin(PI*u);
    return offset(seam,.031*k,-.013*k*(1-v),.013*k);
  };
  const aft=(u,v)=>blend(door(1,.257+.743*v),wing(0,v),u);
  surface(fore,mid,.37,20,12);surface(aft,mid,.32,10,8);
  const noseFlank=t=>offset(blend([.489,-.012,axle+.376],apron(1,1),t),.043*sin(PI*t),0,.016*sin(PI*t));
  stripe(t=>fore(t,0),noseFlank,ink,.49);
  stripe(t=>aft(t,0),t=>blend(door(1,0),[.482,-.02,axle-.379],t),ink,.4);
  line(t=>blend(arch(0),[.482,-.02,axle-.379],t),ink,.87,1);
  line(t=>blend(arch(1),noseFlank(0),t),ink,.87,1);
  line(noseFlank,ink,.8);
  const shoulder=t=>t<.2?aft(t*5,1):t<.85?wing(Math.acos(T.MathUtils.clamp(1-2*(t-.2)/.65,-1,1))/PI,1):fore((t-.85)/.15,1);
  stripe(shoulder,t=>bonnet(1,t),mid,t=>.6-.2*sin(PI*t),50);
  line(shoulder,ink,.72,50);line(t=>bonnet(1,t),pearl,.87);
  // The headlight continues around the shoulder into the front lens.
  const lampSide=(t,v)=>fore(.08+.92*t,.89+.041*t-v*(.018+.163*t));
  surface(lampSide,rubber,.96,32,5);
  stripe(t=>lampSide(t,.1),t=>lampSide(t,.30),pearl,.99);
  line(t=>lampSide(t,.98),ink,.95);
  const intake=(t,v)=>fore(.27+.73*t,.02+.36*v+.076*t);
  surface(intake,rubber,.79,16,6);
  for(const v of [.14,.42,.7]){
   stripe(t=>intake(t,v),t=>intake(t,v+.069),ink,.87);
   line(t=>intake(t,v+.069),chrome,.96);
  }
  surface(bonnet,(u,v)=>u>.828?glass:mid,(u,v)=>fade(u)*(.242+.19*v),52,32);
  for(let u of [.17,.762,.934])line(v=>bonnet(u,v),ink,v=>.51*ramp(v,0,.21));
  stripe(t=>bonnet(.77,t),t=>bonnet(.81,t),pearl,t=>.66*sin(PI*t)**.44);
  line(u=>bonnet(u,1),ink,u=>.88*fade(u));
  stripe(u=>bonnet(u,1),u=>offset(bonnet(u,1),0,-.024,.011),ink,u=>.52*fade(u));
  surface(apron,mid,(u,v)=>.36*fade(u),42,18);
  line(v=>apron(1,v),ink,.53);
  line(u=>apron(u,1),ink,u=>.94*fade(u));
  stripe(u=>apron(u,.915),u=>apron(u,.976),ink,u=>.59*fade(u));
  stripe(u=>apron(u,.899),u=>apron(u,.91),pearl,.81);
  const grille=(u,v)=>{
    const start=.09+.038*u**3,end=.723-.084*u**3;
    return offset(apron((.573-.048*v)*u,mix(start,end,v)),0,0,.002);
  };
  surface(grille,rubber,(u,v)=>.94*fade(u),36,12);
  for(let k=0;k<=7;k++){
    const v=(k+.5)/8;
    stripe(t=>grille(t,v),t=>grille(t,v+.038),ink,t=>.68*fade(t),32);
    line(t=>grille(t,v),k===3?pearl:chrome,t=>.93*fade(t),32);
  }
  line(t=>grille(1,t),pearl,.92);
  stripe(t=>grille(.978,t),t=>grille(1,t),chrome,.95);
  for(const v of [0,1])stripe(t=>grille(t,v),t=>grille(t,.96*v+.02),chrome,.98);
  const led=(u,v)=>{
    const arc=.038*(1-cos(4*PI*u))*.5;
    return offset(apron(.57+.427*u,(1-v)*(.113-.036*u)+v*(.294-.047*u+arc)),0,0,.008);
  };
  surface(led,rubber,.79,36,4);
  for(const u of [.26,.65]){
   const projector=(t,q)=>led(u+.126*q*cos(2*PI*t),.5+.229*q*sin(2*PI*t));
   surface((t,v)=>projector(t,v),ink,.81,24,2);
   stripe(t=>projector(t,.78),t=>projector(t,1),pearl,.9,28);
  }
  stripe(t=>led(t,.096),t=>led(t,.224),pearl,.99);
  stripe(t=>led(t,.846),t=>led(t,.93),ice,.99);
  for(const v of [0,1])line(t=>led(t,v),ink,.91);
  stripe(t=>apron(.641+.30*t,.583-.042*t),t=>apron(.591+.36*t,.873-.037*t),rubber,.72);
  line(t=>apron(.66+.26*t,.638-.042*t),chrome,.94);
  // A shallow front undertray joins the bumper to the toe board. It
  // stays inboard of the tyre, flaring to meet the front spoiler.
  const pan=(u,v)=>{
    const end=apron(u,1);
    const flare=ramp(v,.66,1);
    return [mix(mix(-.38,.228,u),end[0],flare),
      mix(-.045,end[1],v*v),mix(1.05,end[2],v)];
  };
  surface(pan,mid,(u,v)=>.32*fade(u),32,16);
  line(t=>pan(1,t),ink,.5);
  line(t=>pan(.086,t),mid,.42);
  stripe(t=>pan(.036,t),t=>pan(.117,t),mid,t=>.21*sin(PI*t));
  // Rounded inner arch and engine-bay flanges are deliberately sparse,
  // so there is no dark block behind the driver at the side angle.
  stripe(arch,t=>offset(arch(t),-.266,0,0),mid,.14,54);
  line(t=>offset(arch(t),-.266,0,0),mid,.47,54);
  const beam=t=>[.177+.021*sin(PI*t),.37-.02*t,mix(1.064,2.00,t)];
  stripe(beam,t=>offset(beam(t),0,-.057,0),ink,.16);
  stripe(beam,t=>offset(beam(t),.059,0,0),chrome,.32);
  line(beam,mid,.32);
  finish('Bonnet, headlamps and front apron',9);
  // Trace the existing lens surfaces so the exterior lamp control is
  // visible from outside the cutaway, including when the road is offscreen.
  const lampStart=group.children.length;
  stripe(t=>lampSide(t,.10),t=>lampSide(t,.32),pearl,1);
  stripe(t=>led(t,.08),t=>led(t,.24),pearl,1);
  stripe(t=>led(t,.85),t=>led(t,.93),'#85e5ff',.78);
  for(const u of [.26,.65]){
    surface((t,v)=>led(u+.126*v*cos(2*PI*t),.5+.229*v*sin(2*PI*t)),'#c6efff',(t,v)=>1-.65*v,24,4);
  }
  finish('Exterior light strips',13);
  const headlight=group.children[lampStart];
  headlight.material.blending=T.AdditiveBlending;
  headlight.visible=false;
  // One low-profile tyre and a five-pair swept alloy, centred on the axle.
  function wheel(t,rad,x){
    return [x,cy+rad*sin(2*PI*t),axle+rad*cos(2*PI*t)];
  }
  const sections=[[.255,.226],[.248,.267],[.254,.311],[.269,.336],[.294,r],
    [.444,r],[.472,.334],[.484,.309],[.489,.271],[.482,.226]];
  for(let j=1;j<sections.length;j++){
    const [x0,r0]=sections[j-1],[x1,r1]=sections[j];
    stripe(t=>wheel(t,r0,x0),t=>wheel(t,r1,x1),j===5?rubber:ink,j===5?.69:.53,68);
  }
  for(const x of [.269,.467])line(t=>wheel(t,.336,x),rubber,.54,92);
  for(const x of [.317,.371,.423]){
    stripe(t=>wheel(t,r,x-.004),t=>wheel(t,r,x+.004),rubber,.64,96);
  }
  for(const x of [.253,.484])line(t=>wheel(t,.305,x),rubber,.32,96);
  for(const x of [.258,.48]){
    stripe(t=>wheel(t,.211,x),t=>wheel(t,.233,x),chrome,.78,68);
    line(t=>wheel(t,.233,x),rubber,.89,68);
    line(t=>wheel(t,.215,x),mid,.73,68);
  }
  stripe(t=>wheel(t,.215,.258),t=>wheel(t,.215,.48),ink,.27,68);
  stripe(t=>wheel(t,.177,.417),t=>wheel(t,.056,.417),mid,.57,96);
  for(const radius of [.093,.177])line(t=>wheel(t,radius,.417),ink,.43,84);
  stripe(t=>wheel(t,.196,.405),t=>wheel(t,.212,.405),rubber,.69,96);
  stripe(t=>wheel(t,.066,.303),t=>wheel(t,.066,.434),ink,.42,72);
  stripe(t=>wheel(t,.066,.303),t=>wheel(t,.015,.303),mid,.6,72);
  for(let i=0;i<5;i++){
    for(const s of [1,-1]){
      const spoke=(u,v)=>{
        const t=i*.2+s*(.049*u**1.32+.014)+(.021-u*.012)*(v-.5)*2;
        return wheel(t,.047+.171*u,.454+.026*u-.016*sin(v*PI));
      };
      surface(spoke,ink,.96,18,5);
      stripe(t=>spoke(t,0),t=>spoke(t,.37),pearl,.99,18);
      stripe(t=>spoke(t,1),t=>offset(spoke(t,1),-.027,0,0),rubber,.87,18);
      line(t=>spoke(t,1),rubber,.79,8);
    }
    stripe(t=>wheel(i*.2+.019*(2*t-1),.043,.477),
      t=>wheel(i*.2+.014*(2*t-1),.033,.477),rubber,.82,5);
  }
  stripe(t=>wheel(t,.061,.465),t=>wheel(t,0,.465),ink,.78,40);
  line(t=>wheel(t,.061,.465),rubber,.76,40);
  line(t=>wheel(t,.026,.468),pearl,.88,40);
  finish('Front axle  /  split-spoke alloy',11);
  const wheelParts=group.children.slice(lampStart+1);
  const hub=new T.Vector3(0,cy,axle);
  function roadAppearance(weather,driverView=false){
    headlight.visible=!!weather?.settings?.lamps;
    if(headlight.visible)headlight.material.opacity=Math.min(.93,headlight.material.opacity*2.4);
    // A cutaway lets exterior lamps project through the dashboard. At
    // the driver's eyes retain only the pair of internal cluster arrows.
    indicators.geometry.setDrawRange(driverView?clusterStart:0,Infinity);
    indicators.visible=!!weather?.hazardsOn;
    // The scrolling road and alloy share the same integrated script distance.
    // Rotate around the axle without rebuilding or changing the source mesh.
    for(const obj of wheelParts){
      obj.rotation.x=(weather?.distance??0)/r;
      obj.position.copy(hub).applyQuaternion(obj.quaternion).negate().add(hub);
    }
  }
  function mirror(name,center,w,h,r,depth,yaw,pitch,base) {
    const {rim,at}=frame(center,w,h,r,yaw,pitch);
    // Soft-sided housing and slim bezel, hollow to keep the view through it.
    const shell = (u,v)=>rim(u,Math.sqrt(1-v*v),depth*v);
    surface(shell,mid,(u,v)=>.53-.32*v,80,12);
    stripe(t=>rim(t), t=>rim(t,.902,-.002),ink,.73,80);
    stripe(t=>rim(t,.9), t=>rim(t,0),glass,.64,80);
    line(t=>rim(t),ink,.92,80);
    line(t=>rim(t,.9),pearl,.97,80);
    line(t=>shell(t,.34),mid,.65,80);
    const ax=at(0,0,.84*depth);
    const anchor=(u,v)=>{
      const a=2*PI*u;
      const p=blend(ax,base,v), k=.009+.012*v**4+.009*(1-v)**5;
      return [p[0]+k*cos(a),p[1],p[2]+k*sin(a)];
    };
    surface(anchor,ink,.28,16,9);
    line(t=>anchor(0,t),ink,.65,8);
    line(t=>anchor(.5,t),mid,.6,8);
    line(t=>anchor(t,1),ink,.52,24);
    finish(name,7);
    return (angle,y)=>at(w*.5*cos(angle),y,depth*sin(angle));
  }
  mirror('Interior mirror',[-.32,1.205,.5],.237,.074,.018,.031,-.205,.059,
    [-.31,1.25,.592]);
  const housing=mirror('Left mirror',[.554,.97,.592],.184,.107,.034,.065,.36,-.057,
    [.438,.756,.683]);
  // One luminous assembly, fixed to the body rather than the spinning axle.
  // Normal blending keeps the amber visible over both white LEDs and daylight.
  const indicatorStart=group.children.length;
  function ribbon(point,n=40){
    surface((u,v)=>point(u,2*v-.5),'#ff8300',(u,v)=>.58*sin(PI*v)**2,n,10);
    surface(point,(u,v)=>v===.5?'#fff3a7':Math.abs(v-.5)<=.25?'#ffb20e':'#ff6600',1,n,8);
  }
  const front=(u,v)=>led(u,.036+.306*v);
  const flank=(u,v)=>lampSide(u,.023+.41*v);
  // The lens and fender end at slightly different heights. Ease both
  // ribbons onto the same seam so their thin cores line up in close-up.
  for(const [a,b] of [[front,flank],[flank,front]])ribbon((u,v)=>{
    const end=a(1,v),other=b(1,v),k=.5*ramp(u,.73,1);
    return a(u,v).map((x,i)=>x+k*(other[i]-end[i]));
  });
  // Sweep from the outboard rim around the curved mirror cap.
  ribbon((u,v)=>housing(.045+1.94*u,.019*(v-.5)*(1-.7*u**5)),30);
  const clusterStart=faces.length;
  for(const s of [-1,1]){
    const arrow=(x,y)=>cluster.at(s*(.012+x),.036+y,-.003);
    stripe(t=>arrow(.015*t,-.005),t=>arrow(.015*t,.005),'#ffad17',1,1);
    stripe(t=>arrow(.015,.013*(2*t-1)),()=>arrow(.029,0),'#ffad17',1,1);
  }
  finish('Hazard lights · corner, mirror and cluster',16,true);
  const indicators=group.children[indicatorStart];
  indicators.visible=false;
  let opacity=.32;
  function setOpacity(value) {
    const a=T.MathUtils.clamp(value,0,1);
    opacity=a;
    group.visible=a>0;
    for (const m of materials) m.opacity=a;
  }
  function focus(span,height){
    // In a close inspection avoid projecting the road wheel and grille
    // through the dashboard, face or pedals. Restore on a wide orbit.
    indicators.material.opacity=ramp(opacity,0,.12)*ramp(span,1.25,1.48);
    for(const m of materials){
      const outside=/^(Front axle|Bonnet)/.test(m.name);
      const instruments=m.name.startsWith('Touch display');
      const tyre=m.name.startsWith('Front axle');
      const multiplier=tyre?(m.isLineBasicMaterial?.5:.77):1;
      const focus=outside?ramp(span,1.25,1.95):instruments?1.29:.22+.78*ramp(span,.45,1.36);
      const footwell=(1-ramp(height,.32,.54))*(1-ramp(span,.95,1.46));
      m.opacity=Math.min(1,opacity*multiplier*focus*(1-footwell));
    }
  }
  setOpacity(.32);
  return {group,setOpacity,focus,roadAppearance,dashPanel};
}
