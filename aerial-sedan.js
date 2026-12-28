// Original orthographic sedan illustration in centimetres. The origin is
// the midpoint between axles. Rasterize the static paintwork only once.
let shell;
function paint(){
 const surface=document.createElement('canvas');
 surface.width=900;surface.height=1740;
 const c=surface.getContext('2d');
 c.scale(3,3);c.translate(150,290);c.lineJoin='round';c.lineCap='round';
 function path(d,fill,edge,width=.6){
  const shape=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(shape)}
  if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke(shape)}
 }
 function gradient(x,y,a,b,...colors){
  const g=c.createLinearGradient(x,y,a,b);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
  return g;
 }
 function sides(draw){
  for(const sign of [-1,1]){c.save();c.scale(sign,1);draw(sign);c.restore()}
 }
 const ink='#0b1c2a',seam='#465763',chrome='#e1ecf3',light='#ffffffdb';
 const body='M0-238 C39-238 68-233 78-220 Q89-207 91-169 L93-139 91-77 90 78 93 141 Q93 208 84 232 Q76 251 0 254 Q-76 251-84 232 Q-93 208-93 141 L-90 78 -91-77 -93-139 -91-169 Q-89-207-78-220 C-68-233-39-238 0-238Z';
 for(const [x,y,blur,opacity] of [[7,10,42,.49],[1,3,14,.75]]){
  c.save();c.shadowColor='rgba(0,8,19,'+opacity+')';
  c.shadowBlur=blur;c.shadowOffsetX=3*x;c.shadowOffsetY=3*y;
  path(body,ink);c.restore();
 }
 path(body,gradient(-94,0,94,0,'#425364','#dfe9ef','#a5b6c4','#d6e1ea','#e8eff3','#c8d3dd','#8ea0b0','#bbcbd6','#303f4b'),ink,1.3);
 path(body,gradient(0,-238,0,254,'#263f5280','#add0ec06','#fafafa10','#151b2600','#6586a338','#2338457d'));
 path('M-65-222 Q0-241 65-222 L50-111 Q0-129-50-111Z',gradient(0,-230,0,-94,'#8fa2b2','#bdcbd5','#e7eff4','#c3d1db'));
 path('M-44-231 Q0-238 44-231 L40-224 Q0-229-40-224Z',ink);
 path('M-43-231 Q0-238 43-231',null,chrome,1.8);
 path('M-54-219 Q0-235 54-219',null,seam);
 sides(sign=>{
  // Hood fluting, fender highlights, swept LED clusters.
  path('M37-224 Q54-151 52-103 L71-106 Q59-141 48-221Z',gradient(44,-150,60,-155,'#405a6b55','#f6fbff','#a2b3c1'));
  path('M49-221 Q61-150 69-105 L80-75 87-158 Q86-212 72-219Z',gradient(60,-130,89,-132,chrome,'#7f94a4','#edf7ff'));
  path('M48-221 Q62-142 70-105 L80-88',null,seam,.7);
  path('M40-224 Q75-223 85-193 L79-212 Q69-225 46-228Z',ink,'#485764');
  path('M46-225 Q73-221 82-202 Q65-215 49-220Z',gradient(60,-224,64,-211,'#243545','#aac2d4','#2e4559'),ink,.7);
  path('M47-224 Q67-221 79-206 M56-219l4 4 M63-217l4 4',null,'#ecffff',1.8);
  path('M84-195 Q93-133 87-95 L87 100 Q94 156 85 214',null,light,1.3);
  path('M89-64 L89 94 M87-63 L87 94',null,'#1c344b98',.7);
  path('M74-93 L91-92 M77 27 L90 28 M75 123 Q86 108 91 104',null,seam,.7);
  for(const y of [6,88]){
   path('M87 '+y+'q4-3 4 2v13q-2 4-4 0z',seam);
   path('M89 '+y+'v13',null,chrome,1.7);
  }
  path('M81-81L94-68Q111-68 108-55 L93-54 81-66Z',ink,ink,1.6);
  path('M88-68Q110-70 108-57L94-56Z',gradient(94,-69,95,-56,'#405368',chrome,'#98a9ba','#384c5a'));
  path('M95-66Q105-66 107-61',null,light,1.2);
  if(sign===-1)path('M87-187Q85-6 87 130',null,light,1);
 });
 // Continuous window belt, inset roof glass and brushed aluminium rails.
 path('M-78-89 Q-64-114 0-115 Q64-114 78-89 Q89-23 80 114 L62 174 Q0 205-62 174 L-80 114 Q-89-23-78-89Z',
  gradient(-82,-28,84,55,'#263749','#0a1521','#283c4c','#071322','#425466'),seam,1);
 path('M-73-92 Q0-123 73-92 L62-21 Q0-35-62-21Z',gradient(-28,-28,-10,-110,'#101d2a','#293d4d','#577489','#1f2c3b'),ink,2);
 path('M-72-90 Q-31-109 49-98 L-47-24 -61-22Z','#a7d4ee14');
 path('M-68-88 Q0-115 68-88 M-56-92L8-100 55-94',null,'#07131d',1.4);
 path('M-60 123Q0 135 60 123L65 172 Q0 192-65 172Z',gradient(-12,120,4,185,'#071620','#365162','#192b39'),ink,2);
 for(let i=0;i<8;i++)path('M-57 '+(132+i*5)+' q57 12 114 0',null,'#b7d0de44',.38);
 sides(()=>{
  path('M79-82Q84-15 80 108L64 172 64 109 68 26 66-15Z',gradient(65,0,82,1,'#0a111c','#486277','#0d1926'),ink);
  path('M67 30L83 30M67 95L80 93',null,ink,6);
  path('M80-82Q89 18 80 111L63 174',null,chrome,1.3);
  path('M76-93L82-85 68-14Q66 74 69 117L78 172 60 191 58 115 59-15Z',gradient(60,0,76,0,'#687d90',chrome,'#b9ccdb','#f5fbff'),seam,.8);
  path('M64-19 Q59 53 64 120',null,'#344859',1);
 });
 path('M-66-22 Q0-35 66-22 L65 121 Q0 133-65 121Z',gradient(-65,58,65,58,'#8095a8','#d6e2eb','#f0f5f8','#cfdae2','#7c92a5'),seam);
 path('M-58-19Q0-29 58-19L58 80Q0 89-58 80Z',gradient(-47,-21,56,89,'#42586d','#112435','#1b3346','#385064','#111d28'),ink,2);
 path('M-57-17Q-10-25 39-20L-57 43Z M-57 49L45-20H52L-57 56Z','#d4e5f711');
 path('M-58 32Q0 27 58 32',null,ink,2.4);
 path('M-55-16Q0-25 55-16 M-55 34Q0 30 55 34',null,'#d7e8f055');
 path('M-3 104Q0 90 3 104L4 117Q0 121-4 117Z',gradient(-4,0,4,0,seam,'#fafcff','#698092'),seam,.5);
 path('M-25 173Q0 176 25 173',null,'#68272f',2.2);
 path('M-78 196Q-64 176-60 169Q0 192 60 169Q64 176 78 196L66 237Q0 249-66 237Z',gradient(0,176,0,245,'#98aabb','#ebf1f5','#bbc8d3','#778b9c','#4f6374'),seam);
 path('M-69 228Q0 240 69 228',null,light,2.4);
 path('M-66 241Q0 253 66 241',null,ink,1.5);
 sides(()=>{
  path('M86 200L82 227 Q76 240 36 241 L44 231Q73 229 86 200Z',gradient(71,216,78,235,'#250e19','#b92539','#581025'),ink,1);
  path('M83 214 Q78 233 42 236 M79 228L70 234',null,'#fb5760',1.9);
  path('M83 185L91 158',null,chrome,.9);
 });
 return surface;
}
export function drawSedan(c,state,light){
 shell??=paint();
 c.save();
 c.imageSmoothingQuality='high';
 c.drawImage(shell,-1.5,-2.9,3,5.8);
 c.scale(.01,.01);
 if(light){
  c.fillStyle='rgba(6,23,48,'+(.45*light)+')';
  c.beginPath();c.roundRect(-91,-232,182,480,32);c.fill();
 }
 const braking=state.brake>.01||state.emergency;
 if(braking||state.hazardsOn||light){
  c.lineCap='round';
  function beam(d,col,w){
   c.lineWidth=w;c.strokeStyle=col;c.stroke(new Path2D(d));
  }
  if(braking)beam('M-23 173Q0 176 23 173','#ff4336',3);
  for(const sign of [-1,1]){
   c.save();c.scale(sign,1);
   if(braking){
    beam('M83 214 Q78 233 42 236','#ff292e55',12);
    beam('M83 214 Q78 233 42 236','#ff564a',4);
    beam('M83 214 Q78 233 42 236','#fff0e4',1.3);
   }
   if(light)beam('M47-224 Q67-221 79-206','#f1ffff',3);
   if(state.hazardsOn){
    beam('M94-62 L106-60 M82 222 Q75 232 56 232 M70-217L79-205','#ffab14',5);
    beam('M94-62 L106-60 M82 222 Q75 232 56 232 M70-217L79-205','#fff090',2);
   }
   c.restore();
  }
 }
 c.restore();
}
