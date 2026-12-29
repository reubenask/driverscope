// Illustrative forward view. Only the lane markings and roadside fixtures
// follow scripted distance. Lighting, weather and wind never feed the vehicle.
const layers = new WeakMap();
const H = 57; // horizon in a 100-unit-high frame
const clamp = x => Math.max(0,Math.min(1,x));
function hash(i) {
  i = Math.imul(i ^ (i >>> 16),0x7feb352d);
  i = Math.imul(i ^ (i >>> 15),0x846ca68b);
  return ((i ^ (i >>> 16)) >>> 0)/4294967296;
}
function noise(x) {
  const i = Math.floor(x), t = x-i;
  return hash(i)+(hash(i+1)-hash(i))*t*t*(3-2*t);
}
function blend(a,b,f) {
  return 'rgb('+a.map((x,i)=>Math.round(x+(b[i]-x)*f)).join(',')+')';
}
function gradient(c,y1,y2,...colors) {
  const g = c.createLinearGradient(0,y1,0,y2);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}
function glow(c,x,y,r,color,stretch=1) {
  c.save(); c.translate(x,y); c.scale(stretch,1);
  const g = c.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle = g; c.fillRect(-r,-r,2*r,2*r); c.restore();
}
function area(c,color,...points) {
  c.beginPath(); c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath(); c.fillStyle=color; c.fill();
}
function line(c,color,width,x,y,a,b) {
  c.strokeStyle=color; c.lineWidth=width;
  c.beginPath(); c.moveTo(x,y); c.lineTo(a,b); c.stroke();
}
function layer(canvas) {
  const buffer = document.createElement('canvas');
  buffer.width=canvas.width; buffer.height=canvas.height;
  // Keep the cached landscape rasterization stable on reverse seek.
  // GPU path antialiasing can round cloud and ridge edges differently
  // after a weather change. The moving road keeps its normal renderer.
  const c = buffer.getContext('2d',{willReadFrequently:true});
  c.scale(canvas.height/100,canvas.height/100);
  return c;
}

// Static terrain and light fields are cached separately from moving weather.
function landscape(canvas,w,s,moving) {
  const c=layer(canvas), m=w/2;
  const day=clamp((s.altitude+14)/36), snow=s.snow/100, wet=s.rain/100;
  const cover=Math.max(.8*wet,.8*snow,s.cloud/100);
  const warm=clamp(1-Math.abs(s.altitude-3)/16)*(1-cover);
  const az=((s.azimuth+180)%360)-180;
  const sunX=m+w*az/110, sunY=H-4.4*Math.sqrt(Math.max(0,s.altitude))-13;
  const dusk=s.period==='Dusk';
  const top=blend([8,17,42],[65,147,203],day);
  const low=blend([81,108,147],[231,244,249],day);
  c.fillStyle=gradient(c,0,H,top,low); c.fillRect(0,0,w,H+1);
  c.globalAlpha=clamp(warm*1.3);
  c.fillStyle=gradient(c,0,H,dusk?'#85518d':'#6a9bcd',dusk?'#ff7856':'#ffc68d','#ffe4ac');
  c.fillRect(0,0,w,H+1);
  c.globalAlpha=(1-day)*(1-cover)*(1-warm);
  for(let i=1;i<160;i++) {
    const size=.1+hash(i+80)*.65;
    c.fillStyle='#c5e5ff'; c.fillRect(hash(i)*w,hash(i+30)*46,size,size);
  }
  c.globalAlpha=1;
  // Sun altitude is compressed into the shallow panoramic field.
  if(Math.abs(az)<75 && s.altitude>-2) {
    c.globalAlpha=(1-cover*.8)*clamp((s.altitude+2)/3);
    glow(c,sunX,sunY,63,'#fff6bfbd',1.6);
    glow(c,sunX,sunY,19,'#fff2b8');
    c.fillStyle='#fffce8'; c.beginPath(); c.arc(sunX,sunY,5,0,Math.PI*2); c.fill();
  }
  c.globalAlpha=cover*.92;
  c.fillStyle=gradient(c,0,H,blend([26,37,53],[112,127,142],day),low);
  c.fillRect(0,0,w,H+1); c.globalAlpha=1;

  // Fixed, seeded banks of high clouds with wind-driven drift.
  const clouds=layer(canvas);
  clouds.fillStyle=blend([88,101,127],[255,254,249],day);
  for(let i=1;i<=32;i++) {
    const x=hash(i+30)*w,y=hash(i+80)*40+4, scale=hash(i)*1.7+.3;
    clouds.globalAlpha=(.065+.31*cover)*hash(i+70);
    clouds.beginPath();
    for(let j=1;j<=18;j++) {
      const a=x+(hash(i*73+j)-.5)*48*scale,b=y+(hash(i*41+j)-.5)*3.3*scale;
      clouds.moveTo(a,b); clouds.ellipse(a,b,(3+hash(i*93+j)*13)*scale,
        (.55+hash(i*57+j)*1.6)*scale,0,0,Math.PI*2);
    }
    clouds.fill();
  }

  const ground=layer(canvas);
  for(let k=0;k<4;k++) {
    const col=blend([[55,75,107],[37,56,85],[23,38,61],[11,23,37]][k],
      [[158,183,197],[117,151,164],[75,116,125],[43,84,81]][k],day);
    const ridge=x=>{
      const a=42*k+x/45;
      return H+1-(1-.23*k)*(.18+.82*clamp(Math.abs(x-m)/(.36*w)))*
        (14+noise(a)*22+noise(a*4)*7+noise(a*16)*3+hash(Math.floor(x*2))*1.6);
    };
    ground.fillStyle=col;
    ground.beginPath(); ground.moveTo(0,H+2);
    for(let x=0;x<=w+1;x+=.5)ground.lineTo(x,ridge(x));
    ground.lineTo(w+1,H+2); ground.fill();
    if(k<2) {
      // Sunlit ridge highlights.
      for(let x=0;x<w;x+=.5) {
        const y=ridge(x), lit=clamp((ridge(x+(sunX<x?-5:5))-y)/7);
        ground.globalAlpha=lit*day*(.6+.4*snow);
        ground.fillStyle='#fcfbec';
        ground.fillRect(x,y,.6,1+lit*(3+hash(x*2)*5));
      }
      ground.globalAlpha=1;
    }else if(k===2) {
      ground.fillStyle='#ffda92'; ground.globalAlpha=1-day;
      for(let j=1;j<210;j++) {
        const x=hash(j+625)*w; ground.fillRect(x,ridge(x)+hash(j)*7+1,.9,.55);
      }
      ground.globalAlpha=1;
    }else {
      for(let j=1;j<=w*1.25;j++) {
        const x=hash(j+84)*w,y=ridge(x)+2,h=(2+hash(j)*10)*Math.abs(x-m)/m;
        area(ground,col,x-h*.23,y,x,y-h,x+h*.23,y);
      }
    }
  }
  const verge=blend([12,23,30],[92,120,83],day);
  ground.fillStyle=gradient(ground,H,100,verge,blend([9,14,28],[39,63,61],day));
  ground.fillRect(0,H,w,43);
  if(snow) {
    ground.globalAlpha=clamp(snow*1.5);
    ground.fillStyle=gradient(ground,H,100,blend([43,59,75],[177,195,202],day),
      blend([72,93,111],[230,240,245],day));
    ground.fillRect(0,H,w,43); ground.globalAlpha=1;
  }
  // Low brush at the outer verge.
  ground.fillStyle=blend([15,25,40],[61,99,85],day);
  for(let i=1;i<700;i++) {
    const x=w*hash(i+77), edge=Math.abs(x-m)/m;
    if(edge<.18)continue;
    ground.globalAlpha=edge*(.5+hash(i+189)*.45);
    ground.fillRect(x,H+1,1+hash(i)*3,-(1+hash(i+390)*3));
  }
  ground.globalAlpha=1;
  const stripe=blend([130,156,182],[249,248,232],day);
  const scene={sky:c.canvas,clouds:clouds.canvas,ground:ground.canvas,day,sunX,sunY,cover,stripe};
  // Keep the static pavement cached for existing studies. A lane exercise
  // must project its pavement every frame without rebuilding the landscape.
  if(!moving)pavement(ground,w,s,scene,m,m);
  return scene;
}

function pavement(ground,w,s,{day,stripe,sunX},vanish,near) {
  const m=w/2,wet=s.rain/100;
  const asphalt=gradient(ground,H,100,blend([58,69,92],[163,176,182],day),
    blend([28,37,54],[90,105,117],day),blend([13,20,36],[57,67,79],day));
  area(ground,asphalt,vanish,H,near-205,100,near+205,100);
  if(wet>0) {
    ground.globalAlpha=wet;
    glow(ground,m+(sunX-m)*.4,75,36,'#f5e5c995',1.12);
    ground.globalAlpha=1;
  }
  // Headlight wash along the near carriageway.
  if(s.lamps) {
    ground.globalAlpha=.8-.6*day;
    for(const sign of [-1,1])glow(ground,m+sign*36,90,25,'#d2e8ff9c',2.45);
    ground.globalAlpha=1;
  }
  for(const sign of [-1,1]) {
    area(ground,stripe,vanish,H,near+sign*148,100,near+sign*152,100);
    area(ground,blend([36,43,63],[120,131,136],day),vanish,H,near+sign*181,100,near+sign*185,100);
  }
}

function road(c,w,d,s,scene,lane) {
  const {day,stripe}=scene, f=w*.46;
  // Camera on the vehicle centreline, 1.5 m above the road. Project
  // right-positive world coordinates into the vehicle's forward view.
  const offset=lane?.offset??0,heading=lane?.heading??0;
  const cos=Math.cos(heading),sin=Math.sin(heading);
  const m=w/2-f*sin/cos,near=m-offset*(100-H)/(1.5*cos);
  const scale=(x,z)=>f/Math.max(1,z*cos+(x-offset)*sin);
  const project=(x,k)=>m+(x-offset)*k/cos;
  // Match the WebGL lane centres, paint width and dashed-line phase.
  const half=lane?1.8:1.745,paint=lane ? .068 : .075;
  if(lane)pavement(c,w,s,scene,m,near);
  const post=blend([23,33,47],[68,83,93],day);
  const rail=blend([54,67,90],[157,171,177],day);
  for (const side of [-1,1]) {
    // Project each dash independently. Clip at the near plane.
    for(let z=(lane?181.25:180)-d%10;z>-4;z-=10) {
      const a=scale(side*half,z+(lane?3.5:4)), b=scale(side*half,z);
      if(H+a*1.5>=100)continue;
      const inner=side*(half-paint),outer=side*(half+paint);
      area(c,stripe,project(inner,a),H+a*1.5,project(inner,b),H+b*1.5,
        project(outer,b),H+b*1.5,project(outer,a),H+a*1.5);
    }
    for(let z=100-d%5;z>1;z-=5) {
      const a=scale(side*6.9,z),x=project(side*6.9,a);
      if(x<0||x>w)continue;
      line(c,post,a*.1,x,H+a*.67,x,H+a*1.5);
      c.fillStyle=s.lamps?'#ffcb79':stripe;
      c.fillRect(x-a*.055,H+a*.55,a*.11,a*.15);
    }
    area(c,rail,m,H,near+side*395,100,near+side*280,100);
    line(c,post,1,m,H,near+side*280,100);
    line(c,stripe,.6,m,H,near+side*395,100);
    // Stagger the streetlights along the two verges.
    for(let z=320-(d+(side<0?20:0))%40;z>1;z-=40) {
      const a=scale(side*7.5,z),x=project(side*7.5,a),b=x-side*2.1*a,y=H-a*5.25;
      if((x<-a||x>w+a)&&y<-20)continue;
      line(c,post,.28+a*.096,x,H+.7*a,x,y+a*.69);
      line(c,post,.28+a*.096,x,y+a*.69,b,y);
      line(c,post,.5+a*.19,b,y,b+side*.87*a,y);
      if(s.lamps) {
        glow(c,b+side*.32*a,y+.14*a,a*1.6,'#ffac46ad');
        line(c,'#fff1c2',.6+a*.11,b,y+a*.11,b+side*.8*a,y+a*.11);
        if(s.rain>0) {
          c.globalAlpha=s.rain/100;
          glow(c,b,H+a*4.8,a*1.85,'#ffe398a3',.19);
          c.globalAlpha=1;
        }
      }
    }
  }
}
function weather(c,w,s,time,{day,sunX,sunY,cover},travel) {
  if(s.glare && s.altitude>-2) {
    c.globalAlpha=(s.glare/100)*(1-cover*.8)*clamp((s.altitude+2)/3);
    glow(c,sunX,sunY,104,'#fff2c7',1.8);
    glow(c,sunX,sunY,6,'#fffde7',18);
    c.globalAlpha=1;
  }
  const haze=clamp(s.fog/100+.2*s.rain/100+.3*s.snow/100);
  if(haze) {
    const col=blend([84,100,117],[221,228,231],day);
    const mist=a=>col.replace('rgb(','rgba(').replace(')',','+a+')');
    const g=c.createLinearGradient(0,0,0,100);
    g.addColorStop(0,mist(.56*haze)); g.addColorStop(.35,mist(.8));
    g.addColorStop(H/100,col); g.addColorStop(.7,mist(.6)); g.addColorStop(1,mist(.08));
    c.globalAlpha=haze; c.fillStyle=g; c.fillRect(0,0,w,100);
    c.globalAlpha=1;
  }
  if(!(s.snow||s.rain))return;
  for(const snow of [false,true]) {
    const count=(snow?s.snow:s.rain)*w/140,wind=s.wind/100;
    c.fillStyle='#fff'; c.strokeStyle='#deeeff'; c.lineWidth=.55;
    c.beginPath();
    for(let i=1;i<=count;i++) {
      const r=hash(i+293), speed=(.4+r)*(snow?28:135);
      // Accumulate wind as in 360°. Using the current gust for all elapsed
      // seconds makes drops shoot sideways while a late storm fades in.
      const x=(hash(i+911)*w+travel*.01*speed*.45+(snow?Math.sin(i+time)*2:0)+w)%(w+6)-3;
      const y=(hash(i+813)*114+time*speed)%114-8;
      if(snow)c.fillRect(x,y,.4+r,.4+r);
      else { c.moveTo(x,y); c.lineTo(x+speed*.016*wind,y+speed*.034); }
    }
    if(!snow) {c.globalAlpha=.55; c.stroke(); c.globalAlpha=1}
  }
}
export function drawRoad(canvas,s,time,distance,travel=time*s.wind,lane) {
  const c=canvas.getContext('2d'),w=canvas.width/canvas.height*100;
  const key=[canvas.width,canvas.height,!!lane,s.period,s.altitude,s.azimuth,s.cloud,s.rain,s.snow,s.lamps].join('/');
  let scene=layers.get(canvas);
  if(scene?.key!==key) {
    scene=landscape(canvas,w,s,!!lane); scene.key=key; layers.set(canvas,scene);
  }
  c.save();
  c.setTransform(canvas.height/100,0,0,canvas.height/100,0,0);
  c.drawImage(scene.sky,0,0,w,100);
  const drift=(travel*.04)%w;
  c.drawImage(scene.clouds,drift,0,w,100);
  if(drift)c.drawImage(scene.clouds,drift-w,0,w,100);
  c.drawImage(scene.ground,0,0,w,100);
  road(c,w,distance,s,scene,lane);
  weather(c,w,s,time,scene,travel);
  c.restore();
}
