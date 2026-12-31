// Forward distance s in metres from the junction. The exit follows exactly
// the same alignment in reverse. Both joins have zero lateral velocity.
export function slipX(exit,s){
 const t=exit?-s:s
 if(t<0)return 13+.2*t*t/Math.hypot(t,38)
 if(t>=70)return 9.35
 const u=t/70
 return 13-3.65*u*u*(3-2*u)
}
