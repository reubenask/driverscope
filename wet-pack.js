import {screeningRows,beliefRows} from './wet-belief.js'
import {episodeCSV,episodeLedger} from './wet-episodes.js'
import {dryRun,evidenceChanges} from './wet-freeze.js'
import JSZip from 'jszip'
import {csv,report} from './wet-report.js'
import {writeJSON} from './wet-io.js'
import {analysisRows} from './wet-analysis.js'
import {timingRows} from './wet-timing.js'
import {scenarioReport} from './wet-scenario.js'
import {ruleReport} from './wet-rules.js'
import {verifyMeasurement} from './wet-measurement.js'
import {screeningRecords} from './wet-quality.js'

export async function makePack(study,prepared,lastAnalysis,python){
 const source=writeJSON(study)
 const zip=new JSZip()
 const enc=new TextEncoder()
 const manifest={schema:'driverscope.study-pack/1',study:study.schema,media:'Local video files excluded. Reattach originals at review.',entries:[]}
 const files={'study.json':source,'analysis-report.csv':csv(report(study,prepared)),'events.json':JSON.stringify({annotations:study.annotations,audit:study.audit}),'reproduce.py':python,
  'README.txt':'Open study.json in Analytical Workbench. Original cells and clock pairs are preserved there. Report times are study seconds, windows are half-open. Media stays separate. Check manifest SHA-256 values before analysis. These digests check file contents and do not authenticate the study author.'}
 if(study.freeze)files['frozen-plan.json']=JSON.stringify(study.freeze,null,2)
 if(study.belief){
  files['theory-predictions.csv']=csv(screeningRows(study.belief.rules,study.belief.planned))
  files['theory-responses.csv']=csv(beliefRows(study.belief))
  files['README.txt']+='\nTheory predictions are scripted model probabilities conditional on binary responses. Each trial retains its own rule snapshot in study.json. Timings are browser events in ms. First choice and submission are relative to the probe.'
 }
 const screening=screeningRecords(prepared)
 if(screening.length)files['quality.json']=JSON.stringify({schema:'driverscope.quality/1',
  scope:'All source rows before time alignment. Means use original measurement units. The supplied rule is an investigator choice.',
  channels:screening},null,2)
 if(study.freeze)files['evidence-changes.json']=JSON.stringify(evidenceChanges(study),null,2)
 if(study.dry)files['synthetic-pairs.json']=JSON.stringify(dryRun(study.dry),null,2)
 if(study.plan)files['schedule.json']=JSON.stringify(study.plan,null,2)
 if(study.episodes?.length)files['episode-evidence.csv']=episodeCSV(study.episodes.map(ep=>episodeLedger(ep,prepared,study.annotations)))
 if(study.sensitivity)files['sensitivity.json']=JSON.stringify(study.sensitivity,null,2)
 if(study.agreement)files['agreement.json']=JSON.stringify(study.agreement,null,2)
 if(study.timing){
  files['timing.json']=JSON.stringify(study.timing,null,2)
  files['timing.csv']=csv(timingRows(study.timing))
 }
 if(study.measurement){
  files['measurement.json']=JSON.stringify(study.measurement,null,2)
  const valid=await verifyMeasurement(study)
  files['README.txt']+='\nMeasurement what-if · '+(valid?'reproduced from current inputs':'historical only, inputs or outputs do not match')
 }
 if(study.scenarios)files['scenarios.json']=JSON.stringify({...study.scenarios,review:scenarioReport(study.scenarios)},null,2)
 if(study.assertions?.length)files['evidence-rules.json']=JSON.stringify(ruleReport(study,prepared),null,2)
 if(lastAnalysis){
  const {recipe,plots}=lastAnalysis
  const p=prepared.find(p=>p.source.id===recipe.sourceId)
  if(!p)throw Error('Reopen Analyze after changing sources.')
  files['recipe.json']=JSON.stringify(recipe,null,2)
  files['analysis.csv']=csv(analysisRows(study,p,recipe))
  if(recipe.summary.type==='numeric')files['README.txt']+='\nTo check the numeric analysis, run python3 reproduce.py analysis.csv recipe.json'
  plots.forEach(([title,svg],i)=>{files['chart-'+(i+1)+'.svg']=svg})
 }
 for(const [name,value] of Object.entries(files)){
  const bytes=enc.encode(value)
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
  manifest.entries.push({name,bytes:bytes.length,sha256:Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')})
 }
 files['manifest.json']=JSON.stringify(manifest,null,2)
 for(const [name,value] of Object.entries(files))zip.file(name,value,{date:new Date('2000-01-01T00:00:00Z')})
 return zip.generateAsync({type:'uint8array',compression:'DEFLATE',compressionOptions:{level:4}})
}
