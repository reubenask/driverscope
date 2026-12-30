import {scenes,faults,sizes,amounts} from './ar-design.js'
import {render} from './ar-draw.js'

const options=(o,pick=x=>x)=>Object.entries(o).map(([id,n])=>`<option value="${id}">${pick(n)}</option>`).join('')
const catalogue=future=>options(Object.fromEntries(Object.entries(scenes).filter(([,s])=>!!s.future===future)),s=>s.title)
const outcomes={nothing:'No tracked object in this sketch',shown:'Marker position inside the field',missed:'Detection missed',washed:'Reduced contrast',misplaced:'Marker shifted',doubled:'Double image',outside:'Outside the marker field',off:'Overlay off'}
export function gallery(box){
 box.innerHTML=`<div class="arTop"><section class="labCard arView">
  <canvas width="1600" height="900" aria-label="Concept scene" role="img"></canvas>
  <div class="arPlayer"><button data-play>Play</button><input type="range" min="0" max="1" step=".001" aria-label="Scene position"><output></output></div>
  <p class="arDetail"></p></section>
  <aside class="labCard arSide">
  <h2>Scene library</h2><p>Explore 18 driving situations and 10 concepts. These separate sketches stay out of participant runs and exports.</p>
  <label>Scene<select id="arSketch"><optgroup label="Road situations">${catalogue(false)}</optgroup><optgroup label="Concepts">${catalogue(true)}</optgroup></select></label>
  <div class="arPair"><button data-prev>Previous</button><button data-next>Next</button></div>
  <label>Display field<select id="arField">${options(sizes,s=>s.label)}</select></label>
  <label>Example fault<select id="arExampleFault">${options(faults)}</select></label>
  <label>Information density<select id="arAmount">${options(amounts)}</select></label>
  <small>Only sketches with target markers illustrate registration faults. Field outlines and scores are illustrative.</small>
  </aside></div>`
 const find=s=>box.querySelector(s),[scene,size,fault,amount]=box.querySelectorAll('select')
 const slider=find('input'),play=find('[data-play]')
 let frame=0,last=0
 function paint(){
  const v=render(find('canvas'),scene.value,+slider.value,size.value,fault.value,amount.value)
  find('output').textContent=Math.round(+slider.value*100)+'%'
  find('.arDetail').textContent=(scenes[scene.value].future?'Concept · ':'Sketch · ')+scenes[scene.value].title+'  /  '+outcomes[v.outcome]
 }
 function pause(){cancelAnimationFrame(frame);frame=0;play.textContent='Play'}
 function load(){pause();slider.value=scenes[scene.value].at;paint()}
 function tick(now){slider.value=(+slider.value+Math.min(now-last,100)/5000)%1;last=now;paint();frame=requestAnimationFrame(tick)}
 play.onclick=()=>{if(frame)return pause();last=performance.now();play.textContent='Pause';frame=requestAnimationFrame(tick)}
 for(const q of [size,fault,amount])q.onchange=paint
 for(const [key,d] of [['prev',-1],['next',1]])find('[data-'+key+']').onclick=()=>{scene.selectedIndex=(scene.selectedIndex+d+scene.length)%scene.length;load()}
 scene.onchange=load;slider.oninput=()=>{pause();paint()}
 scene.value='several';size.value='full'
 return {pause,load}
}
