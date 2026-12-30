import * as T from 'three'

// Droplets cling to the simulated windscreen, independent of the street.
// A periodic cleared arc leaves the centre clearer than the edges.
export function windscreenRain(scene){
 const material=new T.ShaderMaterial({
  uniforms:{amount:{value:0},elapsed:{value:0}},transparent:true,depthWrite:false,
  vertexShader:`varying vec2 sheet;
   void main(){
    sheet=position.xy;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`varying vec2 sheet;
   uniform float amount,elapsed;
   float random(vec2 p){return fract(sin(dot(p,vec2(125.1,83.5)))*4391.42);}
   vec2 bead(vec2 pos,float grid){
    vec2 g=pos*grid;
    vec2 id=floor(g);
    float v=random(id);
    vec2 q=fract(g)-vec2(.24+.52*random(id+9.3),.25+.5*random(id+1.6));
    q.y*=.87;
    float r=length(q)/(.05+.16*v);
    float edge=max(.05,fwidth(r));
    float interior=1.-smoothstep(.85-edge,1.+edge,r);
    float highlight=1.-smoothstep(.0,.54+edge,length(q/ (.05+.16*v)-vec2(.24,-.44)));
    float a=smoothstep(.57,1.,v)*smoothstep(.1,.65,abs(sin(v*31.+elapsed*.83)));
    return vec2(interior,highlight)*a;
   }
   void main(){
    vec2 b=bead(sheet,39.)+bead(sheet*1.3,64.)*.78;
    float phi=atan(sheet.y+.58,sheet.x+.52);
    float sweep=.34+1.88*(.5-.5*cos(elapsed*3.48));
    float reached=smoothstep(.28,.44,phi)*(1.-smoothstep(2.,2.32,phi));
    float wet=1.-reached*(1.-smoothstep(.98,1.31,length(sheet+vec2(.52,.58))))*
      (.52+.44*(1.-smoothstep(.04,.44,abs(phi-sweep))));
    float alpha=amount*wet*(b.x*.49+b.y*.48);
    gl_FragColor=vec4(mix(vec3(.015,.048,.077),vec3(1.),min(1.,b.y*3.8)),alpha);
    #include <colorspace_fragment>
   }`
 })
 const pane=new T.Mesh(new T.PlaneGeometry(3.1,1.64),material)
 pane.renderOrder=5
 scene.add(pane)
 return (ego,heading,t,rain)=>{
  pane.visible=rain>0
  if(!pane.visible)return
  pane.position.set(ego+Math.sin(heading)*.97,1.35,-Math.cos(heading)*.97)
  pane.rotation.y=-heading
  material.uniforms.amount.value=rain*.01
  material.uniforms.elapsed.value=t
 }
}
