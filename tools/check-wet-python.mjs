import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {analyze} from '../wet-analysis.js';
import {prepareSource} from '../wet-time.js';
import {example} from '../wet-example.js';
import {csv} from '../wet-report.js';
import {outputRows} from '../wet-plots.js';

const header=['time_s','row_index','valid','value','paired','group'];
const recipe={key:'human_steer',unit:'deg',start:-1,end:6.1,sourceId:'synthetic',groupBy:'phase',filterValue:'Test, A',pairKey:'speed'};
const rows=[[-1,0,1,1,62],[1,1,1,2,63],[1.5,2,1,3,64],[2.99,3,1,4,65],[3,4,0,'',66],[5,5,1,5,67],[6,6,1,6,'']].map(r=>[...r,'Test, A']);

function run(input=rows,settings=recipe,plot=false){
  const dir=mkdtempSync(join(tmpdir(),'ds-reproduce-'));
  try{
    const data=join(dir,'synthetic.csv'),instructions=join(dir,'recipe.json'),png=join(dir,'report.png');
    writeFileSync(data,csv([header,...input]));
    writeFileSync(instructions,JSON.stringify(settings));
    const child=spawnSync('python3',['workbench/reproduce.py',data,instructions,...(plot?['--plot',png]:[])],
      {encoding:'utf8',env:{...process.env,MPLCONFIGDIR:dir,XDG_CACHE_HOME:dir},timeout:30000,maxBuffer:4*1024**2});
    assert.ifError(child.error);
    if(plot && child.status===0)assert.equal(readFileSync(png).subarray(1,4).toString(),'PNG');
    return {code:child.status,error:child.stderr,output:child.status===0?JSON.parse(child.stdout):null};
  }finally{rmSync(dir,{recursive:true,force:true})}
}
function valid(...args){
  const result=run(...args);
  assert.equal(result.code,0,result.error);
  return result.output;
}

test('standalone Python reproduces quartiles, sample SD and all half-open counts including an empty bin and partial final bin',()=>{
  const {summary,windows}=valid();
  assert.deepEqual(summary,{n:6,valid:6,total:7,excluded:1,min:1,q1:2.25,median:3.5,q3:4.75,max:6,iqr:2.5,mean:3.5,sd:Math.sqrt(3.5)});
  assert.deepEqual(windows.map(w=>[w.start,w.end,w.count]),[[-1,1,1],[1,3,3],[3,5,0],[5,6.1,2]]);
  assert.equal(valid([rows[0]]).summary.sd,null);
  assert.equal(valid([]).summary.mean,null);
  assert.equal(valid([rows[4]]).summary.n,0);
});

test('Python agrees independently with Workbench analysis on missing and valid synthetic readings',()=>{
  const study=example(), source=study.sources[0], prepared=prepareSource(source);
  const settings={...recipe,start:0,end:24,sourceId:source.id,groupBy:'',filterValue:'',pairKey:''};
  const analysis=analyze(study,prepared,settings);
  const [exportHeader,...input]=outputRows(prepared,settings);
  assert.deepEqual(exportHeader,header);
  const check=valid(input,{...settings,summary:analysis.summary});
  assert.equal(check.comparison.agrees,true);
  const mismatch=valid(input,{...settings,summary:{...analysis.summary,median:9000}});
  assert.deepEqual(mismatch.comparison,{agrees:false,differences:['median']});
  for(const key of ['total','valid','min','q1','median','q3','max','mean','sd','iqr']){
    assert.ok(Math.abs(check.summary[key]-analysis.summary[key])<1e-10,key);
  }
  assert.deepEqual(check.windows.map(w=>w.count),analysis.windows.map(w=>w.count));
  const filtered={...settings,groupBy:'mode',filterValue:'manual',pairKey:'speed',start:1,end:8};
  const {summary}=analyze(study,prepared,filtered);
  const subset=valid(outputRows(prepared,filtered).slice(1),{...filtered,summary});
  assert.equal(subset.comparison.agrees,true);
  assert.equal(subset.summary.n,300);
});

test('Python refuses mismatched groups, repeated rows, out-of-order time, invalid numeric values and an inclusive endpoint',()=>{
  for(const fixture of [
    [[-1,0,1,2,'','wrong']], [rows[0],rows[0]], [rows[1],rows[0]],
    [[-1,0,1,'NaN','','Test, A']], [[6.1,0,1,2,'','Test, A']], [[1,0,0,'0','','Test, A']]
  ])assert.notEqual(run(fixture).code,0);
});

if(process.argv.includes('--plot'))test('optional headless matplotlib renders a local PNG without changing statistics',()=>{
  assert.deepEqual(valid(rows,recipe,true),valid());
});
