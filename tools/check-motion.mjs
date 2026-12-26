// Deterministic camera and animation proofing. Instrument a private build so
// each sample passes through the same rig, renderer, HUD and UI as playback.
import {build} from 'esbuild';
import fs from 'node:fs';
import {studioBrowser} from './studio.mjs';
import assert from 'node:assert/strict';
const label=process.argv[2]||'motion';
const dir='tools/.checks/'+label;
fs.mkdirSync(dir,{recursive:true});
const read=name=>fs.readFileSync(name,'utf8');
const file=read('DriverScope.html');
const {outputFiles:[script]}=await build({stdin:{resolveDir:process.cwd(),contents:read('app.js').replace('requestAnimationFrame(tick)','')+`
window.proof=({id,t,angle,altitude=12,show=true,reset=true})=>{
 playing=false;
 if(reset){syncView(id);stage.setup(id,true)}
 if(angle!==undefined){
   const a=angle*Math.PI/180,b=altitude*Math.PI/180;
   const r=stage.camera.position.distanceTo(stage.controls.target);
   stage.camera.position.set(Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)).multiplyScalar(r).add(stage.controls.target);
   stage.controls.update();
 }
 showTracking(show);
 setTime(t);tick(performance.now());
};`},bundle:true,write:false,format:'iife',target:'es2021',plugins:[{
 name:'gaze-origin',setup(builder){
  // Observe the actual projected ray without changing the shipping player.
  builder.onLoad({filter:/\/overlay\.js$/},({path})=>{
   const source=read(path),needle='const start=P(fromEye);';
   assert.ok(source.includes(needle),'Update the gaze projection probe');
   return {contents:source.replace(needle,needle+'window.gazeStart=start.slice(0,2);')};
  });
 }
}]});
const html=file.slice(0,file.lastIndexOf('<script>'))+'<script>'+script.text.replaceAll('</script','<\\/script')+'</script></body></html>';
const browser=await studioBrowser(),errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,500))});
 await page.setContent(html,{timeout:90000});
 await page.waitForSelector('[data-ready=yes]',{timeout:60000});
 await page.addStyleTag({content:'*{transition:none!important}'});
 const grab=async(name,id='orbit',t=0,angle,altitude,show=true)=>{
  await page.evaluate(x=>window.proof(x),{id,t,angle,altitude,show});
  await page.screenshot({path:dir+'/'+name+'.png'});
 };
 if(!process.argv.includes('--temporal')){
  await grab('main');
  for(const angle of [-115,-90,-26,12,68,125,171])await grab('angle'+angle,'orbit',0,angle,12,false);
  await grab('mirror','torso',5.45);await grab('forward','face',0);
  await grab('face','face',13.6);await grab('eyes','eyes',26.84);
  await grab('hands','hands',21.75);
  await grab('top','top',0);
  await grab('instruments','torso',17.5);await grab('dash','sensor',5.45);
  await grab('closure','face',26.84);await grab('reopen','orbit',28.5);
  await grab('transfer','pedals',31.5);await grab('foot','pedals',33.3);await grab('brake','orbit',33.42);
  await grab('arms','arms',15.92);await grab('front','front',0);
 }
 if(!process.argv.includes('--layout')){
  for(const [id,first,length] of [['torso',4.1,17],['face',26.1,13],['hands',20.15,24],['pedals',31.25,22],['orbit',29.84,12]]){
   const result=await page.evaluate(({id,first,length})=>{
    const src=document.querySelector('#webgl'),over=document.querySelector('#graphics');
    const out=document.createElement('canvas');out.width=src.width;out.height=src.height;
    const ctx=out.getContext('2d',{willReadFrequently:true});
    const frames=[],deltas=[],gazeSteps=[];let prev,lastOrigin;
    for(let i=0;i<length;i++){
     window.gazeStart=null;
     window.proof({id,t:first+i/30,reset:i===0});
     const origin=window.gazeStart;
     if(lastOrigin&&origin)gazeSteps.push(Math.hypot(origin[0]-lastOrigin[0],origin[1]-lastOrigin[1]));
     lastOrigin=origin;
     ctx.fillStyle='#edf2f6';ctx.fillRect(0,0,out.width,out.height);
     ctx.drawImage(src,0,0);ctx.drawImage(over,0,0);
     const curr=ctx.getImageData(0,0,out.width,out.height).data;
     let changed=0;
     if(i>0){
      for(let p=0;p<curr.length;p+=4)if(Math.abs(curr[p]-prev[p])+Math.abs(curr[p+1]-prev[p+1])+Math.abs(curr[p+2]-prev[p+2])>100)changed++;
      deltas.push(changed);
     }
     prev=curr;
     if(i%2===0||i===1||i===3||i===5)frames.push([i,out.toDataURL('image/png').split(',')[1]]);
    }
    return {deltas,frames,gazeSteps};
   },{first,length,id});
   console.log(id,first,'adjacent frame changed pixels',result.deltas.join(' '));
   if(id==='torso'){
    assert.equal(result.gazeSteps.length,length-1);
    const largest=Math.max(...result.gazeSteps);
    console.log('Mirror check maximum gaze origin step',largest.toFixed(2),'CSS pixels');
    assert.ok(largest<6,'Gaze jumped between eyes in the mirror check');
   }
   for(const [i,data] of result.frames)fs.writeFileSync(dir+'/'+id+'-'+i+'.png',Buffer.from(data,'base64'));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
