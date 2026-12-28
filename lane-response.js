// Illustrative path error relative to the nominal scripted steering path.
// The same gradual deviation is applied in Manual and Pedal Support.
// Distances are metres. Positive offset, heading and steering are rightward.
export const laneWidth=3.6,tyreSpan=1.8,wheelbase=2.9;
const step=.25,ratio=15,rad=Math.PI/180;
const clamp=(x,low,high)=>Math.max(low,Math.min(high,x));
const smooth=t=>{const u=clamp(t,0,1);return u*u*(3-2*u)};

// 100 m raised-cosine excursion, alternating sides every 150 m. It is
// deliberately independent of weather, hand contact and gaze.
function reference(d){
 const u=((d-75)%150)/100,sign=Math.floor((d-75)/150)%2?-1:1;
 if(u<=0||u>=1)return {x:0,slope:0};
 const x=2*Math.PI*u;
 return {x:sign*.55*(1-Math.cos(x)),slope:sign*1.1*Math.PI/100*Math.sin(x)};
}
function observe({d,y,psi},mode){
 const assisted=mode==='Pedal Support',pilot=mode==='Manual'||assisted;
 const ref=pilot?reference(d):{x:0,slope:0};
 const offset=ref.x+y,heading=Math.atan(ref.slope+psi);
 // Outermost tyre at either axle, relative to the painted line centre.
 const extent=tyreSpan/2*Math.cos(heading)+wheelbase/2*Math.abs(Math.sin(heading));
 const clearance=laneWidth/2-Math.abs(offset)-extent;
 const edge=1-smooth((clearance-.31)/.36);
 const gain=.0017+.007*edge,damping=.055+.097*edge;
 // Only Pedal Support can add a steering command. When assistance ends
 // the scripted trajectory blends back to its own path in advance().
 const curvature=assisted?-.002*y-.07*psi-gain*offset-damping*Math.tan(heading):0;
 // Saturate the added steering, separately from the original command.
 const correction=clamp(ratio*Math.atan(wheelbase*curvature),-6*rad,6*rad);
 return {modeled:pilot,offset,heading,clearance,assisted,edge:assisted&&clearance<=.5,
  crossed:clearance<0,correction,side:offset<0?'left':'right'};
}

// March along distance, independent of display rate and seek pattern.
// Retain fractional steps only at real mode changes, never on a redraw.
export function laneResponse(initial){
 let mode=initial,base={d:0,y:0,psi:0};
 function advance(from,d){
  const ds=d-from.d;
  if(mode!=='Pedal Support'){
   // Critically damped interpolation of residual displacement and slope
   // after a handover. This is purely a path blend, never a wheel input.
   const k=.07,b=from.psi+k*from.y,decay=Math.exp(-k*ds);
   return {d,y:(from.y+b*ds)*decay,psi:(from.psi-k*b*ds)*decay};
  }
  const {correction}=observe(from,mode);
  const turn=ds*Math.tan(correction/ratio)/wheelbase;
  return {d,y:from.y+ds*(from.psi+turn/2),psi:from.psi+turn};
 }
 function at(d){
  if(d<base.d-1e-7)throw Error('Rewind the lane response with a new run cursor');
  while(base.d+step<=d)base=advance(base,base.d+step);
  return advance(base,d);
 }
 return {
  change(d,next){
   if(mode===next)return;
   const before=observe(at(d),mode);
   const ref=next==='Manual'||next==='Pedal Support'?reference(d):{x:0,slope:0};
   base={d,y:before.offset-ref.x,psi:Math.tan(before.heading)-ref.slope};
   mode=next;
  },
  sample(d){return observe(at(d),mode)}
 };
}
