import {prepareSource, expectedUnits} from './wet-time.js'
import {example} from './wet-example.js'
import {categories,axes,frames,types,spatialKeys,checkPreset} from './wet-dictionary.js'
import {families,suggestFamily} from './wet-catalogue.js'
import {validateQuality,qualitySummary} from './wet-quality.js'
import {numeric} from './wet-reading.js'
const keys=[...example().sources.flatMap(s=>s.channels.map(c=>c.key)),'head_yaw','head_pitch','left_hand','right_hand','weather','cabin_lux',...['mental','physical','temporal','performance','effort','frustration'].map(k=>'tlx_'+k)]
const clockUnits={s:'Seconds',ms:'Milliseconds',us:'Microseconds',ns:'Nanoseconds',iso:'ISO 8601 with zone',clock:'hh:mm:ss.sss',excel:'Excel serial days',frame:'Frame number'}
keys.push('wheel_angle','aoi_x_min','aoi_y_min','aoi_x_max','aoi_y_max',...spatialKeys)
const times=/^(time|timestamp|elapsed|capture|ts|recording_timestamp|unix)(?:_(ms|s|us|ns|iso|clock|excel))?$/
function slug(v){
 return String(v??'').trim().toLowerCase().replace(/°/g,'deg').replace(/%/g,'pct').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'')
}
export function suggest(header,i){
 let key=slug(header),unit=''
 const match=key.match(/_(deg|rad|kph|km_h|m_s|mph|pct|mm|cm|m|lx|normalized|px|unitless)$/)
 if(match){
   key=key.slice(0,-match[0].length)
   unit=({kph:'km/h',km_h:'km/h',m_s:'m/s',pct:'%'})[match[1]]||match[1]
 }
 if(!/^[a-z]/.test(key))key='channel_'+(i+1)
 return {key,unit}
}
export function mapper(host,entry,ctx,onAdd,cancel){
 const {escape:e}=ctx,{file,tables,warnings=[]}=entry
 const find=s=>host.querySelector(s)
 const opt=(value,name)=>'<option value="'+e(value)+'">'+e(name)+'</option>'
 let table,headers,rows,opts
 const trial=ctx.study.sources.find(s=>s.trial)?.trial||''
 host.innerHTML='<form class="panel map"><div class="line"><h2>Map columns</h2><button type="button" id="cancelMap">Skip file</button></div><p>'+e(file.name)+'</p>'+
   warnings.map(w=>'<p class="caution">'+e(w)+'</p>').join('')+
   '<div class="grid"><label>Sheet<select id="sheet">'+tables.map((t,i)=>opt(i,t.name)).join('')+'</select></label><label>Header row<input id="row" type="number" min="1" value="1" required></label>'+
   '<label>Source label<input required id="sourceLabel" value="'+e(file.name.replace(/\.[^.]*$/,''))+'"></label><label>Source type<select id="provenance">'+['UNKNOWN','RECORDED','SIMULATED','ESTIMATED'].map(s=>opt(s,s)).join('')+'</select></label>'+
   '<label>Timestamp<select id="stamp"></select></label><label>Time format<select id="clockUnit">'+Object.entries(clockUnits).map(([v,n])=>opt(v,n)).join('')+'</select></label>'+
   '<label>Sample rate (Hz)<input id="rate" type="number" min="0" step="any" placeholder="Unknown"></label>'+
   '<label>Time alignment<select id="align">'+opt('unknown','Unknown · align later')+opt('same','Already study time')+opt('first','First capture = 0 s')+'</select></label></div>'+
   '<div class="grid"><label>Data category<select id="category">'+Object.entries(categories).filter(([k])=>!['summary','video'].includes(k)).map(([k,v])=>opt(k,v)).join('')+'</select></label><label>Trial code<input id="trial" placeholder="One run per study" value="'+e(trial)+'"></label><label>Clock basis<select id="epoch"><option>Elapsed</option><option>Unix</option><option>Device</option><option>Calendar</option><option>Unknown</option></select></label><label>Reuse mapping<input type="file" id="reuse" accept=".json"></label></div>'+
   '<details id="geometry"><summary>Reference frame and calibration</summary><p>Only select calibrated when coordinates are already transformed into the stated frame. No conversion between devices is assumed.</p><div class="grid"><label>Frame<select id="frame">'+frames.map(k=>opt(k,k)).join('')+'</select></label><label>Axes (x, y, z)<select id="axes">'+Object.entries(axes).map(([k,v])=>opt(k,v)).join('')+'</select></label><label>Image width (px)<input type="number" min="1" id="width"></label><label>Image height (px)<input type="number" min="1" id="height"></label><label>Calibration<select id="calibrated"><option value="no">Unknown</option><option value="yes">Calibrated</option></select></label></div></details>'+
   '<p class="hint">Use one run, clock and sample rate per table. Unchecked columns stay in raw data. Use one column per component for pose and vector data.</p>'+
   '<p class="qm-help">A validity flag and a numeric confidence score need different rules. Choose a validity column to review its labels or define a numeric cutoff. Use the instrument’s documented scale.</p>'+
   '<datalist id="keys">'+keys.map(k=>opt(k,k)).join('')+'</datalist><div class="table-scroll"><table><thead><tr><th>Use</th><th>Column · first value</th><th>Channel</th><th>Unit</th><th>Validity column</th><th>Type</th></tr></thead><tbody></tbody></table></div>'+
   '<p class="hint" id="mapInfo"></p><p role="alert" class="caution" hidden></p><button class="primary">Add source</button></form>'
 const fail=msg=>{const out=find('[role=alert]');out.textContent=msg;out.hidden=false}
 find('#cancelMap').onclick=cancel
 const trials=ctx.study.plan?.trials
 if(trials?.length){
  find('#trial').parentElement.innerHTML='Planned trial<select id="trial" required>'+opt('','Choose planned trial')+trials.map(t=>opt(t.id,t.id+' · '+t.mode)).join('')+'</select>'
  find('#trial').value=trial
 }
 find('#category').value=entry.category||'other'
 find('#category').parentElement.insertAdjacentHTML('afterend','<label>Mapping hints<select id="family">'+opt('','Generic')+Object.entries(families).map(([v,n])=>opt(v,n)).join('')+'</select></label>')
 find('#family').onchange=()=>{
   const family=find('#family').value
   let count=0
   for(const tr of host.querySelectorAll('[data-column]')){
    const column=+tr.dataset.column
    const mapped=family?suggestFamily(family,headers[column]):suggest(headers[column],column)
    if(!mapped)continue
    count++
    if((family==='dcpt'&&mapped.key==='recording_timestamp')||(family==='drivermvt'&&mapped.key==='datetime')){
     find('#stamp').value=column;find('#clockUnit').value='ms'
     if(family==='drivermvt')find('#epoch').value='Unix'
    }
    tr.querySelector('.key').value=mapped.key
    tr.querySelector('.unit').value=mapped.unit
    tr.querySelector('.type').value=mapped.type||'auto'
   }
   stamp()
   ctx.notice(count?count+' column hints applied. Check units, clocks and validity.':'No matching hints. Review the dataset guide and map columns explicitly.')
 }
 find('#geometry').open=['body','eye'].includes(entry.category)
 function readChannel(row){
  const validity=row.querySelector('.qm-source').value
  const c={column:+row.dataset.column,key:row.querySelector('.key').value.trim(),unit:row.querySelector('.unit').value.trim(),
    type:row.querySelector('.type').value,validityIndex:validity===''?null:+validity}
  const box=row.nextElementSibling
  if(c.validityIndex!=null&&box?.matches('.qm-row')&&box.querySelector('.qm-kind').value==='numeric'){
   const unit=box.querySelector('.qm-unit').value.trim(),op=box.querySelector('.qm-op').value
   const threshold=box.querySelector('.qm-threshold').valueAsNumber
   if(c.validityIndex===c.column||c.validityIndex===+find('#stamp').value)throw Error('Choose a numeric quality column separate from the signal and timestamp.')
   if(!unit)throw Error('Enter the quality unit or scale from the instrument.')
   if(!op)throw Error('Choose how numeric quality should be compared.')
   if(!Number.isFinite(threshold))throw Error(op==='between'?'Enter the lower limit.':'Enter a numeric threshold.')
   c.qualityRule={kind:'numeric',unit,op,threshold}
   if(op==='between'){
    const upper=box.querySelector('.qm-upper').valueAsNumber
    if(!Number.isFinite(upper))throw Error('Enter the upper limit.')
    if(upper<threshold)throw Error('The upper limit must be at least the lower limit.')
    c.qualityRule.upper=upper
   }
  }
  validateQuality(c,headers,+find('#stamp').value)
  return c
 }
 function summary(row,box){
  const preview=box.querySelector('.qm-preview')
  const number=v=>Number.isFinite(v)?String(Number(v.toPrecision(6))):'—'
  try{
   const c=readChannel(row),s=qualitySummary({headers,rows,timeIndex:+find('#stamp').value},c)
   const measure=(title,count,mean)=>'<div><dt>'+title+'</dt><dd>'+e(count)+' <span>· mean '+number(mean)+
     (Number.isFinite(mean)&&c.unit?' '+e(c.unit):'')+'</span></dd></div>'
   preview.innerHTML='<dl>'+measure('Raw',s.rawCount,s.rawMean)+measure('Screened',s.validCount,s.validMean)+'</dl>'+
    '<small>'+e(s.rule)+' · Invalid '+e(s.invalid)+' · Missing '+e(s.missing)+' · Unknown '+e(s.unknown)+'</small>'+
    '<small>Original units, before timestamp checks. A dash means no numeric mean.</small>'
   if(!c.qualityRule&&rows.some(r=>{
    const n=numeric(r[c.validityIndex])
    return n!==null&&n!==0&&n!==1
   }))preview.insertAdjacentHTML('beforeend','<p class="qm-error">This column contains numbers other than 0 and 1. Boolean labels exclude those values. For scores, select Numeric quality and set a study rule.</p>')
  }catch(error){
   preview.innerHTML='<p class="qm-error">'+e(error.message)+'</p>'
  }
 }
 // Only mount an editor for a mapped flag. A wide source can have hundreds of unused columns.
 function qualityEditor(row,rule){
  const validity=row.querySelector('.qm-source').value
  const previous=row.nextElementSibling
  if(previous?.matches('.qm-row'))previous.remove()
  if(validity==='')return
  const box=document.createElement('tr')
  box.className='qm-row'
  box.dataset.qualityFor=row.dataset.column
  box.innerHTML='<td colspan="6"><fieldset><legend>'+e(headers[+row.dataset.column])+' · '+e(headers[+validity])+'</legend>'+
   '<div class="qm-controls"><label>Validity rule<select class="qm-kind">'+opt('flag','Boolean labels')+opt('numeric','Numeric quality')+'</select></label>'+
   '<label>Quality unit or scale<input class="qm-unit" type="text" autocomplete="off"></label>'+
   '<label>Keep readings<select class="qm-op">'+opt('','Choose rule')+
    [['>=','≥ At least'],['>','> Above'],['<=','≤ At most'],['<','< Below'],['=','= Equal to'],['between','Inclusive range']].map(([v,n])=>opt(v,n)).join('')+'</select></label>'+
   '<label><span>Threshold</span><input type="number" step="any" class="qm-threshold"></label>'+
   '<label>Upper limit<input type="number" step="any" class="qm-upper"></label></div>'+
   '<p class="qm-flag-note">Accepts 1, true, yes, OK or valid. For continuous scores, select Numeric quality.</p>'+
   '<div class="qm-preview" role="status" aria-live="polite"></div></fieldset></td>'
  row.after(box)
  const kind=box.querySelector('.qm-kind'),op=box.querySelector('.qm-op'),lower=box.querySelector('.qm-threshold')
  if(rule){
   kind.value='numeric'
   box.querySelector('.qm-unit').value=rule.unit
   op.value=rule.op
   lower.value=rule.threshold
   box.querySelector('.qm-upper').value=rule.upper??''
  }
  let timer
  box.refresh=()=>{
   clearTimeout(timer)
   const numeric=kind.value==='numeric',range=op.value==='between'
   box.hidden=row.hidden||!row.querySelector('input').checked
   box.querySelector('fieldset').disabled=box.hidden
   if(box.hidden)return
   for(const input of box.querySelectorAll('.qm-unit,.qm-op,.qm-threshold,.qm-upper')){
    input.disabled=input.parentElement.hidden=!numeric||(input.matches('.qm-upper')&&!range)
   }
   lower.previousElementSibling.textContent=range?'Lower limit':'Threshold'
   box.querySelector('.qm-flag-note').hidden=numeric
   if(rows.length<10000)summary(row,box)
   else{
    box.querySelector('.qm-preview').textContent='Checking readings…'
    timer=setTimeout(()=>{if(box.isConnected)summary(row,box)},150)
   }
  }
  box.oninput=()=>{find('[role=alert]').hidden=true;box.refresh()}
  box.refresh()
 }
 function refreshRow(row){
  const editor=row.nextElementSibling
  if(editor?.matches('.qm-row'))editor.refresh()
 }
 function fill(){
  find('#family').value=''
  table=tables[+find('#sheet').value]
  find('#row').max=table.rows.length-1
  const head=find('#row').valueAsNumber-1
  if(!Number.isInteger(head)||head<0||head>=table.rows.length-1){headers=[];find('tbody').innerHTML='';return fail('Choose a row with at least one following sample.')}
  headers=table.rows[head].map(h=>String(h??''))
  rows=table.rows.slice(head+1)
  opts=headers.map((h,i)=>opt(i,(i+1)+' · '+h)).join('')
  find('#stamp').innerHTML=opts
  const index=Math.max(0,headers.findIndex(h=>times.test(slug(h))))
  find('#stamp').value=index
  find('#clockUnit').value=slug(headers[index]).match(times)?.[2]||'s'
  find('[role=alert]').hidden=true
  find('tbody').innerHTML=headers.map((h,i)=>{
    const {key,unit}=suggest(h,i)
    return '<tr data-column="'+i+'"><td><input aria-label="Use column '+(i+1)+'" type="checkbox" '+(/(^|_)valid(ity)?$/.test(key)||!h?'':'checked')+'></td><td>'+e(h)+'<small>'+e(String(rows[0][i]??'Missing').slice(0,45))+'</small></td>'+
    '<td><input aria-label="Channel '+(i+1)+'" class="key" list="keys" value="'+e(key)+'"></td>'+
    '<td><input aria-label="Unit '+(i+1)+'" class="unit" value="'+e(unit)+'"></td><td><select class="qm-source" aria-label="Validity '+(i+1)+'">'+opt('','None')+(headers.length<=64?opts:'')+'</select></td><td><select class="type" aria-label="Type '+(i+1)+'">'+types.map(t=>opt(t,t)).join('')+'</select></td></tr>'
  }).join('')
  // Keep the mapper linear for very wide multi-sensor tables.
  for(const field of host.querySelectorAll('select[aria-label^="Validity"]')){
   field.onfocus=()=>{if(field.options.length===1)field.insertAdjacentHTML('beforeend',opts)}
   const row=field.closest('tr')
   field.onchange=()=>{
    find('[role=alert]').hidden=true
    // A different score column may have a completely different scale.
    qualityEditor(row)
   }
   row.oninput=event=>{if(event.target!==field)refreshRow(row)}
  }
  for(const key of host.querySelectorAll('.key')){
    key.oninput=()=>{key.closest('tr').querySelector('.unit').placeholder=expectedUnits(key.value)[0]||'Unknown'}
    key.oninput()
  }
  stamp()
 }
 function stamp(){
   for(const tr of host.querySelectorAll('[data-column]')){
    tr.hidden=tr.dataset.column===find('#stamp').value
    refreshRow(tr)
   }
   find('#mapInfo').textContent=rows.length.toLocaleString()+' rows · Enter explicit units for known channels. A blank sample rate limits review to exact timestamps.'
 }
 find('#sheet').onchange=()=>{find('#row').value=1;fill()}
 find('#row').onchange=fill
 find('#stamp').onchange=stamp
 find('#reuse').onchange=async event=>{
   try{
    const file=event.target.files[0]
    if(!file)return
    if(file.size>1024*1024)throw Error('Choose a small JSON mapping preset.')
    const p=checkPreset(JSON.parse(await file.text()),headers)
    find('[role=alert]').hidden=true
    find('#stamp').value=p.timeIndex
    for(const row of host.querySelectorAll('[data-column]')){
     const c=p.channels.find(c=>c.column===+row.dataset.column)
     row.querySelector('input').checked=!!c
     if(c){
      if(c.validityIndex!=null)row.querySelector('select').onfocus()
      for(const [selector,value] of [['.key',c.key],['.unit',c.unit],['select',c.validityIndex],['.type',c.type||'auto']])row.querySelector(selector).value=value??''
     }else row.querySelector('.qm-source').value=''
     qualityEditor(row,c?.qualityRule)
    }
    for(const [id,value] of Object.entries({stamp:p.timeIndex,clockUnit:p.timeUnit,rate:p.rateHz,category:p.category||'other',epoch:p.epoch||'Unknown',frame:p.spatial?.frame||'unknown',axes:p.spatial?.axes||'unknown',width:p.spatial?.width,height:p.spatial?.height,calibrated:'no',align:'unknown'}))find('#'+id).value=value??''
    stamp()
    ctx.notice('Preset applied. Confirm calibration and clock alignment for this run.')
   }catch(err){fail(err.message)}
 }
 fill()
 find('form').onsubmit=event=>{
  event.preventDefault()
  try{
   if(!headers.length)throw Error('Choose a header row.')
   const channels=[]
   for(const row of host.querySelectorAll('[data-column]')) {
    if(row.hidden||!row.querySelector('input').checked)continue
    try{channels.push(readChannel(row))}
    catch(error){throw Error(headers[+row.dataset.column]+' · '+error.message)}
   }
   if(!channels.length)throw Error('Choose at least one signal column.')
   const src={id:crypto.randomUUID(),label:find('#sourceLabel').value.trim(),filename:file.name,sheet:table.name,headerRow:+find('#row').value,
    provenance:find('#provenance').value,headers,rows,timeIndex:+find('#stamp').value,timeUnit:find('#clockUnit').value,rateHz:find('#rate').value===''?null:find('#rate').valueAsNumber,anchors:[],channels}
   Object.assign(src,{trial:find('#trial').value.trim(),category:find('#category').value,epoch:find('#epoch').value,spatial:{
     frame:find('#frame').value,axes:find('#axes').value,width:find('#width').valueAsNumber||null,height:find('#height').valueAsNumber||null,calibrated:find('#calibrated').value==='yes'}})
   if(trial&&!src.trial)throw Error('Confirm the trial code before combining these sources.')
   const check=prepareSource(src)
   if(check.quality.errors.length)throw Error(check.quality.errors.join(' '))
   if(!check.order.length)throw Error('No usable timestamps. Check the time format and header row.')
   const align=find('#align').value
   if(align!=='unknown')src.anchors=[{local:align==='same'?0:check.localTimes[check.order[0]],study:0}]
   onAdd(src)
  }catch(err){fail(err.message)}
 }
}
