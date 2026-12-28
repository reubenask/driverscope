import {observer} from './environment-views.js';

// Keep both resting hands in frame as they drop from the rim to the lap.
// The passenger-side angle also separates the eyes from the steering wheel.
const angle={
 id:'WarningDriver',title:'Driver response',view:'torso',dir:[-.983,.26,.634],
 center:[0,.812,.147],span:1.06,fit:1.12,fov:28
};

export function warningScene(stage,host,invalidate){
 const view=observer(angle,host,invalidate);
 const {pane,surface,controls}=view;
 pane.querySelector('span').remove();
 pane.style.cssText='position:absolute;inset:0;background:radial-gradient(ellipse at 48% 42%,#fff,#dde8ef)';
 for(const layer of pane.querySelectorAll('canvas')){
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%';
 }
 const resize=new ResizeObserver(invalidate);
 resize.observe(surface);
 const {belt,seat,camModel}=stage;
 const visible=[belt.visible,seat.visible,camModel.visible];
 belt.visible=seat.visible=true;
 camModel.visible=false;
 return {
  draw({pose:state,distance,eyesAway}){
   const pose=stage.driver.pose(state);
   stage.pedals.setPose(state);
   view.fitView();
   stage.renderObservers(pose,[view],null,distance,true);
   view.track(pose,state,eyesAway,true,{gaze:true});
  },
  reset:view.reset,
  close(){
   resize.disconnect();
   controls.dispose();
   pane.remove();
   [belt.visible,seat.visible,camModel.visible]=visible;
  }
 };
}
