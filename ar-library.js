import {scenes,faults,sizes,amounts} from './ar-design.js'
import {render} from './ar-draw.js'
import {studyWorld} from './ar-study-world.js'
import {sketchFrame} from './ar-sketch-frame.js'
import {icon} from './icons.js'

const options=(o,pick=x=>x)=>Object.entries(o).map(([id,n])=>`<option value="${id}">${pick(n)}</option>`).join('')
const catalogue=future=>options(Object.fromEntries(Object.entries(scenes).filter(([,s])=>!!s.future===future)),s=>s.title)
const outcomes={nothing:'No tracked object in this sketch',shown:'Marker position inside the field',missed:'Detection missed',washed:'Reduced contrast',misplaced:'Marker shifted',doubled:'Double image',outside:'Outside the marker field',off:'Overlay off'}
export function gallery(box,requested,expand){
 box.innerHTML=`<div class="arTop"><section class="labCard arView">
  <div class="arWindscreens"><div><canvas width="1600" height="900" aria-label="Concept scene" role="img"></canvas></div></div>
  <div class="arPlayer"><button data-play>Play</button><input type="range" min="0" max="1" step=".001" aria-label="Scene position"><output></output>
   <button id="arSketchExpand" aria-pressed="false" aria-label="Expand this preview" title="Expand this preview">${icon('full')}</button></div>
  <p class="arDetail"></p></section>
  <aside class="labCard arSide arPanel">
  <h2>Scene preview</h2><p>Explore a five-second loop here. Open the full scenario to run a study or add it to a series.</p>
  <label>Scene<select id="arSketch"><optgroup label="Road situations">${catalogue(false)}</optgroup><optgroup label="Concepts">${catalogue(true)}</optgroup></select></label>
  <div class="arPair"><button data-prev>Previous</button><button data-next>Next</button></div>
  <button type="button" id="arSketchStudy" class="primary">Open 30-second scenario ${icon('right')}</button>
  <label>View<select id="arSketchView"><option value="driver">Driver’s eye</option><option value="sketch">Original sketch</option></select></label>
  <label>Display field<select id="arField">${options(sizes,s=>s.label)}</select></label>
  <label>Simulated fault<select id="arExampleFault">${options(faults)}</select></label>
  <label>Information density<select id="arAmount">${options(amounts)}</select></label>
  <small>Preview settings stay here. Set the display, faults and questions in the full scenario. Scores are illustrative.</small>
  </aside></div>`
 const find=s=>box.querySelector(s),scene=find('#arSketch'),size=find('#arField'),fault=find('#arExampleFault'),amount=find('#arAmount'),view=find('#arSketchView')
 const slider=find('input'),play=find('[data-play]')
 const wide=find('#arSketchExpand')
 wide.onclick=()=>expand(wide.getAttribute('aria-pressed')!=='true',wide)
 let frame=0,last=0
 function paint(){
  const canvas=find('canvas'),u=+slider.value,driver=view.value==='driver'
  const data=driver?sketchFrame(scene.value,u):null
  const world=data&&studyWorld(data.frame,data.scene)
  const v=render(canvas,scene.value,u,size.value,fault.value,amount.value,world)
  canvas.setAttribute('aria-label',scenes[scene.value].title+' · '+(world?'Driver’s eye':'Original sketch'))
  find('output').textContent=Math.round(+slider.value*100)+'%'
  find('.arDetail').textContent=(driver&&!world?'3D unavailable · Original sketch · ':'')+scenes[scene.value].title+' · '+outcomes[v.outcome]
 }
 function pause(){cancelAnimationFrame(frame);frame=0;play.textContent='Play'}
 function load(at){pause();slider.value=typeof at==='number'?at:scenes[scene.value].at;paint()}
 function tick(now){slider.value=(+slider.value+Math.min(now-last,100)/5000)%1;last=now;paint();frame=requestAnimationFrame(tick)}
 play.onclick=()=>{if(frame)return pause();last=performance.now();play.textContent='Pause';frame=requestAnimationFrame(tick)}
 for(const q of [size,fault,amount,view])q.onchange=paint
 for(const [key,d] of [['prev',-1],['next',1]])find('[data-'+key+']').onclick=()=>{scene.selectedIndex=(scene.selectedIndex+d+scene.length)%scene.length;load()}
 scene.onchange=load;slider.oninput=()=>{pause();paint()}
 scene.value=Object.hasOwn(scenes,requested)?requested:'several';size.value='full'
 return {pause,load}
}
