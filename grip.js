// Scripted grip values are independent for the two arms. A manual selection
// eases from the pose on screen, even if the scenario clock is paused.
export const grips = {
 on:    {name:'Both on',   leftRelease:0, rightRelease:0},
 left:  {name:'Left off',  leftRelease:1, rightRelease:0},
 right: {name:'Right off', leftRelease:0, rightRelease:1},
 both:  {name:'Both off',  leftRelease:1, rightRelease:1}
};

export function handOff(state,side){
 return state[side+'Release']>.12;
}
export function gripId(state){
 const l=handOff(state,'left'),r=handOff(state,'right');
 return l?(r?'both':'left'):(r?'right':'on');
}
export const gripName=state=>grips[gripId(state)].name;

export function gripControl(){
 let mode='timeline',blend=null;
 function select(next,from,start,duration=720){
  if(next!=='timeline'&&!grips[next])throw Error('Unknown wheel contact mode');
  mode=next;
  // When swapping hands, re-establish contact before lifting the other.
  // Otherwise the interpolation itself manufactures a two-hand lapse.
  const swap=(next==='left'&&gripId(from)==='right')||(next==='right'&&gripId(from)==='left');
  blend={from,start,duration,swap};
 }
 function apply(s,now){
  const target=mode==='timeline'?s:grips[mode];
  let t=1;
  if(blend){
   t=blend.duration?Math.max(0,Math.min(1,(now-blend.start)/blend.duration)):1;
   if(t===1)blend=null;
  }
  for(const key of ['leftRelease','rightRelease']){
   const u=blend?.swap?Math.max(0,Math.min(1,2*t-target[key])):t;
   const k=u*u*(3-2*u);
   s[key]=blend?blend.from[key]+(target[key]-blend.from[key])*k:target[key];
  }
  // When neither hand drives the rim, ease it back to centre after release.
  const free=Math.max(0,Math.min(1,(Math.min(s.leftRelease,s.rightRelease)-.25)/.65));
  s.steer*=1-free*free*(3-2*free);
  return s;
 }
 return {select,apply,get mode(){return mode},get moving(){return Boolean(blend)}};
}
