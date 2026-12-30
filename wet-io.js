import {validateBelief} from './wet-belief.js'
// The same parsers run in the browser and in the fixture tests. No network or storage access.
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import Papa from 'papaparse';
import {fitClock} from './wet-time.js';
import {validateEpisodes} from './wet-episodes.js'
import {validateFreeze} from './wet-freeze.js'
import {validateQuality,qualityLabel} from './wet-quality.js'
import {validateAgreement} from './wet-agreement.js'
import {validatePlan} from './wet-plan.js'
import {validateSensitivity} from './wet-sensitivity.js'
import {validateTrial} from './wet-dictionary.js';
import {validateProtocol} from './wet-design.js';
import {validateMeasurement} from './wet-measurement.js'
import {validateTiming} from './wet-timing.js'
import {validateScenarios} from './wet-scenario.js'
import {validateAssertions} from './wet-rules.js'

const schema='driverscope.wet/1', snapshotName='_DS_STUDY', chunkBytes=18000;
const MiB=1024**2, textLimit=48*MiB, xlsxLimit=16*MiB, maxRows=500000, maxCols=1024;
const maxCells=4000000, maxSheetCells=450000;
const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);
const scalar=value=>value===null || ['string','boolean'].includes(typeof value) || Number.isFinite(value);
const text=value=>typeof value==='string' && value.trim().length>0;
const validKey=value=>text(value) && !['__proto__','prototype','constructor'].includes(value);
function check(ok,message){if(!ok) throw new Error(message)}

export function validateStudy(study){
  check(object(study) && study.schema===schema,'Choose a DriverScope Workbench study (driverscope.wet/1).');
  check(text(study.name) && typeof study.code==='string','A study needs a name and a study code field.');
  for(const field of ['sources','annotations','audit','conditions']){
    check(Array.isArray(study[field]) && study[field].every(object),'Invalid study '+field+'.');
  }
  for(const field of ['annotations','conditions']){
    const ids=new Set();
    for(const entry of study[field]){
      check(validKey(entry.id) && !ids.has(entry.id),'Missing or duplicate ID in '+field+'.');
      ids.add(entry.id);
      check(text(entry.label) && Number.isFinite(entry.start),'Missing label or invalid start in '+field+'.');
      const interval=Number.isFinite(entry.end) && entry.end>entry.start;
      if(field==='annotations'){
        check(entry.type==='point'?entry.end===null:entry.type==='state' && interval,'Use a point with no end or a state ending after its start.');
        check(typeof entry.rater==='string' && typeof entry.notes==='string','Invalid annotation rater or notes.');
      } else {
        check(interval && ['manual','steering','pedal','combined','unknown'].includes(entry.mode),'Invalid condition times or mode.');
      }
    }
  }
  let cells=0;
  const ids=new Set();
  for(const [index,s] of study.sources.entries()){
    const prefix='Source '+(index+1)+' — ';
    check(validKey(s.id) && !ids.has(s.id),prefix+'missing or duplicate source ID.');
    ids.add(s.id);
    check(text(s.label) && ['SIMULATED','RECORDED','LIVE','ESTIMATED','UNKNOWN'].includes(s.provenance),prefix+'invalid label or provenance.');
    check(Array.isArray(s.headers) && s.headers.length>0 && s.headers.length<=maxCols && s.headers.every(h=>typeof h==='string'),prefix+'invalid column headers.');
    const inBounds=i=>Number.isInteger(i) && i>=0 && i<s.headers.length;
    check(inBounds(s.timeIndex) && ['s','ms','us','ns','iso','clock','excel','frame'].includes(s.timeUnit),prefix+'unknown time column or unit.');
    check((s.rateHz==null && s.timeUnit!=='frame') || (Number.isFinite(s.rateHz) && s.rateHz>0),prefix+'enter a positive sampling rate for frame times.');
    check(Array.isArray(s.anchors),prefix+'missing clock anchors. Use an empty list for an unknown offset.');
    fitClock(s.anchors);
    check(s.videoStart==null || Number.isFinite(s.videoStart),prefix+'invalid video start in seconds.');
    check(Array.isArray(s.channels) && s.channels.length,prefix+'map at least one channel.');
    const keys=new Set();
    for(const c of s.channels){
      check(object(c) && validKey(c.key) && /^[a-z][a-z0-9_]*$/.test(c.key) && !keys.has(c.key),prefix+'invalid or duplicate channel key.');
      keys.add(c.key);
      check(inBounds(c.column) && typeof c.unit==='string' && (c.validityIndex==null || inBounds(c.validityIndex)),prefix+'invalid channel column, validity or unit.');
      validateQuality(c,s.headers,s.timeIndex);
    }
    check(Array.isArray(s.rows) && s.rows.length && s.rows.length<=maxRows,prefix+'expected 1 to 500,000 samples.');
    cells+=s.rows.length*s.headers.length;
    check(cells<=maxCells,'Study exceeds 4 million cells. Split it into smaller studies.');
    for(const [i,row] of s.rows.entries()){
      check(Array.isArray(row) && row.length===s.headers.length && row.every(scalar),prefix+'invalid or misaligned sample at row '+(i+1)+'.');
    }
  }
  validateTrial(study);
  validateEpisodes(study.episodes);
  validatePlan(study.plan);
  validateFreeze(study);
  validateAgreement(study.agreement);
  validateSensitivity(study.sensitivity);
  validateProtocol(study.protocol);
  validateBelief(study.belief);
  validateTiming(study.timing)
  validateMeasurement(study.measurement)
  validateScenarios(study.scenarios)
  validateAssertions(study.assertions)
  return study;
}

export function writeJSON(study){
  const json=JSON.stringify(validateStudy(study),(_key,value)=>{
    check(!(typeof value==='number' && !Number.isFinite(value)),'Use null for unavailable values.');
    return value;
  });
  check(new TextEncoder().encode(json).length<=textLimit,'Study exceeds 48 MiB. Export smaller studies.');
  return json;
}

function readDelimited(name,input,tsv){
  const rows=[],warnings=[];
  let width=0;
  // Split after decoding so multi-byte text and quoted records survive chunk boundaries.
  Papa.parse(input,{
    delimiter:tsv?'\t':'',delimitersToGuess:[',','\t',';'],dynamicTyping:false,chunkSize:256*1024,
    chunk({data,errors}){
      for(const error of errors){
        if(error.code==='UndetectableDelimiter') continue; // Single columns are checked below.
        throw new Error('Invalid delimited text near record '+(rows.length+(error.row??0)+1)+'. '+error.message);
      }
      for(const row of data){
        width=Math.max(width,row.length);
        check(width<=maxCols && rows.length<=maxRows && width*(rows.length+1)<=maxCells,'Table exceeds 1,024 columns, 500,000 rows or 4 million cells.');
        rows.push(row);
      }
    }
  });
  if(/[\r\n]$/.test(input) && rows.at(-1)?.length===1 && rows.at(-1)[0]==='') rows.pop();
  check(width>1 && rows.length>1,'Expected a header and data with comma, semicolon or tab separators.');
  if(rows.some(row=>row.length!==width)){
    warnings.push('Rows have different lengths. Absent trailing fields are marked missing.');
    for(const row of rows) while(row.length<width) row.push(null);
  }
  return {tables:[{name,rows}],warnings};
}

function readJSON(name,input){
  let value;
  try {value=JSON.parse(input)}
  catch {throw new Error('Invalid JSON. Choose a study or an array of flat records.')}
  if(!Array.isArray(value)) return {tables:[],study:validateStudy(value),warnings:[]};
  check(value.length>0 && value.length<=maxRows && value.every(object),'Choose 1 to 500,000 JSON records.');
  const fields=new Set();
  for(const row of value) for(const key of Object.keys(row)){
    check(validKey(key) && scalar(row[key]),'Use named JSON fields with scalar values or null.');
    fields.add(key);
    check(fields.size<=maxCols && fields.size*value.length<=maxCells,'Too many JSON fields or cells.');
  }
  check(fields.size>1,'JSON records must contain a timestamp and at least one channel.');
  const headers=[...fields];
  return {tables:[{name,rows:[headers,...value.map(row=>headers.map(key=>Object.hasOwn(row,key)?row[key]:null))]}],warnings:[]};
}

// Bound the declared ZIP expansion before handing a workbook to the in-memory reader.
function checkArchive(buffer){
  const d=new DataView(buffer);
  let end=buffer.byteLength-22;
  const invalid='Choose an unencrypted .xlsx workbook with a standard ZIP directory.';
  while(end>=Math.max(0,buffer.byteLength-65557) && d.getUint32(end,true)!==0x06054b50) end--;
  check(end>=0 && d.getUint32(end,true)===0x06054b50,invalid);
  const count=d.getUint16(end+10,true);
  let offset=d.getUint32(end+16,true),size=0;
  check(count>0 && count<=2048,invalid);
  for(let i=0;i<count;i++){
    check(offset+46<=end && d.getUint32(offset,true)===0x02014b50 && !(d.getUint16(offset+8,true)&1),invalid);
    size+=d.getUint32(offset+24,true);
    check(size<=64*MiB,'The unpacked workbook exceeds 64 MiB. Export individual sheets as CSV.');
    offset+=46+d.getUint16(offset+28,true)+d.getUint16(offset+30,true)+d.getUint16(offset+32,true);
  }
  check(offset===end,invalid);
}

function restoreSnapshot(sheet){
  check(sheet.getCell('A1').value===schema,'Unsupported Workbench snapshot version.');
  const length=sheet.getCell('B1').value;
  check(Number.isInteger(length) && length>0 && length<=xlsxLimit && sheet.rowCount===Math.ceil(length/chunkBytes)+1,'Incomplete Workbench snapshot.');
  const bytes=new Uint8Array(length);
  for(let i=0;i<length;i+=chunkBytes){
    const row=sheet.getRow(i/chunkBytes+2), data=row.getCell(2).value;
    check(row.getCell(1).value===i && typeof data==='string','Missing Workbench snapshot data.');
    const decoded=atob(data);
    check(decoded.length===Math.min(length-i,chunkBytes),'Incomplete Workbench snapshot data.');
    for(let j=0;j<decoded.length;j++) bytes[i+j]=decoded.charCodeAt(j);
  }
  return validateStudy(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}

async function readWorkbook(buffer){
  checkArchive(buffer);
  const workbook=new ExcelJS.Workbook();
  try {await workbook.xlsx.load(buffer)}
  catch {throw new Error('Cannot read this workbook. Save an unencrypted .xlsx or export a sheet as CSV.')}
  const tables=[],warnings=new Set();
  const snapshot=workbook.getWorksheet(snapshotName);
  let cells=0;
  check(workbook.worksheets.length<=64,'Choose a workbook with up to 64 sheets.');
  function valueOf(v){
    if(scalar(v)) return v;
    if(v instanceof Date){
      warnings.add('Excel dates are shown as ISO timestamps. Check the clock origin before alignment.');
      return Number.isFinite(v.getTime())?v.toISOString():null;
    }
    if(v?.richText) return v.richText.map(part=>part.text).join('');
    if(typeof v?.text==='string') return v.text;
    warnings.add('Spreadsheet errors or unsupported values are marked missing.');
    return null;
  }
  for(const sheet of workbook.worksheets){
    if(sheet===snapshot || !sheet.rowCount || !sheet.columnCount) continue;
    const width=sheet.columnCount;
    cells+=sheet.rowCount*width;
    check(width<=maxCols && sheet.rowCount<=maxRows && cells<=maxSheetCells,'Workbook exceeds 450,000 cells, 1,024 columns or 500,000 rows. Export sheets as CSV.');
    const rows=Array.from({length:sheet.rowCount},(_,i)=>{
      const row=sheet.findRow(i+1);
      const values=Array(width).fill(null);
      row?.eachCell((cell,j)=>{
        if(cell.isMerged && cell.master!==cell) return;
        if(cell.type===ExcelJS.ValueType.Formula){
          warnings.add('Formulas were not run. Only cached results are shown. Unavailable results are missing.');
          // ExcelJS drops cached zero and false in cell.value, but retains them in cell.result.
          values[j-1]=valueOf(cell.result??null);
        } else values[j-1]=valueOf(cell.value);
      });
      return values;
    });
    tables.push({name:sheet.name,rows});
  }
  check(tables.length || snapshot,'No populated sheets in this workbook.');
  if(snapshot){
    warnings.add('Reopened the embedded study. Edits to the visible report sheets do not change the snapshot.');
    return {tables,study:restoreSnapshot(snapshot),warnings:[...warnings]};
  }
  return {tables,warnings:[...warnings]};
}

export async function readTables(file){
  check(file && typeof file.name==='string' && typeof file.arrayBuffer==='function','Choose a local data file.');
  const ext=file.name.split('.').at(-1).toLowerCase();
  check(['csv','tsv','json','xlsx'].includes(ext),'Choose a CSV, TSV, JSON or Excel .xlsx file.');
  const limit=ext==='xlsx'?xlsxLimit:textLimit;
  check(file.size>0 && file.size<=limit,'Choose a nonempty file up to '+(limit/MiB)+' MiB.');
  const buffer=await file.arrayBuffer();
  if(ext==='xlsx') return readWorkbook(buffer);
  let input;
  try {input=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}
  catch {throw new Error('Save the text file as UTF-8 before importing.')}
  check(!input.includes('\0'),'Choose a UTF-8 text file.');
  return ext==='json'?readJSON(file.name,input):readDelimited(file.name,input,ext==='tsv');
}

export async function writeExcel(study,reportRows=[]){
  const bytes=new TextEncoder().encode(writeJSON(study));
  check(bytes.length<=xlsxLimit && study.sources.length<=59,'Use study JSON for more than 59 sources or 16 MiB of data.');
  const workbook=new ExcelJS.Workbook();
  workbook.creator='DriverScope Workbench';
  workbook.created=workbook.modified=new Date('2000-01-01T00:00:00Z');
  let cells=0;
  function sheet(name,headers,rows){
    const width=rows.reduce((n,row)=>Math.max(n,row.length),headers.length);
    cells+=width*(rows.length+1);
    check(width<=maxCols && cells<=maxSheetCells,'Use study JSON for more than 450,000 spreadsheet cells.');
    const table=workbook.addWorksheet(name,{views:[{state:'frozen',ySplit:1}]});
    for(const row of [headers,...rows]){
      check(row.every(v=>scalar(v) && !(typeof v==='string' && v.length>32767)),'Use scalar report cells up to 32,767 characters or export JSON.');
      table.addRow(row);
    }
    const header=table.getRow(1);
    header.height=22;
    header.eachCell(cell=>{
      cell.font={bold:true,color:{argb:'FFFFFFFF'}};
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF125C61'}};
      cell.alignment={vertical:'middle'};
    });
    headers.forEach((value,i)=>{table.getColumn(i+1).width=Math.min(48,Math.max(18,String(value).length+4))});
  }
  sheet('Study',['DriverScope Workbench','Value'],[
    ['Study',study.name],['Code',study.code],['Schema',schema],['Sources',study.sources.length],
    ['Annotations',study.annotations.length],['Restore','Open this file to restore its embedded study. Changes to report sheets are excluded.']
  ]);
  workbook.getWorksheet('Study').getColumn(2).width=88;
  const manifest=[['Sheet','Source ID','Source','Provenance','File','Worksheet','Time column','Time unit','Rate (Hz)','Anchors (local s → study s)']];
  const channels=[];
  for(const [i,s] of study.sources.entries()){
    const tab='Source '+(i+1);
    manifest.push([tab,s.id,s.label,s.provenance,s.filename??null,s.sheet??null,s.headers[s.timeIndex],s.timeUnit,s.rateHz??null,s.anchors.map(a=>a.local+' → '+a.study).join(', ') || 'Unknown']);
    for(const c of s.channels) channels.push([tab,s.headers[c.column],c.key,c.unit,c.validityIndex==null?null:s.headers[c.validityIndex],
      qualityLabel(s,c),c.qualityRule?.unit??null,c.qualityRule?.op??null,c.qualityRule?.threshold??null,c.qualityRule?.upper??null]);
  }
  sheet('Sources',manifest[0],manifest.slice(1));
  sheet('Channels',['Sheet','Column','Channel','Unit','Validity field','Screening rule','Quality unit','Operator','Threshold / lower','Upper (inclusive)'],channels);
  if(reportRows.length) sheet('Report',reportRows[0],reportRows.slice(1));
  study.sources.forEach((s,i)=>sheet('Source '+(i+1),s.headers,s.rows));
  const snapshot=workbook.addWorksheet(snapshotName,{state:'veryHidden'});
  snapshot.addRow([schema,bytes.length]);
  for(let i=0;i<bytes.length;i+=chunkBytes) snapshot.addRow([i,btoa(String.fromCharCode(...bytes.subarray(i,i+chunkBytes)))]);
  const out=await workbook.xlsx.writeBuffer();
  check(out.byteLength<=xlsxLimit,'Compressed workbook exceeds 16 MiB. Export study JSON.');
  const file=new Uint8Array(out);
  checkArchive(file.buffer);
  return file;
}
