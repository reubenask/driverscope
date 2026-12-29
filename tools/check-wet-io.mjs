import assert from 'node:assert/strict';
import {test} from 'node:test';
import ExcelJS from 'exceljs/dist/exceljs.min.js';
import {readTables,validateStudy,writeExcel,writeJSON} from '../wet-io.js';

const file=(body,ext)=>new File([body],'synthetic.'+ext);
const study={
  schema:'driverscope.wet/1',name:'Synthetic only — test 🧪',code:'F001',
  sources:[{
    id:'s1',label:'Synthetic steering',filename:'f.csv',sheet:'Signals',
    provenance:'SIMULATED',headers:['clock','WHEEL','valid','note'],
    rows:[[0,45,true,'00123'],[0.5,-120,false,'=B2+1'],[1,null,null,''],[3.5,0,true,'東京']],
    timeIndex:0,timeUnit:'s',rateHz:2,channels:[{column:1,key:'applied_steer',unit:'deg',validityIndex:2}],
    anchors:[{local:0,study:1.25},{local:1,study:2.26}],videoStart:0
  }],
  annotations:[{id:'p',label:'Cue',type:'point',start:1.5,end:null,rater:'',notes:''},
    {id:'s',label:'Occlusion',type:'state',start:1.5,end:2.2,rater:'r01',notes:'Synthetic'}],
  audit:[{action:'fixture'}],conditions:[{id:'A',label:'Manual',start:0,end:4,mode:'manual'}]
};

test('CSV and TSV preserve literal fields, quoted records, Unicode, blank timestamps and ragged rows',async()=>{
  const text='\uFEFFtime,label,code\r\n0,"hello, world",00003\r\n1,"跨\r\nline",=2+2\r\n,,\r\n2,plain\r\n';
  const parsed=await readTables(file(text,'CSV'));
  assert.deepEqual(parsed.tables[0].rows,[['time','label','code'],['0','hello, world','00003'],['1','跨\r\nline','=2+2'],['','',''],['2','plain',null]]);
  assert.ok(parsed.warnings.length);
  assert.deepEqual((await readTables(file('t\ta\n001\t0','tsv'))).tables[0].rows,[['t','a'],['001','0']]);
  assert.deepEqual((await readTables(file('t;a\n1;0','csv'))).tables[0].rows,[['t','a'],['1','0']]);
});

test('20 minutes at 60 Hz preserves 72,000 samples, wide steering, simultaneous pedals and missing fields',async()=>{
  const data=['t,angle,accelerator,brake,contact'];
  for(let i=0;i<72000;i++) data.push([i/60,i%2?135:-135,0.65,0.32,i===200?'':'false'].join(','));
  const {tables:[{rows}]}=await readTables(file(data.join('\n')+'\n','csv'));
  assert.equal(rows.length,72001);
  assert.deepEqual(rows[1],['0','-135','0.65','0.32','false']);
  assert.deepEqual(rows[201],['3.3333333333333335','-135','0.65','0.32','']);
  for(let i=1;i<rows.length;i++) assert.equal(rows[i][0],String((i-1)/60));
  assert.equal(rows.at(-1)[1],'135');
});

test('JSON import preserves null, strings, bools, sparse fields and independent provenance',async()=>{
  const data=[{time:0,value:null},{time:0.1,value:'0002',flag:false}];
  const {tables:[{rows}]}=await readTables(file(JSON.stringify(data),'json'));
  assert.deepEqual(rows,[['time','value','flag'],[0,null,null],[0.1,'0002',false]]);
  assert.deepEqual((await readTables(file(writeJSON(study),'json'))).study,study);
  assert.equal(writeJSON(study),writeJSON(JSON.parse(writeJSON(study))));
});

test('real multi-sheet Excel retains preamble and header, cached zero/false, missing formula results and dates',async()=>{
  const book=new ExcelJS.Workbook(), meta=book.addWorksheet('Overview'), data=book.addWorksheet('Signals');
  meta.addRow(['Only fictional data']);
  data.mergeCells('A1:C1');
  data.getCell('A1').value='Session';
  data.addRow(['time','angle','derived']);
  data.addRow([0,-90,{formula:'1+1',result:2}]);
  data.addRow([1,-135,{formula:'0',result:0}]);
  data.addRow([2,0,{formula:'3-2'}]);
  data.addRow([3,5,{formula:'FALSE()',result:false}]);
  data.addRow([new Date('2020-03-24T05:30:55.100Z'),{richText:[{text:'abc'}]},{error:'#N/A'}]);
  const result=await readTables(file(await book.xlsx.writeBuffer(),'xlsx'));
  assert.deepEqual(result.tables.map(t=>t.name),['Overview','Signals']);
  assert.deepEqual(result.tables[1].rows,[['Session',null,null],['time','angle','derived'],[0,-90,2],[1,-135,0],[2,0,null],[3,5,false],['2020-03-24T05:30:55.100Z','abc',null]]);
  assert.equal(result.warnings.length,3);
  assert.equal(result.study,undefined);
});

test('versioned Excel snapshot roundtrips raw cells, metadata, event intervals, report and long Unicode audit',async()=>{
  const original=structuredClone(study);
  original.audit.push({state:'🧪😀'.repeat(6000)});
  const report=[['Start','End','Notes'],[0,2,'=1+1'],[2,4,null]];
  const bytes=await writeExcel(original,report);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(String.fromCharCode(...bytes.slice(0,2)),'PK');
  const {study:reopened,tables}=await readTables(file(bytes,'xlsx'));
  assert.deepEqual(reopened,original);
  assert.deepEqual(tables.find(s=>s.name==='Report').rows,report);
  assert.equal(tables.find(s=>s.name==='Source 1').rows[2][3],'=B2+1');
  const edited=new ExcelJS.Workbook();
  await edited.xlsx.load(bytes);
  edited.getWorksheet('Source 1').getCell('A2').value=900;
  assert.deepEqual((await readTables(file(await edited.xlsx.writeBuffer(),'xlsx'))).study,original);
  edited.getWorksheet('_DS_STUDY').getCell('A2').value=900;
  await assert.rejects(readTables(file(await edited.xlsx.writeBuffer(),'xlsx')),/snapshot/);
});

test('malformed files and over-limit inputs are rejected without generating samples',async()=>{
  for(const [text,ext,error] of [
    ['','csv',/nonempty/],['bad','doc',/CSV/],['bad','xlsx',/unencrypted/],['bad','json',/Invalid JSON/],
    ['[{"t":1,"value":{"a":1}}]','json',/scalar/],['[{"__proto__":1}]','json',/named/],
    ['time,a\n1,"missing','csv',/Invalid delimited/],[new Uint8Array([0xC0,0xC1]),'csv',/UTF-8/],
    ['foo\nbar\n','csv',/timestamp|header/]
  ]) await assert.rejects(readTables(file(text,ext)),error);
  await assert.rejects(readTables({name:'huge.xlsx',size:17*1024**2,arrayBuffer:()=>assert.fail()}),/16 MiB/);
  const bytes=await writeExcel(study);
  const view=new DataView(bytes.buffer), directory=view.getUint32(bytes.length-6,true);
  view.setUint32(directory+24,65*1024**2,true);
  await assert.rejects(readTables(file(bytes,'xlsx')),/64 MiB/);
});

test('validation rejects incompatible schemas, duplicate entities, invalid anchors and malformed events',()=>{
  assert.equal(validateStudy(study),study);
  for(const mutate of [
    st=>st.schema='other',st=>st.sources.push(st.sources[0]),st=>st.sources[0].channels.push(st.sources[0].channels[0]),
    st=>st.sources[0].channels[0].key='__proto__',st=>st.sources[0].channels[0].column=8,
    st=>st.sources[0].channels[0].validityIndex=5,st=>st.sources[0].channels[0].unit=null,
    st=>st.sources[0].provenance='UNDEFINED',st=>st.sources[0].timeUnit='ticks',st=>st.sources[0].videoStart=Infinity,
    st=>st.sources[0].anchors.push({local:1,study:9}),st=>st.sources[0].rows[0][1]=NaN,st=>st.sources[0].rows[0].pop(),
    st=>st.annotations[0].end=1,st=>st.annotations[1].end=1,st=>st.conditions[0].mode='bogus',st=>st.conditions[0].end=-1,
    st=>st.annotations.push(st.annotations[0]),st=>st.conditions.push(st.conditions[0])
  ]){
    const altered=structuredClone(study);
    mutate(altered);
    assert.throws(()=>validateStudy(altered),String(mutate));
  }
});

if(process.argv.includes('--browser')) test('browser bundle opens its own synthetic Excel export with no network',async()=>{
  const {build}=await import('esbuild');
  const {studioBrowser}=await import('./studio.mjs');
  const {outputFiles:[bundle]}=await build({stdin:{
    contents:'import * as io from "./wet-io.js";import {example} from "./wet-example.js";window.bench={io,example}',
    resolveDir:process.cwd()
  },bundle:true,write:false,minify:true,target:'es2021',format:'iife',legalComments:'inline'});
  const browser=await studioBrowser();
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',req=>errors.push(req.url()));
    await page.addScriptTag({content:bundle.text});
    const result=await page.evaluate(async()=>{
      const {io,example}=window.bench;
      const original=example();
      const bytes=await io.writeExcel(original,[['Synthetic'],[false,0,1.5,'=3+3']]);
      const opened=await io.readTables(new File([bytes],'test.xlsx'));
      const csv=await io.readTables(new File(['time,angle\n0,098\n1,-145'],'signals.csv'));
      return [JSON.stringify(opened.study)===JSON.stringify(original),opened.tables.find(t=>t.name==='Report').rows[1],csv.tables[0].rows[1]];
    });
    assert.deepEqual(result,[true,[false,0,1.5,'=3+3'],['0','098']]);
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
});
