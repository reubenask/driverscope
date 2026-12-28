// Run from the project root after both builds. A failed check does not
// prevent coverage of the remaining scenarios. Rerun a named subset or all.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
const directory='tools/.checks/benchmark/';
mkdirSync(directory,{recursive:true});
const all=readdirSync('tools').filter(f=>/^check-.*\.mjs$/.test(f)&&f!=='check-benchmark.mjs')
 .concat(['interaction.mjs','hand-controls.mjs','foot-tracking.mjs','projection-check.mjs']);
const summary=process.argv.includes('--summary');
const args=process.argv.slice(2).filter(arg=>arg!=='--summary');
const tests=all.filter(f=>{
 const browser=/studioBrowser|playwright|chromium|webkit/.test(readFileSync('tools/'+f,'utf8'));
 return !args.length||args.includes(browser?'--browser':'--model')||args.includes(f.replace(/^check-/,'').slice(0,-4));
});
if(!tests.length)throw Error('No matching tests');
const failures=[];
for(const f of tests){
 const test=f.replace(/^check-/,'').slice(0,-4);
 if(summary){
  const path=directory+test+'.status';
  const status=existsSync(path)?readFileSync(path,'utf8').trim():'MISSING';
  if(status!=='PASS'){failures.push(test);console.log(status,test)}
  continue;
 }
 writeFileSync(directory+test+'.status','RUNNING\n');
 const result=spawnSync(process.execPath,['tools/'+f],{encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024});
 const log=result.stdout+result.stderr+(result.error?.message??'');
 writeFileSync(directory+test+'.log',log);
 const status=result.status===0?'PASS':'FAIL';
 writeFileSync(directory+test+'.status',status+'\n');
 console.log(status,test);
 if(result.status!==0){
  failures.push(test);
  console.log(log.slice(-750));
 }
}
console.log(summary?'Most recent result per check':'This run',tests.length-failures.length+'/'+tests.length,'checks passed',failures);
if(failures.length)process.exitCode=1;
