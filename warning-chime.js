// A short non-musical dashboard notification. Both strikes have the same
// pitch and timbre. Urgency changes their recurrence, never the volume.
// Two slow pulses per chime. Even at double speed the light stays at or
// below 2.5 Hz. The message and the central glyph never disappear.
export const intervals={request:3,escalated:2,direct:1.6,braking:1.6};
export function pulseIntensity(phase,age,pulse){
 const period=intervals[phase]/2;
 return period&&pulse ? .5+.5*Math.cos(2*Math.PI*age/period) : 1;
}
export function warningChime(update){
 const Engine=window.AudioContext||window.webkitAudioContext;
 let context,bus,enabled=!!Engine,failed=false,previous='';
 function status(){update(enabled,!!Engine&&!failed)}
 function silence(){
  previous='';
  if(!bus)return;
  const now=context.currentTime;
  bus.gain.cancelScheduledValues(now);
  bus.gain.setTargetAtTime(0,now,.008);
  bus=null;
 }
 function unavailable(){failed=true;enabled=false;silence();status()}
 // Browsers need a user gesture to open an audio output.
 function unlock(){
  if(!enabled)return;
  try{
   context??=new Engine();
   if(context.state!=='running')context.resume().catch(unavailable);
  }catch{unavailable()}
 }
 function sound(){
  if(!bus){
   bus=context.createGain();
   bus.connect(context.destination);
  }
  for(const [offset,strength] of [[0,1],[.18,.74]]){
   const t=context.currentTime+offset+.006;
   for(const [hz,level] of [[730,.066],[1460,.009]]){
    const env=context.createGain(),tone=context.createOscillator();
    tone.frequency.value=hz;
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(strength*level,t+.014);
    env.gain.exponentialRampToValueAtTime(.0001,t+.32);
    tone.connect(env);env.connect(bus);
    tone.start(t);tone.stop(t+.34);
   }
  }
 }
 function play(phase,elapsed){
  if(!intervals[phase]||!enabled||document.hidden){silence();return}
  if(context?.state!=='running')return;
  const id=phase+'-'+Math.floor(elapsed/intervals[phase]);
  if(id===previous)return;
  silence();previous=id;sound();return true;
 }
 status();
 return {unlock,play,silence,toggle(){
  enabled=!enabled;
  if(enabled)unlock();else silence();
  status();
 },close(){silence();context?.close().catch(()=>{})}};
}
