import {snapshot} from './wet-time.js';
import {qualityLabel,qualityStatus} from './wet-quality.js';
import {mountReconstruction} from './wet-reconstruction.js';
import {mountPanes} from './view-panes.js';

const finite = Number.isFinite;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fmt = x => finite(x) ? (x!==0 && Math.abs(x)<1e-6 ? x.toExponential(3) : String(+x.toFixed(6))) : '—';
const stamp = x => finite(x) ? x.toFixed(3) : '—';
const display = x => x == null || x === '' ? '—' : typeof x === 'number' ? fmt(x) : String(x);
const title = key => String(key).replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const unitText = unit => !unit || /^(id|label|state|frame|text)$/i.test(unit) ? '' : ' '+unit;
const authority = ch => ['lateral_authority','longitudinal_authority'].includes(ch.series.key);
const trackValue = (x,unit) => finite(x) ?
  (+x.toFixed(3) || (x===0?'0':x.toExponential(2)))+unitText(unit==='normalized'?'norm.':unit) : display(x);
const symbols = {
  play:'<path fill="currentColor" stroke="none" d="M6 3.8v16.4c0 .7.7 1.1 1.3.7l13-8.2c.5-.3.5-1.1 0-1.4l-13-8.2c-.6-.4-1.3 0-1.3.7"/>',
  pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  previous:'<path d="M5 5v14m14-14L9 12l10 7z"/>',
  next:'<path d="M19 5v14M5 5l10 7-10 7z"/>',
  flag:'<path d="M5 21V4c6-4 9 4 15 0v10c-6 4-9-4-15 0"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  state:'<path d="M4 5v14m16-14v14M4 12h16"/>',
  edit:'<path d="m16 4 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+symbols[name]+'</svg>';

// Rows are indexed from 0, after the mapped header. The end snapshot marks
// the excluded boundary of an interval, not the last included observation.
function evidenceAt(prepared,t) {
  return prepared.map(p=>{
    const {rowIndex,values}=snapshot(p,t);
    const {id:sourceId,filename,sheet,provenance}=p.source;
    return {sourceId,filename,sheet,provenance,rowIndex,
      local:rowIndex==null?null:p.localTimes[rowIndex], study:rowIndex==null?null:p.times[rowIndex],
      valid:p.series.filter(s=>values[s.key]!=null).map(s=>s.key)};
  });
}
// Corrections retain the original value and the rater in the study history.
export function annotate(study, draft, start, end, remove=false, prepared=[]) {
  const idx = study.annotations.findIndex(e => e.id === draft.id);
  if ((draft.id != null || remove) && idx < 0) throw new Error('This annotation no longer exists.');
  const before = idx < 0 ? null : {...study.annotations[idx]};
  const id = before?.id ?? crypto.randomUUID();
  let after = null;
  if (!remove) {
    const {type, label, rater, notes} = draft;
    if (!['point','state'].includes(type) || !label?.trim()) throw new Error('Name this event before saving.');
    if (!finite(draft.start) || draft.start < start || draft.start >= end)
      throw new Error('Choose a start inside the study, before the endpoint.');
    if (type === 'state' && (!finite(draft.end) || draft.end <= draft.start || draft.end > end))
      throw new Error('End must be after start and within the study.');
    after = {id, type, label:label.trim(), start:draft.start, end:type==='state'?draft.end:null,
      rater:rater?.trim() || '', notes:notes?.trim() || ''};
    if(before?.evidence && before.start===after.start && before.end===after.end) after.evidence=before.evidence;
    else if(prepared.length) after.evidence={start:evidenceAt(prepared,after.start),end:after.end==null?null:evidenceAt(prepared,after.end)};
  }
  if (idx >= 0) study.annotations.splice(idx,1);
  if (after) study.annotations.push({...after});
  study.annotations.sort((a,b) => a.start-b.start);
  study.audit.push({at:new Date().toISOString(), action:remove?'delete':before?'edit':'create', id, before, after});
}

// Video time zero defaults to the first timestamp in that source clock.
// The media duration, not telemetry gaps, controls whether a video frame exists.
export function mediaPosition(prepared, t) {
  const {clock,source,order,localTimes} = prepared;
  const origin = source.videoStart ?? localTimes[order[0]];
  if (!clock.known || !(clock.slope>0) || !finite(origin)) return null;
  const first = (origin-clock.origin)*clock.slope + clock.intercept;
  const time = (t-first)/clock.slope;
  return finite(time) ? time : null;
}

function bindVideo(wrapper, prepared, url) {
  const video = wrapper.querySelector('video');
  const cover = wrapper.querySelector('.wr-cover');
  const reading = wrapper.querySelector('output');
  let blocked = false, disposed = false, last;
  video.muted = true;
  function paint(t, playing, speed) {
    last = [t, playing, speed];
    const target = mediaPosition(prepared,t);
    const status = video.error ? 'Clip unavailable' : target == null ? 'Clock not aligned' :
      !finite(video.duration) ? 'Opening clip…' : target<0 || target>=video.duration ? 'Outside clip' : '';
    reading.textContent = status ? '—' : stamp(target)+' s';
    cover.textContent = status;
    cover.hidden = !status;
    if (status) { if (!video.paused) video.pause(); return; }
    const rate = speed/prepared.clock.slope;
    const run = playing && !blocked && rate>=0.25 && rate<=4;
    if (!run && !video.paused) video.pause();
    const drift = Math.abs(video.currentTime-target);
    if (drift > (run && !video.paused ? 0.045 : 0.0001) && !(playing && video.seeking)) video.currentTime = target;
    if (run) {
      if (Math.abs(video.playbackRate-rate)>0.00001) video.playbackRate = rate;
      if (video.paused) video.play().catch(err => { if(err.name !== 'AbortError') blocked=true; });
    }
  }
  video.onloadedmetadata = video.onerror = () => { if (!disposed && last) paint(...last); };
  video.src = url;
  return {paint, close(){
    disposed=true;
    video.onloadedmetadata = video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }};
}

// Draw a bounded min/max envelope per pixel, keeping invalid intervals blank.
// No signal values are reconstructed from the envelope or from the clips.
function drawTrace(canvas, {p, series}, start, end, color) {
  const width = Math.max(1,Math.round(canvas.clientWidth*2));
  canvas.width=width;
  canvas.height=84;
  const c=canvas.getContext('2d');
  if (!c || !p.clock.known || end<=start) return;
  const px=t=>(t-start)/(end-start)*width;
  if(authority({series})) {
    for (const i of p.order) {
      const v=series.values[i];
      if(v==null || !finite(p.times[i])) continue;
      const x=Math.floor(px(p.times[i]));
      c.fillStyle=v==='human'?'#426ba3':v==='machine'?'#007b75':'#7d8992';
      c.fillRect(x,0,Math.max(1,Math.ceil(px(p.until[i]))-x),84);
    }
    return;
  }
  const low = new Float64Array(width).fill(Infinity);
  const high = new Float64Array(width).fill(-Infinity);
  const present = new Uint8Array(width);
  let min=Infinity, max=-Infinity;
  for (const i of p.order) {
    const v=series.values[i];
    if (v==null || v==='' || !finite(p.times[i]) || p.times[i]>=end || p.until[i]<start) continue;
    const x0=Math.max(0, Math.floor(px(p.times[i])));
    const x1=Math.min(width, Math.max(x0+1,Math.ceil(px(p.until[i]))));
    if (finite(v)) {min=Math.min(min,v); max=Math.max(max,v);}
    for(let x=x0;x<x1;x++) {
      present[x]=1;
      if (finite(v)) {low[x]=Math.min(low[x],v); high[x]=Math.max(high[x],v);}
    }
  }
  const y=v=>max===min ? 42 : 72-(v-min)/(max-min)*60;
  c.fillStyle='#f6fafb';
  for(let i=0;i<width;i++) if (present[i]) c.fillRect(i,0,1,84);
  c.fillStyle=color;
  let previous=null;
  for(let i=0;i<width;i++) {
    if (!present[i]) {previous=null; continue;}
    if (!finite(low[i])) {c.fillRect(i,37,1,10); previous=null; continue;}
    const top=y(high[i]), bottom=y(low[i]);
    const from=Math.min(top,previous??top), to=Math.max(bottom,previous??bottom);
    c.fillRect(i,from-1.5,1,to-from+3);
    previous=bottom;
  }
}

function adjacent(prepared, t, direction, boundary) {
  let nearest=boundary;
  for(const p of prepared) {
    if(!p.clock.known) continue;
    let lo=0, hi=p.order.length;
    while(lo<hi) {
      const m=(lo+hi)>>1, value=p.times[p.order[m]];
      if (direction>0 ? value<=t : value<t) lo=m+1;
      else hi=m;
    }
    const value=p.times[p.order[direction>0 ? lo : lo-1]];
    if(finite(value)) nearest=direction>0 ? Math.min(value,nearest) : Math.max(value,nearest);
  }
  return nearest;
}

export function mountReview(host,ctx) {
  const {prepared,study,start,end,videos,escape:esc} = ctx;
  const label = v=>esc(String(v??''));
  const $ = sel=>host.querySelector(sel);
  const $$ = sel=>Array.from(host.querySelectorAll(sel));
  const usable=finite(start)&&finite(end)&&end>start&&prepared.some(p=>p.clock.known && p.order.length);
  if (!usable) {
    host.innerHTML='<div class="wr-root"><div class="wr-card">Import a source and align its clock to review study time. Unaligned sources keep their original timestamps.</div></div>';
    return ()=>{};
  }
  let t=clamp(finite(ctx.time)?ctx.time:start,start,end), playing=false, speed=1, raf, origin, originT;
  const channels=prepared.flatMap((p,index)=>p.series.map((series,j)=>({p,index,series,channel:p.source.channels[j]})));
  const controls=channels.filter(ch=>authority(ch)&&ch.p.clock.known);
  const media=prepared.filter(p=>videos?.get(p.source.id)?.startsWith('blob:'));
  const palette=['#007b75','#426ba3','#ae6b30','#7055a3','#498230','#92516d'];
  const chosen=new Set();
  for(const p of prepared) {
    const ch=channels.find(c=>c.p===p && p.clock.known && c.series.values.some(finite));
    if(ch&&chosen.size<4) chosen.add(ch);
  }
  for(const ch of channels) if(ch.p.clock.known && chosen.size<4 && ch.series.values.some(finite)) chosen.add(ch);
  const fallback=channels.find(c=>c.p.clock.known&&!authority(c));
  if (!chosen.size && fallback) chosen.add(fallback);
  const sourceName=p=>label(p.source.label||p.source.filename||p.source.id);
  const originBadge=p=>'<span class="wr-tag">'+label(p.source.provenance||'UNKNOWN')+'</span>';
  const eventInput=(name,caption)=>'<label>'+caption+' (s)<span class="wr-entry"><input name="'+name+'" required type="number" step="any" min="'+start+'" max="'+end+'"><button type="button" data-now="'+name+'">Now</button></span></label>';
  const sourceRows=prepared.map((p,index)=>`
    <div class="wr-source" data-source="${index}">
      <div class="wr-sourcehead"><b>${sourceName(p)}</b>${originBadge(p)}<span class="wr-origin"></span></div>
      <div class="wr-file">${label(p.source.filename)}${p.source.sheet?' · '+label(p.source.sheet):''} <span></span></div>
      <div class="wr-grid wr-key"><span>Channel</span><span>Raw input</span><span>Aligned value</span></div>
      ${channels.filter(ch=>ch.p===p).map(({series,channel})=>`
        <div class="wr-grid wr-sample">
          <span title="${label(p.source.headers[channel.column])}">${label(title(series.key))}</span>
          <span class="wr-raw"></span><strong class="wr-value"></strong>
          <small class="wr-check"><b></b><span></span>${channel.validityIndex==null?'':'<span>Rule · '+label(qualityLabel(p.source,channel))+'</span>'}</small>
        </div>`).join('')}
    </div>`).join('');
  host.innerHTML=`<div class="wr-root">
    <div class="wr-main">
      <div class="wr-card wr-clock">
        <div class="wr-head">
          <h2>Study time</h2>
          <div class="wr-controls">
            <button type="button" data-prev title="Previous sample" aria-label="Previous sample">${icon('previous')}</button>
            <button type="button" data-play class="wr-play" aria-label="Play">${icon('play')}</button>
            <button type="button" data-next title="Next sample" aria-label="Next sample">${icon('next')}</button>
            <input type="number" min="${start}" max="${end}" step="any" aria-label="Study seconds" data-time> <span>s</span>
            <select aria-label="Playback speed" data-speed>${[0.25,0.5,1,2].map(x=>'<option value="'+x+'" '+(x===1?'selected':'')+'>'+x+'×</option>').join('')}</select>
          </div>
        </div>
        <div class="wr-layout">
          <div class="wr-view-picker"></div>
          <button type="button" data-graphs aria-pressed="true" ${channels.every(authority)?'hidden':''}>Signal graphs</button>
        </div>
        <div class="wr-room">
        <div class="wr-media" ${media.length?'':'hidden'}>
          ${media.map(p=>`<div class="wr-clip"><div class="wr-head"><b>${sourceName(p)}</b>${originBadge(p)}<output></output></div>
            <div class="wr-screen"><video muted playsinline preload="metadata" aria-label="${sourceName(p)}"></video><div class="wr-cover"></div></div></div>`).join('')}
        </div>
        <div class="wrc"></div>
        </div>
        <div class="wr-authority" ${controls.length?'':'hidden'}>
          <strong>Logged authority</strong><span>Human</span><span>Machine</span><span>Unknown</span>
        </div>
        <div class="wr-strip">
          <div class="wr-routes">${controls.map(ch=>`<div class="wr-row">
            <div class="wr-trackname" title="${sourceName(ch.p)}"><b>${label(title(ch.series.key.split('_')[0]))}</b><output></output></div>
            <canvas aria-label="${label(title(ch.series.key))} from ${sourceName(ch.p)}"></canvas>
          </div>`).join('')}</div>
          <div class="wr-tracks"></div>
          <div class="wr-row"><span class="wr-trackname">Events</span><div class="wr-ribbon"></div></div>
          <div class="wr-guide"><i></i></div>
        </div>
        <div class="wr-row wr-axis"><span></span><div>
          <input type="range" min="${start}" max="${end}" step="any" value="${t}" aria-label="Study timeline" data-seek>
          <div class="wr-scale"><span>${fmt(start)} s</span><span>${fmt((start+end)/2)} s</span><span>${fmt(end)} s</span></div>
        </div></div>
        <div class="wr-head wr-bottom">
          <details class="wr-options" ${channels.every(authority)?'hidden':''}><summary>Choose tracks</summary>
            ${channels.map((ch,i)=>authority(ch)?'':`<label><input type="checkbox" data-track="${i}" ${chosen.has(ch)?'checked':''}>${sourceName(ch.p)} · ${label(title(ch.series.key))}</label>`).join('')}
          </details>
          <span class="wr-legend">Individual scales · hatched gaps</span>
        </div>
      </div>
      <div class="wr-card wr-readings">
        <div class="wr-head"><h2>Sample readings</h2><span class="wr-caption">Source time → study time</span></div>
        ${sourceRows}
        <p class="wr-caption">Only available aligned values drive replay. Raw readings stay visible for inspection. Missing means a blank reading or quality field. Unknown means an unresolved value. Invalid means the reading failed a check. A dash means unavailable.
          ${channels.some(({channel:c})=>c.validityIndex!=null&&!c.qualityRule)?'Boolean validity accepts 1, true, yes, OK or valid.':''}</p>
      </div>
    </div>
    <div class="wr-card wr-side">
      <div class="wr-head"><h2>Annotations</h2><span class="wr-count"></span></div>
      <div class="wr-add"><button type="button" data-new="point">${icon('flag')} Point</button><button type="button" data-new="state">${icon('state')} Interval</button></div>
      <form class="wr-form" hidden>
        <div class="wr-head"><b></b><button type="button" data-cancel aria-label="Cancel annotation">${icon('close')}</button></div>
        <label>Event label<input name="label" required maxlength="160" placeholder="e.g. Mirror check"></label>
        ${eventInput('start','Start')}${eventInput('end','End')}
        <label>Rater code · optional<input name="rater" maxlength="64" autocomplete="off"></label>
        <label>Notes · optional<textarea name="notes" rows="2" maxlength="2000"></textarea></label>
        <span role="alert"></span>
        <div class="wr-head"><button type="submit" class="wr-save">Save event</button><button type="button" data-delete>Delete</button></div>
      </form>
      <div class="wr-log"></div>
      <details class="wr-audit"><summary>Change history</summary><div></div></details>
    </div>
  </div>`;
  const play=$('[data-play]'), seek=$('[data-seek]'), time=$('[data-time]'), speedInput=$('[data-speed]');
  const clips=$$('.wr-clip').map((wrapper,index)=>bindVideo(wrapper,media[index],videos.get(media[index].source.id)));
  const reconstruction=mountReconstruction($('.wrc'),ctx,new Map($$('.wr-clip').map((wrapper,i)=>[media[i].source.id,wrapper])));
  const samples=$$('.wr-sample').map((row,i)=>{
    const check=row.querySelector('.wr-check');
    return {...channels[i],raw:row.querySelector('.wr-raw'),value:row.querySelector('.wr-value'),
      check,badge:check.firstElementChild,token:check.children[1]};
  });
  const origins=$$('.wr-origin');
  const files=$$('.wr-file span');
  const guide=$('.wr-guide i');
  const strip=$('.wr-strip');
  let tracks=[], eventRows=[];
  function paint() {
    ctx.time=t;
    seek.value=t;
    if(document.activeElement!==time) time.value=fmt(t);
    guide.style.left=(t-start)/(end-start)*100+'%';
    for (const clip of clips) clip.paint(t,playing,speed);
    const frames=prepared.map((p,i)=>{
      const now=snapshot(p,t), ri=now.rowIndex;
      origins[i].textContent=!p.clock.known?'Clock unknown':ri==null?'No sample':stamp(p.localTimes[ri])+' s → '+stamp(p.times[ri])+' s';
      files[i].textContent=ri==null?'':'· Data row '+(ri+1)+' · '+p.series.filter(s=>now.values[s.key]!=null).length+'/'+p.series.length+' valid';
      return now;
    });
    reconstruction.paint(frames,t);
    for(const sample of samples) {
      const {p,index,series,channel,raw,value,check,badge,token}=sample;
      const {rowIndex,values}=frames[index];
      if(rowIndex===sample.lastIndex)continue;
      sample.lastIndex=rowIndex;
      const input=rowIndex==null?null:p.source.rows[rowIndex][channel.column];
      const v=values[series.key];
      raw.textContent=input==null || input==='' ? '—' : String(input)+unitText(channel.unit);
      value.textContent=v==null?'—':display(v)+unitText(series.unit);
      value.classList.toggle('wr-invalid',v==null);
      const flag=channel.validityIndex;
      // Timing gaps and an unaligned clock have no sample to screen. A passing
      // quality token also cannot override a failed unit or value mapping.
      check.hidden=flag==null && !series.error && (rowIndex==null || v!=null);
      if(check.hidden)continue;
      const status=rowIndex==null?'':qualityStatus(p.source,channel,rowIndex);
      check.dataset.quality=series.error || (status==='valid'&&v==null)?'invalid':status;
      badge.textContent=title(check.dataset.quality);
      const score=rowIndex==null || flag==null?null:p.source.rows[rowIndex][flag];
      token.textContent=[rowIndex!=null && flag!=null?
        (p.source.headers[flag]||'Quality')+' = '+(score==null || String(score).trim()===''?'(blank)':String(score)):'',series.error].filter(Boolean).join(' · ');
    }
    for (const {out,ch} of tracks) {
      const v=frames[ch.index].values[ch.series.key];
      out.textContent=authority(ch)?title(v??'unknown'):trackValue(v,ch.series.unit);
    }
    for (const {row,event} of eventRows) row.classList.toggle('wr-current',event.type==='point'?Math.abs(t-event.start)<0.000001:t>=event.start&&t<event.end);
  }
  function stop() {
    playing=false;
    cancelAnimationFrame(raf);
    play.innerHTML=icon('play');
    play.setAttribute('aria-label','Play');
    paint();
  }
  function move(value) {
    if(finite(value)) t=clamp(value,start,end);
    origin=performance.now();
    originT=t;
    paint();
  }
  function tick() {
    t=Math.min(end,originT+(performance.now()-origin)*speed/1000);
    if(t>=end) return stop();
    paint();
    raf=requestAnimationFrame(tick);
  }
  play.onclick=()=>{
    if(playing) return stop();
    playing=true;
    play.innerHTML=icon('pause');
    play.setAttribute('aria-label','Pause');
    move(t>=end?start:t);
    raf=requestAnimationFrame(tick);
  };
  seek.oninput=()=>move(seek.valueAsNumber);
  time.onchange=()=>{move(time.valueAsNumber);time.value=fmt(t);};
  time.onkeydown=e=>{if(e.key==='Enter')time.blur();};
  speedInput.onchange=()=>{speed=Number(speedInput.value);move(t);};
  $('[data-prev]').onclick=()=>{stop();move(adjacent(prepared,t,-1,start));};
  $('[data-next]').onclick=()=>{stop();move(adjacent(prepared,t,1,end));};
  function locate(e) {
    const rect=guide.parentElement.getBoundingClientRect();
    if(rect.width>0) move(start+(e.clientX-rect.left)/rect.width*(end-start));
  }
  strip.onpointerdown=e=>{
    if(e.button!==0 || e.target.closest('button') || e.clientX<guide.parentElement.getBoundingClientRect().left) return;
    strip.setPointerCapture(e.pointerId); locate(e);
  };
  strip.onpointermove=e=>{if(strip.hasPointerCapture(e.pointerId)) locate(e);};
  function redraw() { for (const {canvas,ch,color} of tracks) drawTrace(canvas,ch,start,end,color); }
  function rebuild() {
    $('.wr-tracks').innerHTML=Array.from(chosen).map((ch,i)=>`
      <div class="wr-row" style="--wr-signal:${palette[i%palette.length]}">
        <div class="wr-trackname" title="${sourceName(ch.p)} · ${label(title(ch.series.key))}"><b>${label(title(ch.series.key))}</b><output></output></div>
        <canvas aria-label="${label(title(ch.series.key))} from ${sourceName(ch.p)}"></canvas>
      </div>`).join('');
    const canvases=$$('.wr-strip canvas'), outputs=$$('.wr-strip output');
    tracks=[...controls,...chosen].map((ch,i)=>({ch,canvas:canvases[i],out:outputs[i],color:palette[(i-controls.length)%palette.length]}));
    redraw();
    paint();
  }
  for(const box of $$('[data-track]')) box.onchange=()=>{
    const ch=channels[+box.dataset.track];
    if(box.checked) chosen.add(ch);
    else chosen.delete(ch);
    rebuild();
  };
  const resize=new ResizeObserver(redraw);
  resize.observe(strip);
  const form=$('.wr-form');
  const field=name=>form.elements.namedItem(name);
  const del=$('[data-delete]');
  let draft, rater='';
  function closeEditor(){form.hidden=true; $('.wr-add').hidden=false; draft=null;}
  function edit(event) {
    stop();
    draft=event;
    $('.wr-add').hidden=true;
    form.hidden=false;
    form.querySelector('b').textContent=(event.id?'Edit ':'New ')+(event.type==='point'?'point':'interval');
    form.querySelector('[role=alert]').textContent='';
    for (const key of ['label','start','end','rater','notes']) field(key).value=event[key]??'';
    field('end').disabled=event.type==='point';
    field('end').closest('label').hidden=event.type==='point';
    del.hidden=!event.id;
    del.textContent='Delete';
    field('label').focus();
  }
  for(const b of $$('[data-new]')) b.onclick=()=>edit({type:b.dataset.new,start:t,rater});
  for(const b of $$('[data-now]')) b.onclick=()=>{stop();field(b.dataset.now).value=t;};
  $('[data-cancel]').onclick=closeEditor;
  function commit(remove=false) {
    const data={...draft,label:field('label').value,rater:field('rater').value,notes:field('notes').value,
      start:field('start').valueAsNumber,end:field('end').valueAsNumber};
    try {annotate(study,data,start,end,remove,prepared);}
    catch(err){form.querySelector('[role=alert]').textContent=err.message;return;}
    rater=data.rater;
    closeEditor();
    events();
    ctx.save();
  }
  form.onsubmit=e=>{e.preventDefault();commit();};
  del.onclick=()=>{if(del.textContent==='Confirm delete')commit(true);else del.textContent='Confirm delete';};
  function events() {
    const list=study.annotations;
    $('.wr-count').textContent=list.length;
    $('.wr-log').innerHTML=list.length?list.map(event=>`
      <div class="wr-note">
        <button type="button" class="wr-jump"><span>${label(event.label)}</span>
        <small>${stamp(event.start)}${event.type==='state'?' – '+stamp(event.end):''} s${event.rater?' · '+label(event.rater):''}</small></button>
        <button type="button" class="wr-edit" aria-label="Edit ${label(event.label)}">${icon('edit')}</button>
      </div>`).join(''):'<p class="wr-empty">Mark a point at the playhead or label an interval with a start and end.</p>';
    $('.wr-ribbon').innerHTML=list.map(e=>`<button type="button" title="${label(e.label)}" aria-label="Go to ${label(e.label)}"
      style="left:${clamp((e.start-start)/(end-start),0,1)*100}%;width:${e.type==='state'?clamp((e.end-e.start)/(end-start),0,1)*100:0}%"></button>`).join('');
    const markers=$$('.wr-ribbon button');
    eventRows=$$('.wr-note').map((row,i)=>{
      const event=list[i];
      markers[i].onclick=row.querySelector('.wr-jump').onclick=()=>{stop();move(event.start);};
      row.querySelector('.wr-edit').onclick=()=>edit(event);
      return {row,event};
    });
    $('.wr-audit div').innerHTML=study.audit.slice().reverse().map(record=>`<p><b>${label(record.action)} · ${label((record.after||record.before)?.label)}</b><br>${label(record.at)}</p>`).join('')||'<p>No changes yet.</p>';
    paint();
  }
  events();
  rebuild();
  const graphs=$('[data-graphs]'), traces=$('.wr-tracks');
  graphs.onclick=()=>{
    traces.hidden=!traces.hidden;
    $('.wr-bottom').hidden=traces.hidden;
    graphs.setAttribute('aria-pressed',String(!traces.hidden));
    if(!traces.hidden)redraw();
  };
  // Reuse the synchronized players and orbit canvas. Source capabilities,
  // not missing samples at a particular instant, determine available views.
  let panes,available;
  function syncPanes(){
    const rows=$$('.wr-clip').map((element,i)=>({
      id:'video'+i, label:'Video '+(i+1), element, controls:element.querySelector('.wr-head')
    }));
    if(!$('.wrc-stage').hidden)rows.push({id:'body',label:'3D pose',element:$('.wrc-stage')});
    if(!$('.wrc-maps').hidden)rows.push({id:'maps',label:'Instruments',element:$('.wrc-maps')});
    const key=rows.map(row=>row.id).join(',');
    if(available===key)return;
    available=key;
    panes?.dispose();
    panes=rows.length>1?mountPanes({bar:$('.wr-view-picker'),container:$('.wr-room'),
      title:'Replay views',panes:rows,max:2}):null;
  }
  const selector=$('.wrc-tools select');
  selector.addEventListener('change',syncPanes);
  syncPanes();
  return ()=>{cancelAnimationFrame(raf);resize.disconnect();selector.removeEventListener('change',syncPanes);
    panes?.dispose();reconstruction.close();for(const clip of clips)clip.close();};
}
