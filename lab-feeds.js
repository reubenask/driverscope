// Render inset cameras on one shared shadow pass. The source is the
// WebGL drawing buffer, which can be much larger than its CSS dimensions.
export function renderFeeds(stage,pose,cameras,canvases,annotate,lightInset){
 const screen=document.getElementById('webgl');
 const width=Math.max(16,16*Math.floor(Math.min(screen.clientWidth,screen.clientHeight*16/9,640)/16));
 const box={x:0,y:0,width,height:width*9/16};
 const sensors=cameras.map(camera=>({camera,volume:{}}));
 stage.render(pose,cameras.map(()=>box),{sensors,showVolume:false,lightInset,onFrame(i,source,ratio){
  const canvas=canvases[i],ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(source,0,0,Math.round(width*ratio),Math.round(box.height*ratio),0,0,canvas.width,canvas.height);
  annotate?.(i,ctx);
 }});
}
