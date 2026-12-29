// A route sketch for the plan only. The Illustration link selects known
// weather options, without transferring study data or participant codes.
const conditions={sunny:'Clear',clear:'Clear',rainy:'Rain',rain:'Rain',foggy:'Fog',fog:'Fog',snow:'Snow',snowy:'Snow',night:'Night',day:'Day',dawn:'Dawn',dusk:'Dusk'}
export function storyScene(condition){
 const known=condition.levels.map(v=>conditions[v.trim().toLowerCase()]).filter(v=>typeof v==='string')
 const light=known.find(k=>['Day','Night','Dawn','Dusk'].includes(k))
 const weather=known.find(k=>['Rain','Snow','Fog','Clear'].includes(k))
 const night=light==='Night',rain=weather==='Rain',fog=weather==='Fog',snow=weather==='Snow',warm=['Dawn','Dusk'].includes(light)
 const road=night?'#26384d':rain?'#65818e':'#647787'
 const sky=night?'#132c48':warm?'#f4ccb5':rain||fog?'#bfd0dc':'#c3e6ee'
 const field=night?'#1e4652':snow?'#dce8ee':rain?'#678f8a':'#82b1a3'
 const query=known.length?'?weather='+(light||'Day')+(weather?'&amp;condition='+weather:''):'?lab=environment'
 const drops=Array.from({length:25},(_,i)=>[i*37%200,i*21%90])
 const drawing='<svg aria-hidden="true" viewBox="0 0 200 94"><rect width="200" height="94" fill="'+sky+'"/>'+
  (rain||fog||snow?'':'<circle cx="149" cy="21" r="11" fill="'+(night?'#d5e7ee':'#fff4c4')+'"/>')+
  '<path d="M0 39L31 24L72 43L105 33L121 39L164 29L200 38V94H0Z" fill="'+field+'"/>'+
  '<path d="M92 44H108L200 94H0Z" fill="'+road+'"/><path d="M93 46L20 94 M107 46L180 94" fill="none" stroke="#f2ffff" stroke-width="1.6"/>'+
  '<path d="M99 48h2v4h-2z M98.5 55h3l.5 8h-4z M98 70h4l1 14h-6z" fill="#faf6dc"/>'+
  (night?'<path d="M80 94L57 62H142L125 94" fill="#fff5c3" opacity=".23"/>':'')+
  (fog?'<rect width="200" height="94" fill="#eef6fb" opacity=".59"/><path d="M12 38h48m13-9h84m-32 19h58" stroke="#fff" stroke-width="4"/>':'')+
  (rain||snow?drops.map(([x,y])=>rain?'<path d="M'+x+' '+y+'l-3 7" stroke="white" opacity=".6"/>':'<circle cx="'+x+'" cy="'+y+'" r="1.8" fill="white"/>').join(''):'')+
  '<path d="M0 88Q100 77 200 88V94H0Z" fill="#19384a"/></svg>'
 return {drawing,query}
}
export function storyboard(plan,e){
 return '<details class="wp-scenes"><summary>Scenario sketches · '+plan.conditions.length+' conditions</summary><p class="hint">Open a weather illustration in a separate tab. Equipment and custom factors are labels only. The sketch does not predict the response.</p><div>'+plan.conditions.map(c=>{
  const {drawing,query}=storyScene(c)
  return '<a href="./index.html'+query+'" rel="noopener noreferrer" target="_blank">'+drawing+'<span>'+e(c.id)+' · '+e(c.label)+' ↗</span></a>'
 }).join('')+'</div></details>'
}
